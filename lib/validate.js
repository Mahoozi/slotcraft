// lib/validate.js
// Server-side checks for the register and login forms.

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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

function checkLength(errors, value, label, min, max) {
  if (value.length < min) {
    errors.push(`${label} must be at least ${min} characters.`);
  } else if (value.length > max) {
    errors.push(`${label} must be at most ${max} characters.`);
  }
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
  // bcrypt only reads the first 72 characters.
  checkLength(errors, values.password, "Password", 8, 72);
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

module.exports = { checkRegistration, checkLogin };
