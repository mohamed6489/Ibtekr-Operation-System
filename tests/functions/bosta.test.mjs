// _shared/bosta.js — the order → a Bosta delivery the way the site's Bosta plugin (bosta-woocommerce 4.5.7) builds it (the owner
// 19 Nov, «ابعت لبوسطة» — «سيبها بالمفتاح» with the plugin's own request)
import test from 'node:test';
import assert from 'node:assert/strict';
import { bostaKey, codOf, phoneOf, cityOf, describe, metaOf, deliveryOf, createdOf, foundOf, trackingOf, zonesOf, addressInputOf, siteAddressOf, BOSTA_API } from '../../supabase/functions/_shared/bosta.js';
import * as B from '../../supabase/functions/_shared/bosta.js';

const NAMES = { 'EG-01': 'Cairo', 'EG-25': 'Giza', 'EG-06': 'El Kalioubia' };

test('the key from the settings (Vault app_bosta = { key }); the v2 API like the plugin', () => {
  assert.equal(bostaKey({ key: ' abcdefghijklmnopqrstu ' }), 'abcdefghijklmnopqrstu');
  assert.equal(bostaKey({ key: 'short' }), null);
  assert.equal(bostaKey(null), null);
  assert.equal(BOSTA_API, 'https://app.bosta.co/api/v2');
});

test('the cash: cash on delivery = the total minus the deposit (the owner\'s rule); a paid order 0', () => {
  assert.equal(codOf({ payment_method: 'cod', total: 1500, deposit: 500 }), 1000);
  assert.equal(codOf({ payment_method: 'cod', total: 300, deposit: 500 }), 0);
  assert.equal(codOf({ payment_method: 'paymob-5394505-migs-online-vpc-egp', total: 1500, deposit: 0 }), 0);
});

test('the phone, the city, the description, the order meta', () => {
  assert.equal(phoneOf('+201001234567'), '01001234567');
  assert.equal(phoneOf('1001234567'), '01001234567');
  assert.equal(phoneOf('0020 100 123 4567'), '01001234567');
  assert.equal(phoneOf('12345'), null);
  assert.equal(cityOf('EG-06', NAMES), 'El Kalioubia');
  assert.equal(cityOf('Giza', NAMES), 'Giza');
  assert.equal(cityOf('EG-99', NAMES), '');
  assert.equal(describe([{ name: 'Lamp', qty: 2 }, { name: 'Vase', qty: 1 }]), 'Lamp x 2, Vase x 1');
  assert.equal(describe([{ name: 'x'.repeat(120), qty: 1 }, ...Array(10).fill({ name: 'y'.repeat(120), qty: 1 })]).length, 500);
  assert.equal(metaOf({ meta_data: [{ key: '_billing_area', value: 'dst-1' }] }, '_billing_area'), 'dst-1');
  assert.equal(metaOf({}, '_billing_area'), '');
});

test('the delivery body like the plugin (bosta_format_order_payload): WC_ reference, receiver from billing, district, goods value', () => {
  const order = { id: 180686, customer_name: 'منى عادل', state: 'EG-25', payment_method: 'cod', total: 1200, deposit: 200, customer_note: 'اتصل قبلها',
    raw: { billing: { first_name: 'منى', last_name: 'عادل', address_1: '12 شارع الهرم الرئيسي', address_2: 'الدور 3', phone: '01001234567', state: 'EG-25' },
      meta_data: [{ key: '_billing_area', value: 'dst-77' }, { key: '_billing_phone_2', value: '01112223334' }] } };
  const { body, error } = deliveryOf(order, [{ name: 'Lamp', qty: 2, amount: 800 }, { name: 'Vase', qty: 1, amount: 400 }], NAMES);
  assert.equal(error, undefined);
  assert.deepEqual(body, { id: 180686, type: 10, notes: 'اتصل قبلها', uniqueBusinessReference: 'WC_180686', businessReference: 'Woocommerce_180686',
    specs: { packageDetails: { itemsCount: 3, description: 'Lamp x 2, Vase x 1' } },
    receiver: { firstName: 'منى', lastName: 'عادل', phone: '01001234567', secondPhone: '01112223334' },
    dropOffAddress: { firstLine: '12 شارع الهرم الرئيسي', secondLine: 'الدور 3', city: 'Giza', districtId: 'dst-77' }, cod: 1000, goodsInfo: { amount: 1200 } });
  // the plugin's own checks (bosta_validate_order_fields)
  assert.equal(deliveryOf({ ...order, raw: { billing: { first_name: 'منى', address_1: '12 شارع الهرم الرئيسي' } } }, [], NAMES).error, 'no_phone');
  assert.equal(deliveryOf({ ...order, raw: { billing: { first_name: 'منى', phone: '01001234567' } } }, [], NAMES).error, 'no_address');
  assert.equal(deliveryOf({ ...order, raw: { billing: { first_name: 'منى', phone: '01001234567', address_1: 'قصير' } } }, [], NAMES).error, 'short_address');
  assert.equal(deliveryOf({ ...order, state: 'EG-99', raw: { billing: { first_name: 'منى', phone: '01001234567', address_1: '12 شارع الهرم الرئيسي' } } }, [], NAMES).error, 'no_city');
  // a district alone is enough (the governorate code without a name)
  assert.equal(deliveryOf({ ...order, state: 'EG-99', raw: { ...order.raw, billing: { ...order.raw.billing, state: 'EG-99' } } }, [], NAMES).body.dropOffAddress.districtId, 'dst-77');
});

test('Bosta\'s answers: the bulk create, then the tracking number', () => {
  assert.deepEqual(createdOf(200, { data: { createdDeliveriesIds: ['d1'], failedDeliveries: [] } }), { id: 'd1' });
  // the created ids as data itself (the plugin's `?? $data` — a pickup's warehouse waybill came back like this live, 19 Nov)
  assert.deepEqual(createdOf(200, { data: ['dA'] }), { id: 'dA' });
  assert.deepEqual(createdOf(200, { data: [{ _id: 'dB' }] }), { id: 'dB' });
  assert.deepEqual(createdOf(200, { data: {} }), { error: 'bad_answer' });
  // the lookup by businessReference when the answer could not be read
  const found = { data: { count: 2, deliveries: [{ _id: 'x1', businessReference: 'Ibtekr_pickup_4-1', trackingNumber: 3880002744, state: { value: 'Pickup requested' } }, { _id: 'x2', businessReference: 'Woocommerce_9' }] } };
  assert.deepEqual(foundOf(found, 'Ibtekr_pickup_4-1'), { id: 'x1', tracking: '3880002744', state: 'Pickup requested' });
  assert.deepEqual(foundOf(found, 'Woocommerce_9'), { id: 'x2', tracking: null, state: null });
  assert.equal(foundOf(found, 'Ibtekr_pickup_5-1'), null);
  assert.equal(foundOf(null, 'x'), null);
  assert.deepEqual(createdOf(200, { data: { createdDeliveriesIds: [], failedDeliveries: [{ errors: [{ message: 'District is not valid' }] }] } }), { error: 'refused', message: 'District is not valid' });
  assert.deepEqual(createdOf(401, { message: 'Unauthorized' }), { error: 'bad_key', message: 'Unauthorized' });
  assert.deepEqual(createdOf(400, [{ message: 'Bad body' }]), { error: 'refused', message: 'Bad body' });
  assert.deepEqual(createdOf(200, {}), { error: 'bad_answer' });
  assert.deepEqual(trackingOf({ data: [{ _id: 'd1', trackingNumber: 7012345, state: { value: 'Pickup requested' } }] }, 'd1'), { tracking: '7012345', state: 'Pickup requested' });
  assert.equal(trackingOf({ data: [] }, 'd1'), null);
});

// ---- 0144: the cash follows the deposit, the waybill printed here, a pickup from the maker ----
import { updateOf, editedOf, awbPath, awbOf, locationsOf, addressOf, pickupInputOf, pickupDeliveryOf, pickupBodyOf, pickupMadeOf, orderIdsOf, SLOTS } from '../../supabase/functions/_shared/bosta.js';

test('the edit of a delivery = the plugin\'s update with the cash (from the same body)', () => {
  const order = { id: 9, customer_name: 'منى عادل', state: 'EG-25', payment_method: 'cod', total: 1200, deposit: 500,
    raw: { billing: { first_name: 'منى', last_name: 'عادل', address_1: '12 شارع الهرم الرئيسي', phone: '01001234567' }, meta_data: [{ key: '_billing_phone_2', value: '01112223334' }] } };
  const u = updateOf(deliveryOf(order, [{ name: 'Lamp', qty: 1, amount: 1200 }], NAMES).body);
  assert.deepEqual(u.receiver, { fullName: 'منى عادل', phone: '01001234567', secondPhone: '01112223334' });
  assert.equal(u.cod, 700);
  assert.equal(u.dropOffAddress.city, 'Giza');
  assert.equal('uniqueBusinessReference' in u, false);
  assert.deepEqual(editedOf(200, { success: true }), { ok: true });
  assert.deepEqual(editedOf(400, { success: false, message: 'Delivery can not be updated in its current state' }), { error: 'refused', message: 'Delivery can not be updated in its current state' });
  assert.equal(editedOf(401, {}).error, 'bad_key');
  assert.equal(editedOf(404, {}).error, 'gone');
});

test('the waybill: mass-awb of the delivery ids, the PDF in base64', () => {
  assert.equal(awbPath(['a1', 'b_2', 'a1', 'bad id', 7]), '/deliveries/mass-awb?ids=a1,b_2&lang=ar');
  assert.equal(awbPath([]), null);
  assert.deepEqual(awbOf(200, { data: 'JVBERi0xLjQK' }), { pdf: 'JVBERi0xLjQK' });
  assert.deepEqual(awbOf(200, { data: '<html>' }), { error: 'bad_answer' });
  assert.equal(awbOf(401, {}).error, 'bad_key');
});

test('the pickup locations, the warehouse address, the pickup input', () => {
  const locs = locationsOf({ data: { total: 1, list: [{ _id: 'LpEaJKhS9', locationName: 'مكتب فيصل', isDefault: true,
    address: { city: { name: 'Giza', nameAr: 'الجيزه' }, district: { _id: 'xU1', name: 'Tawabek', nameAr: 'طوابق' }, firstLine: 'طلعت عبد الدايم - فيصل', secondLine: 'امام جزارة', buildingNumber: '10', floor: '1', apartment: '1' },
    contactPerson: { name: 'أحمد', phone: '+201001112223' } }, { _id: 'bad id' }] } });
  assert.equal(locs.length, 1);
  assert.deepEqual(locs[0], { id: 'LpEaJKhS9', name: 'مكتب فيصل', city: 'الجيزه', cityEn: 'Giza', district: 'طوابق', districtId: 'xU1', firstLine: 'طلعت عبد الدايم - فيصل', secondLine: 'امام جزارة', building: '10', floor: '1', apartment: '1', contact: 'أحمد', phone: '01001112223', isDefault: true });
  assert.deepEqual(addressOf(locs[0]), { firstLine: 'طلعت عبد الدايم - فيصل', secondLine: 'امام جزارة', city: 'Giza', districtId: 'xU1', buildingNumber: '10', floor: '1', apartment: '1' });
  const ok = { location: 'Zaan01', date: '2026-11-20', slot: SLOTS[0], receiver: 'مدير التشغيل', phone: '01001112223', note: 'كرتونتين', parcels: 2 };
  // the old one-row shape = one warehouse row
  assert.deepEqual(pickupInputOf(ok, '2026-11-19').ok, { location: 'Zaan01', date: '2026-11-20', slot: SLOTS[0], receiver: 'مدير التشغيل', phone: '01001112223', rows: [{ note: 'كرتونتين', parcels: 2 }], orders: [], fragile: false, bulky: false, big: false });
  assert.deepEqual(['fragile', 'bulky', 'big'].map((k) => pickupInputOf({ ...ok, fragile: true, bulky: true }, '2026-11-19').ok[k]), [true, true, true], 'a bulky shipment always has big items');
  assert.equal(pickupInputOf({ ...ok, fragile: 'yes' }, '2026-11-19').ok.fragile, false, 'only a real true');
  assert.equal(pickupInputOf({ ...ok, date: '2026-11-18' }, '2026-11-19').error, 'date');
  assert.equal(pickupInputOf({ ...ok, date: '2027-01-30' }, '2026-11-19').error, 'date');
  assert.equal(pickupInputOf({ ...ok, slot: '9 to 5' }, '2026-11-19').error, 'slot');
  assert.equal(pickupInputOf({ ...ok, phone: '123' }, '2026-11-19').error, 'phone');
  assert.equal(pickupInputOf({ ...ok, note: '<b>' }, '2026-11-19').error, 'note');
  assert.equal(pickupInputOf({ ...ok, location: '' }, '2026-11-19').error, 'location');
  // 0145: several warehouse waybills + orders to their customers by their numbers; the receiver only when a warehouse row is there
  const many = { location: 'Zaan01', date: '2026-11-20', slot: SLOTS[1], receiver: 'محمد هشام', phone: '01102189189', warehouse: [{ note: '1001 1002', parcels: 2 }, { note: '1003', parcels: 1 }], orders: 'IB-1004، ١٠٠٥ 1004' };
  assert.deepEqual(pickupInputOf(many, '2026-11-19').ok.rows, [{ note: '1001 1002', parcels: 2 }, { note: '1003', parcels: 1 }]);
  assert.deepEqual(pickupInputOf(many, '2026-11-19').ok.orders, [1004, 1005]);
  assert.deepEqual(pickupInputOf({ ...many, warehouse: [], receiver: '', phone: '' }, '2026-11-19').ok.orders, [1004, 1005]);
  assert.equal(pickupInputOf({ ...many, warehouse: [], orders: '' }, '2026-11-19').error, 'empty');
  assert.equal(pickupInputOf({ ...many, warehouse: Array(11).fill({ parcels: 1 }) }, '2026-11-19').error, 'warehouse');
  assert.equal(pickupInputOf({ ...many, warehouse: [{ note: '', parcels: 0 }] }, '2026-11-19').error, 'parcels');
  assert.deepEqual(orderIdsOf(['181668', 'x 180686']), [181668, 180686]);
  const input = pickupInputOf(many, '2026-11-19').ok;
  const d = pickupDeliveryOf(input.rows[0], input, locs[0], '15-1', 'Zaan').body;
  assert.equal(d.businessLocationId, 'Zaan01');
  assert.equal(d.uniqueBusinessReference, 'IBP_15_1');
  assert.equal(d.notes, '1001 1002');
  assert.equal(d.cod, 0);
  assert.deepEqual(d.receiver, { firstName: 'محمد', lastName: 'هشام', phone: '01102189189' });
  assert.equal(d.dropOffAddress.districtId, 'xU1');
  assert.equal(d.specs.packageDetails.itemsCount, 2);
  assert.equal(d.specs.packageDetails.description, 'استلام من Zaan — 1001 1002');
  assert.equal(pickupDeliveryOf(input.rows[0], input, null, '1-1', 'x').error, 'no_warehouse');
  assert.deepEqual(pickupBodyOf(ok), { scheduledDate: '2026-11-20', scheduledTimeSlot: SLOTS[0], businessLocationId: 'Zaan01', packageType: 'Normal', hasBigItems: false, hasFragileItems: false });
  // the owner 19 Nov: fragile / bulky (Bosta's «Light Bulky», always with big items) / big items — only a real true counts
  assert.deepEqual(pickupBodyOf({ ...ok, fragile: true, big: true }), { scheduledDate: '2026-11-20', scheduledTimeSlot: SLOTS[0], businessLocationId: 'Zaan01', packageType: 'Normal', hasBigItems: true, hasFragileItems: true });
  assert.deepEqual(pickupBodyOf({ ...ok, bulky: true }), { scheduledDate: '2026-11-20', scheduledTimeSlot: SLOTS[0], businessLocationId: 'Zaan01', packageType: 'Light Bulky', hasBigItems: true, hasFragileItems: false });
  assert.deepEqual(pickupMadeOf(200, { success: true, message: { _id: 'pk1' } }), { id: 'pk1' });
  assert.deepEqual(pickupMadeOf(200, { data: { _id: 'pk2' } }), { id: 'pk2' });
  assert.equal(pickupMadeOf(400, { success: false, message: 'No slots' }).error, 'refused');
});

// 0146 «تعديل العنوان»: Bosta's own list (the plugin's getAllDistricts), the input rules, the site's shape, and the team's address wins
test('Bosta zones: only governorates and areas Bosta delivers to, the zone before the area\'s name', () => {
  const z = zonesOf({ data: [
    { cityCode: 'EG-01', cityName: 'Cairo', cityOtherName: 'القاهرة', dropOffAvailability: true, districts: [
      { districtId: 'a1', districtName: 'Nasr City', districtOtherName: 'مدينة نصر', zoneName: 'East', zoneOtherName: 'شرق', dropOffAvailability: true },
      { districtId: 'a2', districtOtherName: 'مقفولة', dropOffAvailability: false }] },
    { cityCode: 'EG-02', cityOtherName: 'مقفولة', dropOffAvailability: false, districts: [] }] });
  assert.deepEqual(z, [{ code: 'EG-01', name: 'القاهرة', en: 'Cairo', areas: [{ id: 'a1', name: 'شرق - مدينة نصر' }] }]);
  assert.deepEqual(zonesOf(null), []);
});
test('the address input: 10–200 letters, no <>, a governorate code and an area id', () => {
  const ok = addressInputOf({ address: '  15 شارع  عباس العقاد  ', state: 'EG-01', district: 'a1' });
  assert.equal(ok.ok.state, 'EG-01'); assert.equal(ok.ok.district, 'a1'); assert.ok(ok.ok.address.startsWith('15 شارع'));
  assert.deepEqual(addressInputOf({ address: 'قصير', state: 'EG-01', district: 'a1' }), { error: 'address' });
  assert.deepEqual(addressInputOf({ address: '15 شارع <b>عباس</b> العقاد', state: 'EG-01', district: 'a1' }), { error: 'address' });
  assert.deepEqual(addressInputOf({ address: '15 شارع عباس العقاد', state: 'EG 01', district: 'a1' }), { error: 'state' });
  assert.deepEqual(addressInputOf({ address: '15 شارع عباس العقاد', state: 'EG-01', district: '' }), { error: 'district' });
});
test('the site gets the address the way the plugin keeps it: billing + shipping + _billing_area', () => {
  assert.deepEqual(siteAddressOf({ address: '15 شارع عباس العقاد', state: 'EG-01', district: 'a1' }, 'شرق - مدينة نصر'), {
    billing: { address_1: '15 شارع عباس العقاد', address_2: '', state: 'EG-01', city: 'شرق - مدينة نصر' },
    shipping: { address_1: '15 شارع عباس العقاد', address_2: '', state: 'EG-01', city: 'شرق - مدينة نصر' },
    meta_data: [{ key: '_billing_area', value: 'a1' }] });
});
test('Bosta\'s delivery reads the team\'s address once it is set here, not the site\'s copy of the order', () => {
  const raw = { billing: { first_name: 'منى', phone: '01001234567', address_1: 'العنوان القديم في الجيزة', address_2: 'الدور 2', state: 'EG-25' }, meta_data: [{ key: '_billing_area', value: 'old' }] };
  const base = { id: 7, customer_name: 'منى', payment_method: 'cod', total: 500, deposit: 0, raw, address: '15 شارع عباس العقاد', state: 'EG-01', district: 'a1' };
  const own = deliveryOf({ ...base, address_set: true }, [], NAMES).body.dropOffAddress;
  assert.deepEqual(own, { firstLine: '15 شارع عباس العقاد', secondLine: '', city: 'Cairo', districtId: 'a1' });
  const site = deliveryOf(base, [], NAMES).body.dropOffAddress;
  assert.equal(site.firstLine, 'العنوان القديم في الجيزة'); assert.equal(site.districtId, 'old');
});

// Safwat 2 Dec («تحصيل بوسطة ماتحدثش» on old delivered orders): a shipment Bosta finished can't be edited — its cash is left and no alert;
// the page / server list (BOSTA_DONE) = bosta_state_done() in 0207
test('a finished shipment (delivered / back / lost …, any letter case) is left — the same words as bosta_state_done() in 0207', async () => {
  const { BOSTA_DONE, bostaDone } = await import('../../supabase/functions/_shared/bosta.js');
  assert.equal(bostaDone('Delivered'), true); assert.equal(bostaDone(' returned to business '), true); assert.equal(bostaDone('Lost'), true);
  assert.equal(bostaDone('Pickup requested'), false); assert.equal(bostaDone('Out for delivery'), false); assert.equal(bostaDone(null), false);
  const { readFileSync } = await import('node:fs');
  const sql = readFileSync(new URL('../../supabase/migrations/0207_bosta_done.sql', import.meta.url), 'utf8');
  const inSql = /in \(([^)]*)\)/.exec(sql.slice(sql.indexOf('function public.bosta_state_done')))[1].match(/'([^']+)'/g).map((x) => x.slice(1, -1));
  assert.deepEqual(inSql, [...BOSTA_DONE]);
});

test('shapeOf: keys and kinds only — the state words and money numbers stay, a name / phone / address never', async () => {
  const { shapeOf } = await import('../../supabase/functions/_shared/bosta.js');
  const s = shapeOf({ _id: 'x1', receiver: { fullName: 'سارة', phone: '01000000000' }, dropOffAddress: { firstLine: '12 شارع' },
    state: { code: 45, value: 'Delivered' }, cod: 850, shipmentFees: 62.5, pricing: { priceAfterVat: 71.25 }, timeline: [{ code: 10, value: 'Created', note: 'x' }, { code: 20 }] });
  assert.equal(s.receiver.fullName, 'string'); assert.equal(s.receiver.phone, 'string'); assert.equal(s.dropOffAddress.firstLine, 'string');
  assert.deepEqual(s.state, { code: 45, value: 'Delivered' });
  assert.equal(s.cod, 850); assert.equal(s.shipmentFees, 62.5); assert.equal(s.pricing.priceAfterVat, 71.25);
  assert.equal(s.timeline[1], 2); assert.equal(s.timeline[0].note, 'string');
  assert.ok(!JSON.stringify(s).includes('01000000000') && !JSON.stringify(s).includes('سارة'));
});

test('tracking: Bosta\'s word → the stage; the SQL copy (the newest bosta_stage_of — 0236, 0257) says the same for every word', async () => {
  const { STAGE_OF, STAGES, stageOf } = await import('../../supabase/functions/_shared/bosta.js');
  const { readFileSync, readdirSync } = await import('node:fs');
  const dir = new URL('../../supabase/migrations/', import.meta.url);
  const sql = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort().map((f) => readFileSync(new URL(f, dir), 'utf8')).filter((s) => s.includes('function public.bosta_stage_of')).pop();
  const body = sql.slice(sql.indexOf('function public.bosta_stage_of'), sql.indexOf('else null end'));
  const pairs = [...body.matchAll(/when '([^']+)' then '([a-z]+)'/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(Object.fromEntries(pairs), { ...STAGE_OF });
  for (const v of Object.values(STAGE_OF)) assert.ok(STAGES.includes(v));
  assert.equal(stageOf(' Picked up from business '), 'picked');
  assert.equal(stageOf('OUT FOR DELIVERY'), 'out');
  assert.equal(stageOf('Something new'), null);
  assert.equal(stageOf('Damaged'), 'damaged'); // decision 26: a stage of its own
  for (const st of STAGES) assert.ok(sql.includes(`'${st}'`), st + ' in the check');
});

test('tracking: statesOf / trackStep / hookUrlOf / hookIdsOf', async () => {
  const { statesOf, trackStep, hookUrlOf, hookIdsOf } = await import('../../supabase/functions/_shared/bosta.js');
  assert.deepEqual(statesOf({ data: [{ _id: 'd1', trackingNumber: 7001, state: { value: ' Delivered ' } }, { _id: 'bad id!', state: { value: 'x' } }, null] }), { d1: { tracking: '7001', state: 'Delivered' } });
  const row = { stage: 'waiting', carrier_state: 'Pickup requested', finished_at: null };
  assert.equal(trackStep(row, 'Pickup requested'), null);
  assert.deepEqual(trackStep(row, 'Delivered'), { stage: 'delivered', carrier_state: 'Delivered', finished: true });
  assert.deepEqual(trackStep(row, 'Brand new word'), { stage: 'waiting', carrier_state: 'Brand new word', finished: false });
  assert.deepEqual(trackStep({ stage: 'delivered', carrier_state: 'Delivered', finished_at: 'x' }, 'Archived'), { stage: 'delivered', carrier_state: 'Archived', finished: true });
  assert.equal(trackStep(row, ''), null);
  assert.equal(hookUrlOf('https://p.supabase.co/', 'a'.repeat(64)), 'https://p.supabase.co/functions/v1/bosta-hook?t=' + 'a'.repeat(64));
  assert.equal(hookUrlOf('http://p', 'a'.repeat(64)), null); assert.equal(hookUrlOf('https://p', 'short'), null); assert.equal(hookUrlOf('https://p', null), null);
  assert.deepEqual(hookIdsOf({ _id: 'd1', trackingNumber: 7001, data: { deliveryId: 'd2' } }), { ids: ['d1', 'd2'], tracking: ['7001'] });
  assert.deepEqual(hookIdsOf({ _id: 'bad id!' }), { ids: [], tracking: [] });
  assert.deepEqual(hookIdsOf(null), { ids: [], tracking: [] });
});

test('moneyOf (shipping plan task 5): Bosta\'s own cod and shipmentFees of a delivered shipment — anything else waits', () => {
  assert.deepEqual(B.moneyOf({ success: true, data: { cod: 1550, shipmentFees: 122.5, state: { value: 'Delivered' } } }), { cod: 1550, fees: 122.5 });
  assert.deepEqual(B.moneyOf({ data: { shipmentFees: 110.824, state: { value: 'Delivered' } } }), { cod: 0, fees: 110.82 }, 'no cod = a prepaid order');
  assert.equal(B.moneyOf({ data: { cod: 300, state: { value: 'Delivered' } } }), null, 'no fees = waits');
  assert.equal(B.moneyOf({ data: { cod: 300, shipmentFees: 90, state: { value: 'Returned to business' } } }), null, 'a return is never counted');
  assert.equal(B.moneyOf({ data: { cod: '300', shipmentFees: 90, state: { value: 'Delivered' } } }), null);
  assert.equal(B.moneyOf({ data: { cod: -1, shipmentFees: 90, state: { value: 'Delivered' } } }), null);
  assert.equal(B.moneyOf(null), null);
});

// the shipping plan's task 7 (decision 14): the return address on the waybill — the location's id only, read back after the edit
test('returnBodyOf / returnOf / returnIs: the edit is the location\'s full address with its id; read back by the id or the line', async () => {
  const { returnBodyOf, returnOf, returnIs } = await import('../../supabase/functions/_shared/bosta.js');
  const WH = { id: 'WH1', firstLine: 'فيصل', cityEn: 'Giza', districtId: 'dst1', building: '10' };
  assert.deepEqual(returnBodyOf(WH), { returnAddress: { firstLine: 'فيصل', secondLine: '', city: 'Giza', districtId: 'dst1', buildingNumber: '10', businessLocationId: 'WH1' } });
  assert.equal(returnBodyOf({ id: 'WH1', firstLine: '' }), null, 'no street — never a half address');
  assert.equal(returnBodyOf({ id: 'a b', firstLine: 'x' }), null); assert.equal(returnBodyOf('WH1'), null);
  assert.deepEqual(returnOf({ data: { state: { value: 'Pickup requested' }, returnAddress: { businessLocationId: 'L1', firstLine: 'x', district: { _id: 'd9' } } } }), { location: 'L1', line: 'x', district: 'd9', done: false });
  assert.deepEqual(returnOf({ data: { state: { value: 'Delivered' } } }), { location: null, line: '', district: '', done: true });
  assert.equal(returnOf({}), null);
  assert.equal(returnIs({ location: 'WH1', line: '', district: '' }, WH), true);
  assert.equal(returnIs({ location: 'OLD', line: 'فيصل', district: 'dst1' }, WH), false, 'another location id wins over the line');
  assert.equal(returnIs({ location: null, line: 'فيصل', district: 'dst1' }, WH), true);
  assert.equal(returnIs({ location: null, line: 'فيصل', district: 'dst2' }, WH), false);
  assert.equal(returnIs(null, WH), false);
});
test('returnStep: same → no write; edit then read back; refused / done / gone / ignored / bad key / no address', async () => {
  const { returnStep } = await import('../../supabase/functions/_shared/bosta.js');
  const WH = { id: 'WH1', firstLine: 'فيصل', cityEn: 'Giza', districtId: 'dst1' };
  const run = async (before, putReply, after = before, word = 'Pickup requested') => {
    const calls = []; let n = 0;
    const get = async () => { n += 1; return { status: 200, body: { data: { state: { value: word }, returnAddress: { businessLocationId: n === 1 ? before : after } } } }; };
    const put = async (d, body) => { calls.push(body); return putReply; };
    return { r: await returnStep('d1', WH, get, put), calls };
  };
  let x = await run('WH1'); assert.deepEqual([x.r, x.calls.length], [{ result: 'same' }, 0]);
  x = await run('OLD', { status: 200, body: { success: true } }, 'WH1'); assert.deepEqual([x.r, x.calls], [{ result: 'changed' }, [{ returnAddress: { firstLine: 'فيصل', secondLine: '', city: 'Giza', districtId: 'dst1', businessLocationId: 'WH1' } }]]);
  x = await run('OLD', { status: 200, body: { success: true } }, 'OLD'); assert.deepEqual(x.r, { result: 'refused', why: 'ignored' });
  x = await run('OLD', { status: 400, body: { success: false, message: 'no' } }); assert.deepEqual(x.r, { result: 'refused', why: 'refused', message: 'no' });
  x = await run('OLD', null, 'OLD', 'Delivered'); assert.deepEqual([x.r, x.calls.length], [{ result: 'refused', why: 'done' }, 0]);
  x = await run('OLD', { status: 401, body: {} }); assert.deepEqual(x.r, { result: 'refused', why: 'refused', message: 'HTTP 401' }, 'the key just read it — the edit refused, not the key');
  x = await run('OLD', { status: 403, body: { success: false, message: 'Not allowed' } }); assert.deepEqual(x.r, { result: 'refused', why: 'refused', message: 'Not allowed' });
  assert.deepEqual(await returnStep('d1', WH, async () => ({ status: 401, body: {} }), async () => { throw new Error('never'); }), { result: 'bad_key' }, 'the read refused = the key');
  assert.deepEqual(await returnStep('d1', WH, async () => ({ status: 404, body: {} }), async () => { throw new Error('never'); }), { result: 'refused', why: 'gone' });
  assert.deepEqual(await returnStep('d1', WH, async () => { throw new Error('net'); }, async () => ({})), { result: 'refused', why: 'unreachable' });
  assert.deepEqual(await returnStep('d1', { id: 'WH1', firstLine: '' }, async () => { throw new Error('never'); }, async () => { throw new Error('never'); }), { result: 'refused', why: 'no_address' });
});
