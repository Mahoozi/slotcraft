// scripts/seed.js
// Fills data/ with FAKE demo data (npm run seed). Replaces users.json and requests.json.

const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const store = require("../lib/store");

// A date "days" from today, as "YYYY-MM-DD".
function daysFromToday(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function makeOwner(name, email, businessName, slug) {
  return {
    id: crypto.randomUUID(),
    name: name,
    email: email,
    businessName: businessName,
    slug: slug,
    passwordHash: bcrypt.hashSync("demo12345", 10),
    createdAt: new Date().toISOString(),
  };
}

// minutesAgo spreads out the createdAt times so "newest first" is visible.
// when: [date, slot], or ["", ""] for no preferred time.
function makeRequest(owner, minutesAgo, customerName, email, phone, trade, problem, when, status, notes) {
  const id = crypto.randomUUID();
  const created = new Date(Date.now() - minutesAgo * 60 * 1000).toISOString();
  return {
    id: id,
    ownerId: owner.id,
    reference: id.slice(0, 8).toUpperCase(),
    customerName: customerName,
    email: email,
    phone: phone,
    trade: trade,
    problem: problem,
    preferredDate: when[0],
    preferredSlot: when[1],
    status: status,
    notes: notes,
    createdAt: created,
    updatedAt: created,
  };
}

const rapid = makeOwner("Maya Fake", "owner@rapid.test", "Rapid Plumbing", "rapid-plumbing");
const nord = makeOwner("Leo Fake", "owner@nord.test", "Nord Heating", "nord-heating");

// Sam's slot stays taken, so the demo can show a refused double booking.
const demoSlot = [daysFromToday(2), "10:00-12:00"];

const requests = [
  makeRequest(rapid, 30, "Sam Example", "sam@example.com", "514-555-0101", "Plumbing",
    "Kitchen sink drains very slowly and smells bad.", demoSlot, "New", ""),
  makeRequest(rapid, 90, "Alex Sample", "alex@example.com", "438-555-0102", "Plumbing",
    "Water heater makes a loud banging noise every morning.", [daysFromToday(3), "13:00-15:00"], "Contacted",
    "Left a voicemail. Call back after 5 pm."),
  makeRequest(rapid, 300, "Jordan Test", "jordan@example.com", "514-555-0103", "Not sure",
    "Water stain spreading on the basement ceiling.", [daysFromToday(1), "08:00-10:00"], "Scheduled",
    "Visit booked for 9:00."),
  makeRequest(rapid, 2000, "Robin Demo", "robin@example.com", "450-555-0104", "Plumbing",
    "Toilet keeps running after every flush.", ["", ""], "Completed", "Replaced the flapper."),
  makeRequest(nord, 45, "Casey Fake", "casey@example.com", "514-555-0201", "HVAC",
    "Furnace starts but shuts off after about 30 seconds.", [daysFromToday(1), "10:00-12:00"], "New", ""),
  makeRequest(nord, 600, "Taylor Mock", "taylor@example.com", "438-555-0202", "HVAC",
    "Heat pump blows cold air in heating mode.", [daysFromToday(4), "15:00-17:00"], "Scheduled", "Bring a new filter."),
];

store.writeList("users", [rapid, nord]);
store.writeList("requests", requests);

console.log("Seeded FAKE demo data.");
console.log("  owner@rapid.test / demo12345  -> public page /r/rapid-plumbing");
console.log("  owner@nord.test  / demo12345  -> public page /r/nord-heating");
console.log(`Booked for the demo: rapid-plumbing ${demoSlot[0]} ${demoSlot[1]}`);
