// tests/requests.test.js
// The owner's dashboard API (/api/requests): CRUD, login required, and owners kept apart.

const test = require("node:test");
const assert = require("node:assert");
const { startServer, registerOwner } = require("./helpers");

let server;
let ownerA; // { cookie, slug }
let ownerB;

// A valid request from the owner's side (status and notes included).
function ownerRequest() {
  return {
    customerName: "Sam Example",
    email: "sam@example.com",
    phone: "514-555-0101",
    trade: "HVAC",
    problem: "Furnace makes a loud noise.",
    preferredDate: "",
    preferredSlot: "",
    status: "New",
    notes: "",
  };
}

test.before(async function () {
  server = await startServer();
  ownerA = await registerOwner(server, "a@test.com", "Alpha Plumbing");
  ownerB = await registerOwner(server, "b@test.com", "Beta Heating");
});

test.after(async function () {
  await server.stop();
});

test("every route needs a login (401)", async function () {
  assert.strictEqual((await server.request("GET", "/api/requests")).status, 401);
  assert.strictEqual((await server.request("POST", "/api/requests", ownerRequest())).status, 401);
  assert.strictEqual((await server.request("PUT", "/api/requests/x", ownerRequest())).status, 401);
  assert.strictEqual((await server.request("DELETE", "/api/requests/x")).status, 401);
});

test("create, read, update, delete my own request", async function () {
  const created = await server.request("POST", "/api/requests", ownerRequest(), ownerA.cookie);
  assert.strictEqual(created.status, 201);
  const id = created.data.request.id;

  const list = await server.request("GET", "/api/requests", undefined, ownerA.cookie);
  assert.ok(list.data.requests.some((r) => r.id === id));

  const changes = ownerRequest();
  changes.status = "Scheduled";
  changes.notes = "Booked for Monday.";
  const updated = await server.request("PUT", "/api/requests/" + id, changes, ownerA.cookie);
  assert.strictEqual(updated.status, 200);
  assert.strictEqual(updated.data.request.status, "Scheduled");
  assert.strictEqual(updated.data.request.reference, created.data.request.reference);
  assert.strictEqual(updated.data.request.createdAt, created.data.request.createdAt);

  const deleted = await server.request("DELETE", "/api/requests/" + id, undefined, ownerA.cookie);
  assert.strictEqual(deleted.status, 200);
  const after = await server.request("GET", "/api/requests", undefined, ownerA.cookie);
  assert.ok(!after.data.requests.some((r) => r.id === id));
});

test("the owner comes from the session, not from the body", async function () {
  const body = ownerRequest();
  body.ownerId = "someone-else";
  const created = await server.request("POST", "/api/requests", body, ownerA.cookie);
  const ownerAId = server.readData("users").find((u) => u.email === "a@test.com").id;
  assert.strictEqual(created.data.request.ownerId, ownerAId);
});

test("owner B cannot see, edit or delete owner A's request (404)", async function () {
  const created = await server.request("POST", "/api/requests", ownerRequest(), ownerA.cookie);
  const id = created.data.request.id;

  const listB = await server.request("GET", "/api/requests", undefined, ownerB.cookie);
  assert.ok(!listB.data.requests.some((r) => r.id === id));

  const hijack = ownerRequest();
  hijack.status = "Completed";
  const editB = await server.request("PUT", "/api/requests/" + id, hijack, ownerB.cookie);
  assert.strictEqual(editB.status, 404);
  const deleteB = await server.request("DELETE", "/api/requests/" + id, undefined, ownerB.cookie);
  assert.strictEqual(deleteB.status, 404);

  // A's request is unchanged.
  const saved = server.readData("requests").find((r) => r.id === id);
  assert.strictEqual(saved.status, "New");
});

test("an unknown id gives 404", async function () {
  const result = await server.request("PUT", "/api/requests/no-such-id", ownerRequest(), ownerA.cookie);
  assert.strictEqual(result.status, 404);
  assert.deepStrictEqual(result.data.errors, ["Request not found."]);
});

test("a status that is not in the list is rejected", async function () {
  const body = ownerRequest();
  body.status = "Done";
  const result = await server.request("POST", "/api/requests", body, ownerA.cookie);
  assert.strictEqual(result.status, 400);
  assert.deepStrictEqual(result.data.errors, ["Choose a status from the list."]);
});

test("the owner may log a past date (customers may not)", async function () {
  const body = ownerRequest();
  body.preferredDate = "2020-01-15";
  body.preferredSlot = "08:00-10:00";
  const result = await server.request("POST", "/api/requests", body, ownerA.cookie);
  assert.strictEqual(result.status, 201);
});
