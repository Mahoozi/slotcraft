// js/register.js
// The registration form (register.html).

async function register(event) {
  event.preventDefault();
  hideMessages("register-message");

  const name = valueOf("owner-name");
  const businessName = valueOf("business-name");
  const email = valueOf("email");
  const password = document.getElementById("password").value;
  const passwordAgain = document.getElementById("password-again").value;

  // Quick checks in the browser. The server checks again.
  // Each check: the field it belongs to, whether it failed, and its message.
  const checks = [
    ["owner-name", name.length < 2 || name.length > 60, "Enter your name (2 to 60 characters)."],
    ["business-name", businessName.length < 2 || businessName.length > 60, "Enter your business name (2 to 60 characters)."],
    ["email", !emailPattern.test(email), "Enter a valid email address."],
    ["password", password.length < 8 || password.length > 72, "The password must be 8 to 72 characters."],
    ["password-again", password !== passwordAgain, "The two passwords are not the same."],
  ];
  const errors = [];
  for (const [fieldId, failed, message] of checks) {
    markInvalid(fieldId, failed);
    if (failed) {
      errors.push(message);
    }
  }
  if (errors.length > 0) {
    showMessages("register-message", errors, "error");
    document.getElementById("register-message").focus(); // keyboard and screen reader users land on the errors
    return;
  }

  const button = document.getElementById("register-button");
  button.disabled = true; // no double clicks while we wait
  button.setAttribute("aria-busy", "true"); // busy style + announced by screen readers
  const result = await sendToServer("POST", "/api/auth/register", {
    name: name,
    businessName: businessName,
    email: email,
    password: password,
  });
  button.disabled = false;
  button.removeAttribute("aria-busy");

  if (!result.ok) {
    showMessages("register-message", errorsFrom(result), "error");
    document.getElementById("register-message").focus();
    return;
  }
  window.location.href = "/dashboard"; // the server already logged us in
}
