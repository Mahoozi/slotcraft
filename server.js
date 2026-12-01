// server.js
// Starts the SlotCraft web server.

require("dotenv").config(); // reads the .env file into process.env

const path = require("path");
const express = require("express");
const session = require("express-session");

const authRoutes = require("./routes/auth");
const publicRoutes = require("./routes/public");
const { requireLoginPage } = require("./lib/auth-check");

const PORT = Number(process.env.PORT) || 3000;

//the secret signs the session cookie. It comes from .env, never from the code.
let sessionSecret = process.env.SESSION_SECRET;
if (!sessionSecret) {
  sessionSecret = "development-only-secret";
  console.warn("Warning: SESSION_SECRET is not set; using a development-only secret.");
}

const app = express();

//turns the JSON the browser sends into req.body.
app.use(express.json());

// he browser only gets a random session id in a cookie;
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

// Everything in /public (CSS, JS, home, login, register) is sent as is.
app.use(express.static(path.join(__dirname, "public")));

//account routes, e.g. POST /api/auth/register
app.use("/api/auth", authRoutes);

// Customer side, no login needed, e.g. POST /api/public/demo-plumbing/requests
app.use("/api/public", publicRoutes);

app.listen(PORT, function () {
  console.log(`SlotCraft running at http://localhost:${PORT}`);
});
