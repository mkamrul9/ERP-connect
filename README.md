<h1 align="center">ERP-connect</h1>

<p align="center">
  <strong>Enterprise Resource Planning — Internal Operations Platform</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Next.js-16-black?logo=nextdotjs&logoColor=white" alt="Next.js">
  <img src="https://img.shields.io/badge/Express-5-blue?logo=express&logoColor=white" alt="Express">
  <img src="https://img.shields.io/badge/TypeScript-7-3178C6?logo=typescript&logoColor=white" alt="TypeScript">
  <img src="https://img.shields.io/badge/Database-SQLite%20%2F%20PostgreSQL-003B57?logo=sqlite&logoColor=white" alt="Database">
  <img src="https://img.shields.io/badge/Node.js-%3E%3D20.0.0-339933?logo=nodedotjs&logoColor=white" alt="Node.js">
  <img src="https://img.shields.io/badge/Deploy-Render-46E3B7?logo=render&logoColor=white" alt="Render">
</p>

---

## Overview

**ERP-connect** is one workspace for a small or medium company's daily work: tasks,
attendance, customers, invoices, expenses, tenders, meetings, equipment and renewals.
It runs on a computer, tablet or phone, and includes an AI assistant that runs on your
own hardware.

Email (through [Brevo](https://www.brevo.com/)) is the only outside service, and it is optional.

---

## Modules

| Module | What it does |
|---|---|
| **Overview** | Check in and out, see what needs attention today, ask the assistant |
| **Assistant** | Answers questions about company records and prepares new ones for you to confirm |
| **Tasks** | Assign work with priority, deadline and reminders; quick add; overdue view |
| **People** | Attendance by day and month, time-off requests and approval, optional laptop check-in |
| **Customers** | Contacts, relationship status and opportunity value |
| **Invoices** | Quotes and invoices with tax and discount, part payments, print or save as PDF |
| **Expenses** | Monthly spending by category and department, with insights and CSV export |
| **Meetings / Tenders** | Schedules, deadlines, status and reminders |
| **Inventory** | Equipment, who holds it and its condition |
| **Access & renewals** | Services, usernames and expiry reminders |
| **Workflows** | "When a tender is won, create a task": rules that run by themselves |
| **Settings** | Company details, currency, time zone, weekend, tax, team, email, assistant, backup |

Employees see Overview, Assistant, Tasks and their own People page. Everything else is
for administrators, and the server enforces that as well as the menu.

This is not a payroll, general-ledger or stock-movement system.

---

## Getting started

Needs [Node.js](https://nodejs.org) 20 or newer.

```bash
git clone https://github.com/mkamrul9/ERP-connect.git
cd ERP-connect
npm install
npm run build
npm start
```

Open **http://localhost:3000**. On an empty database the first page asks for the company
name, currency, time zone and the first administrator. Then add people in
**Settings → Team**; each person chooses their own password at first sign-in.

For development, `npm run dev` also creates demo accounts, shown on the sign-in page.
To fill a disposable workspace with sample records:

```bash
npx tsx scripts/seed-demo-records.ts
```

### Connect the assistant

1. Install [Ollama](https://ollama.com/download) on the computer that runs ERP-connect.
2. Open **Settings → Assistant** and download a model. The page suggests one.
3. Ask something, for example "Who still owes us money?".

The assistant only sees what the signed-in person may see. It never saves anything by
itself: each new record appears as a card with **Confirm** and **Dismiss**.

Questions about records ("Who still owes us money?") are answered by ERP-connect directly, so
they are immediate and the figures match the pages. The model is used to understand requests,
prepare new records and write text such as a payment reminder. Dates and times are read from
your own words. On a laptop without a graphics card, `qwen3:1.7b` takes about 5–12 seconds for
these, and 20–30 seconds the first time. `qwen3:4b` writes better but needs about 6 GB of free
memory. Always read a drafted message before sending it. Record answers are in English.

### Use it on a phone

ERP-connect is an installable web app. Open its address on the phone, then choose
**Install app** (Android) or **Share → Add to Home Screen** (iPhone). Phones only allow
installation from an **https** address. Company records are not kept on the phone, so
it needs a connection to work.

---

## Environment variables

All are optional.

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `3000` | HTTP port |
| `SQLITE_DB_PATH` | `./erp.db` | SQLite file. Put it on a persistent disk when hosting |
| `DATABASE_URL` | *(none)* | Uses PostgreSQL instead of SQLite |
| `JWT_SECRET` | *(created and stored in the database)* | Signs sessions. Changing it signs everyone out |
| `DEMO_MODE` | on in development, off in production | Demo accounts and sign-in shortcuts |
| `TRUST_PROXY` | `1` on Render, otherwise off | Set to the number of reverse proxies in front of the app |
| `PUBLIC_URL` | *(from the request)* | Address used by the laptop check-in script |
| `OLLAMA_URL`, `OLLAMA_MODEL` | *(Settings → Assistant)* | Fixes the assistant's address or model |
| `BREVO_API_KEY`, `BREVO_SENDER_EMAIL` | *(Settings → Email)* | Fixes the email settings |

---

## Before giving it to a company

- Use https, and keep `DEMO_MODE` off.
- Replace any default passwords. The app asks for a new one if an old default is used.
- Set the sender address and Brevo key in **Settings → Email**, then send a test email.
- Download a backup from **Settings → Backup** regularly, and copy the database file itself:
  the download is for keeping and reading, there is no restore button.
- PostgreSQL has its own code path that the automated tests do not cover. Test it with a
  copy of your data before relying on it.
- Run one installation per company. Company settings are shared by a whole installation.

---

## Checks

```bash
npm run typecheck
npm test
npm run build
```

Tests use temporary SQLite databases, a stand-in email service and a stand-in AI server.
They never touch `erp.db` or send email.

---

## Tech Stack

### Frontend
- **Framework**: Next.js 16 (App Router)
- **Language**: TypeScript
- **Styling**: Pure CSS Variables — no Tailwind
- **Icons**: Lucide React
- **Charts**: Recharts

### Backend
- **Server**: Express 5
- **Language**: TypeScript (run via `tsx`)
- **Auth**: JWT in an HttpOnly cookie + `bcryptjs`
- **Database**: SQLite by default, PostgreSQL optional; same query API
- **Email**: Brevo Transactional API
- **Assistant**: Ollama, on your own machine

---

## Project Structure

```
ERP-connect/
├── app/                        # Next.js route adapters, metadata, root layout
├── src/
│   ├── features/               # Business pages, forms, models, helpers
│   ├── components/             # Shared layout, dialogs, tables, saved views
│   ├── providers/              # Authentication, theme, display preferences
│   ├── config/                 # Navigation definitions
│   ├── hooks/                  # Shared interaction hooks
│   ├── lib/                    # HTTP and CSV helpers
│   ├── shared/                 # Client/server contracts
│   ├── styles/                 # Base, workspace, readability and shell styles
│   └── server/
│       ├── create-api-app.ts   # API composition and startup
│       ├── routes/             # Domain-specific Express routes
│       ├── middleware/         # Authentication and role checks
│       ├── database/           # DB access, tenant scope, migrations
│       ├── services/           # Email, reminders, workflows, assistant
│       └── lib/                # Server date and network helpers
├── tests/                      # Isolated integration and unit checks
├── scripts/                    # Named inspection and demo-data tools
│   └── archive/                # Historical experiments, never app runtime
├── docs/                       # Maintainer documentation
├── public/                     # Static assets
├── server.ts                   # Entry point (Next.js + Express hybrid)
├── render.yaml                 # Render one-click deploy config
├── next.config.mjs
├── tsconfig.json
└── package.json
```

See [architecture and conventions](docs/architecture.md) for module boundaries,
file naming, route compatibility, and extension guidance.

---

## Deployment (Render)

The repo includes [`render.yaml`](./render.yaml) for one-click deployment.

1. Push to GitHub
2. On [Render](https://render.com) → **New → Web Service** → connect repo
3. Render reads `render.yaml`. The database needs a persistent disk, which Render only offers on paid plans, so choose one
4. Open the new address and complete the first-run setup straight away: whoever opens it first creates the administrator

Enter the Brevo key in **Settings → Email**; no redeploy is needed. A hosted copy cannot reach Ollama
on your own computer unless you point `OLLAMA_URL` at a machine it can reach.

---

> ERP-connect is designed for internal organisational use. All demo data is fictional.
