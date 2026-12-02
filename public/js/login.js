// js/login.js
// The login form (login.html).

async function logIn(event) {
  event.preventDefault(); // stop the page from reloading
  hideMessages("login-message");

  const email = valueOf("email");
  const password = document.getElementById("password").value; // not trimmed

  // Quick checks in the browser. The server checks again.
  const errors = [];
  const emailWrong = !emailPattern.test(email);
  const passwordWrong = password === "";
  markInvalid("email", emailWrong);
  markInvalid("password", passwordWrong);
  if (emailWrong) {
    errors.push("Enter a valid email address.");
  }
  if (passwordWrong) {
    errors.push("Enter your password.");
  }
  if (errors.length > 0) {
    showMessages("login-message", errors, "error");
    document.getElementById("login-message").focus(); // keyboard and screen reader users land on the errors
    return;
  }

  const button = document.getElementById("login-button");
  button.disabled = true; // no double clicks while we wait
  button.setAttribute("aria-busy", "true"); // shows the busy style, and screen readers announce it
  const result = await sendToServer("POST", "/api/auth/login", { email: email, password: password });
  button.disabled = false;
  button.removeAttribute("aria-busy");

  if (!result.ok) {
    showMessages("login-message", errorsFrom(result), "error");
    document.getElementById("login-message").focus();
    return;
  }
  window.location.href = "/dashboard";
}
