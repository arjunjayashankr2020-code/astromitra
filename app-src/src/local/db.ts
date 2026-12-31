/* Local data layer for the GitHub PWA / Android build.
 *
 * The AstroMitra Space runs its actions against a server SQLite DB via
 * Drizzle. GitHub Pages is static hosting, so this module provides the
 * exact subset of the Drizzle query-builder surface the Space server
 * code uses (select/insert/update/delete/batch, eq/and/isNull/inArray,
 * asc/desc, limit, returning, onConflictDoUpdate) backed by
 * localStorage. The Space's server/src actions, panels, auth and schema
 * run unmodified on top of it — same logic, same flow, same data
 * shapes; only the storage is on-device instead of on a server. */

type Row = Record<string, unknown>;

export interface Column {
  key: string;
  tableName: string;
  mode?: string;
  hasDefault: boolean;
  defaultValue?: unknown;
  defaultFn?: () => unknown;
  isPrimaryKey: boolean;
  autoIncrement: boolean;
  notNull(): Column;
  default(v: unknown): Column;
  primaryKey(opts?: { autoIncrement?: boolean }): Column;
  unique(): Column;
  $defaultFn(fn: () => unknown): Column;
}

export interface Table {
  __name: string;
  __cols: Record<string, Column>;
  [key: string]: unknown;
}

function makeColumn(mode?: string): Column {
  const col: Column = {
    key: "",
    tableName: "",
    mode,
    hasDefault: false,
    isPrimaryKey: false,
    autoIncrement: false,
    notNull() { return col; },
    default(v: unknown) { col.hasDefault = true; col.defaultValue = v; return col; },
    primaryKey(opts?: { autoIncrement?: boolean }) {
      col.isPrimaryKey = true;
      if (opts?.autoIncrement) col.autoIncrement = true;
      return col;
    },
    unique() { return col; },
    $defaultFn(fn: () => unknown) { col.defaultFn = fn; return col; },
  };
  return col;
}

export const integer = (_name: string, opts?: { mode?: string }) => makeColumn(opts?.mode);
export const real = (_name: string) => makeColumn();
export const text = (_name: string, _opts?: { enum?: readonly string[] }) => makeColumn();
export const primaryKey = (opts: { columns: Column[] }) => opts;

export function sqliteTable(
  name: string,
  cols: Record<string, Column>,
  _extra?: (t: Record<string, Column>) => unknown,
): Table {
  const table: Table = { __name: name, __cols: cols };
  for (const [key, col] of Object.entries(cols)) {
    col.key = key;
    col.tableName = name;
    table[key] = col;
  }
  return table;
}

export type SQLiteColumn = Column;

/* ---------- conditions / ordering ---------- */
type Cond = (row: Row) => boolean;
const norm = (v: unknown) => (v instanceof Date ? v.getTime() : v);

export const eq = (col: Column, value: unknown): Cond =>
  (row) => norm(row[col.key]) === norm(value);
export const isNull = (col: Column): Cond =>
  (row) => row[col.key] === null || row[col.key] === undefined;
export const inArray = (col: Column, values: unknown[]): Cond =>
  (row) => values.some((v) => norm(v) === norm(row[col.key]));
export const and = (...conds: Array<Cond | undefined>): Cond =>
  (row) => conds.every((c) => !c || c(row));

interface Order { col: Column; dir: 1 | -1 }
export const asc = (col: Column): Order => ({ col, dir: 1 });
export const desc = (col: Column): Order => ({ col, dir: -1 });

/* ---------- storage ---------- */
const STORAGE_KEY = "astromitra-local-db-v1";
interface Store { tables: Record<string, Row[]>; seq: Record<string, number> }
let cache: Store | null = null;

function load(): Store {
  if (cache) return cache;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Store;
      if (parsed && typeof parsed === "object" && parsed.tables) {
        cache = { tables: parsed.tables, seq: parsed.seq ?? {} };
        return cache;
      }
    }
  } catch { /* corrupted/blocked storage: start clean in memory */ }
  cache = { tables: {}, seq: {} };
  return cache;
}

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cache));
  } catch { /* storage full/blocked: keep working in memory */ }
}

const rowsOf = (store: Store, table: Table): Row[] =>
  (store.tables[table.__name] ??= []);

/* Convert a stored row to the shape server code expects (Dates back). */
function outRow(table: Table, row: Row): Row {
  const out: Row = {};
  for (const [key, col] of Object.entries(table.__cols)) {
    const v = row[key];
    out[key] = col.mode === "timestamp_ms" && typeof v === "number" ? new Date(v) : (v ?? null);
  }
  return out;
}

/* Convert an incoming value for storage (Dates to ms). */
function inValue(col: Column | undefined, v: unknown): unknown {
  if (v instanceof Date) return v.getTime();
  return v === undefined ? null : v;
}

function materialize(table: Table, values: Row, store: Store): Row {
  const row: Row = {};
  for (const [key, col] of Object.entries(table.__cols)) {
    if (values[key] !== undefined) {
      row[key] = inValue(col, values[key]);
    } else if (col.autoIncrement) {
      const next = (store.seq[table.__name] ?? 0) + 1;
      store.seq[table.__name] = next;
      row[key] = next;
    } else if (col.defaultFn) {
      row[key] = inValue(col, col.defaultFn());
    } else if (col.hasDefault) {
      row[key] = inValue(col, col.defaultValue);
    } else {
      row[key] = null;
    }
    if (col.autoIncrement && typeof row[key] === "number") {
      store.seq[table.__name] = Math.max(store.seq[table.__name] ?? 0, row[key] as number);
    }
  }
  return row;
}

/* ---------- query builders (lazy: execute on await, like Drizzle) ---------- */
class Query<T> implements PromiseLike<T> {
  private promise: Promise<T> | null = null;
  constructor(private run: () => T) {}
  then<R1 = T, R2 = never>(
    onFulfilled?: ((value: T) => R1 | PromiseLike<R1>) | null,
    onRejected?: ((reason: unknown) => R2 | PromiseLike<R2>) | null,
  ): PromiseLike<R1 | R2> {
    if (!this.promise) this.promise = Promise.resolve().then(this.run);
    return this.promise.then(onFulfilled, onRejected);
  }
}

class SelectQuery extends Query<Row[]> {
  private table: Table | null = null;
  private cond: Cond | null = null;
  private orders: Order[] = [];
  private limitN: number | null = null;
  constructor(private projection?: Record<string, Column>) {
    super(() => this.execute());
  }
  from(table: Table) { this.table = table; return this; }
  where(cond: Cond) { this.cond = cond; return this; }
  orderBy(...orders: Order[]) { this.orders = orders; return this; }
  limit(n: number) { this.limitN = n; return this; }
  private execute(): Row[] {
    const table = this.table as Table;
    let rows = rowsOf(load(), table).slice();
    if (this.cond) rows = rows.filter(this.cond);
    for (const { col, dir } of [...this.orders].reverse()) {
      rows.sort((a, b) => {
        const av = norm(a[col.key]) as number | string | null;
        const bv = norm(b[col.key]) as number | string | null;
        if (av === bv) return 0;
        if (av === null || av === undefined) return -dir;
        if (bv === null || bv === undefined) return dir;
        return (av < bv ? -1 : 1) * dir;
      });
    }
    if (this.limitN !== null) rows = rows.slice(0, this.limitN);
    if (this.projection) {
      const proj = this.projection;
      return rows.map((row) => {
        const out: Row = {};
        for (const [alias, col] of Object.entries(proj)) out[alias] = row[col.key] ?? null;
        return out;
      });
    }
    return rows.map((row) => outRow(table, row));
  }
}

class InsertQuery extends Query<Row[]> {
  private valuesList: Row[] = [];
  private conflict: { target: Column; set: Row } | null = null;
  constructor(private table: Table) { super(() => this.execute()); }
  values(v: Row | Row[]) { this.valuesList = Array.isArray(v) ? v : [v]; return this; }
  onConflictDoUpdate(opts: { target: Column; set: Row }) { this.conflict = opts; return this; }
  returning() { return this; }
  private execute(): Row[] {
    const store = load();
    const rows = rowsOf(store, this.table);
    const inserted: Row[] = [];
    for (const values of this.valuesList) {
      const row = materialize(this.table, values, store);
      if (this.conflict) {
        const targetKey = this.conflict.target.key;
        const existing = rows.find((r) => norm(r[targetKey]) === norm(row[targetKey]));
        if (existing) {
          for (const [k, v] of Object.entries(this.conflict.set)) {
            existing[k] = inValue(this.table.__cols[k], v);
          }
          inserted.push(outRow(this.table, existing));
          continue;
        }
      }
      rows.push(row);
      inserted.push(outRow(this.table, row));
    }
    save();
    return inserted;
  }
}

class UpdateQuery extends Query<Row[]> {
  private patch: Row = {};
  private cond: Cond | null = null;
  constructor(private table: Table) { super(() => this.execute()); }
  set(patch: Row) { this.patch = patch; return this; }
  where(cond: Cond) { this.cond = cond; return this; }
  returning() { return this; }
  private execute(): Row[] {
    const store = load();
    const updated: Row[] = [];
    for (const row of rowsOf(store, this.table)) {
      if (this.cond && !this.cond(row)) continue;
      for (const [k, v] of Object.entries(this.patch)) {
        row[k] = inValue(this.table.__cols[k], v);
      }
      updated.push(outRow(this.table, row));
    }
    save();
    return updated;
  }
}

class DeleteQuery extends Query<Row[]> {
  private cond: Cond | null = null;
  constructor(private table: Table) { super(() => this.execute()); }
  where(cond: Cond) { this.cond = cond; return this; }
  returning() { return this; }
  private execute(): Row[] {
    const store = load();
    const rows = rowsOf(store, this.table);
    const kept = this.cond ? rows.filter((r) => !this.cond!(r)) : [];
    const removed = rows.filter((r) => !kept.includes(r));
    store.tables[this.table.__name] = kept;
    save();
    return removed.map((r) => outRow(this.table, r));
  }
}

export interface LocalDb {
  select(projection?: Record<string, Column>): SelectQuery;
  insert(table: Table): InsertQuery;
  update(table: Table): UpdateQuery;
  delete(table: Table): DeleteQuery;
  batch(queries: Array<PromiseLike<unknown>>): Promise<unknown[]>;
}

export const localDb: LocalDb = {
  select: (projection) => new SelectQuery(projection),
  insert: (table) => new InsertQuery(table),
  update: (table) => new UpdateQuery(table),
  delete: (table) => new DeleteQuery(table),
  batch: async (queries) => {
    const results: unknown[] = [];
    for (const q of queries) results.push(await q);
    return results;
  },
};
