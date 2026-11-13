// js/dashboard.js
// The owner's dashboard (/dashboard).

// Logs out, then goes back to the login page.
async function logOut() {
  await sendToServer("POST", "/api/auth/logout");
  window.location.href = "/login.html";
}
