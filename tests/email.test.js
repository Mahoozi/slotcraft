// tests/email.test.js
// Email notifications: outbox files, subjects, the "changed" rule, header safety and SMTP failures.

const fs = require("fs");
const os = require("os");
const path = require("path");
const test = require("node:test");
const assert = require("node:assert");
const { sendMail } = require("../lib/mailer");
const notify = require("../lib/notify");

const owner = { email: "owner@test.com", businessName: "Alpha Plumbing" };

function sampleRequest(changes) {
  return {
    reference: "AB12CD34",
    customerName: "Sam Example",
    email: "sam@example.com",
    phone: "514-555-0101",
    trade: "Plumbing",
    problem: "Kitchen sink is leaking.",
    preferredDate: "2026-12-04",
    preferredSlot: "10:00-12:00",
    status: "New",
    notes: "",
    ...changes,
  };
}

let tempDir;

// Each test gets an empty data folder and no SMTP settings (outbox mode).
test.beforeEach(function () {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "slotcraft-mail-"));
  process.env.DATA_DIR = tempDir;
  for (const name of ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS", "MAIL_FROM"]) {
    delete process.env[name];
  }
});

test.afterEach(function () {
  fs.rmSync(tempDir, { recursive: true, force: true });
});

// Reads every outbox file as { name, headers: [lines], body }.
function outbox() {
  const folder = path.join(tempDir, "outbox");
  if (!fs.existsSync(folder)) {
    return [];
  }
  return fs.readdirSync(folder).sort().map(function (name) {
    const content = fs.readFileSync(path.join(folder, name), "utf8");
    const split = content.indexOf("\n\n");
    return {
      name: name,
      headers: content.slice(0, split).split("\n"),
      body: content.slice(split + 2),
    };
  });
}

function findKind(files, kind) {
  return files.find((file) => file.name.endsWith(`-AB12CD34-${kind}.txt`));
}

test("requestReceived writes a ticket for the customer and an alert for the owner", async function () {
  await notify.requestReceived(owner, sampleRequest());
  const files = outbox();
  assert.strictEqual(files.length, 2);

  const ticket = findKind(files, "ticket");
  assert.deepStrictEqual(ticket.headers, [
    "To: sam@example.com",
    "Subject: Your request AB12CD34 with Alpha Plumbing",
  ]);
  assert.match(ticket.body, /AB12CD34/);
  assert.match(ticket.body, /Alpha Plumbing/);
  assert.match(ticket.body, /2026-12-04, 10 am–12 pm/);
  assert.match(ticket.body, /Kitchen sink is leaking\./);

  const alert = findKind(files, "owner-new");
  assert.deepStrictEqual(alert.headers, ["To: owner@test.com", "Subject: New request AB12CD34"]);
  assert.match(alert.body, /Sam Example/);
  assert.match(alert.body, /514-555-0101/);
  assert.match(alert.body, /\/dashboard/);
});

test("the file name is <ISO time>-<reference>-<kind>.txt with no colons", async function () {
  await notify.requestReceived(owner, sampleRequest(), { notifyOwner: false });
  const [file] = outbox();
  assert.match(file.name, /^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}\.\d{3}Z-AB12CD34-ticket\.txt$/);
});

test("a request with no date and slot says 'no preferred time'", async function () {
  await notify.requestReceived(owner, sampleRequest({ preferredDate: "", preferredSlot: "" }));
  assert.match(findKind(outbox(), "ticket").body, /no preferred time/);
});

test("{ notifyOwner: false } writes only the customer's ticket", async function () {
  await notify.requestReceived(owner, sampleRequest(), { notifyOwner: false });
  const files = outbox();
  assert.strictEqual(files.length, 1);
  assert.ok(findKind(files, "ticket"));
});

test("requestChanged sends one update for a new status, date or slot", async function () {
  const before = sampleRequest();
  const changes = [
    { status: "Scheduled" },
    { preferredDate: "2026-12-05" },
    { preferredSlot: "13:00-15:00" },
  ];
  for (const change of changes) {
    fs.rmSync(path.join(tempDir, "outbox"), { recursive: true, force: true });
    await notify.requestChanged(owner, before, sampleRequest(change));
    const files = outbox();
    assert.strictEqual(files.length, 1, JSON.stringify(change));
    assert.deepStrictEqual(files[0].headers, [
      "To: sam@example.com",
      "Subject: Update on your request AB12CD34",
    ]);
  }
  assert.match(outbox()[0].body, /1–3 pm/);
});

test("requestChanged sends nothing for a notes-only or other edit", async function () {
  const before = sampleRequest();
  await notify.requestChanged(owner, before, sampleRequest({ notes: "Call after 5 pm" }));
  await notify.requestChanged(owner, before, sampleRequest({ phone: "514-555-0199" }));
  // An old request without preferredSlot counts as "".
  const old = sampleRequest({ preferredSlot: undefined, preferredDate: "" });
  await notify.requestChanged(owner, old, sampleRequest({ preferredSlot: "", preferredDate: "" }));
  assert.strictEqual(outbox().length, 0);
});

test("requestDeleted sends a cancelled email naming the business", async function () {
  await notify.requestDeleted(owner, sampleRequest());
  const files = outbox();
  assert.strictEqual(files.length, 1);
  const cancelled = findKind(files, "cancelled");
  assert.deepStrictEqual(cancelled.headers, [
    "To: sam@example.com",
    "Subject: Your request AB12CD34 was cancelled",
  ]);
  assert.match(cancelled.body, /Alpha Plumbing/);
});

test("customer text with CR/LF never adds a header line", async function () {
  const evil = sampleRequest({ customerName: "Sam\r\nBcc: evil@x.com" });
  await notify.requestReceived(owner, evil);
  await notify.requestChanged(owner, sampleRequest(), { ...evil, status: "Contacted" });
  await notify.requestDeleted(owner, evil);
  const files = outbox();
  assert.strictEqual(files.length, 4);
  for (const file of files) {
    assert.strictEqual(file.headers.length, 2, file.name);
    assert.match(file.headers[0], /^To: /);
    assert.match(file.headers[1], /^Subject: /);
    assert.doesNotMatch(file.headers[1], /evil|Bcc/);
    assert.doesNotMatch(file.body, /^Bcc:/m);
  }
});

test("sendMail strips CR/LF from the To and Subject values", async function () {
  const sent = await sendMail({
    to: "sam@example.com\r\nBcc: evil@x.com",
    subject: "Hello\nBcc: evil@x.com",
    text: "Body",
    kind: "ticket",
    reference: "AB12CD34",
  });
  assert.strictEqual(sent, true);
  const [file] = outbox();
  assert.strictEqual(file.headers.length, 2);
});

test("the outbox folder is created when it is missing", async function () {
  assert.strictEqual(fs.existsSync(path.join(tempDir, "outbox")), false);
  await notify.requestDeleted(owner, sampleRequest());
  assert.strictEqual(fs.existsSync(path.join(tempDir, "outbox")), true);
});

test("an unreachable SMTP server resolves without throwing", async function () {
  process.env.SMTP_HOST = "127.0.0.1";
  process.env.SMTP_PORT = "1"; // nothing listens on port 1
  const errors = [];
  const originalError = console.error;
  console.error = (...args) => errors.push(args.join(" ")); // keep the test output clean
  try {
    let timer;
    const timeout = new Promise((resolve) => {
      timer = setTimeout(resolve, 5000, "timeout");
    });
    const work = Promise.all([
      sendMail({ to: "sam@example.com", subject: "Test", text: "Body", kind: "ticket", reference: "AB12CD34" }),
      notify.requestReceived(owner, sampleRequest()),
      notify.requestChanged(owner, sampleRequest(), sampleRequest({ status: "Completed" })),
      notify.requestDeleted(owner, sampleRequest()),
    ]);
    const result = await Promise.race([work, timeout]);
    clearTimeout(timer);
    assert.notStrictEqual(result, "timeout");
    assert.strictEqual(result[0], false);
  } finally {
    console.error = originalError;
  }
  assert.ok(errors.length >= 1, "the failure is logged outside production");
  assert.strictEqual(outbox().length, 0, "SMTP mode never writes outbox files");
});

test("bad input never makes notify reject", async function () {
  await notify.requestReceived(null, null);
  await notify.requestChanged(undefined, {}, null);
  await notify.requestDeleted(owner, undefined);
  const originalError = console.error;
  console.error = () => {}; // sendMail logs "no recipient"
  try {
    assert.strictEqual(await sendMail(), false);
  } finally {
    console.error = originalError;
  }
});
