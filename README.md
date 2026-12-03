# SlotCraft

SlotCraft is an online receptionist for small plumbing and HVAC businesses. Each business gets a public page, `/r/<its-name>`, where customers describe their problem, can book a free time slot, and get a reference number, without creating an account. The owner registers, logs in and manages every request on a private dashboard: search, filter, see totals by status, add, edit and delete.

- **Course:** SOEN 287 (Web Programming), Fall 2026
- **Team:** Yusuf Almahoozi (GitHub `Mahoozi`) and François Moubarak (Franko)
- **Live:** **https://slotcraft-production.up.railway.app**

## Live demo

SlotCraft is live on [Railway](https://railway.com): **https://slotcraft-production.up.railway.app**

- **Customer side (no login):** https://slotcraft-production.up.railway.app/r/rapid-plumbing
- **Owner dashboard:** https://slotcraft-production.up.railway.app/login.html with `owner@rapid.test` / `demo12345` (or `owner@nord.test` / `demo12345`)

All the data on the live site is **fake demo data**, and anyone can use the demo accounts, so don't enter real personal information.

**How it's hosted:**
- The same code, started with `npm run start:prod`.
- `data/` is on a persistent volume (`DATA_DIR=/data`), so requests and accounts survive restarts. Sessions are kept in memory, so everyone is logged out when the app restarts.
- Emails are saved to the outbox on the server instead of being sent.
- The graded version is the `final` tag. To run it yourself, see [Run it](#run-it).

## Tech stack

- **Browser:** HTML5, one CSS stylesheet (mobile first, CSS grid), plain JavaScript (DOM and `fetch`). No front-end framework and no build step.
- **Server:** Node.js and Express, with `express-session` (login sessions), `bcryptjs` (password hashing), `dotenv` (reads `.env`) and `nodemailer` (email notifications).
- **Storage:** two JSON files in `data/`. No database.
- **Tests:** Node's built-in test runner (`node:test`) and `fetch`. No test libraries.

## Features

- **Public request page** for each business at `/r/<slug>` (for example `/r/rapid-plumbing`). No login. Each field is checked as soon as the customer leaves it, and a valid request gets an 8-character reference number.
- **Owner accounts:** register and log in. Passwords are stored only as bcrypt hashes. Registering creates the business's public page address from its name.
- **Dashboard (CRUD)** at `/dashboard`, login required: list, add (for example, a customer who phoned), edit (status and private notes included) and delete requests.
- **Time slots, no double booking:** a request can ask for a date and one of four slots (8–10 am, 10 am–12 pm, 1–3 pm, 3–5 pm). Once a slot is booked for a business, the form shows it as "(booked)" and the server refuses it with 409, for customers and owners alike.
- **Email notifications:** the customer gets a ticket email with their reference, the owner gets an alert for each new customer request, and the customer is told when the status, date or slot changes or the request is cancelled. With no mail server set, the emails are saved as text files in `data/outbox/`.
- **Live search, filters and totals:** search by name, phone, email, problem or reference; filter by status and trade; counts per status. All of it updates without reloading the page.
- **Each owner sees only their own requests.** Another owner's request answers "not found".
- **Server-side validation** of every form, with clear messages.
- **Rate limits:** login, register and the customer form allow 10 attempts per 10 minutes per IP address, which slows down password guessing and spam.
- **Graceful errors:** JSON error lists for the API, a friendly 404 page, a message when the server can't be reached. Bad input never crashes the server.
- **Responsive design** from 360 px phones to wide screens, a printable ticket for the customer, and a copy button for the owner's public link.

## Run it

You need [Node.js](https://nodejs.org) 22 or newer.

```bash
npm install
cp .env.example .env      # Windows: copy .env.example .env
```

Open `.env` and set `SESSION_SECRET` to any long random string. Then:

```bash
npm run seed              # FAKE demo data (replaces data/users.json and data/requests.json)
npm start                 # open http://localhost:3000
```

Run the tests (they start their own server on a free port with a temporary data folder, so they never touch `data/`):

```bash
npm test
```

Production-style run (no error details in the console; refuses to start without `SESSION_SECRET`):

```bash
npm run start:prod
```

### Environment variables (`.env`)

| Variable | Needed | Purpose |
|---|---|---|
| `PORT` | no (default 3000) | port the server listens on |
| `SESSION_SECRET` | yes in production | signs the session cookie |
| `NODE_ENV` | no | `production` does the same as `npm run start:prod` |
| `DATA_DIR` | no (default `data/`) | folder for the JSON files; the tests set it to a temporary folder |
| `RATE_LIMIT_MAX` | no (default 10) | attempts allowed per IP address on login, register and the customer form, in each window |
| `RATE_LIMIT_WINDOW_MS` | no (default 600000 = 10 minutes) | length of that window, in milliseconds |
| `SMTP_HOST` | no | mail server for real emails; without it, emails are saved in `data/outbox/` |
| `SMTP_PORT` | no (default 587) | mail server port (587 upgrades to TLS with STARTTLS; 465 uses TLS from the start) |
| `SMTP_USER`, `SMTP_PASS` | no | mail server login, if it needs one |
| `MAIL_FROM` | no (default `SlotCraft <no-reply@slotcraft.test>`) | the sender shown on every email |

### Emails

You don't need a mail account. Without `SMTP_HOST`, every email is written to `data/outbox/` as a text file named `<ISO time>-<reference>-<kind>.txt`, with `-` instead of `:` in the time (for example `2026-12-02T15-04-05.123Z-6DD76FA6-ticket.txt`), with a `To:` line, a `Subject:` line, a blank line and the message. The kinds are `ticket` (to the customer), `owner-new` (to the owner), `update` and `cancelled` (to the customer).

To see real emails arrive, use a test inbox such as [Mailtrap](https://mailtrap.io) or [Ethereal](https://ethereal.email): copy its SMTP host, port, user and password into `.env` (the lines are already in `.env.example`, commented out) and restart the server. A mail server that is down or refuses the email never changes what the customer or owner sees: the error is only logged as "Email not sent: …" (and not at all in production), and that email is lost: there is no retry.

## Demo accounts

Created by `npm run seed`. **All the data is fake.**

| Email | Password | Business | Public page |
|---|---|---|---|
| `owner@rapid.test` | `demo12345` | Rapid Plumbing (4 requests) | `/r/rapid-plumbing` |
| `owner@nord.test` | `demo12345` | Nord Heating (2 requests) | `/r/nord-heating` |

**Demo tip:** the rate limit counts every attempt, right or wrong. After 10 logins in 10 minutes from the same computer, even the right password gets "Too many attempts. Try again in a few minutes." Wait for the window to end, or stop the server and start it again (the counters are kept in memory), for example with `RATE_LIMIT_MAX=100` in `.env`.

## Folder map

```
slotcraft/
├─ server.js            app setup, page routes, API mounts, 404 and error handler
├─ package.json         scripts: start, start:prod, seed, test; needs Node 22 or newer (engines)
├─ .env.example         every environment variable, with a safe example value
├─ lib/
│  ├─ store.js          the only code that reads and writes data/*.json
│  ├─ validate.js       server-side checks for every form; the time slots (SLOTS)
│  ├─ booking.js        finds a slot conflict (409) and lists a day's free slots
│  ├─ mailer.js         sends one email by SMTP, or saves it in data/outbox/
│  ├─ notify.js         the four emails: ticket, owner alert, update, cancelled
│  ├─ auth-check.js     login guards for API routes (401) and pages (redirect)
│  └─ rate-limit.js     attempts per IP address on login, register and the customer form (429)
├─ routes/
│  ├─ auth.js           /api/auth: register, login, logout, me
│  ├─ public.js         /api/public: the customer side, no login
│  └─ requests.js       /api/requests: the owner's CRUD, login required
├─ pages/               HTML sent by a route
│  ├─ dashboard.html    login required
│  ├─ request.html      the public page for every business (/r/:slug)
│  └─ 404.html
├─ public/              sent as is
│  ├─ index.html        home page
│  ├─ login.html, register.html
│  ├─ css/style.css     the only stylesheet; design tokens at the top
│  ├─ fonts/            the Inter font (woff2) and its licence, OFL.txt
│  ├─ images/           home page photos (CC0) and their sources, CREDITS.txt
│  └─ js/               common.js (shared helpers) + one script per page (home.js: booking demo and motion)
├─ scripts/seed.js      fake demo data (npm run seed)
├─ tests/               helpers.js + auth, registration, public, requests, edge-cases, security, rate-limit,
│                       booking, email, notify-wiring (*.test.js)
└─ data/                users.json, requests.json, outbox/ (created at runtime, not in Git)
```

`ARCHITECTURE.md` has the full structure, the coding rules and the design system.

## Data model

`data/users.json` is an array of owners:

```json
{
  "id": "a random UUID",
  "name": "Maya Fake",
  "email": "owner@rapid.test",
  "businessName": "Rapid Plumbing",
  "slug": "rapid-plumbing",
  "passwordHash": "$2a$10$...",
  "createdAt": "2026-12-01T15:00:00.000Z"
}
```

`data/requests.json` is an array of service requests:

```json
{
  "id": "a random UUID",
  "ownerId": "the id of the owner it belongs to",
  "reference": "6DD76FA6",
  "customerName": "Sam Example",
  "email": "sam@example.com",
  "phone": "514-555-0101",
  "trade": "Plumbing",
  "problem": "Kitchen sink drains very slowly and smells bad.",
  "preferredDate": "2026-12-03",
  "preferredSlot": "10:00-12:00",
  "status": "New",
  "notes": "",
  "createdAt": "2026-12-01T15:00:00.000Z",
  "updatedAt": "2026-12-01T15:00:00.000Z"
}
```

- `trade` is one of `Plumbing`, `HVAC`, `Not sure`.
- `status` is one of `New`, `Contacted`, `Scheduled`, `Completed`.
- `preferredDate` is `YYYY-MM-DD` or `""` (optional).
- `preferredSlot` is one of `08:00-10:00`, `10:00-12:00`, `13:00-15:00`, `15:00-17:00`, or `""`. A date and a slot go together: both or neither. Older requests saved without it are read as `""`.
- Two requests of the same owner can't share a date and a slot, whatever their status. Deleting a request frees its slot.
- `reference` is the first 8 characters of the id, in capitals.
- `notes` are private: only the owner sees them.

## API

Every answer is JSON. An error is `{ "errors": ["message", ...] }`.

| Method | Route | Login | Purpose | Main status codes |
|---|---|---|---|---|
| POST | `/api/auth/register` | no | Create an owner account, and log in | 201, 400, 409 (email taken), 429 |
| POST | `/api/auth/login` | no | Log in | 200, 400, 401, 429 |
| POST | `/api/auth/logout` | no | Log out (ends the session) | 200 |
| GET | `/api/auth/me` | yes | The logged-in owner's name, email, business and slug | 200, 401 |
| GET | `/api/public/:slug` | no | The business name for the public page | 200, 404 |
| GET | `/api/public/:slug/slots?date=YYYY-MM-DD` | no | Which of the 4 slots are free that day (availability only) | 200, 400, 404 |
| POST | `/api/public/:slug/requests` | no | A customer sends a request; answers with its reference | 201, 400, 404, 409 (slot taken), 429 |
| GET | `/api/requests` | yes | My requests, newest first | 200, 401 |
| POST | `/api/requests` | yes | Add a request | 201, 400, 401, 409 (slot taken) |
| PUT | `/api/requests/:id` | yes | Edit one of my requests | 200, 400, 401, 404, 409 (slot taken) |
| DELETE | `/api/requests/:id` | yes | Delete one of my requests | 200, 401, 404 |

409 on a request means the slot is already booked: `{ "errors": ["That time slot is already booked. Please choose another one."] }`. The input is checked first (400), then the slot (409), then the request is saved.

The slots route answers `{ "date": "2026-12-04", "slots": [{ "slot": "08:00-10:00", "available": true }, ...] }` with all 4 slots in order, a missing or impossible date gives 400 "Enter a real date.", and an unknown business gives 404.

429 means too many attempts: `{ "errors": ["Too many attempts. Try again in a few minutes."] }`, with a `Retry-After` header giving the seconds left. Any API route can also answer 400 ("The data sent was not valid JSON.", or "The request could not be read." for a broken address or an unsupported charset), 413 (the body is over 20 kb) or 500 (server error). An unknown `/api/...` path answers 404 `{ "errors": ["Not found."] }`.

**Pages:** `/` (home), `/login.html`, `/register.html`, `/r/:slug` (public request page), `/dashboard` (logged out, or the account no longer exists: redirected to `/login.html`). Any other address shows the 404 page.

## Security notes

- **Passwords:** hashed with bcrypt (cost 10, random salt) in `routes/auth.js`. Only the hash is stored, and it is never sent to the browser. Passwords are limited to 72 bytes, the most bcrypt reads (an accented letter or emoji takes 2 to 4 bytes). A wrong password and an unknown email get the same message, and an unknown email is still checked against a dummy hash so it takes as long: neither the message nor the response time tells who has an account.
- **Sessions:** `express-session` keeps the user id on the server; the browser only gets a random session id. The id is replaced at login and registration (`req.session.regenerate`) against session fixation, and destroyed at logout. A session whose account no longer exists gets 401 (or the login page) and is destroyed.
- **Cookie:** `httpOnly` (page scripts can't read it), `sameSite: "lax"` (not sent with forms posted from other sites), `secure: "auto"` (marked Secure when the site is served over HTTPS), expires after 2 hours.
- **Rate limits** (`lib/rate-limit.js`): login, register and the customer form allow `RATE_LIMIT_MAX` attempts (default 10) per IP address and route in each `RATE_LIMIT_WINDOW_MS` window (default 10 minutes). Over the limit: 429 with `Retry-After`. The counters are in memory, so a restart clears them.
- **Security headers** on every response: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` (no other site can show our pages in a frame, against clickjacking), `Referrer-Policy: same-origin`. `X-Powered-By` is turned off so the framework isn't advertised.
- **Isolation:** the owner id always comes from the session, never from the browser. Each lookup matches the request id **and** the owner id (`findMyRequestIndex` in `routes/requests.js`), so another owner's request answers 404, not 403, which would confirm that it exists. Customers can't set a status or an owner: the owner comes from the page address and the status always starts as `New`.
- **XSS:** user text is always shown with `textContent`, never `innerHTML`. A name like `<script>alert("XSS")</script>` shows as plain text.
- **Input:** every form is checked again on the server (`lib/validate.js`): lengths, email and phone patterns, text only (a number or list gives 400), trades, statuses and time slots from a fixed list, a date and a slot both or neither, real calendar dates, no past dates for customers (the server accepts its own "yesterday", because a customer in another time zone can still be on that day).
- **Double booking:** checked on the server (`findSlotConflict()` in `lib/booking.js`), never trusted to the browser, where the "(booked)" options are only a convenience. Each route reads the requests, checks the slot and saves with synchronous calls and no `await` in between. Node runs one piece of JavaScript at a time, so two customers sending the same slot at the same moment can't both pass the check: the second one gets 409.
- **Slots API:** `GET /api/public/:slug/slots` returns only the 4 slots and `true` or `false` for each. No names, emails, ids or references, so a stranger learns only that a slot is taken.
- **Emails:** plain text only, so nothing in them can run. Subjects contain only the reference and the business name, never text a customer typed, so a name with a line break can't add a header such as `Bcc:` (header injection); `lib/mailer.js` also strips line breaks from the address and subject. Emails are sent after the answer, and a failure is caught and logged, so it never changes the HTTP answer or crashes the server. The SMTP password lives only in `.env`.
- **Body limit:** request bodies over 20 kb are refused with 413.
- **Error handler** (`server.js`): bad JSON gives 400, too large gives 413, any other mistake in the request itself gives 400 "The request could not be read.", anything else gives a generic 500 message. Error details are printed on the server only, and not at all in production.
- **Secrets:** `SESSION_SECRET` lives only in `.env`, which is git-ignored, like `data/`. `npm run start:prod` refuses to start without it.
- **Safe writes:** `lib/store.js` writes a temporary file, flushes it to disk (`fsync`) and then renames it, so a crash or power cut mid-write never leaves half a file. A broken data file gives a 500 instead of being overwritten with an empty list.

## Limitations

- **Dashboard link in the owner's email:** the new-request alert says "Open your dashboard to manage it: /dashboard". The link is relative, because the server doesn't know its public address, so mail apps don't make it clickable.
- **No retry for emails:** an email that fails (mail server down) is logged and dropped.
- **One server only:** the rate-limit counters are in memory, and the double-booking check relies on one Node process handling one request at a time. Several servers would need a shared store or a database lock.
- **Rate limit on the live site:** Railway puts the app behind its own proxy, and the app doesn't set Express's `trust proxy`, so every visitor looks like the same IP address. To avoid locking everyone out together, the live site runs with `RATE_LIMIT_MAX=1000`. The proper fix is `app.set("trust proxy", 1)` in `server.js`.

## Design

Full-width navy bands, white cards, one blue for actions, and one memorable thing: the **ticket stub** in signal yellow with the reference number. Each status is a coloured tag that also shows the word, so colour is never the only signal. The product drawings on the home page are HTML and CSS with fake data. The booking one works as a small demo, but sends nothing.

- **Tokens:** every colour, font size, space, radius and shadow is a CSS variable in `:root` at the top of `public/css/style.css`. No hex colours anywhere else.
- **Font:** [Inter](https://rsms.me/inter/), under the SIL Open Font License 1.1 (`public/fonts/OFL.txt`). We host the file ourselves, so no request goes to another site.
- **Photos:** four CC0 (public domain) photos from rawpixel.com, hosted in `public/images/`. Sources are in `CREDITS.txt`.
- **Responsive:** mobile first, with wider layouts at 48rem and 64rem. On phones each dashboard row is a card; from 48rem it is a table. Checked at 360, 390, 768 and 1280 px.
- **Accessibility:** a "Skip to main content" link on every page, a `<label>` for every input, field errors linked with `aria-describedby` and `aria-invalid`, message boxes with `role="alert"`, a visible focus outline everywhere (white on navy), focus moved to the message or the thank-you heading after sending, saving or deleting (and back to the opening button on *Cancel*), long names that wrap instead of widening the page, and all motion turned off under `prefers-reduced-motion: reduce`.

`ARCHITECTURE.md` section 6 has the full design system.

## Tests

`npm test` runs 82 tests with Node's test runner. Each test file starts the real server on a free port with a temporary data folder, sends real HTTP requests, and deletes the folder at the end. The rate limit is set high for every file except `rate-limit.test.js`. No test sends a real email: without `SMTP_HOST`, emails go to the temporary folder's `outbox/`.

- **`tests/auth.test.js`** (11): register (201, public info only, cookie), bcrypt hash stored and no plain password, empty registration (400), duplicate email even in capitals (409), different slugs for the same business name, same 401 for a wrong password and an unknown email, empty login (400), `me` logged out (401), a new session id at login, the old cookie dead after logout, `/dashboard` redirects to login when logged out (302) and loads when logged in (200).
- **`tests/registration.test.js`** (3): a 7-character password is rejected and 8 accepted, a 61-character name is rejected and 60 accepted, a business name of only symbols gets the slug `business`, then `business-2`.
- **`tests/public.test.js`** (11): business name for a slug, `/r/<slug>` page served, unknown slug (404), empty request (400 with 5 errors), valid request (201 and an 8-character reference), customer can't set status or owner, a date that doesn't exist, a past date, bad JSON (400), body over 20 kb (413), unknown API path (JSON 404) and unknown page (404 page).
- **`tests/requests.test.js`** (7): every route needs a login (401), full create, read, update, delete, the owner comes from the session, owner B can't see, edit or delete owner A's request (404), unknown id (404), a status not in the list (400), the owner may log a past date.
- **`tests/edge-cases.test.js`** (8): a broken `requests.json` (not JSON, or not an array) gives 500 and the file is kept, numbers, lists and objects instead of text (400 on every form), a body that is a list, number or text (400), PUT ignores `id`, `ownerId`, `reference` and `createdAt`, a session whose user was removed (401), `start:prod` without `SESSION_SECRET` exits with an error.
- **`tests/security.test.js`** (8): security headers and no `X-Powered-By`, cookie `HttpOnly` and `SameSite=Lax` (not `Secure` over plain HTTP), a broken %-code or an unsupported charset (400), an unknown email still runs the password check, an account with no hash (401), a password over 72 bytes, a customer may pick the server's yesterday but not earlier.
- **`tests/rate-limit.test.js`** (4, with a limit of 3): the 4th quick login gives 429 with the message, register and the customer form have their own counters, GET routes and `/api/requests` are never limited, attempts work again after the window.
- **`tests/booking.test.js`** (13): the same owner and slot twice gives 201 then 409 with the message, another owner can book the same slot, the same owner can book another slot or day, owner POST and PUT into a taken slot give 409 while a PUT keeping its own slot gives 200, a deleted request frees its slot, a date without a slot (or the reverse) and a slot not in the list or not text give 400, requests with no date and slot never conflict, the slots API lists the 4 slots in order with the taken one unavailable and no customer data, a bad or missing date gives 400 and an unknown business 404, and old requests without `preferredSlot` read as no slot.
- **`tests/email.test.js`** (12): calls the email functions directly. A new request writes a `ticket` for the customer and an `owner-new` for the owner with the right address, subject, reference, business and slot; the file name is `<ISO time>-<reference>-<kind>.txt` with no colons; no date and slot says "no preferred time"; `{ notifyOwner: false }` writes only the ticket; a status, date or slot change writes one `update`, a notes-only edit writes nothing; a delete writes `cancelled`; customer text with `\r\n` never adds a header line, and `sendMail` strips line breaks from To and Subject; the outbox folder is created when missing; an unreachable mail server and bad input never make it throw or reject.
- **`tests/notify-wiring.test.js`** (5): the same emails through the real routes: a customer request (ticket and owner alert), an owner POST (ticket only), a notes-only edit (nothing) then a status change (update), a delete (cancelled); and with a dead mail server (`SMTP_HOST=127.0.0.1`, `SMTP_PORT=1`) the answers are unchanged and the server keeps answering.
