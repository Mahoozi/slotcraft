// routes/requests.js
// The owner's dashboard data: list, add, edit, delete. Every route here requires login.

const crypto = require("crypto");
const express = require("express");
const store = require("../lib/store");
const { checkServiceRequest } = require("../lib/validate");
const { requireLoginApi } = require("../lib/auth-check");

const router = express.Router();
router.use(requireLoginApi);

// Position of the request in the array, or -1 if it is not one of MY requests.
// Matching BOTH the id and the owner is what keeps owners apart.
function findMyRequestIndex(requests, requestId, ownerId) {
  for (let i = 0; i < requests.length; i++) {
    if (requests[i].id === requestId && requests[i].ownerId === ownerId) {
      return i;
    }
  }
  return -1;
}

// 404 (not 403) for someone else's request: 403 would confirm that it exists.
function notFound(res) {
  res.status(404).json({ errors: ["Request not found."] });
}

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

// POST /api/requests: the owner adds a request (e.g. a customer who phoned).
router.post("/", function (req, res) {
  const { errors, values } = checkServiceRequest(req.body, true);
  if (errors.length > 0) {
    return res.status(400).json({ errors: errors });
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const request = {
    id: id,
    ownerId: req.session.userId, // from the session, never from the browser
    reference: id.slice(0, 8).toUpperCase(),
    customerName: values.customerName,
    email: values.email,
    phone: values.phone,
    trade: values.trade,
    problem: values.problem,
    preferredDate: values.preferredDate,
    status: values.status,
    notes: values.notes,
    createdAt: now,
    updatedAt: now,
  };

  const requests = store.readList("requests");
  requests.push(request);
  store.writeList("requests", requests);
  res.status(201).json({ request: request });
});

// PUT /api/requests/:id: the owner edits one of their requests.
router.put("/:id", function (req, res) {
  const requests = store.readList("requests");
  const index = findMyRequestIndex(requests, req.params.id, req.session.userId);
  if (index === -1) {
    return notFound(res);
  }

  const { errors, values } = checkServiceRequest(req.body, true);
  if (errors.length > 0) {
    return res.status(400).json({ errors: errors });
  }

  // Only these fields can change. id, ownerId, reference and createdAt stay as they were.
  const request = requests[index];
  request.customerName = values.customerName;
  request.email = values.email;
  request.phone = values.phone;
  request.trade = values.trade;
  request.problem = values.problem;
  request.preferredDate = values.preferredDate;
  request.status = values.status;
  request.notes = values.notes;
  request.updatedAt = new Date().toISOString();

  store.writeList("requests", requests);
  res.json({ request: request });
});

// DELETE /api/requests/:id: the owner deletes one of their requests.
router.delete("/:id", function (req, res) {
  const requests = store.readList("requests");
  const index = findMyRequestIndex(requests, req.params.id, req.session.userId);
  if (index === -1) {
    return notFound(res);
  }
  requests.splice(index, 1); // remove 1 item at that position
  store.writeList("requests", requests);
  res.json({ ok: true });
});

module.exports = router;
