// tests/edge-cases.test.js
// Unusual input and broken state: corrupt files, wrong types, protected fields, deleted users, production start.

const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");
const { startServer, registerOwner } = require("./helpers");

const SERVER_ERROR = ["Something went wrong on the server. Please try again."];

let server;
let owner; // { cookie, slug }

function validRequest() {
  return {
    customerName: "Sam Example",
    email: "sam@example.com",
    phone: "514-555-0101",
    trade: "Plumbing",
    problem: "Kitchen sink drains very slowly.",
    preferredDate: "",
    status: "New",
    notes: "",
  };
}

test.before(async function () {
  server = await startServer();
  owner = await registerOwner(server, "edge@test.com", "Edge Plumbing");
});

test.after(async function () {
  await server.stop();
});

// ---- Corrupt data ----

test("requests.json that is not JSON gives 500, keeps the file, and the server keeps answering", async function () {
  server.writeRaw("requests", "{ this is not json");

  const list = await server.request("GET", "/api/requests", undefined, owner.cookie);
  assert.strictEqual(list.status, 500);
  assert.deepStrictEqual(list.data.errors, SERVER_ERROR);

  const send = await server.request("POST", "/api/public/" + owner.slug + "/requests", validRequest());
  assert.strictEqual(send.status, 500);
  // The broken file must not be replaced by a new list (that would erase the real data).
  const file = path.join(server.dataDir, "requests.json");
  assert.strictEqual(fs.readFileSync(file, "utf8"), "{ this is not json");

  const page = await server.request("GET", "/api/public/" + owner.slug);
  assert.strictEqual(page.status, 200);
});

test("requests.json that holds an object instead of an array gives 500", async function () {
  server.writeRaw("requests", JSON.stringify({ requests: [] }));
  const list = await server.request("GET", "/api/requests", undefined, owner.cookie);
  assert.strictEqual(list.status, 500);
  assert.deepStrictEqual(list.data.errors, SERVER_ERROR);

  server.writeRaw("requests", "[]"); // repair, and the same server works again
  const again = await server.request("GET", "/api/requests", undefined, owner.cookie);
  assert.strictEqual(again.status, 200);
  assert.deepStrictEqual(again.data.requests, []);
});

// ---- Wrong field types ----

test("numbers, lists and objects instead of text give 400 on every form", async function () {
  const cases = [
    ["POST", "/api/public/" + owner.slug + "/requests", { customerName: 123 }],
    ["POST", "/api/public/" + owner.slug + "/requests", { email: [] }],
    ["POST", "/api/public/" + owner.slug + "/requests", { phone: 5145550101 }],
    ["POST", "/api/public/" + owner.slug + "/requests", { trade: ["Plumbing"] }],
    ["POST", "/api/public/" + owner.slug + "/requests", { problem: { text: "Leaking pipe in the kitchen" } }],
    ["POST", "/api/public/" + owner.slug + "/requests", { preferredDate: 20271231 }],
    ["POST", "/api/requests", { status: {} }],
    ["POST", "/api/requests", { notes: 123 }],
    ["POST", "/api/requests", { notes: ["a", "b"] }],
  ];
  for (const [method, url, change] of cases) {
    const body = Object.assign(validRequest(), change);
    const result = await server.request(method, url, body, owner.cookie);
    assert.strictEqual(result.status, 400, JSON.stringify(change));
    assert.ok(Array.isArray(result.data.errors), JSON.stringify(change));
  }
  // Nothing was saved.
  assert.deepStrictEqual(server.readData("requests"), []);
});

test("wrong types on register and login give 400", async function () {
  const register = await server.request("POST", "/api/auth/register", {
    name: ["Ann"],
    businessName: 42,
    email: { address: "ann@test.com" },
    password: 12345678,
  });
  assert.strictEqual(register.status, 400);
  assert.strictEqual(register.data.errors.length, 4);

  const login = await server.request("POST", "/api/auth/login", { email: [], password: true });
  assert.strictEqual(login.status, 400);
});

test("a body that is a list, a number or text gives 400, and the server keeps answering", async function () {
  for (const body of ["[]", "42", '"hello"', "null"]) {
    const result = await server.request("POST", "/api/auth/login", body);
    assert.strictEqual(result.status, 400, body);
  }
  const page = await server.request("GET", "/api/public/" + owner.slug);
  assert.strictEqual(page.status, 200);
});

// ---- PUT cannot change protected fields ----

test("PUT ignores id, ownerId, reference and createdAt sent in the body", async function () {
  const created = await server.request("POST", "/api/requests", validRequest(), owner.cookie);
  assert.strictEqual(created.status, 201);
  const original = created.data.request;

  const changes = validRequest();
  changes.status = "Contacted";
  changes.id = "hacked-id";
  changes.ownerId = "someone-else";
  changes.reference = "HACKED00";
  changes.createdAt = "2000-01-01T00:00:00.000Z";
  const updated = await server.request("PUT", "/api/requests/" + original.id, changes, owner.cookie);
  assert.strictEqual(updated.status, 200);

  const saved = server.readData("requests").find(function (r) {
    return r.id === original.id;
  });
  for (const request of [updated.data.request, saved]) {
    assert.strictEqual(request.id, original.id);
    assert.strictEqual(request.ownerId, original.ownerId);
    assert.strictEqual(request.reference, original.reference);
    assert.strictEqual(request.createdAt, original.createdAt);
    assert.strictEqual(request.status, "Contacted"); // the allowed change did happen
  }
  assert.strictEqual(server.readData("requests").length, 1); // no second copy under the fake id
});

// ---- A session for a user who was removed ----

test("a session whose user was removed from users.json gives 401, not 500", async function () {
  const gone = await registerOwner(server, "gone@test.com", "Gone Heating");
  const users = server.readData("users").filter(function (u) {
    return u.email !== "gone@test.com";
  });
  server.writeRaw("users", JSON.stringify(users));

  const me = await server.request("GET", "/api/auth/me", undefined, gone.cookie);
  assert.strictEqual(me.status, 401);
  const list = await server.request("GET", "/api/requests", undefined, gone.cookie);
  assert.strictEqual(list.status, 401);
  const add = await server.request("POST", "/api/requests", validRequest(), gone.cookie);
  assert.strictEqual(add.status, 401);
  const page = await server.request("GET", "/dashboard", undefined, gone.cookie);
  assert.strictEqual(page.status, 302);
  assert.strictEqual(page.headers.get("location"), "/login.html");
});

// ---- Production start without a secret ----

test("start:prod without SESSION_SECRET exits with an error message", async function () {
  const root = path.join(__dirname, "..");
  // Run exactly what "npm run start:prod" runs, e.g. "node server.js --production".
  const script = require(path.join(root, "package.json")).scripts["start:prod"];
  const args = script.split(" ").slice(1);
  // An empty value counts as set, so dotenv won't fill it in from a local .env file.
  const env = { ...process.env, SESSION_SECRET: "", PORT: "0", NODE_ENV: "" };

  const child = spawn(process.execPath, args, { cwd: root, env: env });
  let output = "";
  child.stdout.on("data", (chunk) => (output += chunk));
  child.stderr.on("data", (chunk) => (output += chunk));
  const code = await new Promise(function (resolve) {
    const timer = setTimeout(function () {
      child.kill();
      resolve("still running");
    }, 5000);
    child.on("exit", function (exitCode) {
      clearTimeout(timer);
      resolve(exitCode);
    });
  });
  assert.notStrictEqual(code, 0);
  assert.notStrictEqual(code, "still running");
  assert.match(output, /SESSION_SECRET is missing/);
});
