// routes/public.js
// The customer side (no login): GET /api/public/:slug and POST /api/public/:slug/requests.

const express = require("express");
const crypto = require("crypto");
const store = require("../lib/store");
const { checkServiceRequest } = require("../lib/validate");
const { limitAttempts } = require("../lib/rate-limit");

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
    status: "New",
    notes: "",
    createdAt: now,
    updatedAt: now,
  };

  const requests = store.readList("requests");
  requests.push(request);
  store.writeList("requests", requests);

  res.status(201).json({ reference: request.reference });
});

module.exports = router;
