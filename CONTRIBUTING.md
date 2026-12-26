# Contributing to ERP-connect

Thank you for your interest in contributing! Please read this guide before opening a pull request.

---

## Development Setup

```bash
git clone https://github.com/mkamrul9/ERP-connect.git
cd ERP-connect
npm install
npm run dev
```

The app runs at **http://localhost:3000** using SQLite by default — no database setup required.

---

## Project Structure

| Path | Purpose |
|---|---|
| `app/` | Thin Next.js route adapters and metadata |
| `src/features/` | Feature pages, forms, models, constants, and helpers |
| `src/components/` | Reusable layout, tables, dialogs, and controls |
| `src/providers/` | Authentication, appearance, and display preferences |
| `src/server/routes/` | Domain-specific API route registration |
| `src/server/database/` | SQLite/PostgreSQL access, tenant scoping, and migrations |
| `src/server/services/` | Email, notifications, reminders, workflows, and the assistant |
| `server.ts` | Entry point — wires Next.js and Express together |
| `src/shared/` | Helpers used by both sides: money, dates, invoices |
| `scripts/` | Inspection tools and demo-data seeders |

---

## Code Conventions

- **TypeScript** everywhere — no plain `.js` in `src/` or `app/`
- **No Tailwind** — use shared variables and styles in `src/styles/`
- Keep route files thin; business UI belongs in a named `src/features/` module
- Register API routes in the relevant `src/server/routes/*-routes.ts` module, composed by `createApiApp()`
- Database queries go through `dbAll` / `dbGet` / `dbRun` from `src/server/database/database.ts` — never use the driver directly
- Use `isPostgres()` guard when writing SQL that differs between SQLite and PostgreSQL
- Format money and dates with `src/shared/workspace.ts`, never with the browser's or server's own time zone
- Check every new screen at phone width (375px) and in dark mode
- Use `@/` for frontend imports from `src/`, and relative `.js` imports within the Node server
- Read [architecture and conventions](docs/architecture.md) before extending a module

---

## Pull Request Guidelines

1. **One concern per PR** — keep changes focused
2. **Test locally** — run `npm run typecheck`, `npm test`, `npm run build`, and verify the affected module in `npm run dev`
3. **Update the README** if you add a new module or change environment variables
4. **No secrets in code** — API keys, passwords, and connection strings must use environment variables

---

## Reporting Issues

Open a GitHub Issue with:
- What you expected to happen
- What actually happened
- Steps to reproduce
- Node.js version (`node -v`)
