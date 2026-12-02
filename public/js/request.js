// js/request.js
// The public request page (/r/<slug>). No login needed.

// The address looks like "/r/rapid-plumbing". split("/") gives
// ["", "r", "rapid-plumbing"], so the slug is item 2.
const slug = window.location.pathname.split("/")[2];

// When the page opens: ask the server for the business name.
async function loadBusiness() {
  const result = await sendToServer("GET", "/api/public/" + encodeURIComponent(slug));
  if (!result.ok) {
    document.getElementById("form-section").hidden = true;
    showMessages("page-message", errorsFrom(result), "error");
    document.getElementById("page-message").focus(); // keyboard and screen reader users land on the errors
    return;
  }
  // textContent: the name is shown as text, even if it contains < or >.
  document.getElementById("business-name").textContent = result.data.businessName;
  document.title = "Request service from " + result.data.businessName + " | SlotCraft";
}

async function submitRequest(event) {
  event.preventDefault();
  hideMessages("form-message");

  // 1. Check every field in the browser (quick feedback).
  const errors = checkAllCustomerFields(false);
  if (errors.length > 0) {
    showMessages("form-message", errors, "error");
    document.getElementById("form-message").focus();
    return;
  }

  // 2. Send it. The server checks everything again.
  const button = document.getElementById("submit-button");
  button.disabled = true; // no double submits while we wait
  button.setAttribute("aria-busy", "true"); // busy style + announced by screen readers
  const result = await sendToServer(
    "POST",
    "/api/public/" + encodeURIComponent(slug) + "/requests",
    readCustomerFields()
  );
  button.disabled = false;
  button.removeAttribute("aria-busy");

  if (!result.ok) {
    showMessages("form-message", errorsFrom(result), "error");
    document.getElementById("form-message").focus();
    return;
  }

  // 3. Success: hide the form and show the reference number.
  document.getElementById("form-section").hidden = true;
  document.getElementById("reference").textContent = result.data.reference;
  document.getElementById("success-section").hidden = false;
  // The button that had focus is now hidden, so move focus to the thank-you heading
  // (screen readers read it out, and the reference number comes next).
  document.getElementById("success-heading").focus();
}

// The date picker will not offer days before today.
document.getElementById("preferred-date").min = todayString();
loadBusiness();
