// The database's door as Supabase opens it: POST /rest/v1/rpc/<function>, the arguments by their names, the role of the
// key, and the request's headers where SQL reads them. What the host refuses is refused here the same: a name that is
// not the function's, a role without `execute`, and a write inside a function that says it is `stable` (PostgREST runs
// those read only). Only the Postgres behind it is another one (PGlite: one call at a time).
const STATUS = { 42501: 403, 42883: 404, '42P01': 404, 23503: 409, 23505: 409, 25006: 405, 57014: 500 };
/** How long a call of each role may take, in milliseconds: what Supabase sets on the roles. */
const PATIENCE = { anon: 3000, authenticated: 8000, service_role: 8000 };
const GOES_IN = new Set(['i', 'b', 'v']);

const FUNCTIONS = `
  select p.proname as name, p.provolatile as kind, p.proretset as many, p.prorettype::regtype::text as gives,
         p.pronargdefaults as free, coalesce(p.proargnames, '{}') as names,
         coalesce(p.proargmodes::text[], '{}') as modes,
         array(select format_type(t, null) from unnest(p.proargtypes) with ordinality q(t, i) order by i) as types
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.prokind = 'f'`;

const SETTINGS = `
  select set_config('request.method', 'POST', true), set_config('request.headers', $1, true),
         set_config('request.jwt.claims', $2, true), set_config('role', $3, true)`;

/** One function as its callers see it: the arguments that go in, by name, and which of them may be left out. */
function signatureOf(row) {
  const names = row.names.filter((_, at) => !row.modes.length || GOES_IN.has(row.modes[at]));
  const needed = row.types.length - row.free;
  return { ...row, args: row.types.map((type, at) => ({ name: names[at], type, free: at >= needed })) };
}

/** Every function of `public`, by its name. */
async function functionsOf(pg) {
  const all = new Map();
  for (const row of (await pg.query(FUNCTIONS)).rows) {
    all.set(row.name, [...(all.get(row.name) || []), signatureOf(row)]);
  }
  return all;
}

/** Whether these names are the function's: no name it does not know, and every name it needs. */
const fits = (one, keys) =>
  keys.every((key) => one.args.some((arg) => arg.name === key)) &&
  one.args.every((arg) => arg.free || keys.includes(arg.name));

/** The statement of a call: the arguments come out of one JSON value, typed the way the function wants them. */
function statementOf(one, keys) {
  const given = one.args.filter((arg) => keys.includes(arg.name));
  const columns = given.map((arg) => `"${arg.name}" ${arg.type}`).join(', ');
  const from = given.length ? `json_to_record($1::json) as a(${columns}),` : '';
  const named = given.map((arg) => `"${arg.name}" => a."${arg.name}"`).join(', ');
  const out = one.many ? "coalesce(json_agg(r), '[]')" : 'to_json(r)';
  return `select ${out} as out from ${from} lateral public."${one.name}"(${named}) as r`;
}

/** An SQL error as the host answers it: a visitor who may not is told to sign in, a member that they may not. */
function refusalOf(error, role) {
  const status = STATUS[error.code] || 400;
  const { code = 'XX000', message, detail = null, hint = null } = error;
  return { status: status === 403 && role === 'anon' ? 401 : status, body: { code, message, details: detail, hint } };
}

const unknown = (name, keys) => ({
  status: 404,
  body: {
    code: 'PGRST202',
    message: `Could not find the function public.${name}(${[...keys].sort().join(', ')}) in the schema cache`,
  },
});

/**
 * The door over one database. `who(authorization)` says whose key it is → `{ role, claims }`, or nothing for a key that
 * was never given. `calls` collects every question: its name, its role, how long it took and what came back.
 */
export async function restOf(pg, who, calls) {
  const all = await functionsOf(pg);
  const run = (one, { args, me, headers }) =>
    pg.transaction(async (tx) => {
      if (one.kind !== 'v') await tx.query('set transaction read only');
      await tx.query(SETTINGS, [JSON.stringify(headers), JSON.stringify(me.claims), me.role]);
      const keys = Object.keys(args);
      return (await tx.query(statementOf(one, keys), keys.length ? [JSON.stringify(args)] : [])).rows[0].out;
    });
  const answerOf = async (one, ask) => {
    const from = performance.now();
    const status = one.gives === 'void' ? 204 : 200;
    const answer = await run(one, ask).then((body) => ({ status, body }), (error) => refusalOf(error, ask.me.role));
    const ms = Math.round(performance.now() - from);
    const late = { code: '57014', message: 'canceling statement due to statement timeout' };
    return { ms, answer: ms > PATIENCE[ask.me.role] ? refusalOf(late, ask.me.role) : answer };
  };
  return async function rpc(name, args, headers) {
    const me = who(headers.authorization || '');
    if (!me) return { status: 401, body: { code: 'PGRST301', message: 'JWSError JWSInvalidSignature' } };
    const keys = Object.keys(args);
    const one = (all.get(name) || []).find((each) => fits(each, keys));
    const { ms, answer } = one ? await answerOf(one, { args, me, headers }) : { ms: 0, answer: unknown(name, keys) };
    calls.push({ name, role: me.role, keys, ms, status: answer.status });
    return answer;
  };
}
