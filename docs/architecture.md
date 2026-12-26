# Application structure

`server.ts` prepares Next.js, creates the Express API through `createApiApp()`, and
passes non-API requests to Next.js. Development and production use this same
entry point. Run the application from the repository root.

## Frontend boundaries

`app/` contains route adapters and application metadata. Existing URLs are kept
for compatibility: `/dashboard` opens Tasks, `/accounts` opens Expenses, `/crm`
opens Customers, `/admin` opens Settings, and `/chat` opens Help.

Each business area lives in `src/features/`. A page has a descriptive PascalCase
name such as `FinancePage.tsx` or `PeoplePage.tsx`. Feature forms and visual
subcomponents live in its `components/` directory. Types, constants, and helpers
use domain names such as `expense.types.ts`, `expense.constants.ts`, and
`expense.utils.ts`. Use `.tsx` only when a file contains JSX.

`src/components/layout/` owns the sidebar, header, search, notifications, and
creation shortcuts. `src/components/ui/` owns reusable controls. Shared business
lists and saved views belong in `src/components/data/`. Customers and assets use
the shared directory feature with separate typed configuration.

`@/` resolves to `src/`. Client code must not import server modules. Shared
contracts, such as record search responses, belong in `src/shared/`.

## Design and interaction

Load `base.css`, `workspace.css`, `readability.css`, and `shell.css` in that order; `shell.css`
owns the navigation, phone layout (820px and below) and print rules. Reuse theme
variables for surfaces, borders, colors, and typography. Headings use weight 600;
body text uses a normal weight and labels use 500. Standard text is 15px, with a
17px large-text option. Labels and supporting text follow the same size setting.
Display preferences and saved list views are stored per user in this browser.

Use `PageHeader`, `Dialog`, and the shared table controls for new screens.
Dialogs need a visible title, labeled actions, keyboard dismissal, focus
containment, and a scrollable body. Existing record forms use `useDialogFocus`
and the `record-sheet` style. Prefer short labels and contextual empty states.
Tables scroll within their own container on phones.

Record search is server-backed and role/tenant scoped. Search results carry a
record identifier and date/month where required. `useRecordShortcut` opens the
matching record, and `useCreateShortcut` handles the `?create=1` entry points.
Use `checkedFetch` for mutations so an HTTP error cannot be shown as a success.
CSV exports escape quotes, preserve Unicode, and neutralize formula-like text.

## API and persistence

`src/server/create-api-app.ts` composes middleware, routes, and background jobs.
Route modules register one business domain each. Keep authentication in
`middleware/authentication.ts` and reusable delivery work in `services/`.
Node-side imports use relative `.js` extensions for the TypeScript runtime.

`database/database.ts` selects SQLite or PostgreSQL and exposes `dbAll`, `dbGet`,
and `dbRun`. Request tenant context uses AsyncLocalStorage. `tenant-scope.ts`
applies tenant filters and handles joined queries and parameter ordering.
Settings are global to the deployment, so run one installation per company. The reminder scheduler visits
each tenant explicitly rather than running with an unscoped background context.

`workspace-migrations.ts` adds missing workspace tables, tenant columns, and
indexes idempotently. Existing tenant identifiers and configured member
passwords are preserved. Legacy task and leave statuses are normalized at
startup. Extend migrations for both database engines when adding stored fields.

## Checks and scripts

Run `npm run typecheck`, `npm test`, and `npm run build`. Integration tests start
an isolated API and temporary SQLite database with background jobs disabled.
They never use the working `erp.db`. CSV behavior is checked separately in
`tests/unit/`. Browser checks cover responsive pages, forms, search, and views.

Maintained scripts have action-based names such as `inspect-database.ts` and
`seed-demo-data.cjs`. Seeders modify data and are intended for disposable demo
workspaces. `scripts/archive/` preserves historical experiments; it is excluded
from type checking and must not be imported or run as application code.

## Money, dates and time zones

The company's currency, time zone and weekend come from Settings. Use the helpers in
`src/shared/workspace.ts` in both client and server code: `formatMoney`, `workspaceDate`,
`formatDateTime`, and `workspaceInput` with `workspaceInstant` for date-time fields. Do not
use the browser's or server's own time zone, or `toISOString().slice(0, 10)` for "today".

## Assistant

`services/assistant/` talks to Ollama. Small local models skip lookups, retell figures wrongly and
guess dates, so the app does those parts itself:

- `lookups.ts` answers questions about records and writes the answer. The model never retells it.
- `safeguards.ts` recognises clear questions, which then need no model, and flags figures in the
  model's own text that are not in the records.
- `spoken-dates.ts` reads dates, months and times from the person's words.
- `business-tools.ts` prepares new records. It returns a draft or a question about a missing
  detail; the browser shows the draft as a card and, after confirmation, sends it to the ordinary
  API, which validates it again.
- `conversation.ts` ties these together and uses the model for everything else.

Lookups and drafts run with the signed-in member's role. A new one needs no new permission code,
but must be marked `admin` when its route is. Test changes against a real small model as well as
the simulated one in `tests/integration/assistant.test.ts`.

## Workflows and reminders

Routes call `emitWorkflowEvent`; `workflow-engine.ts` runs matching rules and records the
result. The reminder scheduler runs every minute and visits each tenant explicitly.

## Installable app

`next.config.mjs` generates `public/sw.js` in production builds. It keeps static files only.
Pages always come from the network, with `/offline` as the fallback, and `/api` responses
are never stored on the device.

## Product boundaries

Email is simulated unless a Brevo key is configured. This is an operations workspace with
invoicing, not a general ledger, payroll or stock-movement system. Automated tests run on
SQLite; the PostgreSQL path needs its own check before a deployment relies on it.
