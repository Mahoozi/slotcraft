// tests/booking.test.js
// Time slots: no double booking per owner, the both-or-neither rule, and the free-slots API.

const test = require("node:test");
const assert = require("node:assert");
const { startServer, registerOwner } = require("./helpers");

const TAKEN = ["That time slot is already booked. Please choose another one."];
const BOTH = ["Choose both a date and a time slot, or neither."];
const FROM_LIST = ["Choose a time slot from the list."];

let server;
let ownerA; // { cookie, slug }
let ownerB;

// "YYYY-MM-DD", days from today, in this machine's time zone (same as the test server's).
function dateFromToday(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function customerRequest(date, slot) {
  return {
    customerName: "Ana Lopez",
    email: "ana@example.com",
    phone: "514-848-2424",
    trade: "Plumbing",
    problem: "Kitchen sink drains very slowly.",
    preferredDate: date,
    preferredSlot: slot,
  };
}

function ownerRequest(date, slot) {
  return Object.assign(customerRequest(date, slot), { status: "New", notes: "" });
}

function sendCustomer(owner, date, slot) {
  return server.request("POST", "/api/public/" + owner.slug + "/requests", customerRequest(date, slot));
}

function sendOwner(owner, date, slot) {
  return server.request("POST", "/api/requests", ownerRequest(date, slot), owner.cookie);
}

test.before(async function () {
  server = await startServer();
  ownerA = await registerOwner(server, "a@test.com", "Alpha Plumbing");
  ownerB = await registerOwner(server, "b@test.com", "Beta Heating");
});

test.after(async function () {
  await server.stop();
});

test("the same owner and slot twice gives 201 then 409", async function () {
  const date = dateFromToday(3);
  const first = await sendCustomer(ownerA, date, "08:00-10:00");
  assert.strictEqual(first.status, 201);
  const second = await sendCustomer(ownerA, date, "08:00-10:00");
  assert.strictEqual(second.status, 409);
  assert.deepStrictEqual(second.data.errors, TAKEN);
  // The refused request was not saved.
  assert.strictEqual(server.readData("requests").length, 1);
});

test("another owner can book the same date and slot", async function () {
  const result = await sendCustomer(ownerB, dateFromToday(3), "08:00-10:00");
  assert.strictEqual(result.status, 201);
});

test("the same owner can book another slot or another day", async function () {
  assert.strictEqual((await sendCustomer(ownerA, dateFromToday(3), "10:00-12:00")).status, 201);
  assert.strictEqual((await sendCustomer(ownerA, dateFromToday(4), "08:00-10:00")).status, 201);
});

test("an owner POST into a taken slot gives 409", async function () {
  const result = await sendOwner(ownerA, dateFromToday(3), "08:00-10:00");
  assert.strictEqual(result.status, 409);
  assert.deepStrictEqual(result.data.errors, TAKEN);
});

test("an owner PUT into a taken slot gives 409, keeping its own slot gives 200", async function () {
  const date = dateFromToday(5);
  const taken = await sendOwner(ownerA, date, "13:00-15:00");
  const mine = await sendOwner(ownerA, date, "15:00-17:00");
  assert.strictEqual(taken.status, 201);
  assert.strictEqual(mine.status, 201);
  const url = "/api/requests/" + mine.data.request.id;

  const move = await server.request("PUT", url, ownerRequest(date, "13:00-15:00"), ownerA.cookie);
  assert.strictEqual(move.status, 409);
  assert.deepStrictEqual(move.data.errors, TAKEN);

  const body = ownerRequest(date, "15:00-17:00");
  body.status = "Scheduled";
  const keep = await server.request("PUT", url, body, ownerA.cookie);
  assert.strictEqual(keep.status, 200);
  assert.strictEqual(keep.data.request.status, "Scheduled");
  assert.strictEqual(keep.data.request.preferredSlot, "15:00-17:00");

  // Moving to a free slot saves it and frees the old one.
  const moved = await server.request("PUT", url, ownerRequest(date, "08:00-10:00"), ownerA.cookie);
  assert.strictEqual(moved.status, 200);
  assert.strictEqual(moved.data.request.preferredSlot, "08:00-10:00");
  assert.strictEqual((await sendCustomer(ownerA, date, "15:00-17:00")).status, 201);
});

test("after a delete, the slot is free again", async function () {
  const date = dateFromToday(6);
  const first = await sendOwner(ownerA, date, "10:00-12:00");
  assert.strictEqual(first.status, 201);
  assert.strictEqual((await sendCustomer(ownerA, date, "10:00-12:00")).status, 409);

  const removed = await server.request("DELETE", "/api/requests/" + first.data.request.id, undefined, ownerA.cookie);
  assert.strictEqual(removed.status, 200);
  assert.strictEqual((await sendCustomer(ownerA, date, "10:00-12:00")).status, 201);
});

test("a date without a slot, or a slot without a date, gives 400", async function () {
  const noSlot = await sendCustomer(ownerA, dateFromToday(3), "");
  assert.strictEqual(noSlot.status, 400);
  assert.deepStrictEqual(noSlot.data.errors, BOTH);

  const noDate = await sendOwner(ownerA, "", "08:00-10:00");
  assert.strictEqual(noDate.status, 400);
  assert.deepStrictEqual(noDate.data.errors, BOTH);
});

test("a slot that is not in the list, or not text, gives 400", async function () {
  for (const slot of ["09:00-11:00", 123, ["08:00-10:00"]]) {
    const result = await sendCustomer(ownerA, dateFromToday(7), slot);
    assert.strictEqual(result.status, 400, JSON.stringify(slot));
    assert.deepStrictEqual(result.data.errors, FROM_LIST, JSON.stringify(slot));
  }
});

test("requests with no date and no slot never conflict", async function () {
  assert.strictEqual((await sendCustomer(ownerA, "", "")).status, 201);
  assert.strictEqual((await sendCustomer(ownerA, "", "")).status, 201);
  assert.strictEqual((await sendOwner(ownerA, "", "")).status, 201);
  const saved = server.readData("requests").filter(function (r) {
    return r.preferredDate === "";
  });
  assert.strictEqual(saved.length, 3);
  assert.ok(saved.every(function (r) {
    return r.preferredSlot === "";
  }));
});

test("the slots API lists the 4 slots in order, with the taken one unavailable", async function () {
  const date = dateFromToday(3); // ownerA has 08:00-10:00 and 10:00-12:00 here
  const result = await server.request("GET", "/api/public/" + ownerA.slug + "/slots?date=" + date);
  assert.strictEqual(result.status, 200);
  assert.deepStrictEqual(result.data, {
    date: date,
    slots: [
      { slot: "08:00-10:00", available: false },
      { slot: "10:00-12:00", available: false },
      { slot: "13:00-15:00", available: true },
      { slot: "15:00-17:00", available: true },
    ],
  });
});

test("the slots API never sends customer data", async function () {
  const date = dateFromToday(3);
  const result = await server.request("GET", "/api/public/" + ownerA.slug + "/slots?date=" + date);
  const text = JSON.stringify(result.data);
  const saved = server.readData("requests")[0];
  for (const word of ["Ana Lopez", "ana@example.com", "514-848-2424", saved.id, saved.reference,
    saved.ownerId, "customerName", "email", "phone", "reference", "ownerId", "id\""]) {
    assert.ok(!text.includes(word), "leaked: " + word);
  }
});

test("the slots API: a bad or missing date gives 400, an unknown slug gives 404", async function () {
  const base = "/api/public/" + ownerA.slug + "/slots";
  for (const query of ["", "?date=", "?date=2027-02-30", "?date=tomorrow", "?date=a&date=b"]) {
    const result = await server.request("GET", base + query);
    assert.strictEqual(result.status, 400, query);
    assert.deepStrictEqual(result.data.errors, ["Enter a real date."], query);
  }
  const unknown = await server.request("GET", "/api/public/no-such-business/slots?date=" + dateFromToday(3));
  assert.strictEqual(unknown.status, 404);
  assert.deepStrictEqual(unknown.data.errors, ["This business page does not exist."]);
});

test("old requests saved without preferredSlot are read as no slot", async function () {
  const owner = server.readData("users").find(function (u) {
    return u.slug === ownerB.slug;
  });
  const old = {
    id: "old-1", ownerId: owner.id, reference: "OLD00001", customerName: "Old Timer",
    email: "old@example.com", phone: "514-555-0000", trade: "HVAC", problem: "Saved before time slots.",
    preferredDate: dateFromToday(8), status: "New", notes: "",
    createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z",
  };
  server.writeRaw("requests", JSON.stringify(server.readData("requests").concat([old])));

  const list = await server.request("GET", "/api/requests", undefined, ownerB.cookie);
  const found = list.data.requests.find(function (r) {
    return r.id === "old-1";
  });
  assert.strictEqual(found.preferredSlot, "");
  // Its date alone does not block any slot.
  assert.strictEqual((await sendCustomer(ownerB, dateFromToday(8), "08:00-10:00")).status, 201);
});
