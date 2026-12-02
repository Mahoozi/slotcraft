// lib/validate.js
// Server-side checks for every form.

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const phonePattern = /^\d{3}-\d{3}-\d{4}$/; // e.g. 514-848-2424
const datePattern = /^\d{4}-\d{2}-\d{2}$/; // e.g. 2026-11-20

const TRADES = ["Plumbing", "HVAC", "Not sure"];
const STATUSES = ["New", "Contacted", "Scheduled", "Completed"];
// Copied on purpose in public/js/common.js and both <select> lists: change all together.
const SLOTS = ["08:00-10:00", "10:00-12:00", "13:00-15:00", "15:00-17:00"];

// If nothing (or something weird) was sent, use an empty object.
function asObject(body) {
  if (body !== null && typeof body === "object") {
    return body;
  }
  return {};
}

// Non-text becomes "", text gets its outer spaces removed.
function clean(value) {
  if (typeof value !== "string") {
    return "";
  }
  return value.trim();
}

// For optional fields: missing is fine, but a number, list or object is a mistake.
function checkIsText(errors, value, label) {
  if (value !== undefined && value !== null && typeof value !== "string") {
    errors.push(`${label} must be text.`);
  }
}

function checkLength(errors, value, label, min, max) {
  if (value.length < min) {
    errors.push(`${label} must be at least ${min} characters.`);
  } else if (value.length > max) {
    errors.push(`${label} must be at most ${max} characters.`);
  }
}

// Yesterday's date as "YYYY-MM-DD", so dates can be compared as text.
// Yesterday, not today: the customer's "today" can be the server's yesterday
// when they are in another time zone (e.g. a server on UTC, a customer in Montreal at night).
function earliestCustomerDate() {
  const date = new Date();
  date.setDate(date.getDate() - 1);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

// "2026-02-30" matches the pattern but isn't a real day, so we rebuild it and compare.
function isRealDate(text) {
  if (!datePattern.test(text)) {
    return false;
  }
  const parts = text.split("-");
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  const day = Number(parts[2]);
  const date = new Date(year, month - 1, day); // months start at 0
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

function checkRegistration(body) {
  const data = asObject(body);
  const values = {
    name: clean(data.name),
    businessName: clean(data.businessName),
    email: clean(data.email).toLowerCase(),
    // Not trimmed: a space can be part of a password.
    password: typeof data.password === "string" ? data.password : "",
  };
  const errors = [];
  checkLength(errors, values.name, "Your name", 2, 60);
  checkLength(errors, values.businessName, "Business name", 2, 60);
  if (!emailPattern.test(values.email) || values.email.length > 100) {
    errors.push("Enter a valid email address.");
  }
  // bcrypt only reads the first 72 bytes; accented letters and emoji take 2-4 bytes each.
  checkLength(errors, values.password, "Password", 8, 72);
  if (values.password.length <= 72 && Buffer.byteLength(values.password, "utf8") > 72) {
    errors.push("Password is too long. Use fewer accented letters or symbols.");
  }
  return { errors, values };
}

function checkLogin(body) {
  const data = asObject(body);
  const values = {
    email: clean(data.email).toLowerCase(),
    password: typeof data.password === "string" ? data.password : "",
  };
  const errors = [];
  if (values.email === "") {
    errors.push("Enter your email.");
  }
  if (values.password === "") {
    errors.push("Enter your password.");
  }
  return { errors, values };
}

// fromOwner = false: a customer on the public page.
// fromOwner = true: the owner on the dashboard (can also set status and notes, and use past dates).
function checkServiceRequest(body, fromOwner) {
  const data = asObject(body);
  const values = {
    customerName: clean(data.customerName),
    email: clean(data.email).toLowerCase(),
    phone: clean(data.phone),
    trade: clean(data.trade),
    problem: clean(data.problem),
    preferredDate: clean(data.preferredDate),
    preferredSlot: clean(data.preferredSlot),
  };
  const errors = [];

  checkLength(errors, values.customerName, "Name", 2, 60);
  if (!emailPattern.test(values.email) || values.email.length > 100) {
    errors.push("Enter a valid email address.");
  }
  if (!phonePattern.test(values.phone)) {
    errors.push("Enter the phone number like 514-848-2424.");
  }
  // Only values from our own list are accepted.
  if (!TRADES.includes(values.trade)) {
    errors.push("Choose a trade from the list.");
  }
  checkLength(errors, values.problem, "Problem description", 10, 500);

  // The date is optional, but if given it must be real.
  checkIsText(errors, data.preferredDate, "Preferred date");
  if (values.preferredDate !== "") {
    if (!isRealDate(values.preferredDate)) {
      errors.push("Enter a real date.");
    } else if (!fromOwner && values.preferredDate < earliestCustomerDate()) {
      errors.push("The preferred date cannot be in the past.");
    }
  }

  // The slot is optional too, but it comes with a date (and a date with a slot).
  const slotIsText = data.preferredSlot === undefined || data.preferredSlot === null ||
    typeof data.preferredSlot === "string";
  if (!slotIsText || (values.preferredSlot !== "" && !SLOTS.includes(values.preferredSlot))) {
    errors.push("Choose a time slot from the list.");
  } else if ((values.preferredDate === "") !== (values.preferredSlot === "")) {
    errors.push("Choose both a date and a time slot, or neither.");
  }

  if (fromOwner) {
    values.status = clean(data.status);
    values.notes = clean(data.notes);
    checkIsText(errors, data.notes, "Notes");
    if (!STATUSES.includes(values.status)) {
      errors.push("Choose a status from the list.");
    }
    checkLength(errors, values.notes, "Notes", 0, 500);
  }

  return { errors, values };
}

module.exports = { checkRegistration, checkLogin, checkServiceRequest, isRealDate, TRADES, STATUSES, SLOTS };
