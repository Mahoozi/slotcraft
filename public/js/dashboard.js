// js/dashboard.js
// The owner's dashboard (/dashboard): loads this owner's requests once, then searches,
// filters and counts them in the browser.

// Same list as the server (lib/validate.js).
const STATUSES = ["New", "Contacted", "Scheduled", "Completed"];

let allRequests = []; // every request of this owner, newest first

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
    return;
  }
  document.getElementById("owner-name").textContent = result.data.name;
  document.getElementById("business-title").textContent = result.data.businessName;
  const link = document.getElementById("public-link");
  link.href = "/r/" + result.data.slug;
  link.textContent = window.location.origin + "/r/" + result.data.slug;
}

async function loadRequests() {
  const result = await sendToServer("GET", "/api/requests");
  if (goToLoginIfLoggedOut(result)) return;
  if (!result.ok) {
    showMessages("page-message", errorsFrom(result), "error");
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
    request.problem + " " + request.reference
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

  document.getElementById("shown-count").textContent =
    `Showing ${shown} of ${allRequests.length} requests`;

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
// textContent (never innerHTML): a customer could type <script> as their name,
// and it must show up as plain text, never run.
function addCell(row, text) {
  const cell = document.createElement("td");
  cell.textContent = text;
  row.appendChild(cell);
  return cell;
}

// Builds one table row (<tr>) for a request.
function buildRow(request) {
  const row = document.createElement("tr");

  addCell(row, request.reference);

  const customerCell = addCell(row, request.customerName);
  const phone = document.createElement("small");
  phone.className = "muted";
  phone.textContent = request.phone;
  customerCell.appendChild(document.createElement("br"));
  customerCell.appendChild(phone);

  addCell(row, request.trade);

  const statusCell = addCell(row, "");
  const badge = document.createElement("span");
  badge.className = "tag tag-" + request.status.toLowerCase(); // e.g. "tag tag-new"
  badge.textContent = request.status;
  statusCell.appendChild(badge);

  if (request.preferredDate === "") {
    addCell(row, "None");
  } else {
    addCell(row, request.preferredDate);
  }

  return row;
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
