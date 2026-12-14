"use strict";

// Yandex Cloud Function: принимает заявку с сайта «Настоящие мастера» и отправляет её в MAX.
// Токен бота и получатель задаются только переменными окружения функции, на сайт они не попадают.

const { randomUUID } = require("node:crypto");
const { requestMax } = require("./max-client");

const SOURCES = { calc: "Калькулятор (первый экран)", quiz: "Квиз «Расчёт за 1 минуту»" };
const TEXTURES = { mat: "Матовый", gloss: "Глянцевый", satin: "Сатиновый", fabric: "Тканевый" };
const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "yclid"];
const MAX_BODY = 8 * 1024;

function allowedOrigins() {
  return String(process.env.LEAD_ORIGINS || "https://muchosun.github.io")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => new URL(s).origin);
}

function header(headers, name) {
  if (!headers || typeof headers !== "object") return "";
  const key = Object.keys(headers).find((k) => k.toLowerCase() === name);
  const value = key ? headers[key] : "";
  return Array.isArray(value) ? String(value[0] || "") : String(value || "");
}

function parseBody(event) {
  if (typeof event.body !== "string") throw new Error("no body");
  const raw = event.isBase64Encoded ? Buffer.from(event.body, "base64").toString("utf8") : event.body;
  if (raw.length > MAX_BODY) throw new Error("too large");
  return JSON.parse(raw);
}

// Только мобильные РФ: +7 9XX XXX-XX-XX.
function formatPhone(raw) {
  let d = String(raw || "").replace(/\D/g, "");
  if (d.length === 10) d = `7${d}`;
  if (d.length === 11 && d.startsWith("8")) d = `7${d.slice(1)}`;
  if (!/^79\d{9}$/.test(d)) return null;
  return `+7 (${d.slice(1, 4)}) ${d.slice(4, 7)}-${d.slice(7, 9)}-${d.slice(9, 11)}`;
}

function num(value, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < min || n > max) return null;
  return Math.round(n);
}

function text(value, limit = 80) {
  // Markdown MAX: убираем символы разметки и переводы строк из пользовательских полей.
  return String(value ?? "").replace(/[\r\n\t]+/g, " ").replace(/[*`[\]()~]/g, "").trim().slice(0, limit);
}

function money(n) {
  return `${new Intl.NumberFormat("ru-RU").format(n)} ₽`.replace(/ /g, " ");
}

function pagePath(raw, origins) {
  try {
    const url = new URL(String(raw || ""));
    if (origins.includes(url.origin)) return text(`${url.pathname}${url.hash}`, 200) || "/";
  } catch {
    // поле только для справки
  }
  return "/";
}

function validateLead(payload, origins) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return { ok: false, message: "Некорректные данные заявки." };
  if (typeof payload.website === "string" && payload.website.trim()) return { ok: true, honeypot: true };

  const phone = formatPhone(payload.phone);
  if (!phone) return { ok: false, message: "Нужен мобильный номер, например +7 (918) 123-45-67." };

  const source = SOURCES[payload.source] ? payload.source : "calc";
  const d = payload.details && typeof payload.details === "object" ? payload.details : {};
  const details = {
    texture: TEXTURES[d.texture] || null,
    area: num(d.area, 1, 1000),
    lights: num(d.lights, 0, 200),
    when: d.when ? text(d.when, 60) : null,
    gift: d.gift ? text(d.gift, 60) : null,
    estimate: num(d.estimate, 0, 10_000_000),
  };

  const utm = {};
  const rawUtm = payload.utm && typeof payload.utm === "object" ? payload.utm : {};
  for (const key of UTM_KEYS) if (rawUtm[key]) utm[key] = text(rawUtm[key], 120);

  return {
    ok: true,
    lead: {
      id: randomUUID(),
      phone,
      source,
      details,
      utm,
      page: pagePath(payload.page, origins),
    },
  };
}

function formatMessage(lead) {
  const d = lead.details;
  const lines = [
    "**Новая заявка с сайта «Настоящие мастера»**",
    `Заявка: #${lead.id.slice(0, 8)}`,
    `Телефон: ${lead.phone}`,
    `Откуда: ${SOURCES[lead.source]}`,
  ];
  if (d.texture) lines.push(`Фактура: ${d.texture}`);
  if (d.area !== null) lines.push(`Площадь: ${d.area} м²`);
  if (d.lights !== null) lines.push(`Светильников: ${d.lights}`);
  if (d.when) lines.push(`Когда: ${d.when}`);
  if (d.gift) lines.push(`Подарок: ${d.gift}`);
  if (d.estimate) lines.push(`Расчёт на сайте: ${money(d.estimate)}`);

  const utm = lead.utm;
  if (Object.keys(utm).length) {
    const ad = [utm.utm_source, utm.utm_medium, utm.utm_campaign].filter(Boolean).join(" / ");
    lines.push(`Реклама: ${ad || "есть метки"}${utm.utm_term ? `, запрос: ${utm.utm_term}` : ""}${utm.yclid ? " (Директ)" : ""}`);
  }
  lines.push(`Страница: ${lead.page}`);
  return lines.join("\n").slice(0, 4000);
}

function contactAttachment(lead) {
  const phone = `+${lead.phone.replace(/\D/g, "")}`;
  const name = `Клиент НМ #${lead.id.slice(0, 8)}`;
  return [{
    type: "contact",
    payload: {
      name,
      vcf_phone: `TEL;TYPE=CELL:${phone}`,
      vcf_info: ["BEGIN:VCARD", "VERSION:3.0", `FN:${name}`, `TEL;TYPE=CELL:${phone}`, "END:VCARD", ""].join("\r\n"),
    },
  }];
}

async function sendToMax(lead, maxRequest = requestMax) {
  const token = String(process.env.MAX_BOT_TOKEN || "").trim();
  const chatId = String(process.env.MAX_CHAT_ID || "").trim();
  const userId = String(process.env.MAX_USER_ID || "").trim();
  const base = String(process.env.MAX_API_BASE || "https://platform-api2.max.ru").replace(/\/$/, "");
  if (!token || (!chatId && !userId)) throw new Error("MAX delivery is not configured");

  const url = new URL(`${base}/messages`);
  if (chatId) url.searchParams.set("chat_id", chatId);
  else url.searchParams.set("user_id", userId);

  const res = await maxRequest(url, {
    method: "POST",
    headers: { Authorization: token, "Content-Type": "application/json" },
    body: JSON.stringify({
      text: formatMessage(lead),
      attachments: contactAttachment(lead),
      format: "markdown",
      notify: true,
      disable_link_preview: true,
    }),
  });
  if (!res.ok) throw new Error(`MAX responded with ${res.status}`);
}

function reply(statusCode, body, origin) {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  };
  if (origin) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Methods"] = "POST, OPTIONS";
    headers["Access-Control-Allow-Headers"] = "Content-Type";
    headers["Access-Control-Max-Age"] = "600";
    headers.Vary = "Origin";
  }
  return { statusCode, headers, body: JSON.stringify(body) };
}

function createHandler({ maxRequest = requestMax } = {}) {
  return async function handler(event) {
    const ev = event && typeof event === "object" ? event : {};
    const method = String(ev.httpMethod || "POST").toUpperCase();
    const origins = allowedOrigins();
    const origin = header(ev.headers, "origin");

    if (method === "GET") return reply(200, { status: "ok" });
    if (!origins.includes(origin)) return reply(403, { status: "forbidden" });
    if (method === "OPTIONS") return reply(204, {}, origin);
    if (method !== "POST") return reply(405, { status: "method_not_allowed" }, origin);

    let payload;
    try {
      payload = parseBody(ev);
    } catch {
      return reply(400, { status: "invalid_json", error: "Некорректный запрос." }, origin);
    }

    const result = validateLead(payload, origins);
    if (!result.ok) return reply(400, { status: "invalid_lead", error: result.message }, origin);
    if (result.honeypot) return reply(202, { status: "accepted" }, origin);

    try {
      await sendToMax(result.lead, maxRequest);
    } catch (err) {
      // Телефон в логи не пишем.
      console.error(`[lead] ${result.lead.id} not delivered: ${err.message}`);
      return reply(502, { status: "delivery_failed", error: "сервис временно недоступен" }, origin);
    }
    console.info(`[lead] ${result.lead.id} delivered`);
    return reply(201, { status: "accepted", leadId: result.lead.id }, origin);
  };
}

module.exports = { handler: createHandler(), createHandler, validateLead, formatMessage, formatPhone };
