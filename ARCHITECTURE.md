# SlotCraft architecture

The agreed structure, file owners and coding rules for SlotCraft. Read it before you create, move or change a file. Until Dec 1, 2026, changing anything in this document needed both of us to agree; since then Yousif maintains it (see section 5).

- **Team:** Yousif (`Mahoozi`) and Franko (François Moubarak)
- **Stack:** HTML, CSS and plain JavaScript in the browser; Node.js and Express on the server, with `express-session`, `bcryptjs` and `nodemailer`. Data is stored in JSON files, not a database. There is no front-end framework and no build step.

## 1. Folder layout

Owner column: **Y** = Yousif, **F** = Franko. **Shared (Y)** or **Shared (F)** means both of us change the file, and the person named is the primary owner.

```
slotcraft/
├─ server.js              Y          app setup, page routes, API mounts, 404 + error handler
├─ package.json           Y          scripts: start, start:prod, seed, test; engines: Node >= 22
├─ .env.example           Y          every environment variable, with a safe example value
├─ .gitignore             Y
├─ README.md              Y
├─ DEMO-GUIDE.md          Y          live demo steps and oral-defense questions (planned for F)
├─ ARCHITECTURE.md        Y          (section 6, design system: F)
├─ lib/                              server logic; only auth-check.js knows about req/res
│  ├─ store.js            Y          the ONLY code that reads/writes data/*.json
│  ├─ validate.js         Y          server-side checks for every form; SLOTS
│  ├─ booking.js          Y          findSlotConflict(), slotsFor(): double booking and free slots
│  ├─ mailer.js           Y          sendMail(): SMTP, or a file in data/outbox/; never rejects
│  ├─ notify.js           Y          the four emails (ticket, owner-new, update, cancelled); never rejects
│  ├─ auth-check.js       F          login guards for API routes and pages
│  └─ rate-limit.js       Y          attempts per IP on login, register and the customer form (429)
├─ routes/                           one Express router per URL area
│  ├─ auth.js             F          /api/auth: register, login, logout, me
│  ├─ public.js           Y          /api/public: customer side, no login
│  └─ requests.js         Shared (Y) /api/requests: the owner's CRUD (F writes GET, Y writes POST/PUT/DELETE)
├─ pages/                            HTML sent by a route (not public static files)
│  ├─ dashboard.html      Shared (F) login required (Y adds the table markup)
│  ├─ request.html        Y          the public page for every business, /r/:slug
│  └─ 404.html            Y
├─ public/                           sent as-is by express.static
│  ├─ index.html          F
│  ├─ login.html          Y
│  ├─ register.html       Y
│  ├─ css/style.css       F          the ONLY stylesheet; design tokens at the top
│  ├─ fonts/              F          inter-latin.woff2 and its licence, OFL.txt
│  ├─ images/             F          the home page photos and their sources, CREDITS.txt
│  └─ js/
│     ├─ common.js        Shared (F) helpers every page with a form loads first
│     ├─ home.js          F          the home page's booking demo and motion; the page is complete without it
│     ├─ register.js      Y
│     ├─ login.js         Y
│     ├─ request.js       Y
│     └─ dashboard.js     Shared (F) table part by Y, then filters/editor by F
├─ scripts/seed.js        F          fake demo data (npm run seed)
├─ tests/                            automated tests (npm test)
│  ├─ helpers.js          Y          starts the app on a free port with a temporary data folder
│  ├─ public.test.js      Y
│  ├─ requests.test.js    Y
│  ├─ auth.test.js        F
│  ├─ registration.test.js Y         password and name length limits, slugs for symbol-only names
│  ├─ edge-cases.test.js  Y          broken data files, wrong types, deleted users, start:prod
│  ├─ security.test.js    Y          headers, cookie flags, unreadable requests, bcrypt limits
│  ├─ rate-limit.test.js  Y          429 after the limit, separate counters, window reset
│  ├─ booking.test.js     Y          409 on a taken slot, both-or-neither, the slots API
│  ├─ email.test.js       Y          the four emails, header injection, mail server down
│  └─ notify-wiring.test.js Y        the routes send the right emails; mail errors never change the answer
├─ AI-USE.md, AI-LOG.md   team notes, edited only by us by hand
└─ data/                  created at runtime, git-ignored, never committed
   └─ outbox/                        emails saved as .txt files when SMTP_HOST is not set
```

### What goes where

- **Rules and checks** go in `lib/`. A route only calls them.
- **New API endpoints** go in the router for their URL area. Don't create a new router unless it's a new URL area.
- **A page anyone can open** goes in `public/`.
- **A page that needs a route** goes in `pages/`. That covers a login check (`dashboard.html`) or a URL with a variable in it (`request.html`).
- **Page scripts:** each page has one script in `public/js/`, named after the page. Helpers used by two or more pages go in `common.js`.
- **Styles** all go in `public/css/style.css`. No `<style>` blocks and no `style=""` attributes.
- **We are not adding** `components/`, `services/`, `models/` or `state/` folders. Without a build step or templating they would be empty layers.

## 2. Shared interfaces

These can only change if both of us agree, in the same PR.

**Data model.** See the README for the full shape.
- `users.json`: `{ id, name, email, businessName, slug, passwordHash, createdAt }`
- `requests.json`: `{ id, ownerId, reference, customerName, email, phone, trade, problem, preferredDate, preferredSlot, status, notes, createdAt, updatedAt }`
- `preferredSlot` is `""` or one of `SLOTS`, together with `preferredDate` (both or neither). A request saved before it existed is read as `""`.

**Lists:**
- `TRADES = ["Plumbing", "HVAC", "Not sure"]`
- `STATUSES = ["New", "Contacted", "Scheduled", "Completed"]`
- `SLOTS = ["08:00-10:00", "10:00-12:00", "13:00-15:00", "15:00-17:00"]`, shown as "8–10 am", "10 am–12 pm", "1–3 pm", "3–5 pm". An `<option value>` is always the `SLOTS` string, never the label.

**API answers:**
- **Success** is JSON.
- **An error** is JSON `{ errors: ["message", ...] }` with the right status:

  | Status | Meaning |
  |---|---|
  | 400 | bad input, or a request that could not be read (bad JSON, broken address, unsupported charset) |
  | 401 | not logged in |
  | 404 | not found, or not yours |
  | 409 | conflict: the email is already registered, or the time slot is already booked ("That time slot is already booked. Please choose another one.") |
  | 413 | body too large |
  | 429 | too many attempts (login, register, customer form); sent with `Retry-After` |
  | 500 | server error |

**Double booking.** A slot is taken when another request of the same owner has the same `preferredDate` and `preferredSlot`, whatever its status; a PUT ignores the request's own slot. The order in a route is: validate (400), then `findSlotConflict()` (409), then save, with no `await` between reading and writing. `GET /api/public/:slug/slots?date=` returns availability only, never customer data.

**Emails.** `lib/notify.js` builds the four emails and `lib/mailer.js` sends them. Routes call notify **after** answering, without `await`; notify and `sendMail()` never reject, so a mail error can't change an HTTP answer. Plain text only, and subjects hold only the reference and the business name.

**Browser side:**
- Pages call the server only through `sendToServer(method, url, data)`. It never throws and always returns `{ ok, status, data }`.
- Errors are shown with `errorsFrom(result)` and `showMessages(boxId, messages, kind)`.

**Identity:**
- The owner id always comes from `req.session.userId`, never from the browser.
- A customer's request gets its owner from the URL slug and always starts with status `New`.

**Dependencies:** no new npm packages unless we both agree. `nodemailer` is the one package added since (Yousif's decision, Dec 1, 2026), used only in `lib/mailer.js`. The tests use Node's built-in `node:test` and `fetch`.

### Values copied on purpose

Some values exist in more than one place because there is no build step to share them. If you change one copy, change all of them in the same PR.

| Value | Copies | Coordinates |
|---|---|---|
| Email and phone patterns | `lib/validate.js` (the real check), `public/js/common.js` (instant feedback) | Yousif |
| `TRADES` / `STATUSES` | `lib/validate.js`, `public/js/dashboard.js`, the `<option>` lists in `request.html` and `dashboard.html` | Yousif |
| `SLOTS` and their labels | `SLOTS` in `lib/validate.js`; `SLOTS` and `slotLabels` in `public/js/common.js`; the `preferred-slot` `<option>` lists in `request.html` and `dashboard.html`; `SLOT_LABELS` in `lib/notify.js` (email text) | Yousif |
| Slot and date messages | `lib/validate.js` and `public/js/common.js` ("Choose both a date and a time slot, or neither.", "Choose a time slot from the list.") | Yousif |
| Header and footer markup | every HTML page (canonical version in section 6) | Franko |

## 3. Coding rules

### Names
- **Files and folders:** `kebab-case` (`auth-check.js`, `request.html`).
- **JS functions and variables:** `camelCase` (`loadRequests`, `editingId`).
- **Fixed lists:** `UPPER_SNAKE` (`TRADES`).
- **HTML ids and CSS classes:** `kebab-case` (`preferred-date`, `.button-danger`).

### Imports
Order: Node built-ins, then npm packages, then our files.

```js
const path = require("path");
const express = require("express");
const store = require("../lib/store");
```

### Functions
- One job each, about 40 lines at most.
- Check `common.js` and `lib/` for an existing helper before writing a new one.

### Errors
- **Routes:** check the input first and return early with an error status.
- **Unexpected errors:** go to the error handler in `server.js`. The server must never crash on bad input.
- **Browser:** shows every error in the page's message box, never only in the console.

### Security
- Show user text with `textContent`, **never `innerHTML`**.
- Passwords are stored only as bcrypt hashes.
- Secrets live only in `.env`.

### Comments
- A 1–2 line header at the top of each file.
- Short comments that explain *why*, not *what*.
- No references to lectures, slides or course sections.

### Config
- `process.env` is read only in `server.js`, `lib/store.js`, `lib/rate-limit.js` and `lib/mailer.js`. The mailer is the exception that reads its settings (`SMTP_*`, `MAIL_FROM`, `DATA_DIR`, `NODE_ENV`) at call time, so the tests can change them without restarting.
- Every variable is listed in `.env.example`.

| Variable | Purpose |
|---|---|
| `PORT` | port the server listens on |
| `SESSION_SECRET` | signs the session cookie |
| `NODE_ENV` | `production` turns on production mode |
| `DATA_DIR` | optional; the tests set it to a temporary folder |
| `RATE_LIMIT_MAX` | optional; attempts per IP and route in each window (default 10) |
| `RATE_LIMIT_WINDOW_MS` | optional; window length in ms (default 600000 = 10 minutes) |
| `SMTP_HOST` | optional; mail server. Without it, emails are saved in `<DATA_DIR>/outbox/` |
| `SMTP_PORT` | optional; default 587 |
| `SMTP_USER`, `SMTP_PASS` | optional; mail server login |
| `MAIL_FROM` | optional; default `SlotCraft <no-reply@slotcraft.test>` |

### Tests
- Files go in `tests/*.test.js`, run with `npm test`.
- Tests never touch the real `data/` folder.

### The app must run after every commit
Before every commit, `npm start` must work and the page you changed must work in the browser.

## 4. Git workflow

1. **Start each task from an up-to-date `main`:**
   ```bash
   git switch main
   git pull
   git switch -c yousif/A-04-request-page   # or franko/B-01-live-helpers
   ```
2. **Make several small commits** on the branch, each with a clear message, then push the branch:
   ```bash
   git push -u origin <branch>
   ```
3. **Open a pull request:**
   ```bash
   gh pr create --fill
   ```
   The other person reads it, runs `npm start` and `npm test`, and approves.
4. **Merge with "Create a merge commit".** Never squash or rebase-merge: every small commit and its author has to stay in the history.
5. **After the merge,** both of us run `git switch main` and then `git pull` before starting the next task.
6. **Shared files:**
   - Don't edit a shared file while the other person has an open PR that touches it.
   - Small handoffs, such as adding a route mount to `server.js`, go in the PR of the task that needs them.
7. **Conflicts:** the primary owner of the file resolves them.
8. **Forbidden:** `push --force`, rebasing a branch that's already pushed, and `reset --hard` on shared work.
9. **Never commit** `.env`, `node_modules/` or `data/`.

## 5. Ownership summary

| | Yousif | Franko |
|---|---|---|
| **Only this person edits** | `server.js`, `package.json`, `.env.example`, `.gitignore`, `README.md`, `lib/store.js`, `lib/validate.js`, `routes/public.js`, `pages/request.html`, `pages/404.html`, `public/login.html`, `public/register.html`, `public/js/register.js`, `public/js/login.js`, `public/js/request.js`, `tests/helpers.js`, `tests/public.test.js`, `tests/requests.test.js`; booking: `lib/booking.js`, `tests/booking.test.js`, `tests/notify-wiring.test.js`; mail: `lib/mailer.js`, `lib/notify.js`, `tests/email.test.js` | `public/css/style.css`, `public/fonts/`, `public/index.html`, `public/js/home.js`, `lib/auth-check.js`, `routes/auth.js`, `scripts/seed.js`, `tests/auth.test.js`, `DEMO-GUIDE.md` |
| **Shared, this person is primary** | `routes/requests.js` | `public/js/common.js`, `public/js/dashboard.js`, `pages/dashboard.html` |
| **Leave as is** | `AI-USE.md`, `AI-LOG.md` (team notes, edited by hand only) | same |

If you need a change in a file the other person owns, ask them, or agree on it in your PR description before you make it.

**From Dec 1, 2026, Yousif maintains every file in the repository**, including the ones marked F above. The table and the owner column in section 1 stay as a record of who built what: Franko's merged work remains his in the Git history.

## 6. Design system (owned by Franko)

### Direction: navy bands and one yellow ticket

SlotCraft looks like a real product site for tradespeople: full-width navy bands, white cards and one blue for actions. The memorable thing is the **ticket stub** in signal yellow, with the reference number: it is in the home hero, beside the login form, on the customer's confirmation and on the 404 page. Everything around it stays quiet.

Drawings of the product are plain HTML and CSS with fake data (`aria-hidden`). The four photos on the home page are CC0 (public domain) and hosted in `public/images/`, with their sources in `CREDITS.txt`. There are no customer logos and no reviews, and the claims about features are true of the app. "Trusted by 200+ SOEN 287 students" in the hero is demo text, not a number the app measures.

### Tokens

All of these live in `:root` at the top of `style.css`. No hex colours anywhere else. `:root` also sets `color-scheme: light`, so form controls keep these colours when the system is in dark mode.

| Token | Value | Use | Contrast |
|---|---|---|---|
| `--color-navy` | `#0E2238` | header, hero, bands, footer | white on it 16.1:1 |
| `--color-navy-raised` | `#16304D` | notice bar, login panel, closing band | white on it 13.4:1 |
| `--color-paper` | `#F5F7FA` | page background | |
| `--color-surface` | `#FFFFFF` | cards, inputs, table | |
| `--color-ink` | `#142033` | text | 15.2:1 on paper |
| `--color-muted` | `#566275` | hints, secondary text | 5.8:1 on paper |
| `--color-line` | `#D6DDE6` | card and table borders (decorative) | |
| `--color-line-strong` | `#7F8B9B` | input borders | 3.5:1 on white, 3.2:1 on paper |
| `--color-action` | `#1D5FD6` | buttons and links | white on it 5.7:1, 5.4:1 on paper |
| `--color-action-dark` | `#164BAA` | hover on action | white on it 8.0:1 |
| `--color-action-tint` | `#E6EEFB` | pills, the picked slot in a drawing | action-dark on it 6.9:1 |
| `--color-on-dark` | `#FFFFFF` | text on navy | |
| `--color-on-dark-muted` | `#B8C4D6` | secondary text on navy | 9.1:1 on navy, 7.6:1 on navy-raised |
| `--color-link-on-dark` | `#8DB8FF` | links and the eyebrow on navy | 8.0:1 on navy |
| `--color-signal` | `#F5C518` | the ticket stub, the New tag and tile, the current page in the nav, the skip link | ink on it 10.0:1 |
| `--color-danger` | `#B3261E` | errors, delete | 6.5:1 on white, 5.6:1 on its tint |
| `--color-danger-dark` | `#8C1D17` | hover on danger | |
| `--color-danger-tint` | `#FBE9E7` | error message background | |
| `--color-success` | `#0B5D4B` | success message text | 6.4:1 on its tint |
| `--color-success-tint` | `#D5EDE5` | success message background | |

**Status tags** (text on tint, all above 6:1). Each pair is a token, `--tag-<status>-text` and `--tag-<status>-bg`:

| Status | `--tag-…-text` | `--tag-…-bg` |
|---|---|---|
| New | `#1B2430` | `#FCE7A2` |
| Contacted | `#1A4E8A` | `#DCE8F6` |
| Scheduled | `#0B5D4B` | `#D5EDE5` |
| Completed | `#3F4954` | `#E4E7EA` |

Colour is never the only signal: every tag and every total also shows the status word.

**Type.** One family, Inter, with the system font as a fallback: `--font: "Inter", system-ui, …`. It is a variable font we host ourselves (`public/fonts/inter-latin.woff2`, 48 KB, SIL Open Font License in `OFL.txt`), so there is no third-party request. `font-display: swap` shows the text at once, and each page preloads the file. Headings use weight 800. Numbers use `font-variant-numeric: tabular-nums` so they line up.

| Token | Size | Use |
|---|---|---|
| `--text-eyebrow`, `--text-sm` | `0.875rem` | the line above the hero headline; hints, tags, footer |
| `--text-md` | `1rem` | body (line-height 1.5) |
| `--text-lg` | `1.25rem` | h2 in cards, intro text |
| `--text-xl` | `1.75rem` | section titles on the home page |
| `--text-2xl` | `2.25rem` | h1, total numbers |
| `--text-ref` | `2rem` | the default size of `.ref-stub` |
| `--text-hero` | `clamp(2.25rem, 5vw + 1rem, 3.5rem)` | the home headline; grows with the screen |

Body text lines stay under about 80 characters (`max-width: 40rem` on `p` and `li`).

**Space** (multiples of 4 px): `--space-1` `0.25rem`, `-2` `0.5rem`, `-3` `0.75rem`, `-4` `1rem`, `-6` `1.5rem`, `-8` `2rem`, `-12` `3rem`, `-16` `4rem`, `-24` `6rem`.

**Shape and depth:** `--radius-control` `6px` (buttons, inputs), `--radius-card` `12px`, `--radius-pill` `999px` (tags, pills). `--shadow-card` for cards, `--shadow-raised` for what floats over a band, `--shadow-ticket` under `.ref-stub`.

**Motion:** `--duration-fast` `150ms`, `--duration` `300ms`, `--duration-slow` `700ms` (home page entrances and the ticket), `--stagger` `80ms`, `--ease`.

**Tap size:** `--tap: 2.75rem` (44 px), the minimum height of buttons, inputs and header and footer links. Only the row buttons in the dashboard table are smaller (36 px), from 64rem.

### Order of `style.css`
1. font and tokens
2. base (body, headings, links, focus)
3. layout (notice bar, header, main, footer)
4. components: card, field, button, message, tag, ticket stub, table, totals, empty state
5. page-specific rules
6. `@media` blocks (wider screens, phone cards, reduced motion, print)

### Components

Check this list before adding a new class.

| Class | What it is |
|---|---|
| `.notice-bar` | the thin "Demo project" line above the header; it scrolls away |
| `.site-header`, `.header-inner`, `.brand` | navy header that sticks to the top |
| `.nav-cta`, `.signed-in` | the bright "Create an account" link; "Signed in as …" (cut with dots when long) |
| `.site-footer`, `.footer-inner` | navy footer, three columns from 48rem |
| `.skip-link` | "Skip to main content", off screen until a keyboard user tabs to it |
| `main`, `main.wide` | page widths: 48rem, 72rem (dashboard) |
| `main.home`, `main.auth`, `main.request-page`, `main.not-found` | full-width pages that place their own content |
| `.band`, `.band-inner`, `.band-navy`, `.band-raised`, `.band-surface` | full-width section, its 72rem content, and its colours |
| `.eyebrow`, `.lead`, `.section-title`, `.muted` | text styles |
| `.hero`, `.hero-art`, `.hero-stub` | home hero, its drawing, and the yellow ticket (also on login, register and 404) |
| `.mock`, `.mock-…` | product drawings in HTML and CSS |
| `.photo` | a CC0 photo, cropped to 3:2 (`.hero-photo` is 2:1, under the dashboard drawing) |
| `.icon` | inline SVG line icon, in the colour of the text |
| `.trade-strip`, `.pills`, `.feature`, `.feature-flip`, `.facts`, `.timeline`, `.trade-cards`, `.cta` | the home page sections, top to bottom |
| `.reveal`, `.pop`, `.shown` | added by `home.js`: parts of the home page fade and slide in when they come into view; `.pop` lines follow inside a drawing. `--i` is the place in the row, for the delay |
| `.meter`, `.meter-status`, `.meter-empty` | the row of small bars under each number in "What you get" |
| `.waiting`, `.current`, `.loop-pause` | added by `home.js`: the start of each "What you get" replay, the ring on a "How it works" step, and the Pause animations buttons (WCAG 2.2.2) |
| `#hero-word` | the word in the headline that changes; the `h1` has a fixed `aria-label` |
| `.feature-demo`, `#demo-slots`, `#demo-send`, `#demo-result` | the booking demo: real buttons, but nothing is sent to the server |
| `.auth-form`, `.auth-panel` | login and register: the form, and the panel beside it from 64rem |
| `.page-band`, `.ticket` | request page: the navy band, and the confirmation card |
| `.card` | white box with a border and a soft shadow |
| `.field`, `label`, `.hint`, `.field-error`, `.counter` | one form field: label, input, hint, error text, character counter |
| `.form-grid`, `.full-width` | fields two per row from 48rem; `.full-width` spans the row |
| `.button`, `.button-row` | primary action, blue, at least 44 px tall; a row of buttons |
| `.button-secondary`, `.button-on-dark` | outlined, on white and on navy |
| `.button-danger`, `.button-small`, `.button-link` | delete (quiet inside a table row until hover); row buttons; a button that looks like a link (Log out) |
| `.message.error`, `.message.success` | the message box above a form |
| `.tag`, `.tag-new`, `.tag-contacted`, `.tag-scheduled`, `.tag-completed` | status tag |
| `.ref-stub` | the customer's reference number (dashed top, signal-yellow left edge, big digits) |
| `.dashboard-head`, `.dashboard`, `.dashboard-tools`, `.dashboard-list` | dashboard: title and copy button, then the toolbar and the list |
| `.table-wrap`, `table` | requests table: cards on phones, a table with a sticky head from 48rem |
| `.totals`, `.total-number`, `.total-new` … `.total-completed` | one tile per status, with the status colour on its edge |
| `.empty` | the "nothing here yet" box |
| `[aria-busy="true"]` | button while waiting for the server |

### Hidden elements
We hide things with the HTML `hidden` attribute, so CSS must **never** set `display` on `.card`, `.message`, `.empty`, `#editor` or any element we toggle with `hidden`.

### Accessibility
- A skip link is the first thing on every page and jumps to `<main id="main">`.
- Focus: a 3 px ink outline with `:focus-visible` on everything, white on navy. `scroll-padding-top` keeps the focused element out from under the sticky page header and the sticky table head.
- Focus follows the action: after sending, saving or deleting, it moves to the message box or the thank-you heading, and *Cancel* in the editor returns it to the button that opened it.
- Every input has a `<label for>`.
- Phone cards are still a table for screen readers: the rows and cells have `role` attributes, because `display: block` can make a browser drop the table meaning.
- Long names wrap instead of widening the page, checked with 60-character names from 320 to 1280 px.
- Motion: the busy spinner, the reference stub coming out like from a printer, the home page parts, numbers and bars, the button hover and the small push on click. All of it is off under `prefers-reduced-motion: reduce`. With JavaScript off, the home page is complete.

### Responsive
- Mobile first: phone rules first, then `@media (min-width: 48rem)` (two fields per row, totals in one row, a real table) and `@media (min-width: 64rem)` (hero, features and login side by side, the dashboard toolbar in one row).
- Below 48rem each dashboard row is a card, and the column names come from `data-label`.
- Nothing may widen the page at 360 px.
- `@media print` prints only the customer's ticket.

### Canonical header and footer

Every page copies this exactly. Only the `<nav>` links change per page. The skip link comes first in `<body>`, and `<main>` always has `id="main"`.

```html
<a class="skip-link" href="#main">Skip to main content</a>
<p class="notice-bar">Demo project: all businesses and requests are fake.</p>
<header class="site-header">
  <div class="header-inner">
    <a class="brand" translate="no" href="/">SlotCraft</a>
    <nav aria-label="Main">
      <ul>
        <li><a href="/login.html">Log in</a></li>
        <li><a class="nav-cta" href="/register.html">Create an account</a></li>
      </ul>
    </nav>
  </div>
</header>
```

```html
<footer class="site-footer">
  <div class="footer-inner">
    <div>
      <h2>Product</h2>
      <ul>
        <li><a href="/">Home</a></li>
        <li><a href="/r/rapid-plumbing">Demo page: Rapid Plumbing</a></li>
        <li><a href="/r/nord-heating">Demo page: Nord Heating</a></li>
      </ul>
    </div>
    <div>
      <h2>Account</h2>
      <ul>
        <li><a href="/login.html">Log in</a></li>
        <li><a href="/register.html">Create an account</a></li>
      </ul>
    </div>
    <div>
      <h2>Project</h2>
      <p>SlotCraft, a SOEN 287 project. All demo data is fake.</p>
    </div>
  </div>
</footer>
```

The page you are on has `aria-current="page"` on its link. On the dashboard, the brand links to `/dashboard` and the nav (`aria-label="Account"`) holds "Signed in as …" and the Log out button. The customer page (`/r/:slug`) has no nav, because customers don't log in. These two pages leave the Account column out of the footer.
