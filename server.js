// server.js
// Starts the SlotCraft web server.

require("dotenv").config(); // reads the .env file into process.env

const path = require("path");
const express = require("express");

const PORT = Number(process.env.PORT) || 3000;

const app = express();

// Everything in /public (CSS, JS, home, login, register) is sent as is.
app.use(express.static(path.join(__dirname, "public")));

app.listen(PORT, function () {
  console.log(`SlotCraft running at http://localhost:${PORT}`);
});
