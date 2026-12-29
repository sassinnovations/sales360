import { AsyncLocalStorage } from "async_hooks";
import { Pool, types, type PoolClient } from "pg";
import { seedIfEmpty } from "./seed";
import { SCHEMA } from "./schema";

types.setTypeParser(20, (value) => Number(value));
types.setTypeParser(1700, (value) => Number(value));

type SqlValue = string | number | null | bigint | boolean;

const globalForDb = globalThis as unknown as {
  sales360Pool?: Pool;
  sales360Ready?: Promise<void>;
};

const tx = new AsyncLocalStorage<PoolClient>();
const initScope = new AsyncLocalStorage<true>();

function connectionString() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is required. Example: postgres://sales360:sales360@localhost:5432/sales360");
  }
  return url;
}

function pool() {
  if (!globalForDb.sales360Pool) {
    const connectionStringValue = connectionString();
    const remote = !connectionStringValue.includes("localhost");
    globalForDb.sales360Pool = new Pool({
      connectionString: connectionStringValue,
      max: remote ? 3 : 10,
      idleTimeoutMillis: remote ? 5000 : 10000,
      connectionTimeoutMillis: 15000,
    });
  }
  return globalForDb.sales360Pool;
}

function toPostgres(sql: string) {
  const quoted = sql.replace(/\bas\s+([a-z][a-zA-Z]*[A-Z][a-zA-Z]*)\b/g, 'as "$1"');
  const ilike = quoted.replace(/\blike\b/gi, "ilike");
  let out = "";
  let index = 0;
  for (let i = 0; i < ilike.length; i++) {
    const ch = ilike[i];
    if (ch === "'") {
      let j = i + 1;
      while (j < ilike.length) {
        if (ilike[j] === "'" && ilike[j + 1] === "'") {
          j += 2;
          continue;
        }
        if (ilike[j] === "'") {
          j += 1;
          break;
        }
        j += 1;
      }
      out += ilike.slice(i, j);
      i = j - 1;
      continue;
    }
    if (ch === "?") {
      index += 1;
      out += `$${index}`;
      continue;
    }
    out += ch;
  }
  return out;
}

async function query(sql: string, params: SqlValue[] = []) {
  if (!initScope.getStore()) await ready();
  const text = toPostgres(sql);
  const values = params.map((value) => (typeof value === "bigint" ? Number(value) : value));
  const client = tx.getStore();
  return client ? client.query(text, values) : pool().query(text, values);
}

async function ensureColumns() {
  const wanted: { table: string; column: string; definition: string }[] = [
    { table: "campaign_members", column: "stage", definition: "text not null default 'New'" },
    { table: "contracts", column: "renewal_status", definition: "text not null default 'Not Started'" },
    ...["first_name", "last_name", "linkedin_url", "city", "state", "country"].map((column) => ({ table: "leads", column, definition: "text" })),
    ...["city", "state", "country"].map((column) => ({ table: "contacts", column, definition: "text" })),
    { table: "opportunities", column: "customer_type", definition: "text" },
    { table: "accounts", column: "city", definition: "text" },
    { table: "accounts", column: "state", definition: "text" },
    { table: "accounts", column: "annual_revenue", definition: "real" },
    { table: "accounts", column: "linkedin_url", definition: "text" },
    { table: "accounts", column: "account_status", definition: "text not null default 'New'" },
    ...["category", "work_authorization", "requirement_date"].map((column) => ({ table: "requirements", column, definition: "text" })),
    ...["address", "created_by", "website_domain"].map((column) => ({ table: "accounts", column, definition: "text" })),
    ...["first_name", "last_name", "linkedin_url", "source", "stage", "website", "industry"].map((column) => ({ table: "contacts", column, definition: "text" })),
    { table: "opportunities", column: "engagement_model", definition: "text" },
    { table: "activities", column: "disposition", definition: "text" },
    { table: "activities", column: "account_id", definition: "text" },
    { table: "activities", column: "contact_id", definition: "text" },
    ...["from_name", "from_email", "template_subject", "template_body", "scheduled_at"].map((column) => ({ table: "campaigns", column, definition: "text" })),
    { table: "campaigns", column: "sent_count", definition: "integer not null default 0" },
    { table: "campaigns", column: "template_id", definition: "text" },
    { table: "campaigns", column: "list_id", definition: "text" },
    { table: "users", column: "photo_url", definition: "text" },
    { table: "users", column: "notify_email", definition: "integer not null default 1" },
    { table: "users", column: "notify_tasks", definition: "integer not null default 1" },
  ];
  await query(`create table if not exists crm_lists (
    id text primary key,
    tenant_id text not null,
    name text not null,
    created_by text,
    created_at text not null
  )`);
  await query(`create table if not exists crm_list_members (
    list_id text not null,
    record_type text not null,
    record_id text not null,
    primary key (list_id, record_type, record_id)
  )`);
  await query(`create table if not exists email_templates (
    id text primary key,
    tenant_id text not null,
    name text not null,
    subject text not null,
    body text not null,
    created_by text,
    created_at text not null
  )`);
  await query(`create table if not exists website_enquiries (
    id text primary key,
    tenant_id text not null,
    name text not null,
    email text,
    company text,
    message text,
    page_url text,
    created_at text not null
  )`);
  const existing = await query(
    `select table_name, column_name from information_schema.columns
     where table_schema = 'public'
       and table_name in ('campaign_members', 'contracts', 'leads', 'contacts', 'opportunities', 'accounts', 'requirements', 'activities', 'campaigns', 'users')`,
  );
  const have = new Set(existing.rows.map((row) => `${row.table_name}.${row.column_name}`));
  for (const column of wanted) {
    if (!have.has(`${column.table}.${column.column}`)) {
      await query(`alter table ${column.table} add column ${column.column} ${column.definition}`);
    }
  }
  const rows = await query(
    `select id, name from leads
     where name is not null and name <> ''
       and coalesce(first_name, '') = '' and coalesce(last_name, '') = ''`,
  );
  for (const row of rows.rows) {
    const parts = String(row.name).trim().split(/\s+/);
    await query("update leads set first_name = ?, last_name = ? where id = ?", [
      parts[0] ?? "",
      parts.slice(1).join(" "),
      String(row.id),
    ]);
  }
  const roleMap: [string, string][] = [
    ["owner", "super_admin"],
    ["bdm", "sales_executive"],
    ["recruiter", "manager"],
    ["delivery", "support"],
    ["finance", "viewer"],
    ["auditor", "viewer"],
  ];
  for (const [from, to] of roleMap) {
    await query("update users set role = ? where role = ?", [to, from]);
  }
  const pipelines = await query(`select id, tenant_id from pipelines`);
  for (const pipeline of pipelines.rows) {
    const tenantId = String(pipeline.tenant_id);
    const pipelineId = String(pipeline.id);
    const existingStages = await query(`select name, sort_order from stages where pipeline_id = ?`, [pipelineId]);
    const names = new Set(existingStages.rows.map((row) => String(row.name)));
    const maxSort = existingStages.rows.reduce((max, row) => Math.max(max, Number(row.sort_order ?? 0)), 0);
    const extras: [string, number, number, string][] = [
      ["In Progress", 40, maxSort + 1, "open"],
      ["Hold", 20, maxSort + 2, "open"],
      ["Closed Won", 100, maxSort + 3, "won"],
      ["Closed Lost", 0, maxSort + 4, "lost"],
    ];
    for (const [name, probability, sort, kind] of extras) {
      if (names.has(name)) continue;
      await query(
        `insert into stages (id, tenant_id, pipeline_id, name, probability, sort_order, kind) values (?, ?, ?, ?, ?, ?, ?)`,
        [`stg_${pipelineId}_${name.toLowerCase().replace(/\s+/g, "_")}`, tenantId, pipelineId, name, probability, sort, kind],
      );
    }
  }
  await query("update users set name = 'Sass Innovations' where lower(email) = 'info@sassinnovations.com' and name = 'Priya Shah'");
  await query(
    "update tenants set name = 'Sass Innovations', legal_name = 'Sass Innovations Pvt. Ltd.', website = 'https://sassinnovations.com' where name = 'Northstar Systems'",
  );
}

async function init() {
  await initScope.run(true, async () => {
    await pool().query(SCHEMA);
    await ensureColumns();
    await seedIfEmpty({ one, run, transaction });
  });
}

export function ready() {
  if (!globalForDb.sales360Ready) {
    const pending = init().catch((error) => {
      if (globalForDb.sales360Ready === pending) globalForDb.sales360Ready = undefined;
      throw error;
    });
    globalForDb.sales360Ready = pending;
  }
  return globalForDb.sales360Ready;
}

export function mapRow<T>(row: Record<string, unknown> | undefined | null): T | undefined {
  if (!row) return undefined;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(row)) {
    const camel = key.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase());
    out[camel] = typeof value === "bigint" ? Number(value) : value;
  }
  return out as T;
}

export async function all<T = Record<string, unknown>>(sql: string, ...params: SqlValue[]): Promise<T[]> {
  const result = await query(sql, params);
  return result.rows.map((row) => mapRow<T>(row)!);
}

export async function one<T>(sql: string, ...params: SqlValue[]): Promise<T | undefined> {
  const result = await query(sql, params);
  return mapRow<T>(result.rows[0]);
}

export async function run(sql: string, ...params: SqlValue[]) {
  const result = await query(sql, params);
  return { changes: result.rowCount ?? 0 };
}

export async function transaction<T>(fn: () => Promise<T>): Promise<T> {
  if (!initScope.getStore()) await ready();
  const client = await pool().connect();
  try {
    await client.query("BEGIN");
    const result = await tx.run(client, fn);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
