// tests/notify-wiring.test.js
// The routes send the right emails (outbox files) after answering, and a mail failure never changes the answer.

const fs = require("fs");
const path = require("path");
const test = require("node:test");
const assert = require("node:assert");
const { startServer, registerOwner } = require("./helpers");

let server;
let owner; // { cookie, slug }

function customerRequest() {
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

function ownerRequest() {
  return Object.assign(customerRequest(), { status: "New", notes: "" });
}

// Outbox files for one request and kind, e.g. "<time>-AB12CD34-ticket.txt".
function emails(dataDir, reference, kind) {
  const folder = path.join(dataDir, "outbox");
  if (!fs.existsSync(folder)) {
    return [];
  }
  return fs.readdirSync(folder).filter(function (name) {
    return name.endsWith("-" + reference + "-" + kind + ".txt");
  }).map(function (name) {
    return fs.readFileSync(path.join(folder, name), "utf8");
  });
}

function pause(ms) {
  return new Promise(function (resolve) {
    setTimeout(resolve, ms);
  });
}

// Emails are written after the answer, so wait (up to 2 s) for them to appear.
async function waitForEmails(reference, kind, count) {
  for (let i = 0; i < 40; i++) {
    const found = emails(server.dataDir, reference, kind);
    if (found.length >= count) {
      return found;
    }
    await pause(50);
  }
  return emails(server.dataDir, reference, kind);
}

async function ownerAdds() {
  const result = await server.request("POST", "/api/requests", ownerRequest(), owner.cookie);
  assert.strictEqual(result.status, 201);
  return result.data.request;
}

test.before(async function () {
  server = await startServer();
  owner = await registerOwner(server, "owner@test.com", "Alpha Plumbing");
});

test.after(async function () {
  await server.stop();
});

test("a customer request emails a ticket to the customer and an alert to the owner", async function () {
  const result = await server.request("POST", "/api/public/" + owner.slug + "/requests", customerRequest());
  assert.strictEqual(result.status, 201);
  const reference = result.data.reference;

  const tickets = await waitForEmails(reference, "ticket", 1);
  const alerts = await waitForEmails(reference, "owner-new", 1);
  assert.strictEqual(tickets.length, 1);
  assert.strictEqual(alerts.length, 1);
  assert.match(tickets[0], /^To: ana@example\.com\n/);
  assert.match(alerts[0], /^To: owner@test\.com\n/);
});

test("an owner POST emails only the customer's ticket", async function () {
  const request = await ownerAdds();
  assert.strictEqual((await waitForEmails(request.reference, "ticket", 1)).length, 1);
  await pause(200);
  assert.strictEqual(emails(server.dataDir, request.reference, "owner-new").length, 0);
});

test("a notes-only edit emails nothing, a status change emails an update", async function () {
  const request = await ownerAdds();
  const url = "/api/requests/" + request.id;

  const notes = ownerRequest();
  notes.notes = "Called, no answer.";
  assert.strictEqual((await server.request("PUT", url, notes, owner.cookie)).status, 200);
  await pause(300);
  assert.strictEqual(emails(server.dataDir, request.reference, "update").length, 0);

  const status = ownerRequest();
  status.status = "Scheduled";
  assert.strictEqual((await server.request("PUT", url, status, owner.cookie)).status, 200);
  const updates = await waitForEmails(request.reference, "update", 1);
  assert.strictEqual(updates.length, 1);
  assert.match(updates[0], /Status: Scheduled/);
});

test("a delete emails a cancellation", async function () {
  const request = await ownerAdds();
  const result = await server.request("DELETE", "/api/requests/" + request.id, undefined, owner.cookie);
  assert.strictEqual(result.status, 200);
  assert.deepStrictEqual(result.data, { ok: true });
  const cancelled = await waitForEmails(request.reference, "cancelled", 1);
  assert.strictEqual(cancelled.length, 1);
  assert.match(cancelled[0], /Alpha Plumbing/);
});

test("with a dead SMTP server the answers are unchanged and the server keeps answering", async function () {
  const dead = await startServer({ SMTP_HOST: "127.0.0.1", SMTP_PORT: "1" });
  try {
    const deadOwner = await registerOwner(dead, "dead@test.com", "Dead Mail Plumbing");
    const result = await dead.request("POST", "/api/public/" + deadOwner.slug + "/requests", customerRequest());
    assert.strictEqual(result.status, 201);
    assert.deepStrictEqual(Object.keys(result.data), ["reference"]);

    const added = await dead.request("POST", "/api/requests", ownerRequest(), deadOwner.cookie);
    assert.strictEqual(added.status, 201);
    const removed = await dead.request("DELETE", "/api/requests/" + added.data.request.id, undefined, deadOwner.cookie);
    assert.strictEqual(removed.status, 200);

    await pause(300); // let the sends fail
    const list = await dead.request("GET", "/api/requests", undefined, deadOwner.cookie);
    assert.strictEqual(list.status, 200);
    assert.strictEqual(list.data.requests.length, 1);
  } finally {
    await dead.stop();
  }
});
