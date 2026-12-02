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
│  └─ js/
│     ├─ common.js        Shared (F) helpers every page loads first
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
| **Only this person edits** | `server.js`, `package.json`, `.env.example`, `.gitignore`, `README.md`, `lib/store.js`, `lib/validate.js`, `routes/public.js`, `pages/request.html`, `pages/404.html`, `public/login.html`, `public/register.html`, `public/js/register.js`, `public/js/login.js`, `public/js/request.js`, `tests/helpers.js`, `tests/public.test.js`, `tests/requests.test.js`; booking: `lib/booking.js`, `tests/booking.test.js`, `tests/notify-wiring.test.js`; mail: `lib/mailer.js`, `lib/notify.js`, `tests/email.test.js` | `public/css/style.css`, `public/index.html`, `lib/auth-check.js`, `routes/auth.js`, `scripts/seed.js`, `tests/auth.test.js`, `DEMO-GUIDE.md` |
| **Shared, this person is primary** | `routes/requests.js` | `public/js/common.js`, `public/js/dashboard.js`, `pages/dashboard.html` |
| **Leave as is** | `AI-USE.md`, `AI-LOG.md` (team notes, edited by hand only) | same |

If you need a change in a file the other person owns, ask them, or agree on it in your PR description before you make it.

**From Dec 1, 2026, Yousif maintains every file in the repository**, including the ones marked F above. The table and the owner column in section 1 stay as a record of who built what: Franko's merged work remains his in the Git history.

## 6. Design system (owned by Franko)

### Direction: "service ticket"

SlotCraft looks like a tradesperson's work order. Each request is a **job ticket**, its reference number is printed like a **ticket stub**, and its status is a **tag**, like the ones hung on a valve. The boldness goes into those two things (the stub and the tags); everything else stays quiet: one system font, lots of space, big tap targets for phones.

Checked against "generic" looks: no cream background, no terracotta or copper, no gradients, no all-caps labels, and not every block is a rounded card. Cards are only for forms and tickets.

### Tokens

All of these live in `:root` at the top of `style.css`. No hex colours anywhere else. `:root` also sets `color-scheme: light`, so form controls keep these colours when the system is in dark mode.

| Token | Value | Use | Contrast |
|---|---|---|---|
| `--color-paper` | `#F2F3EF` | page background | |
| `--color-surface` | `#FFFFFF` | cards, tickets, inputs | |
| `--color-ink` | `#1B2430` | text, header band | 14.0:1 on paper |
| `--color-muted` | `#56616D` | hints, secondary text | 5.7:1 on paper |
| `--color-line` | `#C9CED4` | card and table borders (decorative) | |
| `--color-line-strong` | `#8A949E` | input borders | 3.1:1 on white |
| `--color-action` | `#0B5D4B` | primary buttons, links ("valve green") | white on it 7.8:1 |
| `--color-action-dark` | `#084536` | hover on action | |
| `--color-signal` | `#F5C518` | reference stub, "New" tag edge ("signal yellow") | ink on it 9.6:1 |
| `--color-danger` | `#B3261E` | delete button, errors | white on it 6.5:1 |
| `--color-danger-dark` | `#8C1D17` | hover on danger | |
| `--color-danger-tint` | `#FBE9E7` | error message background | |
| `--color-success-tint` | `#D5EDE5` | success message background | |

**Status tags** (text on tint, all above 6:1). Each pair is a token, `--tag-<status>-text` and `--tag-<status>-bg`:

| Status | `--tag-…-text` | `--tag-…-bg` |
|---|---|---|
| New | `#1B2430` (same as ink) | `#FCE7A2` |
| Contacted | `#1A4E8A` | `#DCE8F6` |
| Scheduled | `#0B5D4B` (same as action) | `#D5EDE5` |
| Completed | `#3F4954` | `#E4E7EA` |

Colour is never the only signal: every tag also shows the status word.

**Type.** One family, the system font (no download, no CDN):
`--font: system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif;`
Numbers (references, totals, dates) use `font-variant-numeric: tabular-nums` so they line up.

| Token | Size | Use |
|---|---|---|
| `--text-sm` | `0.875rem` | hints, tags, footer |
| `--text-md` | `1rem` | body (line-height 1.5) |
| `--text-lg` | `1.25rem` | h2 |
| `--text-xl` | `1.75rem` | h1 (weight 700, line-height 1.2) |
| `--text-ref` | `2rem` | the reference number on the stub |
| `--text-hero` | `2.5rem` | the home page headline, from 48rem wide |

Body text lines stay under about 70 characters (`max-width: 40rem` on text blocks).

**Space** (multiples of 4 px): `--space-1: 0.25rem`, `--space-2: 0.5rem`, `--space-3: 0.75rem`, `--space-4: 1rem`, `--space-6: 1.5rem`, `--space-8: 2rem`, `--space-12: 3rem`.

**Shape:** `--radius-control: 6px` (buttons, inputs, tags), `--radius-card: 10px` (cards, tickets). One shadow only, for tickets: `--shadow-ticket: 0 1px 0 var(--color-line)`.

**Tap size:** `--tap: 2.75rem` (44 px), the minimum height of buttons, inputs and header links.

### Order of `style.css`
1. tokens
2. base (body, headings, links, focus)
3. layout (header, main, footer, grids)
4. components: button, card, field, message, tag, ticket stub, table, totals, empty state, busy state
5. page-specific rules
6. `@media` blocks (wider screens, reduced motion)

### Components

Check this list before adding a new class.

| Class | What it is |
|---|---|
| `.site-header`, `.header-inner`, `.brand` | ink band at the top, white text |
| `.site-footer` | small muted line at the bottom |
| `.skip-link` | "Skip to main content", off screen until a keyboard user tabs to it (signal yellow) |
| `main`, `main.narrow`, `main.wide` | page widths: 48rem, 32rem (forms and the request page), 72rem (home and dashboard) |
| `.header-wide` | header content as wide as `main.wide` |
| `.lead`, `.muted` | larger intro text; quieter secondary text |
| `.hero`, `.sample-ticket`, `.sample-ticket-top`, `.steps`, `.home-grid` | home page: headline beside an example ticket, the numbered "How it works" steps, the two sections |
| `.dashboard`, `.dashboard-tools`, `.dashboard-list` | dashboard layout: tools and list, side by side from 64rem |
| `.form-grid`, `.full-width` | editor fields, two per row from 48rem; `.full-width` spans the row |
| `.card` | white box with a line border, for forms and home sections |
| `.field`, `label`, `.hint`, `.field-error`, `.counter` | one form field: label, input, hint, error text, character counter |
| `.button` | primary action, valve green, at least 44 px tall |
| `.button-secondary` | outlined, for less important actions |
| `.button-danger` | red, for delete |
| `.button-small` | compact button inside table rows (still 44 px tap area on phones) |
| `.button-link` | a button that looks like a link (Log out) |
| `.message.error`, `.message.success` | the message box above a form |
| `.tag`, `.tag-new`, `.tag-contacted`, `.tag-scheduled`, `.tag-completed` | status tag |
| `.ref-stub` | the reference number shown like a torn ticket stub (dashed top edge, signal-yellow left edge, big tabular digits) |
| `.table-wrap`, `table` | dashboard table; scrolls inside its own box on phones |
| `.totals`, `.total-number` | the counts per status above the table |
| `.empty` | the "nothing here yet" box, with one action |
| `[aria-busy="true"]` | button or list while waiting for the server |

### Hidden elements
We hide things with the HTML `hidden` attribute, so CSS must **never** set `display` on `.message`, `#editor` or any element we toggle with `hidden`.

### Accessibility
- A skip link (`.skip-link`, "Skip to main content") is the first thing on every page and jumps to `<main id="main">`.
- Focus: `outline: 3px solid var(--color-ink); outline-offset: 2px;` on every link, button and input with `:focus-visible` (white outline inside the dark header).
- Focus follows the action: after sending, saving or deleting, it moves to the message box or the thank-you heading (they have `tabindex="-1"`), and *Cancel* in the editor returns it to the button that opened it (or *Add a request*).
- Tap targets of at least 44 px.
- Every input has a `<label for>`.
- Colour is never the only signal (tags show the word).
- Long names wrap (`overflow-wrap`) instead of widening the page, checked with a 60-character name at 360 px.
- Motion: only two, the reference stub fading in after a customer sends a request and the busy spinner on a waiting button. Both are turned off under `prefers-reduced-motion: reduce`.

### Responsive
- Mobile-first: phone rules first, wider layouts in `@media (min-width: 48rem)` (home side by side, two editor fields per row, totals in one row).
- `@media (min-width: 64rem)`: the dashboard becomes a 12-column grid, tools in 4 columns and the list in 8.
- Nothing may overflow at 360 px wide.
- The dashboard table scrolls inside `.table-wrap`.

### Canonical header and footer

Every page copies this exactly. Only the `<nav>` links change per page. The skip link comes first in `<body>`, and `<main>` always has `id="main"`.

```html
<a class="skip-link" href="#main">Skip to main content</a>
<header class="site-header">
  <div class="header-inner">
    <a class="brand" href="/">SlotCraft</a>
    <nav aria-label="Main">
      <ul>
        <li><a href="/login.html">Log in</a></li>
        <li><a href="/register.html">Create an account</a></li>
      </ul>
    </nav>
  </div>
</header>
```

```html
<footer class="site-footer">
  <p>SlotCraft, a SOEN 287 project. All demo data is fake.</p>
</footer>
```

On the dashboard, the brand links to `/dashboard`, `.header-inner` also gets `header-wide`, and the nav (`aria-label="Account"`) holds only the Log out button. The customer page (`/r/:slug`) has no nav, because customers don't log in.
