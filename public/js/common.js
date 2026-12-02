// js/common.js
// Helpers shared by every page (loaded before each page's own script).

// Same patterns as the server. The server checks everything again.
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const phonePattern = /^\d{3}-\d{3}-\d{4}$/; // e.g. 514-848-2424

// Ids of the customer fields (request page and dashboard editor).
const customerFieldIds = ["name", "email", "phone", "trade", "preferred-date", "preferred-slot", "problem"];

// Time slots: a value copied on purpose (lib/validate.js and the two <select> lists).
const SLOTS = ["08:00-10:00", "10:00-12:00", "13:00-15:00", "15:00-17:00"];
const slotLabels = {
  "08:00-10:00": "8–10 am",
  "10:00-12:00": "10 am–12 pm",
  "13:00-15:00": "1–3 pm",
  "15:00-17:00": "3–5 pm",
};

// Sends data to our server and waits for the answer.
// Never throws. Always returns { ok, status, data }:
//   ok:     true if the server said "success"
//   status: the HTTP status code (0 = server not reachable)
//   data:   the JSON object the server sent back
async function sendToServer(method, url, data) {
  const options = { method: method, headers: {} };
  if (data !== undefined) {
    options.headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(data); // object -> JSON text
  }

  let response;
  try {
    response = await fetch(url, options);
  } catch (error) {
    return {
      ok: false,
      status: 0,
      data: { errors: ["Cannot reach the server. Check that it is running and try again."] },
    };
  }

  let body = {};
  try {
    body = await response.json(); // JSON text -> object
  } catch (error) {
    body = {}; // the server sent something that is not JSON
  }
  return { ok: response.ok, status: response.status, data: body };
}

// The list of error messages from a failed result.
function errorsFrom(result) {
  if (result.data && Array.isArray(result.data.errors)) {
    return result.data.errors;
  }
  return ["Something went wrong. Please try again."];
}

// Shows a list of messages in the box with this id.
// kind is "error" or "success" (picks the CSS colour).
// textContent (never innerHTML) so typed text can't run as code.
function showMessages(boxId, messages, kind) {
  const box = document.getElementById(boxId);
  box.textContent = ""; // remove old messages
  const list = document.createElement("ul");
  for (const message of messages) {
    const item = document.createElement("li");
    item.textContent = message;
    list.appendChild(item);
  }
  box.appendChild(list);
  box.className = "message " + kind;
  box.hidden = false;
}

function hideMessages(boxId) {
  const box = document.getElementById(boxId);
  box.textContent = "";
  box.hidden = true;
}

// The trimmed value of the input with this id.
function valueOf(id) {
  return document.getElementById(id).value.trim();
}

// ---- Live checks for the customer fields ----
// Messages are the same as the server's (lib/validate.js).

// Today's date as "YYYY-MM-DD" (what <input type="date"> gives), so dates compare as text.
function todayString() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

// Both a date and a slot, or neither.
function checkDateSlotPair() {
  const hasDate = valueOf("preferred-date") !== "";
  const hasSlot = valueOf("preferred-slot") !== "";
  if (hasDate !== hasSlot) {
    return "Choose both a date and a time slot, or neither.";
  }
  return "";
}

// Returns the problem with one field, or "" if it is fine.
// allowPastDate is true only on the owner's dashboard.
function checkCustomerField(fieldId, value, allowPastDate) {
  switch (fieldId) {
    case "name":
      if (value.length < 2) {
        return "Name must be at least 2 characters.";
      }
      if (value.length > 60) {
        return "Name must be at most 60 characters.";
      }
      return "";
    case "email":
      if (!emailPattern.test(value) || value.length > 100) {
        return "Enter a valid email address.";
      }
      return "";
    case "phone":
      if (!phonePattern.test(value)) {
        return "Enter the phone number like 514-848-2424.";
      }
      return "";
    case "trade":
      if (value === "") {
        return "Choose a trade from the list.";
      }
      return "";
    case "problem":
      if (value.length < 10) {
        return "Problem description must be at least 10 characters.";
      }
      if (value.length > 500) {
        return "Problem description must be at most 500 characters.";
      }
      return "";
    // Date and slot go together: both fields use the same pair rule.
    case "preferred-date":
      if (value !== "" && !allowPastDate && value < todayString()) {
        return "The preferred date cannot be in the past.";
      }
      return checkDateSlotPair();
    case "preferred-slot":
      if (value !== "" && !SLOTS.includes(value)) {
        return "Choose a time slot from the list.";
      }
      return checkDateSlotPair();
    default:
      return "";
  }
}

// Marks a field as wrong (red border, and screen readers say "invalid"), or clears it.
function markInvalid(fieldId, isInvalid) {
  const input = document.getElementById(fieldId);
  if (isInvalid) {
    input.setAttribute("aria-invalid", "true");
  } else {
    input.removeAttribute("aria-invalid");
  }
}

// Shows (or clears) the message in the <p id="<field>-error"> under a field.
function showFieldError(fieldId, message) {
  document.getElementById(fieldId + "-error").textContent = message;
  markInvalid(fieldId, message !== "");
}

function isMarkedInvalid(fieldId) {
  return document.getElementById(fieldId).getAttribute("aria-invalid") === "true";
}

// The date's partner is the slot and the other way round; other fields have none.
function partnerOf(fieldId) {
  if (fieldId === "preferred-date") return "preferred-slot";
  if (fieldId === "preferred-slot") return "preferred-date";
  return null;
}

// Fixing the date can fix the slot's error (and the other way round), so re-check the partner too.
function recheckPartner(fieldId, allowPastDate) {
  const partner = partnerOf(fieldId);
  if (partner !== null && isMarkedInvalid(partner)) {
    showFieldError(partner, checkCustomerField(partner, valueOf(partner), allowPastDate));
  }
}

// When the user leaves a field (onblur).
function liveCheck(fieldId, allowPastDate) {
  showFieldError(fieldId, checkCustomerField(fieldId, valueOf(fieldId), allowPastDate));
  recheckPartner(fieldId, allowPastDate);
}

// While typing (oninput): only re-check a field already marked wrong,
// so nobody sees "invalid email" after one letter, but the error clears once fixed.
function liveCheckIfInvalid(fieldId, allowPastDate) {
  if (isMarkedInvalid(fieldId)) {
    liveCheck(fieldId, allowPastDate);
  } else {
    recheckPartner(fieldId, allowPastDate);
  }
}

// Checks every customer field (on submit). Returns the list of problems.
function checkAllCustomerFields(allowPastDate) {
  const errors = [];
  for (const fieldId of customerFieldIds) {
    const message = checkCustomerField(fieldId, valueOf(fieldId), allowPastDate);
    showFieldError(fieldId, message);
    if (message !== "" && !errors.includes(message)) { // the pair message once, not twice
      errors.push(message);
    }
  }
  return errors;
}

// The customer fields as the object the server expects.
function readCustomerFields() {
  return {
    customerName: valueOf("name"),
    email: valueOf("email"),
    phone: valueOf("phone"),
    trade: valueOf("trade"),
    preferredDate: valueOf("preferred-date"),
    preferredSlot: valueOf("preferred-slot"),
    problem: valueOf("problem"),
  };
}

// ---- Time slots ----

// "10:00-12:00" -> "10 am–12 pm" ("" for no slot or an unknown one).
function slotLabel(slot) {
  return slotLabels[slot] || "";
}

// e.g. "Thu, Dec 4, 2026, 10 am–12 pm". "" when there is no date.
// "T00:00" makes it local midnight, so the day never shifts with the time zone.
function formatDateAndSlot(date, slot, dateOptions) {
  if (!date) {
    return "";
  }
  const day = new Intl.DateTimeFormat(undefined, dateOptions).format(new Date(date + "T00:00"));
  return slot ? day + ", " + slotLabel(slot) : day;
}

// Marks the taken slots in a <select>: disabled and " (booked)". An empty list frees them all.
function markTakenSlots(select, takenSlots) {
  for (const option of select.options) {
    if (option.value === "") {
      continue; // "Any time" is always allowed
    }
    const taken = takenSlots.includes(option.value);
    option.disabled = taken;
    option.textContent = slotLabel(option.value) + (taken ? " (booked)" : "");
  }
}

let slotLoadNumber = 0; // only the newest answer counts if the date changes quickly

// Asks the server which slots are free on this date and disables the taken ones.
// keepSlot stays enabled: it is the slot of the request being edited.
// On an error, every option stays enabled; the server still refuses a taken slot (409).
async function loadSlotAvailability(slug, date, selectId, keepSlot) {
  const select = document.getElementById(selectId);
  slotLoadNumber = slotLoadNumber + 1;
  const thisLoad = slotLoadNumber;
  markTakenSlots(select, []);
  if (!slug || date === "") {
    return;
  }

  const result = await sendToServer(
    "GET",
    "/api/public/" + encodeURIComponent(slug) + "/slots?date=" + encodeURIComponent(date)
  );
  if (thisLoad !== slotLoadNumber || !result.ok || !Array.isArray(result.data.slots)) {
    return; // an older answer, or an error
  }

  const taken = [];
  for (const item of result.data.slots) {
    if (!item.available && item.slot !== keepSlot) {
      taken.push(item.slot);
    }
  }
  markTakenSlots(select, taken);
}

// Character count under the problem box, e.g. "42 / 500".
function updateProblemCounter() {
  const length = document.getElementById("problem").value.length;
  document.getElementById("problem-count").textContent = `${length} / 500`;
}

