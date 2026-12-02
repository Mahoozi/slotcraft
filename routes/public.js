// routes/public.js
// The customer side (no login): business name, free time slots, and sending a request.

const express = require("express");
const crypto = require("crypto");
const store = require("../lib/store");
const { checkServiceRequest, isRealDate } = require("../lib/validate");
const { findSlotConflict, slotsFor } = require("../lib/booking");
const { limitAttempts } = require("../lib/rate-limit");
const notify = require("../lib/notify");

const router = express.Router();

// Finds the owner whose public page uses this slug, or null.
function findBusiness(slug) {
  const users = store.readList("users");
  for (const user of users) {
    if (user.slug === slug) {
      return user;
    }
  }
  return null;
}

// GET /:slug/slots?date=YYYY-MM-DD: which slots of that day are free.
// Only availability goes out, never who booked them.
router.get("/:slug/slots", function (req, res) {
  const owner = findBusiness(req.params.slug);
  if (owner === null) {
    return res.status(404).json({ errors: ["This business page does not exist."] });
  }
  const date = req.query.date;
  if (typeof date !== "string" || !isRealDate(date)) {
    return res.status(400).json({ errors: ["Enter a real date."] });
  }
  res.json({ date: date, slots: slotsFor(store.readList("requests"), owner.id, date) });
});

// The business name, for the request page's title.
router.get("/:slug", function (req, res) {
  const owner = findBusiness(req.params.slug);
  if (owner === null) {
    return res.status(404).json({ errors: ["This business page does not exist."] });
  }
  res.json({ businessName: owner.businessName });
});

// A customer sends a service request (limited, so nobody can flood an owner's dashboard).
router.post("/:slug/requests", limitAttempts, function (req, res) {
  const owner = findBusiness(req.params.slug);
  if (owner === null) {
    return res.status(404).json({ errors: ["This business page does not exist."] });
  }

  const { errors, values } = checkServiceRequest(req.body, false);
  if (errors.length > 0) {
    return res.status(400).json({ errors: errors });
  }

  // Read, check and save with no await in between, so two customers can't both get the slot.
  const requests = store.readList("requests");
  if (findSlotConflict(requests, owner.id, values.preferredDate, values.preferredSlot) !== null) {
    return res.status(409).json({ errors: ["That time slot is already booked. Please choose another one."] });
  }

  // Owner, status and notes are set here, never taken from the browser.
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const request = {
    id: id,
    ownerId: owner.id,
    reference: id.slice(0, 8).toUpperCase(), // short number to give the customer
    customerName: values.customerName,
    email: values.email,
    phone: values.phone,
    trade: values.trade,
    problem: values.problem,
    preferredDate: values.preferredDate,
    preferredSlot: values.preferredSlot,
    status: "New",
    notes: "",
    createdAt: now,
    updatedAt: now,
  };

  requests.push(request);
  store.writeList("requests", requests);

  res.status(201).json({ reference: request.reference });
  // After the answer, not awaited: a slow or failed email never changes it.
  notify.requestReceived(owner, request);
});

module.exports = router;
