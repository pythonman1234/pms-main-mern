# PMS — Personal Management System (MERN Stack)

A personal ERP-style web app: one place for identity documents, bank
accounts, bills/subscriptions, insurance, health records, assets, tenancy
agreements, devices, travel plans, a calendar/to-do list, and legal
documents — with automatic data extraction from uploaded files.

**Stack: MongoDB + Express + React + Node.js**

This is the MongoDB version of the project — same features, same React
frontend, but the backend now uses **Mongoose/MongoDB** instead of SQLite,
since that's what you're comfortable with.

This first delivery focuses on the two hardest, most foundational pieces,
fully working end-to-end:

1. **Authentication** (signup/login/logout/forgot-password, session-based —
   sessions are stored in MongoDB too via `connect-mongo`, so they survive
   server restarts — protected routes)
2. **File upload + automatic data extraction** (OCR for images, text parsing
   for PDF/DOCX), with an editable confirmation form, wired into the
   **Identity Documents, Bank Accounts, Bills & Subscriptions, Insurance,
   Assets, Tenancy, Devices, and Legal** modules.

Health Records (BMI chart), Travel Plans, and richer Bank Account/Device
detail views have Mongoose models ready and are the next modules to build
— see "What's next" below.

---

## Project structure

```
pms-mern/
├── backend/
│   ├── src/
│   │   ├── index.js               # Express app entry point
│   │   ├── db.js                  # Mongoose connection
│   │   ├── models/
│   │   │   ├── User.js
│   │   │   ├── File.js            # generic file registry, used by every module
│   │   │   ├── Document.js        # generic module: identity/insurance/bill/tenancy/legal/asset/device
│   │   │   ├── Todo.js
│   │   │   ├── BankAccount.js     # stub — next module
│   │   │   ├── Subscription.js    # stub — next module
│   │   │   ├── HealthRecord.js    # stub — next module
│   │   │   ├── Device.js
│   │   │   └── TravelPlan.js      # stub — next module
│   │   ├── middleware/auth.js     # session-based route protection
│   │   ├── routes/
│   │   │   ├── auth.js            # signup/login/logout/forgot-password
│   │   │   ├── documents.js       # upload + extract + CRUD (core module)
│   │   │   ├── todos.js
│   │   │   └── dashboard.js       # summary widgets endpoint
│   │   └── services/
│   │       ├── extraction.js      # OCR / PDF / DOCX -> structured fields (DB-agnostic)
│   │       └── storage.js         # local disk today, swap for S3 later (DB-agnostic)
│   ├── uploads/                   # uploaded files land here (gitignored)
│   ├── package.json
│   └── .env.example
├── frontend/                      # identical React app — talks to the same REST API shape
│   └── ... (same as before: pages, components, context, api client)
└── README.md (this file)
```

---

## Setup & run locally

### Prerequisites
- Node.js 18+ (Node 20 LTS recommended)
- npm
- **MongoDB** — either:
  - Install locally ([MongoDB Community Server](https://www.mongodb.com/try/download/community)), or
  - Use a free [MongoDB Atlas](https://www.mongodb.com/atlas) cluster (no local install needed)

### 1. Backend

```bash
cd backend
npm install
cp .env.example .env
```

Edit `.env` and set `MONGO_URI`:
- Local MongoDB: `mongodb://127.0.0.1:27017/pms` (already the default)
- Atlas: `mongodb+srv://<user>:<password>@<cluster>.mongodb.net/pms`

```bash
npm run dev     # starts on http://localhost:4000
```

Collections (`users`, `files`, `documents`, `todos`, etc.) are created
automatically by Mongoose the first time you insert data — no manual
migration step needed.

**Don't have MongoDB installed yet?**
```bash
# macOS (Homebrew)
brew tap mongodb/brew && brew install mongodb-community && brew services start mongodb-community

# Ubuntu/Debian — see the official guide (Ubuntu 24.04 dropped mongodb-org
# from default repos, so you need Mongo's own apt source):
# https://www.mongodb.com/docs/manual/tutorial/install-mongodb-on-ubuntu/

# Windows
# Download the installer from https://www.mongodb.com/try/download/community
```
Or skip local install entirely and point `MONGO_URI` at a free Atlas
cluster — often the fastest path if you don't want to install anything.

### 2. Frontend

```bash
cd frontend
npm install
cp .env.example .env      # only needed if your backend isn't on :4000
npm run dev                 # starts on http://localhost:5173
```

Open **http://localhost:5173**, sign up for an account, and start uploading
documents.

### 3. Try the extraction flow
- Go to **Identity Documents** → *Add Document*.
- Pick "passport" (or any type) and upload a sample image or PDF.
- Review the extracted fields in the form, fix anything OCR got wrong, and
  save.
- Check MongoDB directly if you want to see the raw data:
  ```bash
  mongosh "mongodb://127.0.0.1:27017/pms"
  > db.documents.find().pretty()
  > db.files.find().pretty()
  ```
- Check the **Dashboard** — any document with a renewal/expiry date shows
  up under **Upcoming Renewals** with a live color-coded countdown; once
  it's within 10 days (or already expired) it also appears in the 🔔
  notification bell in the sidebar.

### Building for production
```bash
cd frontend && npm run build   # outputs static files to frontend/dist
```
Serve `frontend/dist` with any static host, and run the backend as a
normal Node process (e.g. behind `pm2` or a systemd service), pointing
`CLIENT_ORIGIN` in `backend/.env` at your deployed frontend URL and
`MONGO_URI` at your production database (Atlas is the easiest option for
a real deployment).

---

## Recently added features

### 1. Document Renewal Reminder System
Every document/module record already has an `expiryDate` field — it now
doubles as the **Renewal Date**, edited via a real date picker
(`<input type="date">`) instead of free text. Wherever a renewal date is
shown (module cards, the document details modal, the Dashboard), it renders
through `frontend/src/components/RenewalBadge.jsx`, which computes a live,
color-coded countdown ("125 Days Remaining", "Expires Today", "Expired 5
Days Ago") using `frontend/src/utils/renewals.js`:
- 🟢 green — 30+ days · 🟡 yellow — < 30 days · 🟠 orange — < 15 days ·
  🔴 red — < 10 days / expires today · ⚪ grey — expired
- Badges fade/slide in on mount and re-derive themselves hourly so a
  long-open tab never shows a stale countdown.

The Dashboard's **Upcoming Renewals** widget (`pages/Dashboard.jsx`) lists
every record with a renewal date, most urgent first. The sidebar's 🔔
notification bell (`components/NotificationBell.jsx`) polls
`/api/dashboard/summary` and surfaces a dropdown + badge count for anything
within 10 days of renewal (including already-expired items) —
`backend/src/routes/dashboard.js` computes this list server-side as
`renewalReminders`.

### 2. Drag-and-Drop Dashboard & Module Reordering
Built with `@dnd-kit` (`core` + `sortable`, mobile-friendly via a
`TouchSensor`). `components/dnd/ReorderableList.jsx` +
`components/dnd/SortableItem.jsx` are small, reusable wrappers used in two
places:
- **Sidebar** (`components/Layout.jsx`, edit mode) — drag the ⠿ handle to
  reorder categories; replaces the old ↑/↓ buttons.
- **Dashboard** "Documents by Module" grid — drag whole cards to reorder.

Both call the existing `PUT /api/categories/reorder` endpoint, so order is
persisted per-user in MongoDB (`Category.order`) and restored on next
login — no schema changes were needed since this already existed.

### 3. Notes System
Every document/module record now supports unlimited notes
(`backend/src/models/Document.js` — a `notes` subdocument array with
`title`, `description`, and timestamps). Managed from the document details
modal via `components/NotesPanel.jsx`: add/edit/delete, expand/collapse
per-note descriptions, fade-in + hover-elevation animated cards, and a
search box (once a record has more than one note) that filters by title or
description.

### 4. Renewal Type — Auto vs Manual
Every document with a renewal date now also has a `renewalType`
(`manual` | `auto`, `backend/src/models/Document.js`), set via a radio
toggle in the upload/edit form. Documents marked **Auto Renewal** are
excluded from the urgent 🔔 notification list and the dashboard's
"need attention" count (no action needed from the user) but still show up
in the Upcoming Renewals widget, tagged "🔄 Auto" via `RenewalBadge`.

### 5. Download Excel
`frontend/src/utils/exportExcel.js` (built on `xlsx` / SheetJS) exports any
list of rows to a real, formatted `.xlsx` file entirely client-side — no
backend round-trip. The reusable `components/DownloadExcelButton.jsx` is
wired into every module page, the To-Dos page, the Investments page, and
the Dashboard's Upcoming Renewals widget.

### 6. Investments Module (Phase 1 — Mutual Funds & Gold)
A new sidebar page (`pages/Investments.jsx`) for tracking Mutual Fund and
Gold holdings, with **prices that update automatically** rather than
requiring the user to re-type current values:

- **Mutual Funds** — `backend/src/services/amfiCache.js` fetches and
  caches AMFI's free, public daily NAV feed (`NAVAll.txt`, no API key
  needed). The same cached list powers both the "search a scheme by name"
  autocomplete in `components/InvestmentForm.jsx` and the live NAV used to
  price every holding.
- **Gold** — `backend/src/services/goldPriceCache.js` is a pluggable
  provider: set `GOLD_API_KEY` in `backend/.env` (a free-tier key from a
  provider like [goldapi.io](https://www.goldapi.io) works) and gold
  holdings auto-price the same way mutual funds do. Without a key, gold
  simply uses the value the user enters manually — nothing breaks, it just
  isn't automatic until a key is added.
- Current value and gain/loss are **computed on read**
  (`backend/src/services/investmentPricing.js`), not stored — so a single
  price-cache refresh instantly updates every holding for every user, and
  the 🔄 **Refresh Now** button on the Investments page can force an
  immediate refresh instead of waiting for the daily cache TTL.
- **Net Worth** on the Dashboard now combines Bank balances *and*
  Investments into one number (`backend/src/routes/dashboard.js`), with a
  breakdown donut chart (Mutual Fund vs Gold) on the Investments page
  itself.
- Each holding can optionally carry a **reminder date** (SIP due date,
  gold bond maturity, etc.) with the same Auto/Manual toggle as documents
  — these feed straight into the existing renewal-reminder system
  (dashboard widget + 🔔 notification bell), tagged so they're
  distinguishable from document renewals.
- Stocks, FDs-as-investments, and PF/PPF/NPS are intentionally not in this
  phase — see "What's next" below.

---

## How the upload + extraction module works

1. **Upload** — user picks a document type (e.g. "passport") and a file on
   any module page and hits *Upload & Extract*.
2. **Backend (`POST /api/documents/extract`)**:
   - Saves the raw file to `backend/uploads/` (see `services/storage.js` —
     the only place that touches the filesystem for user files, so
     swapping to S3 later means rewriting just this one file; it's
     completely independent of the database choice).
   - Runs the file through `services/extraction.js`:
     - **Images** (jpg/png/webp) → OCR via `tesseract.js`.
     - **PDFs** → text layer extraction via `pdf-parse`. If a PDF has no
       real text layer (scanned/image-only), the API returns a warning
       telling the user to fill fields manually or re-upload as an image.
       Full scanned-PDF OCR needs rasterizing pages with an external binary
       (e.g. `poppler`), which is intentionally out of scope here — flagged
       clearly, not silently broken.
     - **DOCX** → text extraction via `mammoth`.
   - Runs regex heuristics to guess dates, amounts, emails, phone numbers,
     and document-type-specific fields (passport number, policy number,
     account number, invoice number, etc).
   - Returns suggested fields to the frontend — **nothing is saved as final
     data yet.**
3. **Review** — the frontend shows every guessed field in an editable form
   so the user can correct OCR/regex mistakes before anything is stored.
4. **Confirm & Save (`POST /api/documents`)** — creates the actual
   `Document` record in MongoDB, linking the confirmed fields to the
   already-uploaded file.

---

## API overview

Same REST contract regardless of database — the frontend doesn't know or
care that it's talking to MongoDB instead of SQLite.

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/auth/signup` | Create account, starts session |
| POST | `/api/auth/login` | Log in, starts session |
| POST | `/api/auth/logout` | Destroy session |
| GET | `/api/auth/me` | Current logged-in user |
| POST | `/api/auth/forgot-password` | Mocked: returns a reset token instead of emailing it |
| POST | `/api/auth/reset-password` | Reset password using the token |
| POST | `/api/documents/extract` | Upload a file, run OCR/parsing, return suggested fields |
| POST | `/api/documents` | Save a confirmed document record |
| GET | `/api/documents?module_type=&search=` | List documents, optionally filtered |
| GET | `/api/documents/:id` | Get one document |
| PUT | `/api/documents/:id` | Update a document |
| DELETE | `/api/documents/:id` | Delete a document |
| GET | `/api/documents/file/:fileId` | Stream/download the original uploaded file |
| POST | `/api/documents/:id/notes` | Add a note to a document/module record |
| PUT | `/api/documents/:id/notes/:noteId` | Edit a note |
| DELETE | `/api/documents/:id/notes/:noteId` | Delete a note |
| GET/POST/PUT/DELETE | `/api/todos` | To-do CRUD |
| GET | `/api/categories` | List the user's sidebar categories (custom modules) |
| POST | `/api/categories` | Add a new category |
| PUT | `/api/categories/:id` | Rename / change icon |
| PUT | `/api/categories/reorder` | Persist drag-and-drop reordered category list |
| DELETE | `/api/categories/:id` | Delete a category (blocked if documents still use it) |
| GET | `/api/investments` | List the user's investments, priced live |
| POST | `/api/investments` | Add a Mutual Fund or Gold holding |
| PUT | `/api/investments/:id` | Edit a holding |
| DELETE | `/api/investments/:id` | Delete a holding |
| GET | `/api/investments/mf-schemes?search=` | Mutual fund scheme autocomplete (cached AMFI data) |
| POST | `/api/investments/refresh-prices` | Force-refresh the NAV / gold price caches |
| GET | `/api/investments/summary` | Totals (invested, current value, gain, breakdown by type) |
| GET | `/api/dashboard/summary` | Pending to-dos, combined Net Worth (bank + investments), device count, and renewal data (`renewals`, `renewalReminders`) |

All `/api/*` routes except signup/login/forgot-password require an active
session cookie (sent automatically by the frontend's axios client).

**Note on IDs:** MongoDB's `_id` (ObjectId) is exposed to the frontend as a
plain string `id` field via each Mongoose model's `toJSON` transform, so
the rest of the app works with simple string IDs everywhere.

---

## Database (MongoDB collections)

Already modeled (via Mongoose, in `backend/src/models/`), covering both
what's wired up in the UI now and what's coming next:

- `users`, `files` (generic file registry used by every module)
- `documents` (generic: identity, insurance, bill, tenancy, legal, asset, device docs)
- `bankaccounts`, `subscriptions`, `healthrecords`, `devices`,
  `travelplans`, `todos`
- `sessions` (created automatically by `connect-mongo` to persist login sessions)

No migrations needed — Mongoose creates collections on first write, and
schema changes are just edits to the model files.

---

## What's next (build out module by module)

Now that upload+extraction, auth, and the dashboard shell all work, the
remaining modules from your spec — in the order I'd suggest:

1. **Investments — Phase 2 (Stocks)** — same auto-price-fetch pattern as
   Mutual Funds/Gold, via a public NSE/BSE market-data source; quantity +
   avg buy price already supported by the `Investment` model.
2. **Investments — Phase 3** — PF/PPF/NPS and treating existing Fixed
   Deposits as investments (maturity reminders already work via
   `reminderDate`, just needs its own entry form).
3. **Health Records** — reuses the same upload/extraction flow for reports
   and prescriptions, plus a weight/BMI tracker with a simple chart
   (`recharts` is already installed in the frontend for this).
4. **Bank Accounts** — dedicated form (not just generic document upload)
   for account details + statement uploads, feeding the "net worth" stat.
5. **Travel Plans & Itineraries** — trip records with date ranges.
6. Configurable renewal reminder thresholds (currently a fixed 10-day
   window) + optional email/browser push notifications on top of the
   in-app bell.
7. Per-module dedicated detail forms beyond the generic document upload
   (e.g. structured "warranty tracking" fields for Devices, "billing cycle"
   fields for Subscriptions) — Mongoose models for these already exist.

Tell me which one to build next and I'll add it the same way — schema
already exists, so it's mostly routes + UI.
