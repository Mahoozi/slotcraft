// tests/registration.test.js
// Registration limits (password and name lengths) and public page addresses (slugs).

const test = require("node:test");
const assert = require("node:assert");
const { startServer } = require("./helpers");

let server;

test.before(async function () {
  server = await startServer();
});

test.after(async function () {
  await server.stop();
});

function registration(changes) {
  return Object.assign(
    { name: "Test Owner", businessName: "Limits Plumbing", email: "limits@test.com", password: "test12345" },
    changes
  );
}

test("a 7-character password is rejected, 8 characters is accepted", async function () {
  const short = await server.request("POST", "/api/auth/register", registration({ email: "seven@test.com", password: "1234567" }));
  assert.strictEqual(short.status, 400);
  assert.deepStrictEqual(short.data.errors, ["Password must be at least 8 characters."]);

  const ok = await server.request("POST", "/api/auth/register", registration({ email: "eight@test.com", password: "12345678" }));
  assert.strictEqual(ok.status, 201);
});

test("a 61-character name is rejected, 60 characters is accepted", async function () {
  const long = await server.request("POST", "/api/auth/register", registration({ email: "long@test.com", name: "a".repeat(61) }));
  assert.strictEqual(long.status, 400);
  assert.deepStrictEqual(long.data.errors, ["Your name must be at most 60 characters."]);

  const ok = await server.request("POST", "/api/auth/register", registration({ email: "sixty@test.com", name: "a".repeat(60) }));
  assert.strictEqual(ok.status, 201);
});

test("a business name made only of symbols gets the slug 'business', then 'business-2'", async function () {
  const first = await server.request("POST", "/api/auth/register", registration({ email: "sym1@test.com", businessName: "!!! ***" }));
  assert.strictEqual(first.status, 201);
  assert.strictEqual(first.data.slug, "business");

  const second = await server.request("POST", "/api/auth/register", registration({ email: "sym2@test.com", businessName: "@@" }));
  assert.strictEqual(second.data.slug, "business-2");

  // The public page works with that slug.
  const page = await server.request("GET", "/api/public/business");
  assert.deepStrictEqual(page.data, { businessName: "!!! ***" });
});
