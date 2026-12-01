// routes/requests.js
// The owner's dashboard data. Every route here requires login.

const express = require("express");
const store = require("../lib/store");
const { requireLoginApi } = require("../lib/auth-check");

const router = express.Router();
router.use(requireLoginApi);

// GET /api/requests: only MY requests, newest first.
// The owner id comes from the session, never from the browser.
router.get("/", function (req, res) {
  const requests = store.readList("requests");
  const mine = [];
  for (const request of requests) {
    if (request.ownerId === req.session.userId) {
      mine.push(request);
    }
  }
  // ISO dates ("2026-11-12T15:00:00.000Z") sort correctly as text.
  mine.sort(function (a, b) {
    if (a.createdAt < b.createdAt) return 1;
    if (a.createdAt > b.createdAt) return -1;
    return 0;
  });
  res.json({ requests: mine });
});

module.exports = router;
