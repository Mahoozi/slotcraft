// lib/notify.js
// The emails SlotCraft sends when a request is received, changed or deleted.

const { sendMail } = require("./mailer");

// Readable slot names. Copied on purpose from the SLOTS list in lib/validate.js.
const SLOT_LABELS = {
  "08:00-10:00": "8–10 am",
  "10:00-12:00": "10 am–12 pm",
  "13:00-15:00": "1–3 pm",
  "15:00-17:00": "3–5 pm",
};

// Single-line fields (name, phone) stay on one line in the email body.
function oneLine(value) {
  return String(value || "").replace(/[\r\n]+/g, " ").trim();
}

// "2026-12-04, 10 am–12 pm", or "no preferred time" when nothing was chosen.
function whenText(request) {
  const date = request.preferredDate || "";
  const slot = request.preferredSlot || "";
  const label = SLOT_LABELS[slot] || slot;
  if (date && label) {
    return `${date}, ${label}`;
  }
  return date || label || "no preferred time";
}

function ticketEmail(owner, request) {
  const lines = [
    `Hello ${oneLine(request.customerName)},`,
    "",
    `We received your request. Your reference number is ${request.reference}.`,
    "",
    `Business: ${owner.businessName}`,
    `Trade: ${request.trade}`,
    `Preferred time: ${whenText(request)}`,
    "Problem:",
    request.problem,
    "",
    `${owner.businessName} will contact you soon. Keep your reference number.`,
  ];
  return {
    to: request.email,
    subject: `Your request ${request.reference} with ${owner.businessName}`,
    text: lines.join("\n"),
    kind: "ticket",
    reference: request.reference,
  };
}

function ownerNewEmail(owner, request) {
  const lines = [
    `You have a new request: ${request.reference}`,
    "",
    `Customer: ${oneLine(request.customerName)}`,
    `Phone: ${oneLine(request.phone)}`,
    `Email: ${oneLine(request.email)}`,
    `Trade: ${request.trade}`,
    `Preferred time: ${whenText(request)}`,
    "Problem:",
    request.problem,
    "",
    "Open your dashboard to manage it: /dashboard",
  ];
  return {
    to: owner.email,
    subject: `New request ${request.reference}`,
    text: lines.join("\n"),
    kind: "owner-new",
    reference: request.reference,
  };
}

// Never rejects: one failed email doesn't stop the other.
async function requestReceived(owner, request, { notifyOwner = true } = {}) {
  try {
    const emails = [ticketEmail(owner, request)];
    if (notifyOwner) {
      emails.push(ownerNewEmail(owner, request));
    }
    await Promise.allSettled(emails.map(sendMail));
  } catch (error) {
    // Bad input (missing owner or request): no email, and no crash.
  }
}

// Only a new status, date or slot is worth telling the customer about.
function customerWouldCare(before, after) {
  return (
    before.status !== after.status ||
    (before.preferredDate || "") !== (after.preferredDate || "") ||
    (before.preferredSlot || "") !== (after.preferredSlot || "")
  );
}

async function requestChanged(owner, before, after) {
  try {
    if (!customerWouldCare(before, after)) {
      return;
    }
    const lines = [
      `Hello ${oneLine(after.customerName)},`,
      "",
      `Your request ${after.reference} with ${owner.businessName} was updated.`,
      "",
      `Status: ${after.status}`,
      `Preferred time: ${whenText(after)}`,
    ];
    await sendMail({
      to: after.email,
      subject: `Update on your request ${after.reference}`,
      text: lines.join("\n"),
      kind: "update",
      reference: after.reference,
    });
  } catch (error) {
    // Bad input: no email, and no crash.
  }
}

async function requestDeleted(owner, request) {
  try {
    const lines = [
      `Hello ${oneLine(request.customerName)},`,
      "",
      `Your request ${request.reference} with ${owner.businessName} was cancelled.`,
      `If you still need help, please send a new request to ${owner.businessName}.`,
    ];
    await sendMail({
      to: request.email,
      subject: `Your request ${request.reference} was cancelled`,
      text: lines.join("\n"),
      kind: "cancelled",
      reference: request.reference,
    });
  } catch (error) {
    // Bad input: no email, and no crash.
  }
}

module.exports = { requestReceived, requestChanged, requestDeleted };
