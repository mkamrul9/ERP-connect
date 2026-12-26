interface MigrationDatabase {
  run: (sql: string, values?: any[]) => Promise<unknown>;
  all: (sql: string, values?: any[]) => Promise<any[]>;
  postgres: boolean;
}

/** Idempotent schema upgrades shared by fresh installs and existing workspaces. */
export async function applyWorkspaceMigrations({
  run,
  all,
  postgres
}: MigrationDatabase) {
  const id = postgres ? 'SERIAL PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
  const timestamp = postgres ? 'TIMESTAMPTZ' : 'DATETIME';
  await run(`CREATE TABLE IF NOT EXISTS tenants (id ${id}, name TEXT NOT NULL, subdomain TEXT, created_at ${timestamp} DEFAULT CURRENT_TIMESTAMP)`);
  await run(`INSERT INTO tenants (id, name) VALUES (1, 'My workspace') ON CONFLICT (id) DO NOTHING`);
  await run(`CREATE TABLE IF NOT EXISTS customers (
    id ${id}, tenant_id INTEGER DEFAULT 1, company TEXT NOT NULL, contact TEXT DEFAULT '',
    email TEXT DEFAULT '', phone TEXT DEFAULT '', status TEXT DEFAULT 'Lead', value REAL DEFAULT 0,
    archived INTEGER DEFAULT 0, created_at ${timestamp} DEFAULT CURRENT_TIMESTAMP
  )`);
  await run(`CREATE TABLE IF NOT EXISTS assets (
    id ${id}, tenant_id INTEGER DEFAULT 1, item TEXT NOT NULL, category TEXT NOT NULL,
    assigned_to TEXT DEFAULT '', status TEXT DEFAULT 'Available', condition TEXT DEFAULT 'New',
    archived INTEGER DEFAULT 0, created_at ${timestamp} DEFAULT CURRENT_TIMESTAMP
  )`);
  await run(`CREATE TABLE IF NOT EXISTS automations (
    id ${id}, tenant_id INTEGER DEFAULT 1, name TEXT NOT NULL, trigger_event TEXT NOT NULL,
    action_type TEXT NOT NULL, action_payload TEXT DEFAULT '', is_active INTEGER DEFAULT 0,
    created_at ${timestamp} DEFAULT CURRENT_TIMESTAMP
  )`);
  await run(`CREATE TABLE IF NOT EXISTS automation_logs (
    id ${id}, tenant_id INTEGER DEFAULT 1, automation_id INTEGER,
    triggered_at ${timestamp} DEFAULT CURRENT_TIMESTAMP, status TEXT DEFAULT 'SUCCESS', details TEXT
  )`);
  const money = postgres ? 'NUMERIC(16,2)' : 'REAL';
  await run(`CREATE TABLE IF NOT EXISTS invoices (
    id ${id}, tenant_id INTEGER DEFAULT 1, kind TEXT NOT NULL DEFAULT 'INVOICE', seq INTEGER NOT NULL, number TEXT NOT NULL,
    customer_id INTEGER, customer_name TEXT NOT NULL, customer_email TEXT DEFAULT '', customer_address TEXT DEFAULT '',
    issue_date TEXT NOT NULL, due_date TEXT, status TEXT NOT NULL DEFAULT 'DRAFT', items TEXT NOT NULL,
    subtotal ${money} DEFAULT 0, discount ${money} DEFAULT 0, tax_rate ${money} DEFAULT 0, tax_amount ${money} DEFAULT 0,
    total ${money} DEFAULT 0, amount_paid ${money} DEFAULT 0, notes TEXT DEFAULT '', created_by INTEGER,
    created_at ${timestamp} DEFAULT CURRENT_TIMESTAMP
  )`);
  await run(`CREATE TABLE IF NOT EXISTS invoice_payments (
    id ${id}, tenant_id INTEGER DEFAULT 1, invoice_id INTEGER NOT NULL, amount ${money} NOT NULL, method TEXT DEFAULT 'Bank transfer',
    paid_on TEXT NOT NULL, note TEXT DEFAULT '', created_by INTEGER, created_at ${timestamp} DEFAULT CURRENT_TIMESTAMP
  )`);
  await run('CREATE UNIQUE INDEX IF NOT EXISTS idx_invoices_sequence ON invoices(tenant_id, kind, seq)');
  await run('CREATE INDEX IF NOT EXISTS idx_invoice_payments_invoice ON invoice_payments(invoice_id)');
  const memberColumns = [['password_changed_at', postgres ? 'BIGINT' : 'INTEGER'], ['must_change_password', 'INTEGER DEFAULT 0'], ['job_title', "TEXT DEFAULT ''"]];
  const existing = postgres ? [] : (await all('PRAGMA table_info(members)')).map(column => column.name);
  for (const [name, type] of memberColumns) {
    if (postgres) await run(`ALTER TABLE members ADD COLUMN IF NOT EXISTS ${name} ${type}`);else if (!existing.includes(name)) await run(`ALTER TABLE members ADD COLUMN ${name} ${type}`);
  }
  // Rules saved before the engine existed were drafts, so none may start by itself.
  if (!(await all("SELECT key FROM settings WHERE key = 'workflow_engine_ready'")).length) {
    await run('UPDATE automations SET is_active = 0');
    await run("INSERT INTO settings (key, value) VALUES ('workflow_engine_ready', 'true')");
  }
  const tables = ['members', 'attendance', 'tasks', 'leave_requests', 'expense_categories', 'expenses', 'credentials', 'meetings', 'tenders', 'active_sessions', 'notifications', 'email_jobs', 'automations', 'automation_logs', 'customers', 'assets'];
  for (const table of tables) {
    if (postgres) await run(`ALTER TABLE ${table} ADD COLUMN IF NOT EXISTS tenant_id INTEGER DEFAULT 1`);else if (!(await all(`PRAGMA table_info(${table})`)).some(column => column.name === 'tenant_id')) await run(`ALTER TABLE ${table} ADD COLUMN tenant_id INTEGER DEFAULT 1`);
    await run(`UPDATE ${table} SET tenant_id = 1 WHERE tenant_id IS NULL`);
    await run(`CREATE INDEX IF NOT EXISTS idx_${table}_tenant ON ${table}(tenant_id)`);
  }
  await run('CREATE INDEX IF NOT EXISTS idx_tasks_workspace_date ON tasks(tenant_id, task_date)');
  await run('CREATE INDEX IF NOT EXISTS idx_expenses_workspace_date ON expenses(tenant_id, expense_date)');
}
