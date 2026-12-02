// lib/booking.js
// Time-slot rules: one request per owner, date and slot.

const { SLOTS } = require("./validate");

// The owner's other request already in this date and slot, or null.
// ignoreId: the request being edited, so its own current slot does not count.
function findSlotConflict(requests, ownerId, date, slot, ignoreId) {
  if (date === "" || slot === "") {
    return null; // no preferred time never conflicts
  }
  for (const request of requests) {
    if (request.ownerId === ownerId && request.id !== ignoreId &&
        request.preferredDate === date && request.preferredSlot === slot) {
      return request;
    }
  }
  return null;
}

// Every slot of that day, in SLOTS order, with only whether it is free.
function slotsFor(requests, ownerId, date) {
  return SLOTS.map(function (slot) {
    return { slot: slot, available: findSlotConflict(requests, ownerId, date, slot) === null };
  });
}

module.exports = { findSlotConflict, slotsFor };
