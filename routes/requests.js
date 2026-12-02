// routes/requests.js
// The owner's dashboard data: list, add, edit, delete. Every route here requires login.

const crypto = require("crypto");
const express = require("express");
const store = require("../lib/store");
const { checkServiceRequest } = require("../lib/validate");
const { findSlotConflict } = require("../lib/booking");
const { requireLoginApi } = require("../lib/auth-check");
const notify = require("../lib/notify");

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

// The owner's record, for the emails. null if it can't be read (then no email).
function findOwner(ownerId) {
  try {
    return store.readList("users").find(function (user) {
      return user.id === ownerId;
    }) || null;
  } catch (error) {
    return null;
  }
}

const SLOT_TAKEN = ["That time slot is already booked. Please choose another one."];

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
      // Requests saved before time slots existed have no preferredSlot.
      mine.push({ ...request, preferredSlot: request.preferredSlot || "" });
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

  // Read, check and save with no await in between (see routes/public.js).
  const requests = store.readList("requests");
  if (findSlotConflict(requests, req.session.userId, values.preferredDate, values.preferredSlot) !== null) {
    return res.status(409).json({ errors: SLOT_TAKEN });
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
    preferredSlot: values.preferredSlot,
    status: values.status,
    notes: values.notes,
    createdAt: now,
    updatedAt: now,
  };

  requests.push(request);
  store.writeList("requests", requests);
  res.status(201).json({ request: request });
  // Emails go out after the answer and are not awaited (see routes/public.js).
  // The customer gets a ticket; the owner typed it in, so no alert for them.
  const owner = findOwner(req.session.userId);
  if (owner !== null) {
    notify.requestReceived(owner, request, { notifyOwner: false });
  }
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
  // Its own current slot doesn't count as taken.
  const conflict = findSlotConflict(requests, req.session.userId, values.preferredDate,
    values.preferredSlot, req.params.id);
  if (conflict !== null) {
    return res.status(409).json({ errors: SLOT_TAKEN });
  }

  // Only these fields can change. id, ownerId, reference and createdAt stay as they were.
  const request = requests[index];
  const before = { ...request }; // to tell the customer only about real changes
  request.customerName = values.customerName;
  request.email = values.email;
  request.phone = values.phone;
  request.trade = values.trade;
  request.problem = values.problem;
  request.preferredDate = values.preferredDate;
  request.preferredSlot = values.preferredSlot;
  request.status = values.status;
  request.notes = values.notes;
  request.updatedAt = new Date().toISOString();

  store.writeList("requests", requests);
  res.json({ request: request });
  const owner = findOwner(req.session.userId);
  if (owner !== null) {
    notify.requestChanged(owner, before, request);
  }
});

// DELETE /api/requests/:id: the owner deletes one of their requests.
router.delete("/:id", function (req, res) {
  const requests = store.readList("requests");
  const index = findMyRequestIndex(requests, req.params.id, req.session.userId);
  if (index === -1) {
    return notFound(res);
  }
  const removed = requests.splice(index, 1)[0]; // remove 1 item at that position
  store.writeList("requests", requests);
  res.json({ ok: true });
  const owner = findOwner(req.session.userId);
  if (owner !== null) {
    notify.requestDeleted(owner, removed);
  }
});

module.exports = router;
