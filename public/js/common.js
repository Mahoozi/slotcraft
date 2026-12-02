// js/common.js
// Helpers shared by every page (loaded before each page's own script).

// Same patterns as the server. The server checks everything again.
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const phonePattern = /^\d{3}-\d{3}-\d{4}$/; // e.g. 514-848-2424

// Ids of the customer fields (request page and dashboard editor).
const customerFieldIds = ["name", "email", "phone", "trade", "preferred-date", "problem"];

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
    case "preferred-date":
      if (value !== "" && !allowPastDate && value < todayString()) {
        return "The preferred date cannot be in the past.";
      }
      return "";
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

// When the user leaves a field (onblur).
function liveCheck(fieldId, allowPastDate) {
  showFieldError(fieldId, checkCustomerField(fieldId, valueOf(fieldId), allowPastDate));
}

// While typing (oninput): only re-check a field already marked wrong,
// so nobody sees "invalid email" after one letter, but the error clears once fixed.
function liveCheckIfInvalid(fieldId, allowPastDate) {
  if (document.getElementById(fieldId).getAttribute("aria-invalid") === "true") {
    liveCheck(fieldId, allowPastDate);
  }
}

// Checks every customer field (on submit). Returns the list of problems.
function checkAllCustomerFields(allowPastDate) {
  const errors = [];
  for (const fieldId of customerFieldIds) {
    const message = checkCustomerField(fieldId, valueOf(fieldId), allowPastDate);
    showFieldError(fieldId, message);
    if (message !== "") {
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
    problem: valueOf("problem"),
  };
}

// Character count under the problem box, e.g. "42 / 500".
function updateProblemCounter() {
  const length = document.getElementById("problem").value.length;
  document.getElementById("problem-count").textContent = `${length} / 500`;
}

