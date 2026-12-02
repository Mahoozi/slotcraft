// js/dashboard.js
// The owner's dashboard (/dashboard): search, filter, add, edit and delete requests.
// The requests are loaded once; searching and filtering happen in the browser.

// Same list as the server (lib/validate.js).
const STATUSES = ["New", "Contacted", "Scheduled", "Completed"];

let allRequests = []; // every request of this owner, newest first
let ownerSlug = ""; // the owner's public page slug, used to ask which slots are free
let editingId = null; // null = adding a new request; otherwise the id being edited
let copyMessageTimer = null; // clears "Link copied." after a few seconds
let editorOpener = null; // the button that opened the editor; focus goes back to it on Cancel

// If the session expired, go back to the login page.
function goToLoginIfLoggedOut(result) {
  if (result.status === 401) {
    window.location.href = "/login.html";
    return true;
  }
  return false;
}

// ---- Loading ----

// Shows who is logged in and the link to their public page.
async function loadOwner() {
  const result = await sendToServer("GET", "/api/auth/me");
  if (goToLoginIfLoggedOut(result)) return;
  if (!result.ok) {
    showMessages("page-message", errorsFrom(result), "error");
    document.getElementById("public-link").textContent = "Not available. Reload the page to try again.";
    return;
  }
  document.getElementById("owner-name").textContent = result.data.name;
  document.getElementById("business-title").textContent = result.data.businessName;
  ownerSlug = result.data.slug;
  const link = document.getElementById("public-link");
  link.href = "/r/" + result.data.slug;
  link.textContent = window.location.origin + "/r/" + result.data.slug;
  document.getElementById("copy-link").disabled = false; // there is a link to copy now
}

// Copies the public link. Some browsers refuse, so then we select it for the owner to copy.
async function copyPublicLink() {
  const link = document.getElementById("public-link");
  const status = document.getElementById("copy-status"); // role="status": screen readers say it
  status.textContent = ""; // so a second copy is announced again
  clearTimeout(copyMessageTimer);
  try {
    await navigator.clipboard.writeText(link.href);
    status.textContent = "Link copied.";
    copyMessageTimer = setTimeout(function () {
      status.textContent = "";
    }, 4000);
  } catch (error) {
    window.getSelection().selectAllChildren(link);
    status.textContent = "The link is selected. Copy it with Ctrl+C or Cmd+C.";
  }
}

async function loadRequests() {
  const result = await sendToServer("GET", "/api/requests");
  if (goToLoginIfLoggedOut(result)) return;
  if (!result.ok) {
    showMessages("page-message", errorsFrom(result), "error");
    document.getElementById("shown-count").textContent = "Could not load your requests. Reload the page to try again.";
    return;
  }
  allRequests = result.data.requests;
  showRequests();
}

// ---- Showing the table ----

// True if the request passes the search box and both filters.
function matchesFilters(request, searchText, statusFilter, tradeFilter) {
  if (statusFilter !== "All" && request.status !== statusFilter) {
    return false;
  }
  if (tradeFilter !== "All" && request.trade !== tradeFilter) {
    return false;
  }
  if (searchText === "") {
    return true;
  }
  const searchable = (
    request.customerName + " " + request.email + " " + request.phone + " " +
    request.problem + " " + request.reference + " " + slotLabel(request.preferredSlot)
  ).toLowerCase();
  return searchable.includes(searchText);
}

// Rebuilds the table. Runs on page load and every time the search or a filter changes (no reload).
function showRequests() {
  const searchText = valueOf("search").toLowerCase();
  const statusFilter = valueOf("status-filter");
  const tradeFilter = valueOf("trade-filter");

  const tableBody = document.getElementById("request-rows");
  tableBody.textContent = ""; // remove the old rows

  let shown = 0;
  for (const request of allRequests) {
    if (matchesFilters(request, searchText, statusFilter, tradeFilter)) {
      tableBody.appendChild(buildRow(request));
      shown = shown + 1;
    }
  }

  const word = allRequests.length === 1 ? "request" : "requests";
  document.getElementById("shown-count").textContent =
    `Showing ${shown} of ${allRequests.length} ${word}`;

  // Two kinds of empty: no requests at all, or none that match the search.
  const empty = document.getElementById("empty-message");
  if (allRequests.length === 0) {
    empty.textContent = "No requests yet. Share your public page link with your customers.";
  } else {
    empty.textContent = "No requests match. Try another search or filter.";
  }
  empty.hidden = shown !== 0;

  updateTotals();
}

// How many requests have each status (all requests, not only the ones shown).
function updateTotals() {
  const counts = { New: 0, Contacted: 0, Scheduled: 0, Completed: 0 };
  for (const request of allRequests) {
    if (counts[request.status] !== undefined) {
      counts[request.status] = counts[request.status] + 1;
    }
  }
  for (const status of STATUSES) {
    document.getElementById("count-" + status).textContent = counts[status];
  }
}

// Adds a <td> with this text to the row and returns it.
// label is the column name: on phones the CSS shows it next to the value.
// textContent (never innerHTML): a customer could type <script> as their name,
// and it must show up as plain text, never run.
function addCell(row, text, label) {
  const cell = document.createElement("td");
  cell.textContent = text;
  cell.setAttribute("data-label", label);
  cell.setAttribute("role", "cell"); // stays a table for screen readers when shown as cards
  row.appendChild(cell);
  return cell;
}

// Builds one table row (<tr>) for a request.
function buildRow(request) {
  const row = document.createElement("tr");
  row.setAttribute("role", "row");

  addCell(row, request.reference, "Ref");

  const customerCell = addCell(row, request.customerName, "Customer");
  const phone = document.createElement("small");
  phone.className = "muted";
  phone.textContent = request.phone;
  customerCell.appendChild(document.createElement("br"));
  customerCell.appendChild(phone);

  addCell(row, request.trade, "Trade");

  const statusCell = addCell(row, "", "Status");
  const badge = document.createElement("span");
  badge.className = "tag tag-" + request.status.toLowerCase(); // e.g. "tag tag-new"
  badge.textContent = request.status;
  statusCell.appendChild(badge);

  const dateCell = addCell(row, "None", "Date and time");
  if (request.preferredDate !== "") {
    // <time> keeps the exact date for machines; people read e.g. "Dec 4, 2026".
    const time = document.createElement("time");
    time.dateTime = request.preferredDate;
    time.textContent = formatDateAndSlot(request.preferredDate, "", { dateStyle: "medium" });
    dateCell.textContent = "";
    dateCell.appendChild(time);
    // The slot on its own line (like the phone), so the table still fits on a laptop.
    if (slotLabel(request.preferredSlot) !== "") {
      const slot = document.createElement("small");
      slot.className = "muted";
      slot.textContent = slotLabel(request.preferredSlot);
      dateCell.appendChild(document.createElement("br"));
      dateCell.appendChild(slot);
    }
  }

  const actionsCell = addCell(row, "", "Actions");
  actionsCell.appendChild(
    makeButton("Edit", "button-small button-secondary", "Edit request " + request.reference, function () {
      startEdit(request.id);
    })
  );
  actionsCell.appendChild(
    makeButton("Delete", "button-small button-danger", "Delete request " + request.reference, function () {
      deleteRequest(request.id);
    })
  );

  return row;
}

// A button for a table row. The label tells screen readers which request it acts on.
function makeButton(text, className, label, whenClicked) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = text;
  button.className = className;
  button.setAttribute("aria-label", label);
  button.onclick = whenClicked;
  return button;
}

function findRequest(id) {
  for (const request of allRequests) {
    if (request.id === id) {
      return request;
    }
  }
  return null;
}

// ---- Add / edit form ----

// Puts a request's values in the form and shows it.
function fillEditor(request) {
  document.getElementById("name").value = request.customerName;
  document.getElementById("email").value = request.email;
  document.getElementById("phone").value = request.phone;
  document.getElementById("trade").value = request.trade;
  document.getElementById("preferred-date").value = request.preferredDate;
  document.getElementById("preferred-slot").value = request.preferredSlot || ""; // old requests have none
  document.getElementById("status").value = request.status;
  document.getElementById("problem").value = request.problem;
  document.getElementById("notes").value = request.notes;

  for (const fieldId of customerFieldIds) {
    showFieldError(fieldId, ""); // clear old red messages
  }
  hideMessages("editor-message");
  updateProblemCounter();
  editorDateChanged();

  editorOpener = document.activeElement;
  document.getElementById("editor").hidden = false;
  document.getElementById("name").focus(); // jump to the form
}

function startNew() {
  editingId = null;
  document.getElementById("editor-heading").textContent = "Add a request";
  fillEditor({
    customerName: "", email: "", phone: "", trade: "", preferredDate: "", preferredSlot: "",
    status: "New", problem: "", notes: "",
  });
}

function startEdit(id) {
  const request = findRequest(id);
  if (request === null) {
    return;
  }
  editingId = id;
  document.getElementById("editor-heading").textContent = "Edit request " + request.reference;
  fillEditor(request);
}

// Disables the slots booked on the editor's date. The edited request's own slot
// stays free while its date is unchanged.
function editorDateChanged() {
  const date = valueOf("preferred-date");
  let keepSlot = "";
  const request = editingId === null ? null : findRequest(editingId);
  if (request !== null && request.preferredDate === date) {
    keepSlot = request.preferredSlot || "";
  }
  loadSlotAvailability(ownerSlug, date, "preferred-slot", keepSlot);
}

function closeEditor() {
  document.getElementById("editor").hidden = true;
  editingId = null;
  // Focus was inside the form we just hid: put it back on the button that opened it.
  // Safari does not focus a clicked button, so then "Add a request" gets the focus.
  if (editorOpener !== null && editorOpener.isConnected && editorOpener !== document.body) {
    editorOpener.focus();
  } else {
    document.getElementById("add-button").focus();
  }
  editorOpener = null;
}

// Shows a success or error message above the dashboard and moves focus to it,
// because the button that had focus may be gone (closed editor, deleted row).
function showPageMessage(messages, kind) {
  showMessages("page-message", messages, kind);
  document.getElementById("page-message").focus();
}

// Save: POST for a new request, PUT for an edited one.
async function saveRequest(event) {
  event.preventDefault();
  hideMessages("editor-message");

  // Quick checks in the browser (the owner may enter a past date). The server checks again.
  const errors = checkAllCustomerFields(true);
  const notes = valueOf("notes");
  if (notes.length > 500) {
    errors.push("Notes must be at most 500 characters.");
  }
  if (errors.length > 0) {
    showMessages("editor-message", errors, "error");
    document.getElementById("editor-message").focus();
    return;
  }

  const data = readCustomerFields();
  data.status = valueOf("status");
  data.notes = notes;

  const button = document.getElementById("save-button");
  button.disabled = true;
  button.setAttribute("aria-busy", "true"); // spinner while we wait
  let result;
  if (editingId === null) {
    result = await sendToServer("POST", "/api/requests", data);
  } else {
    result = await sendToServer("PUT", "/api/requests/" + encodeURIComponent(editingId), data);
  }
  button.disabled = false;
  button.removeAttribute("aria-busy");

  if (goToLoginIfLoggedOut(result)) return;
  if (!result.ok) {
    showMessages("editor-message", errorsFrom(result), "error");
    document.getElementById("editor-message").focus();
    if (result.status === 409) {
      editorDateChanged(); // show the slot that was just taken as booked
    }
    return;
  }

  closeEditor();
  showPageMessage(["Request saved."], "success");
  await loadRequests(); // reload so the table shows what the server saved
}

async function deleteRequest(id) {
  const request = findRequest(id);
  if (request === null) {
    return;
  }
  const sure = confirm(`Delete the request from ${request.customerName}? This cannot be undone.`);
  if (!sure) {
    return;
  }

  const result = await sendToServer("DELETE", "/api/requests/" + encodeURIComponent(id));
  if (goToLoginIfLoggedOut(result)) return;
  if (!result.ok) {
    showPageMessage(errorsFrom(result), "error");
    return;
  }

  if (editingId === id) {
    closeEditor();
  }
  showPageMessage(["Request deleted."], "success");
  await loadRequests();
}

// ---- Log out ----

// Logs out, then goes back to the login page.
async function logOut() {
  await sendToServer("POST", "/api/auth/logout");
  window.location.href = "/login.html";
}

// When the page opens:
loadOwner();
loadRequests();
