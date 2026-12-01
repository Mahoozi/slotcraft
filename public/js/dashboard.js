// js/dashboard.js
// The owner's dashboard (/dashboard): loads all of this owner's requests once and shows them in a table.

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

// Rebuilds the table from allRequests.
function showRequests() {
  const tableBody = document.getElementById("request-rows");
  tableBody.textContent = ""; // remove the old rows

  for (const request of allRequests) {
    tableBody.appendChild(buildRow(request));
  }

  document.getElementById("empty-message").hidden = allRequests.length !== 0;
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
  badge.className = "status status-" + request.status.toLowerCase(); // e.g. "status status-new"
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
