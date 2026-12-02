// tests/public.test.js
// The customer side (/api/public) and the server's error handling.

const test = require("node:test");
const assert = require("node:assert");
const { startServer, registerOwner } = require("./helpers");

let server;
let slug;

// A good request; each test changes only what it needs.
function goodRequest() {
  return {
    customerName: "Ana Lopez",
    email: "ana@example.com",
    phone: "514-848-2424",
    trade: "Plumbing",
    problem: "Kitchen sink drains very slowly.",
    preferredDate: "",
    preferredSlot: "",
  };
}

test.before(async function () {
  server = await startServer();
  const owner = await registerOwner(server, "owner@test.com", "Test Plumbing");
  slug = owner.slug;
});

test.after(async function () {
  await server.stop();
});

test("GET business name for a real slug", async function () {
  const result = await server.request("GET", "/api/public/" + slug);
  assert.strictEqual(result.status, 200);
  assert.deepStrictEqual(result.data, { businessName: "Test Plumbing" });
});

test("the public page /r/<slug> is served", async function () {
  const result = await server.request("GET", "/r/" + slug);
  assert.strictEqual(result.status, 200);
  assert.match(result.data, /id="form-section"/);
});

test("unknown slug gives 404", async function () {
  const result = await server.request("GET", "/api/public/no-such-business");
  assert.strictEqual(result.status, 404);
  assert.ok(Array.isArray(result.data.errors));
});

test("empty request gives 400 with one error per field", async function () {
  const result = await server.request("POST", "/api/public/" + slug + "/requests", {});
  assert.strictEqual(result.status, 400);
  assert.strictEqual(result.data.errors.length, 5);
});

test("valid request gives 201 and an 8-character reference", async function () {
  const result = await server.request("POST", "/api/public/" + slug + "/requests", goodRequest());
  assert.strictEqual(result.status, 201);
  assert.match(result.data.reference, /^[0-9A-F]{8}$/);
});

test("customer cannot set status or owner", async function () {
  const sneaky = goodRequest();
  sneaky.customerName = "Sneaky Customer";
  sneaky.status = "Completed";
  sneaky.ownerId = "someone-else";
  const result = await server.request("POST", "/api/public/" + slug + "/requests", sneaky);
  assert.strictEqual(result.status, 201);

  const owner = server.readData("users")[0];
  const saved = server.readData("requests").find(function (r) {
    return r.customerName === "Sneaky Customer";
  });
  assert.strictEqual(saved.status, "New");
  assert.strictEqual(saved.ownerId, owner.id);
});

test("a date that does not exist is rejected", async function () {
  const request = goodRequest();
  request.preferredDate = "2027-02-30";
  request.preferredSlot = "10:00-12:00";
  const result = await server.request("POST", "/api/public/" + slug + "/requests", request);
  assert.strictEqual(result.status, 400);
  assert.deepStrictEqual(result.data.errors, ["Enter a real date."]);
});

test("a past date is rejected for customers", async function () {
  const request = goodRequest();
  request.preferredDate = "2020-01-15";
  request.preferredSlot = "10:00-12:00";
  const result = await server.request("POST", "/api/public/" + slug + "/requests", request);
  assert.strictEqual(result.status, 400);
  assert.deepStrictEqual(result.data.errors, ["The preferred date cannot be in the past."]);
});

test("bad JSON gives 400, not a crash", async function () {
  const result = await server.request("POST", "/api/public/" + slug + "/requests", "{bad json");
  assert.strictEqual(result.status, 400);
  assert.deepStrictEqual(result.data.errors, ["The data sent was not valid JSON."]);
});

test("a body over 20 kb gives 413", async function () {
  const request = goodRequest();
  request.problem = "x".repeat(30000);
  const result = await server.request("POST", "/api/public/" + slug + "/requests", request);
  assert.strictEqual(result.status, 413);
});

test("unknown API path gives JSON 404, unknown page gives the 404 page", async function () {
  const api = await server.request("GET", "/api/nothing-here");
  assert.strictEqual(api.status, 404);
  assert.deepStrictEqual(api.data, { errors: ["Not found."] });

  const page = await server.request("GET", "/nothing-here");
  assert.strictEqual(page.status, 404);
  assert.match(page.data, /Page not found/);
});
