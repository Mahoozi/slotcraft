// server.js
// Starts the SlotCraft web server.

require("dotenv").config(); // reads the .env file into process.env

const path = require("path");
const express = require("express");
const session = require("express-session");

const authRoutes = require("./routes/auth");
const publicRoutes = require("./routes/public");
const requestRoutes = require("./routes/requests");
const { requireLoginPage } = require("./lib/auth-check");

// "npm run start:prod" passes --production: no debug output, and a real secret is required.
const isProduction =
  process.env.NODE_ENV === "production" || process.argv.includes("--production");

const PORT = Number(process.env.PORT) || 3000;

// The secret signs the session cookie. It comes from .env, never from the code.
let sessionSecret = process.env.SESSION_SECRET;
if (!sessionSecret) {
  if (isProduction) {
    console.error("SESSION_SECRET is missing. Add it to your .env file.");
    process.exit(1);
  }
  sessionSecret = "development-only-secret";
  console.warn("Warning: SESSION_SECRET is not set; using a development-only secret.");
}

const app = express();

// Turns the JSON the browser sends into req.body. Bodies over 20 kb are rejected.
app.use(express.json({ limit: "20kb" }));

// The browser only gets a random session id in a cookie;
// the user id itself stays on the server.
app.use(
  session({
    secret: sessionSecret,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true, // page scripts cannot read the cookie
      sameSite: "lax", // not sent with forms posted from other sites
      maxAge: 2 * 60 * 60 * 1000, // 2 hours
    },
  })
);

// The dashboard page is only sent to logged-in owners.
const pagesFolder = path.join(__dirname, "pages");

app.get("/dashboard", requireLoginPage, function (req, res) {
  res.sendFile(path.join(pagesFolder, "dashboard.html"));
});

// Every business has a public page at /r/<its-slug>, e.g. /r/rapid-plumbing.
// The same HTML file is used for all of them; its script reads the slug.
app.get("/r/:slug", function (req, res) {
  res.sendFile(path.join(pagesFolder, "request.html"));
});

// Everything in /public (CSS, JS, home, login, register) is sent as is.
app.use(express.static(path.join(__dirname, "public")));

// Account routes, e.g. POST /api/auth/register
app.use("/api/auth", authRoutes);

// Customer side, no login needed, e.g. POST /api/public/demo-plumbing/requests
app.use("/api/public", publicRoutes);
app.use("/api/requests", requestRoutes); // the owner's dashboard data, login required

// Nothing above matched: JSON for API calls, a friendly page for everything else.
app.use("/api", function (req, res) {
  res.status(404).json({ errors: ["Not found."] });
});
app.use(function (req, res) {
  res.status(404).sendFile(path.join(pagesFolder, "404.html"));
});

// Error handler: Express sends every thrown error here.
// It needs all 4 parameters so Express knows it handles errors.
// eslint-disable-next-line no-unused-vars
app.use(function (error, req, res, next) {
  if (error.type === "entity.parse.failed") {
    return res.status(400).json({ errors: ["The data sent was not valid JSON."] });
  }
  if (error.type === "entity.too.large") {
    return res.status(413).json({ errors: ["The data sent was too large."] });
  }
  if (!isProduction) {
    console.error(error); // details stay on the developer's screen, never sent to the browser
  }
  res.status(500).json({ errors: ["Something went wrong on the server. Please try again."] });
});

app.listen(PORT, function () {
  console.log(`SlotCraft running at http://localhost:${PORT}`);
});
