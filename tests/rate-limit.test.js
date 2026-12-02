// tests/rate-limit.test.js
// Login, register and the customer form allow a few attempts per IP, then answer 429.

const test = require("node:test");
const assert = require("node:assert");
const { startServer, registerOwner } = require("./helpers");

const TOO_MANY = ["Too many attempts. Try again in a few minutes."];

let server; // limit 3 per minute
let owner;

function customerRequest() {
  return {
    customerName: "Sam Example",
    email: "sam@example.com",
    phone: "514-555-0101",
    trade: "Plumbing",
    problem: "Kitchen sink drains very slowly.",
    preferredDate: "",
  };
}

test.before(async function () {
  server = await startServer({ RATE_LIMIT_MAX: "3", RATE_LIMIT_WINDOW_MS: "60000" });
  owner = await registerOwner(server, "limit@test.com", "Limit Plumbing"); // register attempt 1 of 3
});

test.after(async function () {
  await server.stop();
});

test("the 4th quick login attempt gives 429 with the message", async function () {
  for (let i = 1; i <= 3; i++) {
    const result = await server.request("POST", "/api/auth/login", { email: "limit@test.com", password: "wrong-password" });
    assert.strictEqual(result.status, 401, "attempt " + i);
  }
  const fourth = await server.request("POST", "/api/auth/login", { email: "limit@test.com", password: "test12345" });
  assert.strictEqual(fourth.status, 429);
  assert.deepStrictEqual(fourth.data.errors, TOO_MANY);
  assert.ok(Number(fourth.headers.get("retry-after")) > 0);
});

test("register and the customer form have their own counters", async function () {
  // Login is blocked now, but register has used only 1 of its 3 attempts.
  const register = await server.request("POST", "/api/auth/register", {});
  assert.strictEqual(register.status, 400);

  const url = "/api/public/" + owner.slug + "/requests";
  for (let i = 1; i <= 3; i++) {
    const result = await server.request("POST", url, customerRequest());
    assert.strictEqual(result.status, 201, "request " + i);
  }
  const fourth = await server.request("POST", url, customerRequest());
  assert.strictEqual(fourth.status, 429);
  assert.deepStrictEqual(fourth.data.errors, TOO_MANY);

  // A different slug is the same route, so it doesn't reset the count.
  const otherSlug = await server.request("POST", "/api/public/another-slug/requests", customerRequest());
  assert.strictEqual(otherSlug.status, 429);
});

test("GET routes and the owner's /api/requests are never limited", async function () {
  for (let i = 0; i < 6; i++) {
    assert.strictEqual((await server.request("GET", "/api/public/" + owner.slug)).status, 200);
    assert.strictEqual((await server.request("GET", "/api/requests", undefined, owner.cookie)).status, 200);
    assert.strictEqual((await server.request("GET", "/api/auth/me", undefined, owner.cookie)).status, 200);
  }
  for (let i = 0; i < 4; i++) {
    const body = Object.assign(customerRequest(), { status: "New", notes: "" });
    assert.strictEqual((await server.request("POST", "/api/requests", body, owner.cookie)).status, 201);
  }
});

test("after the window passes, attempts work again", async function () {
  const quick = await startServer({ RATE_LIMIT_MAX: "3", RATE_LIMIT_WINDOW_MS: "1000" });
  try {
    // Empty logins answer 400 at once, so all 4 land in the same 1-second window.
    for (let i = 1; i <= 3; i++) {
      assert.strictEqual((await quick.request("POST", "/api/auth/login", {})).status, 400);
    }
    assert.strictEqual((await quick.request("POST", "/api/auth/login", {})).status, 429);

    await new Promise((resolve) => setTimeout(resolve, 1100));
    assert.strictEqual((await quick.request("POST", "/api/auth/login", {})).status, 400);
  } finally {
    await quick.stop();
  }
});
