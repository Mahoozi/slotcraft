// lib/rate-limit.js
// Limits how often one IP address can use a route (slows down password guessing and spam).

// Defaults: 10 attempts per 10 minutes. Both can be changed in .env.
const MAX_ATTEMPTS = Number(process.env.RATE_LIMIT_MAX) || 10;
const WINDOW_MS = Number(process.env.RATE_LIMIT_WINDOW_MS) || 10 * 60 * 1000;

// "IP + route" -> { count, windowStart }. Kept in memory, so a restart clears it.
const counters = new Map();

// Fixed window: the first attempt starts a window; when it is over, counting starts again.
function limitAttempts(req, res, next) {
  // The route pattern (e.g. /api/public/:slug/requests), so changing the slug doesn't reset the count.
  const key = req.ip + " " + req.method + " " + req.baseUrl + req.route.path;
  const now = Date.now();
  let entry = counters.get(key);
  if (entry === undefined || now - entry.windowStart >= WINDOW_MS) {
    entry = { count: 0, windowStart: now };
    counters.set(key, entry);
  }
  entry.count = entry.count + 1;

  if (entry.count > MAX_ATTEMPTS) {
    const secondsLeft = Math.ceil((entry.windowStart + WINDOW_MS - now) / 1000);
    res.set("Retry-After", String(secondsLeft));
    return res.status(429).json({ errors: ["Too many attempts. Try again in a few minutes."] });
  }
  next();
}

// Once a minute, forget windows that are over, so the map doesn't keep growing.
const cleanup = setInterval(function () {
  const now = Date.now();
  for (const [key, entry] of counters) {
    if (now - entry.windowStart >= WINDOW_MS) {
      counters.delete(key);
    }
  }
}, 60 * 1000);
cleanup.unref(); // this timer alone doesn't keep the server running

module.exports = { limitAttempts };
