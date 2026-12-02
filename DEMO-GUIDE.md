# SlotCraft demo guide

How to give the live demo (about 5 minutes) and answer the oral-defense questions. Every step, message and file name below is what the app on `main` does.

## Setup (2 minutes)

1. In the project folder (after `npm install` and `cp .env.example .env`, see the README):
   ```bash
   npm run seed
   npm start
   ```
   The seed's last line is the slot it booked for the demo (Sam Example's request, 2 days from today, 10:00-12:00): `Booked for the demo: rapid-plumbing <date> 10:00-12:00`. **Write down that date.** The terminal then shows `SlotCraft running at http://localhost:3000`.

   **Start the server fresh right before the demo.** Login, register and the customer form allow 10 attempts per 10 minutes from one computer, counting right and wrong ones. After a rehearsal you may be over the limit: then even the right password gets "Too many attempts. Try again in a few minutes." until the window ends. The counters are in memory, so stopping and starting the server clears them (or set `RATE_LIMIT_MAX=100` in `.env` for rehearsals). The demo below uses 2 logins and up to 5 customer-form sends.
2. **Window A** (normal window): `http://localhost:3000/login.html`, log in as `owner@rapid.test` / `demo12345`. You land on the dashboard: "Showing 4 of 4 requests", totals 1 New, 1 Contacted, 1 Scheduled, 1 Completed.
3. **Window B** (private window, so it has no session): `http://localhost:3000/r/rapid-plumbing`. The title reads "Request service from Rapid Plumbing".
4. In the editor, open `lib/validate.js`, `lib/booking.js`, `lib/notify.js`, `routes/auth.js`, `routes/requests.js`, `public/js/dashboard.js` and `lib/store.js`, and show the `data/outbox/` folder in the file list (it appears with the first email). No `SMTP_HOST` in `.env`, so the emails are saved there as files.

## The demo (about 5 minutes)

If time runs short, skip step 7 (XSS) and the optional parts of step 9: both are answered in the questions below.

1. **Public page, no login (window B).**
   - Type `sam@` in *Email* and press Tab: "Enter a valid email address." appears under the field and the border turns red. Finish the address: the message disappears as you type.
   - Pick a date without a slot and press Tab: "Choose both a date and a time slot, or neither." Now pick the **date the seed printed**: in *Time slot*, "10 am–12 pm (booked)" is greyed out and can't be chosen. Pick a free slot instead.
   - Fill in the rest (phone like `514-555-0199`, a trade, a problem of at least 10 characters) and click *Send request*.
   - The form is replaced by "Thank you, your request was sent!", an 8-character reference number on a ticket stub with a yellow edge, "Preferred time: <the full date>, <the slot>" and "A confirmation email is on its way to <the email typed>." *Print this ticket* prints only the ticket.
2. **Emails (editor).** Open `data/outbox/`: two new files end in the reference, `…-ticket.txt` (to the customer, subject "Your request <REF> with Rapid Plumbing") and `…-owner-new.txt` (to `owner@rapid.test`, subject "New request <REF>", with the dashboard link). Say: "without a mail server they are saved as files; with `SMTP_HOST` set, the same emails really go out."
3. **Server-side checks and double booking (window B).** Press F12, open the console and run:
   ```js
   sendToServer("POST", "/api/public/rapid-plumbing/requests", {}).then(r => console.log(r.status, r.data))
   ```
   The server answers `400` with 5 messages, one per field. Then try to force the booked slot, which the page wouldn't let you pick (replace `YYYY-MM-DD` with the date the seed printed):
   ```js
   sendToServer("POST", "/api/public/rapid-plumbing/requests", { customerName: "Kim Fake", email: "kim@example.com", phone: "514-555-0199", trade: "Plumbing", problem: "Pipe under the sink is leaking.", preferredDate: "YYYY-MM-DD", preferredSlot: "10:00-12:00" }).then(r => console.log(r.status, r.data))
   ```
   `409` and "That time slot is already booked. Please choose another one." (Each send counts as one customer-form attempt for the rate limit.) Say: "the browser checks are for convenience; the server checks are the real protection."
4. **Read, search, filter, totals (window A).** Refresh: the new request is at the top with a *New* tag, and the totals show 2 New. Type `robin` in *Search*: only Robin Demo's row stays and the line reads "Showing 1 of 5 requests". Clear it, then pick *Scheduled* in the *Status* filter. Nothing reloads.
5. **Update.** Click *Edit* on the new request. In the editor, slots taken by other requests show "(booked)", but the request's own slot stays selectable. Change *Status* to *Scheduled*, add a private note, click *Save request*. The editor closes, "Request saved." appears above the dashboard (focus moves to it) and the totals change. The *Date and time* column shows the date, like "Dec 4, 2026", with the slot, like "10 am–12 pm", on the line below (or "None"). In `data/outbox/`, a new `…-update.txt` tells the customer the new status (a notes-only edit sends nothing).
6. **Create and delete.** Click *Add a request* (for example, a customer who phoned) and save it: the customer gets a ticket email, the owner no alert about their own entry. Then click *Delete* on it and confirm "Delete the request from <name>? This cannot be undone.": "Request deleted." appears, and a `…-cancelled.txt` is in the outbox.
7. **XSS (window B).** Open `/r/rapid-plumbing` again and send a request whose name is `<script>alert("XSS")</script>`. Refresh window A: the name shows as plain text and no popup opens.
8. **Isolation.**
   - In window A's console, run `allRequests[0].id` and copy the id.
   - Click *Log out*, then log in as `owner@nord.test` / `demo12345`: only Nord Heating's 2 requests are listed.
   - In the console, run `sendToServer("DELETE", "/api/requests/<the copied id>").then(r => console.log(r.status, r.data))`: `404` and "Request not found.". Another owner's request looks like it doesn't exist.
9. **Protected page and errors.**
   - Click *Log out*, then open `http://localhost:3000/dashboard`: you are sent to the login page.
   - Open `http://localhost:3000/nothing-here`: the "Page not found" page.
   - Optional: stop the server (Ctrl+C) and send the public form: "Cannot reach the server. Check that it is running and try again." Start it again with `npm start`.
   - Optional, rate limit: on the login page, keep trying a wrong password. Once 10 login attempts have been made in 10 minutes (the 2 demo logins count too), the next one, even with the right password, shows "Too many attempts. Try again in a few minutes." Restart the server to clear it.

## Where each requirement is in the code

| # | Requirement | Where | Tests |
|---|---|---|---|
| R1 | Public page, no login | `server.js` (`GET /r/:slug`), `pages/request.html`, `public/js/request.js`, `routes/public.js` | `tests/public.test.js` |
| R2 | Register and login, bcrypt | `routes/auth.js`: `bcrypt.hashSync` (register), `bcrypt.compareSync` (login) | `tests/auth.test.js`, `tests/registration.test.js` |
| R3 | Sessions, protected dashboard and API | `server.js` (`express-session`), `startSession()` in `routes/auth.js`, `lib/auth-check.js`; rate limits in `lib/rate-limit.js` | `tests/auth.test.js` (incl. the `/dashboard` redirect), `tests/requests.test.js` ("every route needs a login"), `tests/security.test.js` (cookie flags), `tests/edge-cases.test.js` (deleted user), `tests/rate-limit.test.js` |
| R4 | Dashboard CRUD | `routes/requests.js` (GET, POST, PUT, DELETE), `public/js/dashboard.js` | `tests/requests.test.js` |
| + | Time slots, no double booking | `SLOTS` in `lib/validate.js`; `findSlotConflict()`, `slotsFor()` in `lib/booking.js`; the 409 in `routes/public.js` and `routes/requests.js`; `loadSlotAvailability()` in `public/js/common.js` | `tests/booking.test.js` |
| + | Email notifications | `lib/notify.js` (the four emails), `lib/mailer.js` (`sendMail()`: SMTP or `data/outbox/`); the calls after each answer in the routes | `tests/email.test.js`, `tests/notify-wiring.test.js` |
| R5 | Each owner sees only their own data | `findMyRequestIndex()` in `routes/requests.js`: request id AND the owner id from the session | `tests/requests.test.js`, `tests/public.test.js` |
| R6 | Server-side validation | `lib/validate.js` | `tests/public.test.js`, `tests/requests.test.js`, `tests/auth.test.js`, `tests/registration.test.js` (length limits), `tests/edge-cases.test.js` (wrong types), `tests/security.test.js` (72 bytes, dates) |
| R7 | JSON files, safe writes | `lib/store.js`: `readList()`, `writeList()` (temp file, `fsync`, then rename) | `tests/edge-cases.test.js` (broken file kept, 500), and every test indirectly |
| R8 | Dynamic DOM feature | `showRequests()`, `matchesFilters()`, `updateTotals()` in `public/js/dashboard.js`; `liveCheck()` in `public/js/common.js` | none (browser code) |
| R9 | Semantic, accessible, responsive, one stylesheet | `header`/`nav`/`main`/`section`, skip link, `<label for>` on every input; `public/css/style.css` | none |
| R10 | Graceful errors | error handler at the bottom of `server.js`; `sendToServer()` in `public/js/common.js`; `pages/404.html` | `tests/public.test.js` (bad JSON, 413, 404s), `tests/edge-cases.test.js`, `tests/security.test.js` (unreadable requests) |
| R11 | No secrets in code | `.env` (git-ignored), `.env.example`, `npm run start:prod` | `tests/edge-cases.test.js` (`start:prod` without `SESSION_SECRET`) |
| R12 | Much better frontend | `ARCHITECTURE.md` section 6, tokens in `style.css` | none |
| R13 | Small commits | `git log` on `main` | |
| R14 | README, demo, report | `README.md`, this file | |

## Questions to expect

**What does bcrypt do?** It turns the password into a hash, with a random salt and a cost of 10. Only the hash is saved. At login, `bcrypt.compareSync` hashes the attempt the same way and compares the two. Two users with the same password get different hashes because the salts differ.

**Why is the login error the same for a wrong email and a wrong password?** So nobody can use the login form to find out which emails have accounts. Both give 401 "Email or password is incorrect." An unknown email is also checked against a dummy hash (`DUMMY_HASH` in `routes/auth.js`), so it takes as long as a wrong password and the response time gives nothing away either.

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

**How do you stop two customers booking the same slot at the same moment?** The server decides, not the page. In the POST and PUT routes, reading `requests.json`, `findSlotConflict()` in `lib/booking.js` and the save run one after the other with synchronous calls and no `await` in between. Node runs one piece of JavaScript at a time, so the first request finishes its check and save before the second one starts its check, and the second one finds the slot taken and gets 409. The "(booked)" options in the page are only a convenience: they can be out of date or bypassed from the console, as in step 3.

**Why 409?** 409 Conflict means the request is valid but clashes with what the server already has. 400 would say the input is wrong, but the slot is a real slot, just taken. The order is: check the input (400), then the slot (409), then save. Registering an email that already has an account gives 409 for the same reason.

**Does the slots API leak who booked?** No. `GET /api/public/:slug/slots?date=` returns only the 4 slots with `available: true` or `false`. No names, emails, ids or references, and `tests/booking.test.js` checks that.

**Why are customer names never in email subjects?** An email header ends at a line break. If a customer typed a name like `Sam\r\nBcc: someone@x.com` and it went into the subject, it could add a header and send the email to someone else (header injection). Subjects hold only the reference, which the server makes, and the business name. `lib/mailer.js` also removes line breaks from the address and subject. Customer text only goes in the plain-text body, where it can't run or add headers.

**What happens if the mail server is down?** Nothing the user sees. The route sends its HTTP answer first, then calls `notify` without `await`. `sendMail()` catches every error and logs it (not in production), and never rejects, so the 201 or 200 is already sent and the server keeps running. `tests/notify-wiring.test.js` points `SMTP_HOST` at a closed port and still gets 201. The cost: that email is lost, there is no retry queue.

**Why save emails as files when there is no mail server?** So anyone can run and test the app without a mail account or password, and the tests can read exactly what would be sent. Setting `SMTP_HOST` (for example a Mailtrap test inbox) sends the same emails for real.

**What happens with bad input?** A number, list or object where text is expected gets 400, bad JSON gets 400, a request the server can't read (a broken %-code in the address, an unsupported charset) gets 400 "The request could not be read.", bodies over 20 kb get 413, and a broken data file gets a 500 "try again" instead of being overwritten. The server keeps running in every case.

**Which date edge cases do you handle?** A date must match `YYYY-MM-DD` and be a real day: `2027-02-30` is rejected by `isRealDate()`. Customers can't pick a past date; the owner can, to log a past job. The server accepts its own "yesterday" (`earliestCustomerDate()`): a customer in another time zone can still be on that day when the server has moved on.

**How is the public page address made?** `makeSlug()` in `routes/auth.js` lowercases the business name and turns every run of other characters into one `-`: "Rapid Plumbing" becomes `rapid-plumbing`. If it is taken, it adds `-2`, `-3`, and so on.

**What happens when the session expires on the dashboard?** The API answers 401, and `goToLoginIfLoggedOut()` in `dashboard.js` sends the owner to the login page. The same happens if the session belongs to an account that no longer exists: `lib/auth-check.js` checks that the owner is still in `users.json` and destroys the session if not.

**How does the rate limit work?** `limitAttempts()` in `lib/rate-limit.js` runs before login, register and the customer form. It keeps a counter per IP address and route in a `Map`, in a fixed 10-minute window. The 11th attempt in a window gets 429 "Too many attempts. Try again in a few minutes." with a `Retry-After` header. It slows down password guessing and stops one person flooding an owner's dashboard. The counters are in memory, so a restart clears them; with several servers you would need a shared store.

**Why `X-Frame-Options: DENY`?** It stops other sites from showing our pages inside a frame. Without it, a site could put the dashboard in an invisible frame over its own buttons and trick a logged-in owner into clicking *Delete* (clickjacking). We set it in `server.js` with `X-Content-Type-Options: nosniff` and `Referrer-Policy: same-origin`, and turn off `X-Powered-By`.

**Why does focus move after saving?** The button you pressed is gone (the editor closes, or the row is deleted). Moving focus to the message box means keyboard and screen reader users hear "Request saved." and don't get lost at the top of the page.

**Why do you never set `display` in CSS on things you hide?** We hide with the HTML `hidden` attribute. A CSS `display` rule on the same element would override it and the element would never hide.

**How did you change the whole look without touching the server?** Every colour, size and space is a token in `:root`, and the pages kept their element ids, so `common.js`, `dashboard.js` and the API calls work as before. The tests prove the server side.

**Why host the font yourselves?** No request goes to another site, it works offline, and it isn't a new package. The licence file ships with it.

**Why does `home.js` add the `.reveal` class, and not the HTML?** So without JavaScript, or with reduced motion, nothing starts out of place. The motion is an extra.

**Does *Send request* on the home page send something?** No. It is a small demo in `home.js`: `pickSlot()` marks the chosen slot with `aria-pressed`, and the button shows an example ticket. The real form is on `/r/rapid-plumbing`.

**How do the numbers in "What you get" move?** An `IntersectionObserver` tells us when the list is on screen. `playFacts()` then runs at once and every 3 seconds (`setInterval`, in the `loops` list of `home.js`): the bars go back and fill again, and `countUp()` changes the numbers with `requestAnimationFrame`. Off screen, the timer is cleared. The final numbers are already in the HTML.

**Why is there a *Pause animations* button?** Motion that starts by itself and lasts more than 5 seconds must have a way to stop it (WCAG 2.2.2). Either button stops every loop. With reduced motion nothing moves, so there is no button.

**How does the headline word change?** `nextWord()` runs every 3 seconds. It fades the old word out, sets the next one from `WORDS` with `textContent`, and fades it in. `% WORDS.length` goes back to the first word after the last. The `h1` has a fixed `aria-label`, so screen readers hear one stable sentence.

**What does *Copy link* do if the browser refuses?** `copyPublicLink()` catches the error, selects the link and says to copy it with Ctrl+C or Cmd+C.

**Why do table cells have `data-label` and `role`?** On phones the CSS shows each row as a card: `data-label` gives the column name next to the value, and the roles keep it a table for screen readers.

## Likely live changes

**Change the headline words:** the `WORDS` list in `public/js/home.js`. Each one must fit in "Never miss a ... again".

**Change the main colour:** `--color-action` and `--color-action-dark` in `:root` of `public/css/style.css`. Every button and link uses them.


**Add a status, for example "Cancelled":**
1. `lib/validate.js`: add it to `STATUSES`.
2. `public/js/dashboard.js`: add it to `STATUSES` and to the `counts` object in `updateTotals()`.
3. `pages/dashboard.html`: add an `<option>` to `status-filter` and to `status`, and a totals line with `class="total-cancelled"` and a `<span id="count-Cancelled" class="total-number">`.
4. `public/css/style.css`: `--tag-cancelled-text` and `--tag-cancelled-bg` in `:root`, a `.tag-cancelled` rule that uses them, and a `.totals .total-cancelled` edge colour.

**Add a field to a request, for example an address:**
1. `lib/validate.js`: read it, clean it and check it in `checkServiceRequest()` (with `checkIsText()` if it is optional).
2. `routes/public.js` and `routes/requests.js`: copy it into the saved object (POST) and the update (PUT).
3. `pages/request.html` and `pages/dashboard.html`: a labelled input with an error `<p>`.
4. `public/js/common.js`: add the id to `customerFieldIds`, a case in `checkCustomerField()`, and the value in `readCustomerFields()`.
5. `public/js/dashboard.js`: fill it in `fillEditor()`. Optionally `scripts/seed.js` and the README data model.

**Add a time slot, for example "17:00-19:00":**
1. `lib/validate.js`: add it to `SLOTS`.
2. `public/js/common.js`: add it to `SLOTS` and its label ("5–7 pm") to `slotLabels`.
3. `pages/request.html` and `pages/dashboard.html`: add an `<option value="17:00-19:00">` to `preferred-slot`.
4. `lib/notify.js`: add the same label to `SLOT_LABELS`, for the emails.
`lib/booking.js` needs no change: `slotsFor()` loops over `SLOTS`.

**Change a message:** server messages are in `lib/validate.js` and the routes; the same live messages are copied in `public/js/common.js`. Change both.
