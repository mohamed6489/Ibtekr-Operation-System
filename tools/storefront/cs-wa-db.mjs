// A supabase-shaped client over the shop's own Postgres (SF-019): `from(table)` with the calls cs-wa makes, and `rpc`
// for the functions. It exists so an end-to-end test can run the real cs-wa handler instead of a stand-in — nothing
// here reimplements the function's own logic, it only speaks the shape the function was written against.
const TABLES = new Set([
  'cs_channels',
  'cs_wa_state',
  'cs_contacts',
  'cs_customers',
  'cs_conversations',
  'cs_messages',
  'cs_campaigns',
  'cs_campaign_recipients',
  'cs_campaign_gate',
  'settings',
  'sync_state',
  'activity_log',
  'shop_codes',
  'shop_sessions',
  'shop_mode',
  'shop_orders',
  'orders',
  'shop_rate',
  'vendors',
  'members',
  'customers',
]);

/** The value as the database wants it: an array stays an array, an object becomes jsonb, a Date its own text. */
const valueOf = (value) => {
  if (value === undefined || value === null) return null;
  if (Array.isArray(value)) return value.map(valueOf);
  if (typeof value === 'object' && !(value instanceof Date)) return JSON.stringify(value);
  return value;
};

/** One table's query, in the order supabase's own builder is called. */
class Query {
  constructor(pg, table) {
    if (!TABLES.has(table)) throw new Error('cs-wa-db: unknown table ' + table);
    this.pg = pg;
    this.table = table;
    this.what = 'select';
    this.cols = '*';
    this.rows = null;
    this.wheres = [];
    this.limits = null;
    this.orders = [];
  }

  select(cols = '*') {
    this.cols = String(cols);
    return this;
  }

  insert(rows) {
    this.what = 'insert';
    this.rows = Array.isArray(rows) ? rows : [rows];
    return this;
  }

  update(patch) {
    this.what = 'update';
    this.rows = patch;
    return this;
  }

  delete() {
    this.what = 'delete';
    return this;
  }

  eq(column, value) {
    this.wheres.push({ sql: 't.' + column + ' = $' + (this.wheres.length + 1), value: valueOf(value) });
    return this;
  }

  is(column, value) {
    const sql = value === null ? 't.' + column + ' is null' : 't.' + column + ' = $' + (this.wheres.length + 1);
    this.wheres.push({ sql, value: value === null ? undefined : valueOf(value) });
    return this;
  }

  in(column, values) {
    const list = (Array.isArray(values) ? values : []).map(valueOf);
    this.wheres.push({ sql: 't.' + column + ' = any($' + (this.wheres.length + 1) + ')', value: list });
    return this;
  }

  limit(count) {
    this.limits = Number(count);
    return this;
  }

  order(column, opts = {}) {
    this.orders.push('t.' + column + (opts.ascending === false ? ' desc' : ' asc'));
    return this;
  }

  /** The where clause, with its values in the order the placeholders were written. */
  get where() {
    const values = this.wheres.map((one) => one.value).filter((one) => one !== undefined);
    return { sql: this.wheres.length ? ' where ' + this.wheres.map((one) => one.sql).join(' and ') : '', values };
  }

  async run() {
    const { sql, values } = this.where;
    if (this.what === 'select') {
      const tail = (this.orders.length ? ' order by ' + this.orders.join(', ') : '') +
        (this.limits ? ' limit ' + this.limits : '');
      return this.pg.query('select ' + this.cols + ' from public.' + this.table + ' t' + sql + tail, values);
    }
    if (this.what === 'insert') {
      const written = [];
      for (const row of this.rows) {
        const keys = Object.keys(row);
        const marks = keys.map((_, at) => '$' + (at + 1));
        const answer = await this.pg.query(
          'insert into public.' + this.table + ' (' + keys.join(', ') + ') values (' +
            marks.join(', ') + ') returning *',
          keys.map((key) => valueOf(row[key])),
        );
        written.push(...answer.rows);
      }
      return { rows: written, rowCount: written.length };
    }
    if (this.what === 'update') {
      const keys = Object.keys(this.rows);
      const marks = keys.map((_, at) => '$' + (at + 1));
      const offset = keys.length;
      const shifted = this.wheres.map((one) => ({ ...one }));
      const values2 = keys.map((key) => valueOf(this.rows[key]));
      const sqlText = shifted
        .map((one) => one.sql.replace(/\$(\d+)/g, (all, at) => '$' + (Number(at) + offset)))
        .join(' and ');
      for (const one of shifted) if (one.value !== undefined) values2.push(one.value);
      const setSql = keys.map((key, at) => key + ' = ' + marks[at]).join(', ');
      return this.pg.query(
        'update public.' + this.table + ' t set ' + setSql +
          (shifted.length ? ' where ' + sqlText : '') + ' returning *',
        values2,
      );
    }
    return this.pg.query('delete from public.' + this.table + ' t' + sql, values);
  }

  async maybeSingle() {
    const answer = await this.run();
    return { data: answer.rows && answer.rows.length ? answer.rows[0] : null, error: null };
  }

  async single() {
    const answer = await this.run();
    const rows = answer.rows || [];
    return rows.length === 1
      ? { data: rows[0], error: null }
      : { data: null, error: { message: 'single: ' + rows.length + ' rows' } };
  }

  then(ok, no) {
    const done = (answer) => ok({ data: answer.rows || [], error: null, count: answer.rowCount ?? null });
    return this.run().then(done, no);
  }
}

/** The client: `from` and `rpc`, and nothing else — what cs-wa's handler actually calls. */
export function csWaDb(pg) {
  return {
    from: (table) => new Query(pg, table),
    rpc: async (name, args = {}) => {
      const keys = Object.keys(args);
      try {
        const marks = keys.map((_, at) => '$' + (at + 1)).join(', ');
        const answer = await pg.query(
          'select public.' + name + '(' + marks + ') as out',
          keys.map((key) => valueOf(args[key])),
        );
        return { data: answer.rows[0] ? answer.rows[0].out : null, error: null };
      } catch (error) {
        return { data: null, error: { message: String(error && error.message), code: String(error && error.code) } };
      }
    },
  };
}
