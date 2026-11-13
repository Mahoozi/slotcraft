// routes/auth.js
// Owner accounts: POST /api/auth/register.

const express = require("express");
const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const store = require("../lib/store");
const { checkRegistration } = require("../lib/validate");

const router = express.Router();

// Only these fields are ever sent to the browser (never the password hash).
function publicInfo(user) {
  return {
    name: user.name,
    email: user.email,
    businessName: user.businessName,
    slug: user.slug,
  };
}

function findUserByEmail(users, email) {
  for (const user of users) {
    if (user.email === email) {
      return user;
    }
  }
  return null;
}

function slugTaken(users, slug) {
  for (const user of users) {
    if (user.slug === slug) {
      return true;
    }
  }
  return false;
}

// Builds the public page address from the business name:
// "Rapid Plumbing Inc." -> "rapid-plumbing-inc". If it is taken, add -2, -3...
function makeSlug(businessName, users) {
  let base = businessName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-") // every run of other characters becomes one "-"
    .replace(/^-+|-+$/g, ""); // remove "-" at the start and end
  if (base === "") {
    base = "business";
  }
  let slug = base;
  let number = 2;
  while (slugTaken(users, slug)) {
    slug = base + "-" + number;
    number = number + 1;
  }
  return slug;
}

// Logs the user in. regenerate() gives a brand-new session id, so an id an
// attacker planted before login is useless after (session fixation).
function startSession(req, res, next, user, statusCode) {
  req.session.regenerate(function (error) {
    if (error) {
      return next(error);
    }
    req.session.userId = user.id;
    res.status(statusCode).json(publicInfo(user));
  });
}

router.post("/register", function (req, res, next) {
  const { errors, values } = checkRegistration(req.body);
  if (errors.length > 0) {
    return res.status(400).json({ errors: errors });
  }

  const users = store.readList("users");
  if (findUserByEmail(users, values.email) !== null) {
    return res.status(409).json({ errors: ["An account with this email already exists."] });
  }

  const user = {
    id: crypto.randomUUID(), // a random id nobody can guess
    name: values.name,
    email: values.email,
    businessName: values.businessName,
    slug: makeSlug(values.businessName, users),
    // Only a hash is stored. bcrypt adds a random "salt", so two users with the
    // same password get different hashes. 10 = how slow (hard to crack) it is.
    passwordHash: bcrypt.hashSync(values.password, 10),
    createdAt: new Date().toISOString(),
  };
  users.push(user);
  store.writeList("users", users);

  startSession(req, res, next, user, 201);
});

module.exports = router;

