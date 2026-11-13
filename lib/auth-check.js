// lib/auth-check.js
// "Is this visitor logged in?" checks, used to protect routes.

// For /api routes: answer 401 (not logged in) as JSON.
function requireLoginApi(req, res, next) {
  if (typeof req.session.userId === "string") {
    return next(); // logged in: continue to the route
  }
  res.status(401).json({ errors: ["Please log in first."] });
}

// For pages: send the visitor to the login page instead.
function requireLoginPage(req, res, next) {
  if (typeof req.session.userId === "string") {
    return next();
  }
  res.redirect("/login.html");
}

module.exports = { requireLoginApi, requireLoginPage };
