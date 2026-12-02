# SlotCraft demo guide

How to give the live demo (about 5 minutes) and answer the oral-defense questions. Every step, message and file name below is what the app on `main` does.

## Setup (2 minutes)

1. In the project folder (after `npm install` and `cp .env.example .env`, see the README):
   ```bash
   npm run seed
   npm start
   ```
   The terminal shows `SlotCraft running at http://localhost:3000`.
2. **Window A** (normal window): `http://localhost:3000/login.html`, log in as `owner@rapid.test` / `demo12345`. You land on the dashboard: "Showing 4 of 4 requests", totals 1 New, 1 Contacted, 1 Scheduled, 1 Completed.
3. **Window B** (private window, so it has no session): `http://localhost:3000/r/rapid-plumbing`. The title reads "Request service from Rapid Plumbing".
4. In the editor, open `lib/validate.js`, `routes/auth.js`, `routes/requests.js`, `public/js/dashboard.js` and `lib/store.js`.

## The demo (about 5 minutes)

1. **Public page, no login (window B).**
   - Type `sam@` in *Email* and press Tab: "Enter a valid email address." appears under the field and the border turns red. Finish the address: the message disappears as you type.
   - Fill in the rest (phone like `514-555-0199`, a trade, a problem of at least 10 characters; the date is optional) and click *Send request*.
   - The form is replaced by "Thank you, your request was sent!" and an 8-character reference number on a yellow ticket stub.
2. **Server-side validation (window B).** Press F12, open the console and run:
   ```js
   sendToServer("POST", "/api/public/rapid-plumbing/requests", {}).then(r => console.log(r.status, r.data))
   ```
   The server answers `400` with 5 messages, one per field. Say: "the browser checks are for convenience; the server checks are the real protection."
3. **Read, search, filter, totals (window A).** Refresh: the new request is at the top with a *New* tag, and the totals show 2 New. Type `robin` in *Search*: only Robin Demo's row stays and the line reads "Showing 1 of 5 requests". Clear it, then pick *Scheduled* in the *Status* filter. Nothing reloads.
4. **Update.** Click *Edit* on the new request. Change *Status* to *Scheduled*, add a private note, click *Save*. "Request saved." appears and the totals change. Refresh the page to show the server kept it (it is in `data/requests.json`).
5. **Create and delete.** Click *Add a request* (for example, a customer who phoned) and save it. Then click *Delete* on it and confirm "Delete the request from <name>? This cannot be undone.": "Request deleted." appears.
6. **XSS (window B).** Open `/r/rapid-plumbing` again and send a request whose name is `<script>alert("XSS")</script>`. Refresh window A: the name shows as plain text and no popup opens.
7. **Isolation.**
   - In window A's console, run `allRequests[0].id` and copy the id.
   - Click *Log out*, then log in as `owner@nord.test` / `demo12345`: only Nord Heating's 2 requests are listed.
   - In the console, run `sendToServer("DELETE", "/api/requests/<the copied id>").then(r => console.log(r.status, r.data))`: `404` and "Request not found.". Another owner's request looks like it doesn't exist.
8. **Protected page and errors.**
   - Click *Log out*, then open `http://localhost:3000/dashboard`: you are sent to the login page.
   - Open `http://localhost:3000/nothing-here`: the "Page not found" page.
   - Optional: stop the server (Ctrl+C) and send the public form: "Cannot reach the server. Check that it is running and try again." Start it again with `npm start`.

## Where each requirement is in the code

| # | Requirement | Where | Tests |
|---|---|---|---|
| R1 | Public page, no login | `server.js` (`GET /r/:slug`), `pages/request.html`, `public/js/request.js`, `routes/public.js` | `tests/public.test.js` |
| R2 | Register and login, bcrypt | `routes/auth.js`: `bcrypt.hashSync` (register), `bcrypt.compareSync` (login) | `tests/auth.test.js` |
| R3 | Sessions, protected dashboard and API | `server.js` (`express-session`), `startSession()` in `routes/auth.js`, `lib/auth-check.js` | `tests/auth.test.js`, `tests/requests.test.js` ("every route needs a login") |
| R4 | Dashboard CRUD | `routes/requests.js` (GET, POST, PUT, DELETE), `public/js/dashboard.js` | `tests/requests.test.js` |
| R5 | Each owner sees only their own data | `findMyRequestIndex()` in `routes/requests.js`: request id AND the owner id from the session | `tests/requests.test.js`, `tests/public.test.js` |
| R6 | Server-side validation | `lib/validate.js` | all three test files |
| R7 | JSON files, safe writes | `lib/store.js`: `readList()`, `writeList()` (temp file, then rename) | indirect, every test |
| R8 | Dynamic DOM feature | `showRequests()`, `matchesFilters()`, `updateTotals()` in `public/js/dashboard.js`; `liveCheck()` in `public/js/common.js` | none (browser code) |
| R9 | Semantic, accessible, responsive, one stylesheet | `header`/`nav`/`main`/`section`, `<label for>` on every input; `public/css/style.css` | none |
| R10 | Graceful errors | error handler at the bottom of `server.js`; `sendToServer()` in `public/js/common.js`; `pages/404.html` | `tests/public.test.js` (bad JSON, 413, 404s) |
| R11 | No secrets in code | `.env` (git-ignored), `.env.example`, `npm run start:prod` | none |
| R12 | Much better frontend | `ARCHITECTURE.md` section 6, tokens in `style.css` | none |
| R13 | Small commits | `git log` on `main` | |
| R14 | README, demo, report | `README.md`, this file | |

## Questions to expect

**What does bcrypt do?** It turns the password into a hash, with a random salt and a cost of 10. Only the hash is saved. At login, `bcrypt.compareSync` hashes the attempt the same way and compares the two. Two users with the same password get different hashes because the salts differ.

**Why is the login error the same for a wrong email and a wrong password?** So nobody can use the login form to find out which emails have accounts. Both give 401 "Email or password is incorrect."

**How does a session work here?** `express-session` stores `userId` on the server and gives the browser only a random session id in an `httpOnly` cookie. Each request sends the cookie back, and `requireLoginApi` checks `req.session.userId`.

**Why `regenerate()` at login?** It gives a brand-new session id after login, so an id planted before login (session fixation) is useless.

**How does isolation work?** The owner id comes from the session, which the server set at login. It never comes from the browser. Every lookup matches the request id **and** that owner id, so another owner's request answers 404.

**Why 404 and not 403?** 403 would confirm that the request exists. 404 tells nothing.

**Can a customer set the status or send a request to another business?** No. The server builds the request itself: the owner comes from the slug in the address, the status is always `New`, and any `status` or `ownerId` in the body is ignored.

**Why `textContent` and not `innerHTML`?** `innerHTML` would turn a customer's `<script>` or `<img onerror=...>` into real HTML that runs in the owner's browser (XSS). `textContent` always shows it as plain text.

**Why validate in the browser and again on the server?** The browser checks are for quick feedback and can be skipped (for example with the console). The server checks in `lib/validate.js` are the real protection.

**How do search and filters work without reloading?** `loadRequests()` gets the owner's requests once. Each keystroke or filter change calls `showRequests()`, which empties the table and rebuilds only the rows that pass `matchesFilters()`, then updates the count and the totals.

**Why write a temporary file and then rename it?** A rename happens all at once. If the app stops in the middle of writing, the real file is still the old, complete version.

**What if two requests save at the same time?** Each route reads, changes and writes the file with synchronous calls and no `await` in between. Node runs one piece of JavaScript at a time, so two saves can't mix.

**What happens with bad input?** Wrong types become `""` (`clean()`), bad JSON gets 400, bodies over 20 kb get 413, and a broken data file gets a 500 "try again" instead of being overwritten. The server keeps running in every case.

**Which date edge cases do you handle?** A date must match `YYYY-MM-DD` and be a real day: `2027-02-30` is rejected by `isRealDate()`. Customers can't pick a past date; the owner can, to log a past job.

**How is the public page address made?** `makeSlug()` in `routes/auth.js` lowercases the business name and turns every run of other characters into one `-`: "Rapid Plumbing" becomes `rapid-plumbing`. If it is taken, it adds `-2`, `-3`, and so on.

**What happens when the session expires on the dashboard?** The API answers 401, and `goToLoginIfLoggedOut()` in `dashboard.js` sends the owner to the login page.

**Why do you never set `display` in CSS on things you hide?** We hide with the HTML `hidden` attribute. A CSS `display` rule on the same element would override it and the element would never hide.

## Likely live changes

**Add a status, for example "Cancelled":**
1. `lib/validate.js`: add it to `STATUSES`.
2. `public/js/dashboard.js`: add it to `STATUSES` and to the `counts` object in `updateTotals()`.
3. `pages/dashboard.html`: add an `<option>` to `status-filter` and to `status`, and a totals line with `id="count-Cancelled"`.
4. `public/css/style.css`: a `.tag-cancelled` rule using tokens.

**Add a field to a request, for example an address:**
1. `lib/validate.js`: read it, clean it and check it in `checkServiceRequest()`.
2. `routes/public.js` and `routes/requests.js`: copy it into the saved object (POST) and the update (PUT).
3. `pages/request.html` and `pages/dashboard.html`: a labelled input with an error `<p>`.
4. `public/js/common.js`: add the id to `customerFieldIds`, a case in `checkCustomerField()`, and the value in `readCustomerFields()`.
5. `public/js/dashboard.js`: fill it in `fillEditor()`. Optionally `scripts/seed.js` and the README data model.

**Change a message:** server messages are in `lib/validate.js` and the routes; the same live messages are copied in `public/js/common.js`. Change both.
