#!/bin/zsh
# Подключает бота MAX к функции заявок nm-potolki-lead и выкладывает текущий код функции.
# Использование: connect-max.sh [ID чата]  (без ID — найдёт чаты бота сам).
# Токен вводится скрыто, не попадает в историю, файлы и GitHub — только в переменные функции.
set -euo pipefail
cd "$(dirname "$0")/.."
YC=(~/.local/share/verh-tools/yandex-cloud/yc --endpoint api.cloud.yandex.net:443)
FN=nm-potolki-lead
ZIP=$(mktemp -d)/nm-lead.zip

read -rs 'MAX_BOT_TOKEN?Токен бота «Настоящие мастера Заявки»: '; echo
MAX_BOT_TOKEN="${MAX_BOT_TOKEN//[[:space:]]/}"
if [[ -z "$MAX_BOT_TOKEN" || "$MAX_BOT_TOKEN" == *[^A-Za-z0-9_.:-]* ]]; then
  echo "Токен пустой или с лишними символами (длина ${#MAX_BOT_TOKEN}). Скопируйте его кнопкой «Копировать» в консоли MAX и вставьте ещё раз."
  exit 1
fi
echo "Токен принят (${#MAX_BOT_TOKEN} символов)."
export MAX_BOT_TOKEN
MAX_CHAT_ID="${1:-}"
if [[ -z "$MAX_CHAT_ID" ]]; then
  echo "Ищу чаты, куда добавлен бот…"
  node scripts/find-max-chat-id.js || { echo "Напишите любое сообщение в чат с ботом и запустите ещё раз."; exit 1; }
  read 'MAX_CHAT_ID?ID чата «Настоящие мастера» (число из списка выше): '
fi
[[ "$MAX_CHAT_ID" =~ ^-?[0-9]+$ ]] || { echo "Нужно число."; exit 1; }

zip -qr "$ZIP" index.js max-client.js package.json certs
"${YC[@]}" serverless function version create --function-name $FN --runtime nodejs22 \
  --entrypoint index.handler --memory 128m --execution-timeout 10s --source-path "$ZIP" \
  --environment "LEAD_ORIGINS=https://muchosun.github.io,MAX_BOT_TOKEN=$MAX_BOT_TOKEN,MAX_CHAT_ID=$MAX_CHAT_ID" >/dev/null
unset MAX_BOT_TOKEN
echo "Готово: функция $FN получила токен и чат $MAX_CHAT_ID."
