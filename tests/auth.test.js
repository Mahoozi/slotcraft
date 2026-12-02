// tests/auth.test.js
// Accounts (/api/auth): register, login, logout, me, and how passwords are stored.

const test = require("node:test");
const assert = require("node:assert");
const { startServer, registerOwner } = require("./helpers");

let server;

test.before(async function () {
  server = await startServer();
});

test.after(async function () {
  await server.stop();
});

test("register gives 201, the public info and a session cookie", async function () {
  const result = await server.request("POST", "/api/auth/register", {
    name: "Maya Owner",
    businessName: "Maya Plumbing",
    email: "maya@test.com",
    password: "test12345",
  });
  assert.strictEqual(result.status, 201);
  assert.strictEqual(result.data.businessName, "Maya Plumbing");
  assert.strictEqual(result.data.slug, "maya-plumbing");
  assert.strictEqual(result.data.passwordHash, undefined); // never sent to the browser
  assert.ok(result.cookie);
});

test("the password is stored only as a bcrypt hash", async function () {
  const user = server.readData("users").find(function (u) {
    return u.email === "maya@test.com";
  });
  assert.notStrictEqual(user.passwordHash, "test12345");
  assert.match(user.passwordHash, /^\$2[aby]\$10\$/); // bcrypt, cost 10
  assert.strictEqual(user.password, undefined);
});

test("an empty registration gives 400 with one error per field", async function () {
  const result = await server.request("POST", "/api/auth/register", {});
  assert.strictEqual(result.status, 400);
  assert.strictEqual(result.data.errors.length, 4);
});

test("the same email twice gives 409, even in capitals", async function () {
  const result = await server.request("POST", "/api/auth/register", {
    name: "Someone Else",
    businessName: "Other Co",
    email: "MAYA@test.com",
    password: "test12345",
  });
  assert.strictEqual(result.status, 409);
  assert.deepStrictEqual(result.data.errors, ["An account with this email already exists."]);
});

test("two businesses with the same name get different public pages", async function () {
  const second = await registerOwner(server, "maya2@test.com", "Maya Plumbing");
  assert.strictEqual(second.slug, "maya-plumbing-2");
});

test("a wrong password and an unknown email get the same 401 message", async function () {
  const wrongPassword = await server.request("POST", "/api/auth/login", {
    email: "maya@test.com",
    password: "not-the-password",
  });
  const unknownEmail = await server.request("POST", "/api/auth/login", {
    email: "nobody@test.com",
    password: "test12345",
  });
  assert.strictEqual(wrongPassword.status, 401);
  assert.strictEqual(unknownEmail.status, 401);
  // Same answer, so the login form can't be used to find out who has an account.
  assert.deepStrictEqual(wrongPassword.data, unknownEmail.data);
});

test("an empty login gives 400", async function () {
  const result = await server.request("POST", "/api/auth/login", {});
  assert.strictEqual(result.status, 400);
  assert.deepStrictEqual(result.data.errors, ["Enter your email.", "Enter your password."]);
});

test("me gives 401 when logged out", async function () {
  const result = await server.request("GET", "/api/auth/me");
  assert.strictEqual(result.status, 401);
});

test("login gives a new session id, and me then knows who you are", async function () {
  // A session cookie that already exists before this login (e.g. one an attacker planted).
  const before = await server.request("POST", "/api/auth/login", {
    email: "maya@test.com",
    password: "test12345",
  });
  assert.ok(before.cookie);
  const login = await server.request(
    "POST",
    "/api/auth/login",
    { email: "maya@test.com", password: "test12345" },
    before.cookie
  );
  assert.strictEqual(login.status, 200);
  assert.notStrictEqual(login.cookie, before.cookie);

  const me = await server.request("GET", "/api/auth/me", undefined, login.cookie);
  assert.strictEqual(me.status, 200);
  assert.strictEqual(me.data.email, "maya@test.com");
});

test("after logout, the old cookie no longer works", async function () {
  const login = await server.request("POST", "/api/auth/login", {
    email: "maya@test.com",
    password: "test12345",
  });
  const logout = await server.request("POST", "/api/auth/logout", undefined, login.cookie);
  assert.strictEqual(logout.status, 200);

  const me = await server.request("GET", "/api/auth/me", undefined, login.cookie);
  assert.strictEqual(me.status, 401);
});

test("the dashboard page redirects to login when logged out, and loads when logged in", async function () {
  const loggedOut = await server.request("GET", "/dashboard");
  assert.strictEqual(loggedOut.status, 302);
  assert.strictEqual(loggedOut.headers.get("location"), "/login.html");

  const login = await server.request("POST", "/api/auth/login", {
    email: "maya@test.com",
    password: "test12345",
  });
  const loggedIn = await server.request("GET", "/dashboard", undefined, login.cookie);
  assert.strictEqual(loggedIn.status, 200);
  assert.match(loggedIn.headers.get("content-type"), /text\/html/);
});
