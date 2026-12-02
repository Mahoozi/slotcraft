// tests/security.test.js
// Fixes from the security review: headers, cookie flags, bad requests, login timing, passwords.

const test = require("node:test");
const assert = require("node:assert");
const { startServer, registerOwner } = require("./helpers");

let server;

test.before(async function () {
  server = await startServer();
  await registerOwner(server, "sec@test.com", "Secure Plumbing");
});

test.after(async function () {
  await server.stop();
});

test("every response has the basic security headers and hides the framework", async function () {
  const result = await server.request("GET", "/");
  assert.strictEqual(result.headers.get("x-content-type-options"), "nosniff");
  assert.strictEqual(result.headers.get("x-frame-options"), "DENY");
  assert.strictEqual(result.headers.get("referrer-policy"), "same-origin");
  assert.strictEqual(result.headers.get("x-powered-by"), null);
});

test("the session cookie is HttpOnly and SameSite=Lax (not Secure over plain HTTP)", async function () {
  const result = await server.request("POST", "/api/auth/login", {
    email: "sec@test.com",
    password: "test12345",
  });
  const cookie = result.headers.getSetCookie()[0];
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Lax/);
  assert.doesNotMatch(cookie, /Secure/); // "auto": only added when the connection is HTTPS
});

test("a broken %-code in the address gives 400, not 500", async function () {
  const result = await server.request("GET", "/api/public/%E0%A4%A");
  assert.strictEqual(result.status, 400);
  assert.deepStrictEqual(result.data.errors, ["The request could not be read."]);
});

test("an unsupported charset gives 400, not 500", async function () {
  const response = await fetch(server.baseUrl + "/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=latin1" },
    body: JSON.stringify({ email: "sec@test.com", password: "test12345" }),
  });
  assert.strictEqual(response.status, 400);
});

test("an unknown email still runs the slow password check (no timing leak)", async function () {
  // bcrypt at cost 10 takes tens of milliseconds; skipping it would answer in ~1 ms.
  const start = Date.now();
  const result = await server.request("POST", "/api/auth/login", {
    email: "nobody-here@test.com",
    password: "test12345",
  });
  assert.strictEqual(result.status, 401);
  assert.ok(Date.now() - start >= 20, "the unknown-email login answered too fast");
});

test("an account with no password hash gives 401 on login, not 500", async function () {
  const users = server.readData("users");
  users.push({ id: "no-hash-id", name: "Broken", email: "nohash@test.com", businessName: "Broken Co", slug: "broken-co" });
  server.writeRaw("users", JSON.stringify(users));
  const result = await server.request("POST", "/api/auth/login", {
    email: "nohash@test.com",
    password: "no-account-has-this-password", // the dummy hash's password must not log anyone in
  });
  assert.strictEqual(result.status, 401);
});

test("a password over 72 bytes (bcrypt's limit) is rejected even if under 72 characters", async function () {
  const result = await server.request("POST", "/api/auth/register", {
    name: "Accent Owner",
    businessName: "Accent Heating",
    email: "accent@test.com",
    password: "é".repeat(40), // 40 characters, 80 bytes
  });
  assert.strictEqual(result.status, 400);
  assert.deepStrictEqual(result.data.errors, ["Password is too long. Use fewer accented letters or symbols."]);
});

// "YYYY-MM-DD", days from today, in this machine's time zone (same as the test server's).
function dateFromToday(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function customerRequest(preferredDate) {
  return {
    customerName: "Sam Example",
    email: "sam@example.com",
    phone: "514-555-0101",
    trade: "Plumbing",
    problem: "Kitchen sink drains very slowly.",
    preferredDate: preferredDate,
    preferredSlot: "08:00-10:00",
  };
}

test("a customer may pick the server's yesterday (time zones) but not earlier", async function () {
  const yesterday = await server.request("POST", "/api/public/secure-plumbing/requests", customerRequest(dateFromToday(-1)));
  assert.strictEqual(yesterday.status, 201);
  const twoDaysAgo = await server.request("POST", "/api/public/secure-plumbing/requests", customerRequest(dateFromToday(-2)));
  assert.strictEqual(twoDaysAgo.status, 400);
  assert.deepStrictEqual(twoDaysAgo.data.errors, ["The preferred date cannot be in the past."]);
});
