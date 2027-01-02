// SF-025 · 25.12: the tick on `system` — a maker over his limit has his published products put to draft in our own table,
// and «رجّع المنتجات» brings back only the ones still draft. No WooCommerce anywhere.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { catalogResume, catalogTick } from '../../supabase/functions/_shared/catalog-run.js';

const VID = '00000000-0000-4000-8000-00000000a001';

/** A stand-in for the Supabase client: the few calls the tick makes, over plain arrays. */
function fakeDb(tables) {
  const match = (row, filters) =>
    filters.every(([col, val, op]) => (op === 'in' ? val.includes(row[col]) : row[col] === val));
  const from = (name) => {
    const st = { filters: [], limit: null, patch: null, action: 'select', values: null };
    const source =
      () => (st.action === 'select' && tables.readAs && tables.readAs[name] ? tables.readAs[name] : tables[name] ?? []);
    const rows = () => source().filter((r) => match(r, st.filters));
    const done = () => {
      if (st.action === 'update') {
        const hit = (tables[name] ?? []).filter((r) => match(r, st.filters)).slice(0, st.limit ?? undefined);
        for (const r of hit) Object.assign(r, st.patch);
        return { data: hit.map((r) => ({ ...r })), error: null };
      }
      if (st.action === 'upsert') {
        const key = 'vendor_id';
        const found = (tables[name] ?? []).find((r) => r[key] === st.values[key]);
        if (found) Object.assign(found, st.values);
        else (tables[name] ??= []).push({ ...st.values });
        return { data: null, error: null };
      }
      if (st.action === 'insert') {
        (tables[name] ??= []).push({ ...st.values });
        return { data: null, error: null };
      }
      return { data: rows().slice(0, st.limit ?? undefined).map((r) => ({ ...r })), error: null };
    };
    const api = {
      select: () => api,
      eq: (c, v) => {
        st.filters.push([c, v]);
        return api;
      },
      in: (c, v) => {
        st.filters.push([c, v, 'in']);
        return api;
      },
      limit: (n) => {
        st.limit = n;
        return api;
      },
      update: (p) => {
        st.action = 'update';
        st.patch = p;
        return api;
      },
      upsert: (v) => {
        st.action = 'upsert';
        st.values = v;
        return api;
      },
      insert: (v) => {
        st.action = 'insert';
        st.values = v;
        return api;
      },
      maybeSingle: () => Promise.resolve({ data: rows()[0] ? { ...rows()[0] } : null, error: null }),
      then: (ok, bad) => Promise.resolve(done()).then(ok, bad),
    };
    return api;
  };
  return {
    from,
    rpc: (name) =>
      Promise.resolve(
        name === 'maker_exec_counts'
          ? { data: tables.counts ?? [], error: null }
          : { data: null, error: { message: 'unknown rpc' } },
      ),
  };
}

const maker = (over = {}) => ({ id: VID, exec_orders_max: null, exec_pieces_max: null, archived_at: null, ...over });

test('25.12 the tick is off until the switch says on', async () => {
  const db = fakeDb({ settings: [{ section: 'makers', data: { exec: { on: false } } }] });
  const out = await catalogTick({ db, now: '2027-01-01T09:00:00Z' });
  assert.equal(out.body.result, 'skipped');
  assert.equal(out.body.reason, 'off');
});

test('25.12 a maker over his limit has his published products put to draft, in our own table', async () => {
  const tables = {
    settings: [{ section: 'makers', data: { exec: { on: true, orders: 8, pieces: 8, warn: 2, back: 2 } } }],
    counts: [{ vendor_id: VID, orders: 8, pieces: 3 }],
    vendors: [maker()],
    maker_exec: [],
    maker_exec_events: [],
    products: [
      { id: 100000001, vendor_id: VID, status: 'publish' },
      { id: 100000002, vendor_id: VID, status: 'publish' },
      { id: 100000003, vendor_id: VID, status: 'draft' },
    ],
  };
  const out = await catalogTick({ db: fakeDb(tables), now: '2027-01-01T09:00:00Z' });
  assert.equal(out.body.result, 'ok');
  assert.equal(out.body.counts.paused, 1);
  assert.equal(out.body.counts.drafted, 2);
  assert.deepEqual(tables.products.map((p) => p.status), ['draft', 'draft', 'draft']);
  assert.deepEqual(tables.maker_exec[0].product_ids, [100000001, 100000002]);
  assert.equal(tables.maker_exec_events[0].kind, 'paused');
});

test('25.12 «رجّع المنتجات» brings back only the ones still draft, and a product somebody republished stays as it is', async () => {
  const tables = {
    products: [
      { id: 100000001, vendor_id: VID, status: 'draft' },
      { id: 100000002, vendor_id: VID, status: 'pending' },
    ],
    maker_exec: [{
      vendor_id: VID,
      paused_at: '2027-01-01T08:00:00Z',
      product_ids: [100000001, 100000002],
      back_at: null,
      armed: true,
    }],
  };
  const out = await catalogResume({ db: fakeDb(tables), now: '2027-01-01T10:00:00Z', vendor_id: VID });
  assert.equal(out.body.result, 'ok');
  assert.deepEqual(out.body.product_ids, [100000001]);
  assert.equal(tables.products[0].status, 'publish');
  assert.equal(
    tables.products[1].status,
    'pending',
    'a product somebody moved to pending since is not ours to publish',
  );
  assert.equal(tables.maker_exec[0].armed, false);
});

test('25.12 a maker near his limit is told, and nothing is drafted', async () => {
  const tables = {
    settings: [{ section: 'makers', data: { exec: { on: true, orders: 8, pieces: 8, warn: 2, back: 2 } } }],
    counts: [{ vendor_id: VID, orders: 7, pieces: 1 }],
    vendors: [maker()],
    maker_exec: [],
    maker_exec_events: [],
    products: [{ id: 100000009, vendor_id: VID, status: 'publish' }],
  };
  const out = await catalogTick({ db: fakeDb(tables), now: '2027-01-01T09:00:00Z' });
  assert.equal(out.body.counts.near, 1);
  assert.equal(out.body.counts.drafted, 0);
  assert.equal(tables.products[0].status, 'publish');
});

test('25.12 resuming a maker who is not paused is refused', async () => {
  const out = await catalogResume({ db: fakeDb({ maker_exec: [] }), now: '2027-01-01T10:00:00Z', vendor_id: VID });
  assert.equal(out.status, 409);
  assert.equal(out.body.error, 'not_paused');
});

test('25.12 the status filter is the one that saves a product somebody changed between the read and the write', async () => {
  // القراية شافت مسودة، والصف الحقيقي بقى pending في اللحظة اللي بينهم: `restorable` بتقول ارجعها،
  // والفلتر في الكتابة نفسها هو اللي بيمنعها.
  const tables = {
    products: [{ id: 100000011, vendor_id: VID, status: 'pending' }],
    readAs: { products: [{ id: 100000011, vendor_id: VID, status: 'draft' }] },
    maker_exec: [{
      vendor_id: VID,
      paused_at: '2027-01-01T08:00:00Z',
      product_ids: [100000011],
      back_at: null,
      armed: true,
    }],
  };
  const out = await catalogResume({ db: fakeDb(tables), now: '2027-01-01T10:00:00Z', vendor_id: VID });
  assert.deepEqual(out.body.product_ids, []);
  assert.equal(tables.products[0].status, 'pending', 'the row at write time was not draft, so nothing was published');
});

test('25.12 restorable is the one that refuses a product the read already saw as not draft', async () => {
  // العكس: القراية شافت pending (فمش من حقنا نرجّعها)، والصف الحقيقي لسه مسودة —
  // `restorable` هي اللي بتمنعها، والفلتر لوحده كان هينشرها.
  const tables = {
    products: [{ id: 100000012, vendor_id: VID, status: 'draft' }],
    readAs: { products: [{ id: 100000012, vendor_id: VID, status: 'pending' }] },
    maker_exec: [{
      vendor_id: VID,
      paused_at: '2027-01-01T08:00:00Z',
      product_ids: [100000012],
      back_at: null,
      armed: true,
    }],
  };
  const out = await catalogResume({ db: fakeDb(tables), now: '2027-01-01T10:00:00Z', vendor_id: VID });
  assert.deepEqual(out.body.product_ids, []);
  assert.equal(tables.products[0].status, 'draft', 'the read said somebody moved it, so we did not touch it');
});
