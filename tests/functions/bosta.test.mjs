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
import { updateOf, editedOf, awbPath, awbOf, locationsOf, addressOf, pickupInputOf, pickupAgainOf, pickupMadeWaybills, pickupDeliveryOf, pickupBodyOf, pickupMadeOf, orderIdsOf, SLOTS } from '../../supabase/functions/_shared/bosta.js';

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

// «اطلب المندوب يوم تاني» (23 Dec — live pickup 15: the waybill made, the courier refused «one pickup per district per day»): the row,
// another day from today to 30 days on, a slot, Bosta's flags; the waybills a row made (a delivery id each, the old row by delivery_id)
test('the courier asked again: the input checked; the waybills a pickup row made', () => {
  const ok = { id: 15, date: '2026-12-24', slot: SLOTS[1] };
  assert.deepEqual(pickupAgainOf(ok, '2026-12-23').ok, { id: 15, date: '2026-12-24', slot: SLOTS[1], fragile: false, bulky: false, big: false });
  assert.deepEqual(['fragile', 'bulky', 'big'].map((k) => pickupAgainOf({ ...ok, bulky: true, fragile: true }, '2026-12-23').ok[k]), [true, true, true], 'a bulky shipment always has big items');
  assert.equal(pickupAgainOf({ ...ok, fragile: 'yes' }, '2026-12-23').ok.fragile, false, 'only a real true');
  assert.equal(pickupAgainOf({ ...ok, date: '2026-12-23' }, '2026-12-23').ok.date, '2026-12-23', 'today is a day');
  assert.equal(pickupAgainOf({ ...ok, date: '2026-12-22' }, '2026-12-23').error, 'date');
  assert.equal(pickupAgainOf({ ...ok, date: '2027-01-23' }, '2026-12-23').error, 'date', 'more than 30 days on');
  assert.equal(pickupAgainOf({ ...ok, date: '24-12-2026' }, '2026-12-23').error, 'date');
  assert.equal(pickupAgainOf({ ...ok, slot: '9 to 5' }, '2026-12-23').error, 'slot');
  for (const id of [0, -1, 1.5, 'x', null]) assert.equal(pickupAgainOf({ ...ok, id }, '2026-12-23').error, 'id', String(id));
  assert.equal(pickupAgainOf(null, '2026-12-23').error, 'input');
  assert.deepEqual(pickupMadeWaybills({ deliveries: [{ kind: 'warehouse', delivery: 'dW1', tracking: '7001' }, { kind: 'order', delivery: null, error: 'refused' }] }).map((d) => d.delivery), ['dW1']);
  assert.deepEqual(pickupMadeWaybills({ deliveries: [], delivery_id: 'dOld', tracking: '7000' }), [{ delivery: 'dOld', tracking: '7000' }], 'the old one-waybill row');
  assert.deepEqual(pickupMadeWaybills({ deliveries: [{ delivery: null, error: 'refused' }], delivery_id: null }), []);
  assert.deepEqual(pickupMadeWaybills(null), []);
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

// decision 40 (Safwat 22 Dec — the tracking table like Bosta's): the values one delivery's GET gives the table, and nothing about a person
test('factsOf: the type, size, attempts, promised dates, times and cash of a delivery — never the receiver, the courier or a reason', async () => {
  const { factsOf, isoOf } = await import('../../supabase/functions/_shared/bosta.js');
  const body = { success: true, data: { _id: 'd9', receiver: { fullName: 'سارة', phone: '01000000000' }, star: { name: 'كريم', phone: '01111111111' },
    type: { code: 10, value: 'Send' }, specs: { size: 'SMALL', packageType: 'Parcel', weight: 2, packageDetails: { itemsCount: 3, description: 'ترابيزة' } },
    attemptsCount: 2, deliveryAttemptsLength: 2, numberOfAttempts: 3, returnAttemptsLength: 0,
    attempts: [{ type: 'DELIVERY', state: 3, attemptDate: '2026-12-20T09:00:00Z', star: { name: 'كريم' }, exception: { code: 1, reason: 'مش بيرد على التليفون' } }],
    sla: { orderSla: { orderSlaTimestamp: '2026-12-24T21:59:59.999Z', isExceededOrderSla: false }, e2eSla: { e2eSlaTimestamp: 'Sat Dec 26 2026 23:59:59 GMT+0200', isExceededE2ESla: true } },
    scheduledAt: '2026-12-23T08:00:00Z', isDelayed: false, createdAt: '2026-12-20T09:55:12Z', updatedAt: 1766429940000, cod: 2576, shipmentFees: 94.5,
    state: { code: 24, value: ' Received at  warehouse ', lastExceptionCode: 1, exception: [{ reason: 'سبب' }] }, maskedState: 'In progress',
    flexShippingInfo: { amountToBeCollected: 150, isAmountCollected: false, status: 'NOT_DUE', isOrderEligible: true },
    dropOffAddress: { city: { _id: 'c1', name: 'South Sinai', nameAr: 'جنوب سيناء' }, zone: { name: 'Sharm', nameAr: 'شرم الشيخ' }, district: { name: 'Naama', nameAr: 'خليج نعمة' },
      firstLine: '٧ شارع السلام', buildingNumber: '12', floor: '3', apartment: '9', secondLine: 'جنب الصيدلية' } } };
  const f = factsOf(body);
  assert.deepEqual(f.type, { code: 10, value: 'Send' });
  assert.deepEqual([f.size, f.package, f.weight, f.items, f.handling], ['SMALL', 'Parcel', 2, 3, null]);
  assert.equal(factsOf({ data: { packageHandlingOption: ' OPEN ' } }).handling, 'OPEN');
  assert.deepEqual([f.attempts, f.delivery_attempts, f.return_attempts, f.allowed], [2, 2, 0, 3]);
  assert.deepEqual(f.tries, [{ type: 'DELIVERY', state: 3, at: '2026-12-20T09:00:00.000Z', done: null, code: 1 }]);
  assert.deepEqual([f.order_sla, f.order_late, f.e2e_sla, f.e2e_late], ['2026-12-24T21:59:59.999Z', false, '2026-12-26T21:59:59.000Z', true]);
  assert.deepEqual([f.scheduled, f.delayed, f.created, f.updated], ['2026-12-23T08:00:00.000Z', false, '2026-12-20T09:55:12.000Z', '2025-12-22T18:59:00.000Z']);
  assert.deepEqual([f.cod, f.fees, f.masked], [2576, 94.5, 'In progress']);
  assert.deepEqual(f.state, { code: 24, value: 'Received at warehouse', exception: 1 });
  assert.deepEqual(f.flex, { amount: 150, collected: false, status: 'NOT_DUE', eligible: true });
  assert.deepEqual(f.area, { city: 'جنوب سيناء', zone: 'شرم الشيخ - خليج نعمة' });
  assert.deepEqual(factsOf({ data: { dropOffAddress: { city: { name: 'Cairo' }, zone: { name: 'Nasr City' }, district: 'Nasr City' } } }).area, { city: 'Cairo', zone: 'Nasr City' }, 'the English name when no Arabic; the same word once');
  const text = JSON.stringify(f);
  for (const x of ['سارة', '01000000000', 'كريم', '01111111111', 'التليفون', 'ترابيزة', 'سبب', 'السلام', 'الصيدلية']) assert.ok(!text.includes(x), x);
  assert.equal(factsOf({ success: false }), null);
  assert.equal(factsOf(null), null);
  assert.deepEqual([isoOf(''), isoOf('not a date'), isoOf(0), isoOf('x'.repeat(90))], [null, null, null, null]);
});

test('infoOf (decision 40): the delivery GET in 0286\'s columns — read against Bosta\'s own table on live: the latest day = the next working day after the scheduled one, no «most» from numberOfAttempts; values out of range are left', async () => {
  const { infoOf } = await import('../../supabase/functions/_shared/bosta.js');
  const g = (d) => ({ success: true, data: d });
  // 4355423058 on Safwat's screenshot (22 Dec): «الخميس، 24 ديسمبر · بحد أقصى السبت 26 ديسمبر», 0/3, 2,576 — live's own shape
  assert.deepEqual(infoOf(g({ specs: { packageType: 'Small', weight: 1, packageDetails: { itemsCount: 4 } }, packageHandlingOption: 'OPEN', attemptsCount: 0, numberOfAttempts: 0, cod: 2576.456,
    sla: { orderSla: { orderSlaTimestamp: '2026-12-24T21:59:59.999Z', isExceededOrderSla: false }, e2eSla: { e2eSlaTimestamp: '2026-12-31T21:59:59.999Z', isExceededE2ESla: false } },
    scheduledAt: '2026-12-24T21:59:59.999Z', nextWorkingDayAfterScheduledAt: '2026-12-26T21:59:59.999Z', lastChanceToDeliverDate: '2026-12-27T21:59:59.999Z',
    createdAt: '2026-12-20T09:55:11Z', updatedAt: '2026-12-22T18:59:25Z' })), {
    pkg_size: null, pkg_type: 'Small', pkg_handling: 'OPEN', pkg_weight: 1, attempts: 0, promise_at: '2026-12-24T21:59:59.999Z', promise_max_at: '2026-12-26T21:59:59.999Z', promise_late: false,
    carrier_cod: 2576.46, carrier_created_at: '2026-12-20T09:55:11.000Z', carrier_updated_at: '2026-12-22T18:59:25.000Z', area_city: null, area_zone: null, carrier_type: null });
  // 2037538039: a return to origin — Bosta has no cod on it («بدون تحصيل»), 2 attempts though numberOfAttempts says 2 too; its type is kept
  // (decision 42 — a return walks its words back)
  const r = infoOf(g({ type: { code: 20, value: 'Return to Origin' }, specs: { packageType: 'Small' }, attemptsCount: 2, numberOfAttempts: 2, deliveryAttemptsLength: 2 }));
  assert.deepEqual([r.attempts, r.carrier_cod, 'attempts_max' in r, r.carrier_type], [2, null, false, 'Return to Origin']);
  assert.equal(infoOf(g({ type: { code: 10, value: 'Send' } })).carrier_type, 'Send');
  assert.equal(infoOf(g({ type: { code: 10, value: 'S'.repeat(70) } })).carrier_type.length, 40);
  const b = infoOf(g({ deliveryAttemptsLength: 1, specs: { packageType: 'Light Bulky' } }));
  assert.deepEqual([b.attempts, b.pkg_size, b.pkg_type, b.pkg_handling, b.promise_at, b.promise_max_at, b.carrier_cod], [1, null, 'Light Bulky', null, null, null, null]);
  const c = infoOf(g({ attemptsCount: 150, cod: 5e12, specs: { size: 'X'.repeat(70), weight: 5000 }, packageHandlingOption: 'Y'.repeat(70) }));
  assert.deepEqual([c.attempts, c.carrier_cod, c.pkg_size.length, c.pkg_weight, c.pkg_handling.length], [null, null, 40, null, 40]);
  assert.equal(infoOf({ success: false, message: 'Delivery not found' }), null);
});

test('tracking: Bosta\'s word → the stage; the SQL copy (the newest bosta_stage_of — 0236, 0259) says the same for every word', async () => {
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
  // decision 42 (Bosta's own answer on live, 23 Dec): state 41 «Picked up» = maskedState «Out for delivery» — the courier carrying it
  assert.equal(stageOf('Picked up'), 'out'); assert.equal(stageOf('  picked   UP '), 'out');
  assert.equal(stageOf('Something new'), null);
  assert.equal(stageOf('Damaged'), 'damaged'); // decision 27: a stage of its own
  for (const st of STAGES) assert.ok(sql.includes(`'${st}'`), st + ' in the check');
});

test('decision 42: a return to origin walks Bosta\'s words back («returning»); restage reads a row\'s own word again', async () => {
  const { stageOf, isReturnType, trackStep, restage } = await import('../../supabase/functions/_shared/bosta.js');
  // 183825 on live (23 Dec): type «Return to Origin», state 41 «Picked up» (maskedState «Out for delivery») — the courier bringing it back
  for (const w of ['Picked up', 'Received at warehouse', 'In transit between Hubs', 'Exception', 'Route Assigned']) assert.equal(stageOf(w, 'Return to Origin'), 'returning', w);
  assert.equal(stageOf('Returned to business', 'Return to Origin'), 'returned');
  assert.equal(stageOf('Picked up', 'Send'), 'out'); assert.equal(stageOf('Received at warehouse', 'Send'), 'transit'); assert.equal(stageOf('Picked up', null), 'out');
  assert.equal(stageOf('Something new', 'Return to Origin'), null);
  assert.equal(isReturnType(' return  to ORIGIN '), true); assert.equal(isReturnType('Send'), false); assert.equal(isReturnType(undefined), false);
  // the pull's step reads the row's type
  assert.deepEqual(trackStep({ stage: 'returning', carrier_state: 'Picked up', carrier_type: 'Return to Origin' }, 'Received at warehouse'), { stage: 'returning', carrier_state: 'Received at warehouse', finished: false });
  assert.deepEqual(trackStep({ stage: 'transit', carrier_state: 'Received at warehouse', carrier_type: 'Send' }, 'Picked up'), { stage: 'out', carrier_state: 'Picked up', finished: false });
  assert.deepEqual(trackStep({ stage: 'returning', carrier_state: 'Picked up', carrier_type: 'Return to Origin' }, 'Returned to business'), { stage: 'returned', carrier_state: 'Returned to business', finished: true });
  // restage: the row's own word with what we know now
  assert.deepEqual(restage({ stage: 'picked', carrier_state: 'Picked up', carrier_type: 'Send' }), { stage: 'out', finished: false }, '184267: the old table\'s «picked»');
  assert.deepEqual(restage({ stage: 'picked', carrier_state: 'Picked up', carrier_type: 'Return to Origin' }), { stage: 'returning', finished: false }, '183825');
  assert.deepEqual(restage({ stage: 'transit', carrier_state: 'Received at warehouse', carrier_type: 'Return to Origin' }), { stage: 'returning', finished: false });
  assert.equal(restage({ stage: 'out', carrier_state: 'Picked up', carrier_type: 'Send' }), null, 'already there');
  assert.equal(restage({ stage: 'picked', carrier_state: 'Picked up', finished_at: '2026-12-20T10:00:00Z' }), null, 'a finished row stays');
  assert.equal(restage({ stage: 'transit', carrier_state: 'Some new word' }), null, 'an unknown word keeps the stage');
  assert.equal(restage({ stage: 'transit', carrier_state: 'Route Assigned', carrier_type: 'Send' }), null, 'never back to before the courier (decision 34)');
  // decision 36: «لسه مفيش بيك أب» and «مستني المندوب» both read «Pickup requested» — the pickup run decides between them, never this
  assert.equal(restage({ stage: 'label', carrier_state: 'Pickup requested', carrier_type: 'Send' }), null, 'label stays label');
  assert.equal(restage({ stage: 'waiting', carrier_state: 'Created' }), null, 'waiting stays waiting');
  assert.deepEqual(restage({ stage: 'label', carrier_state: 'Picked up from business', carrier_type: 'Send' }), { stage: 'picked', finished: false }, 'forward from label is fine');
  assert.equal(restage({ stage: 'label', carrier_state: null }), null); assert.equal(restage(null), null);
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
  assert.deepEqual(B.moneyOf({ data: { cod: 300, shipmentFees: 90, state: { value: 'Returned to business' } } }), { cod: 0, fees: 90, returned: true }, '0279: a return = its fees, the collection never counted');
  assert.equal(B.moneyOf({ data: { cod: 300, shipmentFees: 90, state: { value: 'Out for delivery' } } }), null, 'not done yet = waits');
  assert.equal(B.moneyOf({ data: { cod: '300', shipmentFees: 90, state: { value: 'Delivered' } } }), null);
  assert.equal(B.moneyOf({ data: { cod: -1, shipmentFees: 90, state: { value: 'Delivered' } } }), null);
  assert.equal(B.moneyOf(null), null);
});

// the shipping plan's decision 25 (14 Dec): the return address goes in the create body (Bosta's spec — firstLine > 5, city, districtId
// required; no location id), read back after the delivery is made
test('returnCreateOf / returnOf / returnIs: the spec\'s create-body address; read back by the id or the street', async () => {
  const { returnCreateOf, returnOf, returnIs } = await import('../../supabase/functions/_shared/bosta.js');
  const WH = { id: 'WH1', firstLine: 'شارع فيصل', cityEn: 'Giza', city: 'الجيزة', districtId: 'dst1', building: '10' };
  assert.deepEqual(returnCreateOf(WH), { firstLine: 'شارع فيصل', secondLine: '', city: 'Giza', districtId: 'dst1', buildingNumber: '10', businessLocationId: 'WH1' });
  assert.equal(returnCreateOf({ ...WH, cityEn: '' }).city, 'الجيزة', 'the Arabic city name when Bosta gave no English one');
  assert.equal(returnCreateOf({ ...WH, firstLine: 'فيصل' }), null, '5 characters or less — Bosta refuses it');
  assert.equal(returnCreateOf({ ...WH, firstLine: '' }), null, 'no street — never a half address');
  assert.equal(returnCreateOf({ ...WH, districtId: '' }), null, 'no area');
  assert.equal(returnCreateOf({ ...WH, cityEn: '', city: '' }), null, 'no city');
  assert.equal(returnCreateOf({ ...WH, id: 'a b' }), null); assert.equal(returnCreateOf('WH1'), null);
  // Safwat 21 Dec: the location id rides inside the return address so Bosta's dashboard names it; the plain spec shape is the retry
  const { returnPlainOf, returnState } = await import('../../supabase/functions/_shared/bosta.js');
  assert.deepEqual(returnPlainOf(returnCreateOf(WH)), { firstLine: 'شارع فيصل', secondLine: '', city: 'Giza', districtId: 'dst1', buildingNumber: '10' });
  assert.equal(returnPlainOf(null), null);
  assert.equal(returnState({ location: 'WH1', line: 'شارع فيصل', district: 'dst1' }, WH), 'set');
  assert.equal(returnState({ location: 'FAISAL', line: 'شارع فيصل', district: 'dst1' }, WH), 'street', 'the street kept, the dashboard names another location');
  assert.equal(returnState({ location: 'OLD', line: 'شارع تاني', district: 'dst1' }, WH), 'ignored');
  assert.deepEqual(returnOf({ data: { state: { value: 'Pickup requested' }, returnAddress: { businessLocationId: 'L1', firstLine: 'x', district: { _id: 'd9' } } } }), { location: 'L1', line: 'x', district: 'd9', done: false });
  assert.deepEqual(returnOf({ data: { state: { value: 'Delivered' } } }), { location: null, line: '', district: '', done: true });
  assert.equal(returnOf({}), null);
  assert.equal(returnIs({ location: 'WH1', line: '', district: '' }, WH), true);
  assert.equal(returnIs({ location: 'AUTO', line: 'شارع فيصل', district: 'dst1' }, WH), true, 'an id Bosta pinned itself does not overrule the same street');
  assert.equal(returnIs({ location: 'OLD', line: 'شارع تاني', district: 'dst1' }, WH), false);
  assert.equal(returnIs({ location: null, line: 'شارع فيصل', district: 'dst1' }, WH), true);
  assert.equal(returnIs({ location: null, line: 'شارع فيصل', district: 'dst2' }, WH), false);
  assert.equal(returnIs(null, WH), false);
});

// the shipping plan's decisions 29 and 30 (Safwat 15 Dec)
test('terminatePlan: a cancelled order\'s Bosta shipment the courier has not taken, cancelled 15 minutes ago or more', async () => {
  const { terminatePlan, terminable, CANCEL_GRACE_MS } = B;
  assert.equal(CANCEL_GRACE_MS, 15 * 60000);
  assert.deepEqual(['label', 'waiting', 'picked', 'out'].map(terminable), [true, true, false, false]);
  const now = '2026-12-15T12:00:00Z';
  const rows = [
    { order_id: 1, company: 'bosta', stage: 'waiting', tracking: '71', finished_at: null },
    { order_id: 2, company: 'bosta', stage: 'waiting', tracking: '72', finished_at: null },
    { order_id: 3, company: 'bosta', stage: 'picked', tracking: '73', finished_at: null },
    { order_id: 4, company: 'uber', stage: 'waiting', tracking: '74', finished_at: null },
    { order_id: 5, company: 'bosta', stage: 'label', tracking: '75', finished_at: null },
    { order_id: 6, company: 'bosta', stage: 'label', tracking: null, finished_at: null },
  ];
  const orders = [1, 2, 3, 4, 6].map((id) => ({ id, status: 'ملغي' })).concat([{ id: 5, status: 'جاري التنفيذ' }]);
  const at = { 1: '2026-12-15T11:00:00Z', 2: '2026-12-15T11:55:00Z' };
  assert.deepEqual(terminatePlan(rows, orders, at, now).map((r) => r.order_id), [1]);
  assert.deepEqual(terminatePlan(rows, orders, {}, now).map((r) => r.order_id), [1, 2], 'no «ملغي» event = an old cancel');
});

// decision 35 (19 Dec): the stops of decision 29 on live — a terminated delivery leaves Bosta's read and its own GET answers «Delivery not
// found»; a refused stop is asked once, an unanswered one STOP_TRIES runs; a shipment past «مستني المندوب» is never stopped
test('decision 35: Bosta\'s answers read — a stop (stopped / refused / forbidden / unreachable), «Delivery not found», one delivery\'s state', () => {
  const { stopWordOf, bostaCodeOf, goneOf, oneStateOf, GONE_CODE, GONE_WORD, stageOf } = B;
  assert.equal(stopWordOf(200, { success: true, message: 'Delivery has been terminated successfully.' }), 'stopped');
  assert.equal(stopWordOf(200, null), 'stopped', 'a 2xx without a body');
  assert.equal(stopWordOf(200, { success: false }), 'refused');
  assert.deepEqual([400, 404, 409, 422].map((s) => stopWordOf(s, {})), ['refused', 'refused', 'refused', 'refused']);
  assert.deepEqual([401, 403].map((s) => stopWordOf(s, {})), ['forbidden', 'forbidden'], 'the key — or this one shipment: the caller checks');
  assert.deepEqual([0, 408, 429, 500, 503].map((s) => stopWordOf(s, null)), ['unreachable', 'unreachable', 'unreachable', 'unreachable', 'unreachable']);
  assert.equal(bostaCodeOf({ errorCode: 1066 }), '1066', 'a number, the way Bosta answers it');
  assert.equal(bostaCodeOf({ errorCode: '1008' }), '1008', 'a string, the way the spec writes it');
  assert.equal(bostaCodeOf({ errorCode: 'x<1>' }), null); assert.equal(bostaCodeOf(null), null);
  assert.equal(GONE_CODE, '1066');
  assert.equal(goneOf(400, { success: false, message: 'Delivery not found', errorCode: 1066 }), true, 'as Bosta answers it (the spec says 404)');
  assert.equal(goneOf(404, { errorCode: '1066' }), true);
  assert.equal(goneOf(400, { errorCode: 1007 }), false); assert.equal(goneOf(500, { errorCode: 1066 }), false); assert.equal(goneOf(200, { errorCode: 1066 }), false);
  assert.equal(oneStateOf({ success: true, data: { state: { code: 41, value: '  Picked   up ' }, receiver: { phone: '01001234567' } } }), 'Picked up');
  assert.equal(oneStateOf({ data: {} }), null); assert.equal(oneStateOf({ success: false, errorCode: 1066 }), null);
  assert.equal(stageOf(GONE_WORD), 'cancelled', 'Terminated = «اتلغت»');
});

test('decision 35: a shipment past «مستني المندوب» is never stopped, and its stage never goes back to it', () => {
  const { wentOut, terminatePlan, trackStep } = B;
  const rows = [{ order_id: 1, started_at: '2026-12-07T17:05:00Z' }, { order_id: 2, started_at: '2026-12-15T10:00:00Z' }, { order_id: 3, started_at: '2026-12-15T10:00:00Z' }];
  const events = [
    { order_id: 1, stage: 'waiting', at: '2026-12-07T17:05:00Z' }, { order_id: 1, stage: 'transit', at: '2026-12-15T16:34:00Z' }, { order_id: 1, stage: 'waiting', at: '2026-12-15T20:59:00Z' },
    { order_id: 2, stage: 'picked', at: '2026-12-14T09:00:00Z' }, // an earlier shipment of the order — before this one started
    { order_id: 2, stage: 'waiting', at: '2026-12-15T10:00:00Z' }, { order_id: 3, stage: null, at: '2026-12-16T10:00:00Z' }, { order_id: 9, stage: 'out', at: '2026-12-16T10:00:00Z' },
  ];
  assert.deepEqual(wentOut(rows, events), [1], 'the trip back of 183872; an earlier shipment and an unknown word say nothing');
  const open = [1, 2].map((id) => ({ order_id: id, company: 'bosta', stage: 'waiting', tracking: '7' + id, finished_at: null }));
  const orders = [1, 2].map((id) => ({ id, status: 'ملغي' }));
  assert.deepEqual(terminatePlan(open, orders, {}, '2026-12-16T12:00:00Z', [1]).map((r) => r.order_id), [2]);
  assert.deepEqual(terminatePlan(open, orders, {}, '2026-12-16T12:00:00Z').map((r) => r.order_id), [1, 2], 'no past = as before');
  // the stage: «Route Assigned» after the hub keeps «في الطريق», the word kept; «Pickup requested» before the courier stays as it was
  assert.deepEqual(trackStep({ stage: 'transit', carrier_state: 'Received at warehouse', finished_at: null }, 'Route Assigned'), { stage: 'transit', carrier_state: 'Route Assigned', finished: false });
  assert.deepEqual(trackStep({ stage: 'failed', carrier_state: 'Exception', finished_at: null }, 'Pickup requested'), { stage: 'failed', carrier_state: 'Pickup requested', finished: false });
  assert.deepEqual(trackStep({ stage: 'label', carrier_state: 'Created', finished_at: null }, 'Route Assigned'), { stage: 'waiting', carrier_state: 'Route Assigned', finished: false });
  assert.deepEqual(trackStep({ stage: 'transit', carrier_state: 'In transit', finished_at: null }, 'Out for delivery'), { stage: 'out', carrier_state: 'Out for delivery', finished: false }, 'forward words move on');
  assert.deepEqual(trackStep({ stage: 'waiting', carrier_state: 'Pickup requested', finished_at: null }, 'Terminated'), { stage: 'cancelled', carrier_state: 'Terminated', finished: true });
});

test('decision 35: the pull\'s memory of a stop — by order (no tracking number), a stop or a refusal once (decision 34), no answer STOP_TRIES runs; asked again after a new cancel or for another shipment', () => {
  const { stopDue, stopRemember, stopPrune, STOP_TRIES, STOP_KEEP_MS } = B;
  assert.equal(STOP_TRIES, 3);
  const t1 = '2026-12-19T10:00:00.000Z', t2 = '2026-12-19T10:30:00.000Z', t3 = '2026-12-19T11:00:00.000Z', S1 = '2026-12-07T17:05:22+00:00', S2 = '2026-12-18T09:00:00+00:00';
  let mem = {};
  assert.equal(stopDue(mem, 991, null, S1), true, 'never asked');
  mem = stopRemember(mem, 991, 'refused', '1234', t1, S1);
  assert.deepEqual(mem['991'], { n: 1, at: t1, last: 'refused', code: '1234', s: S1, done: true });
  assert.equal(stopDue(mem, 991, '2026-12-19T09:00:00Z', S1), false, 'Bosta\'s «no» is the same next time');
  assert.equal(stopDue(mem, 991, '2026-12-19T10:10:00Z', S1), true, 'the order cancelled again since');
  assert.equal(stopDue(mem, 991, '2026-12-19T09:00:00Z', S2), true, 'another shipment of the order');
  assert.equal(stopRemember(mem, 991, 'unreachable', null, t2, S2)['991'].n, 1, 'another shipment counts from one');
  for (const at of [t1, t2]) mem = stopRemember(mem, 992, 'unreachable', null, at, S1);
  assert.deepEqual([mem['992'].n, mem['992'].done, stopDue(mem, 992, null, S1)], [2, false, true]);
  mem = stopRemember(mem, 992, 'unreachable', null, t3, S1);
  assert.deepEqual([mem['992'].n, mem['992'].last, mem['992'].done, stopDue(mem, 992, null, S1)], [3, 'unreachable', true, false]);
  mem = stopRemember(mem, 997, 'stopped', null, t3, S1);
  assert.deepEqual(mem['997'], { n: 1, at: t3, last: 'stopped', s: S1, done: true });
  assert.equal(stopDue(mem, 997, '2026-12-19T09:00:00Z', S1), false, 'stopped once = never asked again, even while Bosta still reads «Pickup requested» (decision 34)');
  assert.equal(stopDue(mem, 997, '2026-12-19T11:30:00Z', S1), true, 'cancelled again after the stop');
  assert.equal(JSON.stringify(stopRemember({}, 993, 'refused', null, t1)['993']), JSON.stringify({ n: 1, at: t1, last: 'refused', done: true }), 'no code, no start, no key');
  const old = new Date(Date.parse(t3) - STOP_KEEP_MS - 1).toISOString();
  const pruned = stopPrune({ 991: mem['991'], 994: { n: 1, at: t1, done: true }, 995: { n: 1, at: old, done: true }, 996: 'x' }, ['991', '995', '996'], t3);
  assert.deepEqual(Object.keys(pruned), ['991'], 'an order no longer open, a 30-day-old memory and a bad entry go');
});

test('shipPlan: «جاري التنفيذ» / «جاهز للشحن» with the shipment picked up by the courier or after → «قيد الشحن»; «مستني المندوب» (decision 33), the hub\'s, a «Created» one, a done one left', async () => {
  const { shipPlan, SHIP_ON, SHIP_FROM } = B;
  assert.deepEqual([...SHIP_ON], ['picked', 'transit', 'out', 'failed']);
  assert.deepEqual([...SHIP_FROM], ['جاري التنفيذ', 'جاهز للشحن']);
  const rows = [
    { order_id: 1, stage: 'waiting', finished_at: null }, { order_id: 2, stage: 'out', finished_at: null }, { order_id: 3, stage: 'label', finished_at: null },
    { order_id: 4, stage: 'transit', finished_at: null }, { order_id: 5, stage: 'delivered', finished_at: 'x' }, { order_id: 6, stage: 'picked', finished_at: null },
    { order_id: 7, stage: 'failed', finished_at: null },
  ];
  const orders = [
    { id: 1, status: 'جاري التنفيذ' }, { id: 2, status: 'جاهز للشحن' }, { id: 3, status: 'جاري التنفيذ' }, { id: 4, status: 'قيد الشحن' },
    { id: 5, status: 'جاري التنفيذ' }, { id: 6, status: 'جاري التنفيذ' }, { id: 7, status: 'جاري التنفيذ', archived_at: '2026-12-01' },
  ];
  assert.deepEqual(shipPlan(rows, orders, [6]), [2], '1 is only waiting for the courier (decision 33)');
  assert.deepEqual(shipPlan(rows.concat([{ order_id: 8, stage: 'picked', finished_at: null }]), orders.concat([{ id: 8, status: 'جاري التنفيذ' }]), [6]), [2, 8], 'picked up = shipping');
});

// Safwat 21 Dec: «السماح للعميل بفتح الشحنة» + «تطبيق فليكس شيب» on the send (Bosta's spec — BusinessadddeliveryRequest)
test('send options: open needs product photos (1–10 https), flex the order\'s shipping or a typed amount above 0', async () => {
  const B = await import('../../supabase/functions/_shared/bosta.js');
  assert.equal(B.shipTotalOf({ shipping_total: '150.00' }), 150);
  assert.equal(B.shipTotalOf({ shipping_total: '0' }), 0);
  assert.equal(B.shipTotalOf(null), 0);
  const many = Array.from({ length: 12 }, (_, i) => 'https://ibtekr.club/wp-content/uploads/a' + i + '.webp');
  assert.equal(B.openImagesOf(many.concat(many)).length, 10);
  assert.deepEqual(B.openImagesOf(['http://x.com/a.jpg', 'javascript:alert(1)', 'https://x.com/a b.jpg', 'https://x.com/ok.jpg']), ['https://x.com/ok.jpg']);
  assert.deepEqual(B.sendOptsOf({}), { open: false, flex: false, amounts: {} });
  assert.deepEqual(B.sendOptsOf({ open: true, flex: true, flex_amounts: { 180686: 120.555 } }), { open: true, flex: true, amounts: { 180686: 120.56 } });
  assert.equal(B.sendOptsOf({ open: 'yes' }).error, 'open');
  assert.equal(B.sendOptsOf({ flex: true, flex_amounts: { 1: -1 } }).error, 'flex_amounts');
  assert.equal(B.sendOptsOf({ flex: true, flex_amounts: { 1: '100' } }).error, 'flex_amounts');
  assert.equal(B.sendOptsOf({ flex: true, flex_amounts: { abc: 1 } }).error, 'flex_amounts');
  assert.deepEqual(B.sendExtrasOf({ open: false, flex: false }, [], 0), { extra: {} });
  assert.deepEqual(B.sendExtrasOf({ open: true }, [], 0), { error: 'no_images' });
  assert.deepEqual(B.sendExtrasOf({ open: true }, ['https://x.com/a.jpg']).extra, { allowToOpenPackage: true, deliveryImages: [{ type: 'ALLOW_TO_OPEN_THE_PACKAGE', images: ['https://x.com/a.jpg'] }] });
  assert.deepEqual(B.sendExtrasOf({ flex: true }, [], 0), { error: 'flex_zero' });
  assert.deepEqual(B.sendExtrasOf({ flex: true }, [], 150).extra, { flexShippingInfo: { isOrderEligible: true, amountToBeCollected: 150 } });
});

// «عناوين المبتكر» (Safwat 21 Dec — 0280): the row from the page, the names from Bosta's zones, a Bosta location as a row
test('makerAddressOf / zoneNamesOf / makerLocationBodyOf / madeLocationIdOf / rowFromLocation', async () => {
  const { makerAddressOf, zoneNamesOf, makerLocationBodyOf, madeLocationIdOf, rowFromLocation } = await import('../../supabase/functions/_shared/bosta.js');
  const a = { name: 'أنتيكيانو 1', first: 'محمد', last: 'علي', phone: '+20 101 234 5678', address: '12 شارع النصر الكبير', state: 'EG-01', district: 'dNasr', floor: '2', landmark: 'جنب البنك' };
  assert.deepEqual(makerAddressOf(a).ok, { name: 'أنتيكيانو 1', first_name: 'محمد', last_name: 'علي', phone: '01012345678', state: 'EG-01', district: 'dNasr', first_line: '12 شارع النصر الكبير', second_line: 'جنب البنك', building: null, floor: '2', apartment: null });
  assert.deepEqual(makerAddressOf({ ...a, phone: '123' }), { missing: 'phone' });
  assert.deepEqual(makerAddressOf({ ...a, address: 'قصير' }), { missing: 'address' });
  assert.deepEqual(makerAddressOf({ ...a, landmark: '<b>' }), { missing: 'landmark' });
  const Z = [{ code: 'EG-01', name: 'القاهرة', en: 'Cairo', areas: [{ id: 'dNasr', name: 'مدينة نصر' }] }];
  assert.deepEqual(zoneNamesOf(Z, 'EG-01', 'dNasr'), { state_name: 'القاهرة', district_name: 'مدينة نصر', city: 'Cairo' });
  assert.equal(zoneNamesOf(Z, 'EG-01', 'dX'), null);
  const row = makerAddressOf(a).ok;
  assert.deepEqual(makerLocationBodyOf(row, 'Cairo'), { locationName: 'أنتيكيانو 1', contacts: [{ firstName: 'محمد', lastName: 'علي', phone: '01012345678', isDefault: true }], address: { districtId: 'dNasr', firstLine: '12 شارع النصر الكبير', city: 'Cairo', secondLine: 'جنب البنك', floor: '2' } });
  assert.equal('city' in makerLocationBodyOf(row, null).address, false, 'the update has no city (the spec)');
  assert.equal(madeLocationIdOf({ data: { pickupId: 'v4iObQ9Bc' } }), 'v4iObQ9Bc');
  assert.equal(madeLocationIdOf({ data: {} }), null);
  const loc = { id: 'L1', name: 'antekama', cityEn: 'Cairo', city: 'القاهرة', districtId: 'dNasr', firstLine: 'شارع كفر الباشا 10', secondLine: '', building: '3', contact: 'يوسف جو', phone: '+201030073426' };
  assert.deepEqual(rowFromLocation(loc, Z).ok, { name: 'antekama', first_name: 'يوسف', last_name: 'جو', phone: '01030073426', state: 'EG-01', district: 'dNasr', first_line: 'شارع كفر الباشا 10', second_line: null, building: '3', floor: null, apartment: null, state_name: 'القاهرة', district_name: 'مدينة نصر' });
  assert.deepEqual(rowFromLocation({ ...loc, districtId: 'dX' }, Z), { missing: 'district' });
});
