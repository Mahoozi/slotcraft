// lib/auth-check.js
// "Is this visitor logged in?" checks, used to protect routes.

const store = require("./store");

// True if the session holds an owner id that is still in users.json.
// A session can outlive its account (e.g. the user was removed from the file).
function sessionOwnerExists(req) {
  if (typeof req.session.userId !== "string") {
    return false;
  }
  for (const user of store.readList("users")) {
    if (user.id === req.session.userId) {
      return true;
    }
  }
  return false;
}

// For /api routes: answer 401 (not logged in) as JSON.
function requireLoginApi(req, res, next) {
  if (sessionOwnerExists(req)) {
    return next(); // logged in: continue to the route
  }
  // The answer is 401 either way, so an error while destroying is ignored.
  req.session.destroy(function () {
    res.status(401).json({ errors: ["Please log in first."] });
  });
}

// For pages: send the visitor to the login page instead.
function requireLoginPage(req, res, next) {
  if (sessionOwnerExists(req)) {
    return next();
  }
  req.session.destroy(function () {
    res.redirect("/login.html");
  });
}

module.exports = { requireLoginApi, requireLoginPage };
