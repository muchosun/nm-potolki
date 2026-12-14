"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { createHandler, formatPhone } = require("../index");

const ORIGIN = "https://muchosun.github.io";

function event(body, { origin = ORIGIN, method = "POST" } = {}) {
  return { httpMethod: method, headers: { Origin: origin, "Content-Type": "application/json" }, body: JSON.stringify(body) };
}

const lead = {
  phone: "+79181234567",
  source: "quiz",
  page: `${ORIGIN}/nm-potolki/#quiz`,
  utm: { utm_source: "yandex", utm_campaign: "potolki_krd", utm_term: "натяжной потолок", yclid: "123" },
  details: { area: 18, lights: 6, when: "В ближайшие дни", gift: "Светильники в подарок", estimate: 19500 },
};

function setEnv() {
  process.env.LEAD_ORIGINS = ORIGIN;
  process.env.MAX_BOT_TOKEN = "test-token";
  process.env.MAX_CHAT_ID = "-100";
  delete process.env.MAX_USER_ID;
}

test("phone: only Russian mobiles", () => {
  assert.equal(formatPhone("89181234567"), "+7 (918) 123-45-67");
  assert.equal(formatPhone("+7 (918) 123-45-67"), "+7 (918) 123-45-67");
  assert.equal(formatPhone("+74951234567"), null);
  assert.equal(formatPhone("123"), null);
});

test("delivers a quiz lead to MAX", async () => {
  setEnv();
  const calls = [];
  const handler = createHandler({ maxRequest: async (url, opts) => { calls.push({ url, opts }); return { ok: true, status: 200 }; } });
  const res = await handler(event(lead));
  assert.equal(res.statusCode, 201);
  assert.equal(res.headers["Access-Control-Allow-Origin"], ORIGIN);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url.searchParams.get("chat_id"), "-100");
  const body = JSON.parse(calls[0].opts.body);
  assert.match(body.text, /Телефон: \+7 \(918\) 123-45-67/);
  assert.match(body.text, /Квиз/);
  assert.match(body.text, /Расчёт на сайте: 19 500 ₽/);
  assert.match(body.text, /Реклама: yandex \/ potolki_krd, запрос: натяжной потолок \(Директ\)/);
  assert.match(body.text, /Страница: \/nm-potolki\/#quiz/);
  assert.equal(body.attachments[0].type, "contact");
});

test("sends to a user when no chat is set", async () => {
  setEnv();
  delete process.env.MAX_CHAT_ID;
  process.env.MAX_USER_ID = "42";
  let target;
  const handler = createHandler({ maxRequest: async (url) => { target = url; return { ok: true, status: 200 }; } });
  assert.equal((await handler(event(lead))).statusCode, 201);
  assert.equal(target.searchParams.get("user_id"), "42");
});

test("rejects a foreign origin", async () => {
  setEnv();
  const handler = createHandler({ maxRequest: async () => assert.fail("must not send") });
  assert.equal((await handler(event(lead, { origin: "https://evil.example" }))).statusCode, 403);
});

test("answers CORS preflight", async () => {
  setEnv();
  const res = await createHandler()({ httpMethod: "OPTIONS", headers: { origin: ORIGIN } });
  assert.equal(res.statusCode, 204);
  assert.equal(res.headers["Access-Control-Allow-Methods"], "POST, OPTIONS");
});

test("rejects a bad phone with a readable message", async () => {
  setEnv();
  const res = await createHandler({ maxRequest: async () => assert.fail("must not send") })(event({ ...lead, phone: "123" }));
  assert.equal(res.statusCode, 400);
  assert.match(JSON.parse(res.body).error, /мобильный/);
});

test("honeypot is accepted silently", async () => {
  setEnv();
  const res = await createHandler({ maxRequest: async () => assert.fail("must not send") })(event({ ...lead, website: "spam" }));
  assert.equal(res.statusCode, 202);
});

test("strips markdown from user fields", async () => {
  setEnv();
  let text;
  const handler = createHandler({ maxRequest: async (_u, o) => { text = JSON.parse(o.body).text; return { ok: true, status: 200 }; } });
  await handler(event({ ...lead, details: { ...lead.details, when: "[ссылка](http://x)\nновая строка" } }));
  assert.match(text, /Когда: ссылкаhttp:\/\/x новая строка/);
});

test("returns 502 when MAX fails and 502 when not configured", async () => {
  setEnv();
  assert.equal((await createHandler({ maxRequest: async () => ({ ok: false, status: 401 }) })(event(lead))).statusCode, 502);
  delete process.env.MAX_BOT_TOKEN;
  assert.equal((await createHandler({ maxRequest: async () => assert.fail() })(event(lead))).statusCode, 502);
});

test("health check", async () => {
  const res = await createHandler()({ httpMethod: "GET", headers: {} });
  assert.equal(res.statusCode, 200);
});
