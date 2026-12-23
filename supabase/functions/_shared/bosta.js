// bosta: an order of ours → a Bosta delivery, the way the site's own Bosta plugin sends one — bosta-woocommerce 4.5.7 (the copy
// on the site, the owner 19 Nov), «Send To Bosta» / auto sync: POST {BOSTA_API}/deliveries/bulk { deliveries: [one], deleteFailedDeliveries:
// false } with the key in the `authorization` header (bosta_send_api_request), then POST {BOSTA_API}/deliveries/woocommerce-data
// { deliveriesIds } for the tracking number and state (bosta_get_woocommerce_deliveries_data). The delivery (bosta_format_order_payload):
// type 10, the customer note, uniqueBusinessReference «WC_<order>» (Bosta refuses the same order twice — the plugin and the system
// share it), businessReference «Woocommerce_<order>», the package's items count and «name x qty» description, the receiver from the
// billing first (and the second phone of _billing_phone_2), the drop-off address's first / second line, the governorate as Bosta names
// it and the district the customer picked at checkout (_billing_area), the cash to collect and the goods' value. No webhook: its secret
// lives in the plugin's options on the site, and Bosta's status reaches our order through the sync like any order meta.
// Pure — no I/O; woo-sync action `bosta_send` does the reading and the calls. The cash differs from the plugin on purpose (the owner,
// 19 Nov: «اللي باقي على العميل») — the total minus the deposit for cash on delivery.

export const BOSTA_API = 'https://app.bosta.co/api/v2';
export const BOSTA_MAX = 50; // orders in one call

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const str = (v, n) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, n) : typeof v === 'number' ? String(v).slice(0, n) : '');
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const round2 = (n) => Math.round(n * 100) / 100;

// the key the admin saved in «الإعدادات › الربط بالمنصات › بوسطة» (Vault app_bosta = { key })
export function bostaKey(stored) {
  const k = isObj(stored) ? stored.key : null;
  return typeof k === 'string' && /^[A-Za-z0-9._-]{20,400}$/.test(k.trim()) ? k.trim() : null;
}

// a meta value of the Woo order (raw.meta_data — [{ key, value }])
export function metaOf(raw, key) {
  const m = isObj(raw) && Array.isArray(raw.meta_data) ? raw.meta_data.find((x) => isObj(x) && x.key === key) : null;
  return m ? str(m.value, 80) : '';
}

// the cash Bosta collects: cash on delivery → the total minus the deposit (never below 0); a paid order (a card, a wallet, …) → 0
export function codOf(order) {
  if (!isObj(order) || order.payment_method !== 'cod') return 0;
  return Math.max(0, round2(num(order.total) - num(order.deposit)));
}

// an Egyptian mobile as Bosta wants it (01xxxxxxxxx); +20 / 0020 / 20 taken off; anything else → null
export function phoneOf(raw) {
  let d = String(raw ?? '').replace(/[^\d+]/g, '');
  d = d.replace(/^\+?0*20(?=1\d{9}$)/, '0').replace(/^\+/, '');
  if (/^1\d{9}$/.test(d)) d = '0' + d;
  return /^01\d{9}$/.test(d) ? d : null;
}

// the governorate as Bosta names it: the site's state name (woo_states — the plugin gives the site Bosta's names) or a name already
// written on the order; a code without a name → '' (the district alone then)
export function cityOf(state, names) {
  const s = str(state, 60);
  if (!s) return '';
  if (/^EG-\d+$/i.test(s)) return isObj(names) ? str(names[s.toUpperCase()], 60) : '';
  return s;
}

// «name x qty, name x qty» — the plugin's new description format (products by name), 500 characters at most
export function describe(items) {
  const d = (Array.isArray(items) ? items : []).filter(isObj).map((i) => str(i.name, 120) + ' x ' + (Math.max(1, Math.trunc(num(i.qty)) || 1))).join(', ');
  return d.length > 500 ? d.slice(0, 497) + '...' : d;
}

// the delivery; { error } when the plugin would refuse it too (bosta_validate_order_fields): no_name / no_phone / no_address /
// short_address (under 10 characters) / no_city (no governorate and no district)
export function deliveryOf(order, items, names) {
  if (!isObj(order)) return { error: 'missing' };
  const raw = isObj(order.raw) ? order.raw : {};
  const bill = isObj(raw.billing) ? raw.billing : {}; const ship = isObj(raw.shipping) ? raw.shipping : {};
  const first = str(bill.first_name, 60) || str(ship.first_name, 60) || str(order.customer_name, 60).split(' ')[0] || '';
  if (!first) return { error: 'no_name' };
  const phone = phoneOf(bill.phone) || phoneOf(ship.phone) || phoneOf(order.phone);
  if (!phone) return { error: 'no_phone' };
  // the address the team set here (order_address — the owner 19 Nov) wins over the site's copy of the order
  const own = !!order.address_set;
  const line1 = own ? str(order.address, 200) : str(bill.address_1, 200) || str(ship.address_1, 200) || str(order.address, 200);
  if (!line1) return { error: 'no_address' };
  if (line1.length < 10) return { error: 'short_address' };
  const city = cityOf(own ? str(order.state, 20) : str(bill.state, 20) || str(ship.state, 20) || order.state, names);
  const district = own ? str(order.district, 40) || null : metaOf(raw, '_billing_area');
  if (!city && !district) return { error: 'no_city' };
  const last = str(bill.last_name, 60) || str(ship.last_name, 60) || str(order.customer_name, 120).split(' ').slice(1).join(' ');
  const L = (Array.isArray(items) ? items : []).filter(isObj);
  const ref = String(order.id ?? '').replace(/\D/g, '').slice(0, 20);
  const body = {
    id: Number(ref) || ref,
    type: 10,
    notes: str(order.customer_note, 300),
    uniqueBusinessReference: 'WC_' + ref,
    businessReference: 'Woocommerce_' + ref,
    specs: { packageDetails: { itemsCount: L.reduce((n, i) => n + (Math.max(1, Math.trunc(num(i.qty)) || 1)), 0) || 1, description: describe(L) } },
    receiver: { firstName: first.slice(0, 50), lastName: last, phone },
    dropOffAddress: { firstLine: line1, secondLine: own ? '' : str(bill.address_2, 200) || str(ship.address_2, 200) },
    cod: codOf(order),
    goodsInfo: { amount: round2(L.reduce((n, i) => n + num(i.amount), 0)) },
  };
  if (city) body.dropOffAddress.city = city;
  if (district) body.dropOffAddress.districtId = district;
  const second = phoneOf(metaOf(raw, '_billing_phone_2'));
  if (second) body.receiver.secondPhone = second;
  return { body };
}

// ---- «السماح للعميل بفتح الشحنة» and «فليكس شيب» on the send (Safwat 21 Dec — the plugin's two options in «ابعت لبوسطة»; Bosta's own
// spec docs.bosta.co/api/api.yaml, BusinessadddeliveryRequest, the body of deliveries/bulk too): allowToOpenPackage needs 1–10 photo
// URLs in deliveryImages (type ALLOW_TO_OPEN_THE_PACKAGE — else Bosta's 2150 «Product images are required»); flexShippingInfo
// { isOrderEligible, amountToBeCollected } = what Bosta collects from a customer who refuses the parcel — the order's shipping by
// default (raw.shipping_total), the member may type another per order. Bosta charges the open option itself (10 EGP on the delivery).
export const OPEN_IMAGES_MAX = 10;
export const FLEX_MAX = 100000;
// the order's shipping on the site (raw.shipping_total), 0 when none
export function shipTotalOf(raw) {
  const n = num(isObj(raw) ? raw.shipping_total : 0);
  return n > 0 ? round2(n) : 0;
}
// the product photos Bosta may show: https links only, no duplicates, 10 at most
export function openImagesOf(urls) {
  const out = [];
  for (const u of Array.isArray(urls) ? urls : []) {
    if (typeof u !== 'string' || u.length > 600 || !/^https:\/\/[^\s<>"']+$/.test(u) || out.includes(u)) continue;
    out.push(u);
    if (out.length >= OPEN_IMAGES_MAX) break;
  }
  return out;
}
// the options the page asked: { open, flex, amounts: { <order id>: number } } → { open, flex, amounts } or { error: field }
export function sendOptsOf(a) {
  if (!isObj(a)) return { open: false, flex: false, amounts: {} };
  if (a.open !== undefined && typeof a.open !== 'boolean') return { error: 'open' };
  if (a.flex !== undefined && typeof a.flex !== 'boolean') return { error: 'flex' };
  const amounts = {};
  if (a.flex_amounts !== undefined && a.flex_amounts !== null) {
    if (!isObj(a.flex_amounts)) return { error: 'flex_amounts' };
    for (const [k, v] of Object.entries(a.flex_amounts)) {
      const n = Number(v);
      if (!/^\d{1,12}$/.test(k) || typeof v !== 'number' || !Number.isFinite(n) || n < 0 || n > FLEX_MAX) return { error: 'flex_amounts' };
      amounts[k] = round2(n);
    }
  }
  return { open: a.open === true, flex: a.flex === true, amounts };
}
// the two options on one delivery body: { extra } or { error: 'no_images' | 'flex_zero' }
export function sendExtrasOf(opts, images, flexAmount) {
  const extra = {};
  if (opts && opts.open) {
    const imgs = openImagesOf(images);
    if (!imgs.length) return { error: 'no_images' };
    extra.allowToOpenPackage = true;
    extra.deliveryImages = [{ type: 'ALLOW_TO_OPEN_THE_PACKAGE', images: imgs }];
  }
  if (opts && opts.flex) {
    const n = round2(num(flexAmount));
    if (!(n > 0)) return { error: 'flex_zero' };
    extra.flexShippingInfo = { isOrderEligible: true, amountToBeCollected: n };
  }
  return { extra };
}

// ---- the address from the system (the owner 19 Nov: «ضيفلي هنا تعديل العنوان و خليه يسمع ف بوسطة و ف الويبسايت»; answers: an order of
// several makers is written here and on Bosta only — the parent on the site never (0079) —, the address + governorate + area) ----

// Bosta's governorates and areas, the plugin's own list (bosta_get_zoning: GET {BOSTA_API}/cities/getAllDistricts?countryId=Egypt;
// a city or an area without dropOffAvailability is left out like the plugin's checkout does): [{ code, name, en, areas: [{ id, name }] }]
export const BOSTA_EGYPT = '60e4482c7cb7d4bc4849c4d5';
export function zonesOf(data) {
  const list = isObj(data) && Array.isArray(data.data) ? data.data : [];
  return list.filter((c) => isObj(c) && c.dropOffAvailability === true && typeof c.cityCode === 'string' && /^[A-Za-z0-9_-]{1,20}$/.test(c.cityCode))
    .map((c) => ({ code: c.cityCode, name: str(c.cityOtherName, 60) || str(c.cityName, 60), en: str(c.cityName, 60),
      areas: (Array.isArray(c.districts) ? c.districts : []).filter((d) => isObj(d) && d.dropOffAvailability !== false && typeof d.districtId === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(d.districtId))
        .map((d) => { const zone = str(d.zoneOtherName, 60) || str(d.zoneName, 60); const dist = str(d.districtOtherName, 60) || str(d.districtName, 60); return { id: d.districtId, name: zone && zone !== dist ? zone + ' - ' + dist : dist }; }) }))
    .filter((c) => c.areas.length);
}

// the address typed: { address (10–200, no < >), state (a Bosta city code), district (its area id) } → { ok } or { error: field }
export function addressInputOf(a) {
  if (!isObj(a)) return { error: 'input' };
  const address = str(a.address, 201);
  if (address.length < 10 || address.length > 200 || /[<>]/.test(address)) return { error: 'address' };
  const state = typeof a.state === 'string' && /^[A-Za-z0-9_-]{1,20}$/.test(a.state) ? a.state : null;
  if (!state) return { error: 'state' };
  const district = typeof a.district === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(a.district) ? a.district : null;
  if (!district) return { error: 'district' };
  return { ok: { address, state, district } };
}

// the site's order as the plugin keeps it: billing and shipping address_1 / state / city, and the area in _billing_area
export function siteAddressOf(input, areaName) {
  const part = { address_1: input.address, address_2: '', state: input.state, city: str(areaName, 60) };
  return { billing: { ...part }, shipping: { ...part }, meta_data: [{ key: '_billing_area', value: input.district }] };
}

// the bulk answer: 2xx → { id } (the created delivery) or { error: 'refused', message } (Bosta's failedDeliveries — it names the
// field); 401 / 403 → bad_key; else refused with Bosta's message cut short (no customer data is in it)
export function createdOf(status, data) {
  const msgOf = (x) => (isObj(x) && typeof x.message === 'string' ? x.message.replace(/\s+/g, ' ').slice(0, 160) : isObj(x) && typeof x.error === 'string' ? x.error.slice(0, 160) : '');
  if (status === 401 || status === 403) return { error: 'bad_key', message: msgOf(Array.isArray(data) ? data[0] : data) || null };
  if (status < 200 || status >= 300) return { error: 'refused', message: msgOf(Array.isArray(data) ? data[0] : data) || null };
  // data is { createdDeliveriesIds, failedDeliveries } or the created ids themselves (the plugin's `$data['createdDeliveriesIds'] ??
  // $data` — the pickup's warehouse waybill came back that way live, 19 Nov)
  const d = isObj(data) && (isObj(data.data) || Array.isArray(data.data)) ? data.data : null;
  if (!d) return { error: 'bad_answer' };
  const failed = isObj(d) && Array.isArray(d.failedDeliveries) ? d.failedDeliveries : [];
  if (failed.length) { const f = failed[0]; const e = isObj(f) && Array.isArray(f.errors) ? f.errors[0] : f; return { error: 'refused', message: msgOf(e) || msgOf(f) || null }; }
  const ids = Array.isArray(d) ? d : Array.isArray(d.createdDeliveriesIds) ? d.createdDeliveriesIds : [];
  const id = ids.map((x) => (isObj(x) ? x._id : x)).find((x) => typeof x === 'string' && x);
  return id ? { id: id.slice(0, 60) } : { error: 'bad_answer' };
}

// a delivery found by its businessReference (POST {BOSTA_API}/deliveries/search { businessReference }) — when the create's answer could
// not be read or never came back, the waybill may be on Bosta all the same (19 Nov: two warehouse waybills were made while the answer
// read «bad_answer»), so it is looked up before the work is called failed: { id, tracking, state } or null
export function foundOf(data, ref) {
  const list = isObj(data) && isObj(data.data) && Array.isArray(data.data.deliveries) ? data.data.deliveries : [];
  const d = list.find((x) => isObj(x) && x.businessReference === ref);
  if (!d || typeof d._id !== 'string' || !d._id) return null;
  return { id: d._id.slice(0, 60), tracking: d.trackingNumber == null ? null : String(d.trackingNumber).slice(0, 40), state: isObj(d.state) && typeof d.state.value === 'string' ? d.state.value.slice(0, 60) : null };
}

// the woocommerce-data answer for the delivery: { tracking, state } or null
export function trackingOf(data, deliveryId) {
  const list = isObj(data) && Array.isArray(data.data) ? data.data : [];
  const d = list.find((x) => isObj(x) && x._id === deliveryId) || list.find(isObj);
  if (!d || d.trackingNumber == null) return null;
  return { tracking: String(d.trackingNumber).slice(0, 40), state: isObj(d.state) && typeof d.state.value === 'string' ? d.state.value.slice(0, 60) : null };
}

// ---- part 2 (0144 — the owner 19 Nov: the cash follows the deposit, the waybill printed here, a pickup from the maker) ----

// the edit of a delivery Bosta has (PUT {BOSTA_API}/deliveries/business/{delivery}) — the plugin's bosta_format_updated_order with the
// cash: the receiver as one full name, the drop-off address, the goods, the package, the note and the cash. From the body deliveryOf
// builds, so the two never differ.
export function updateOf(body) {
  if (!isObj(body)) return null;
  const r = isObj(body.receiver) ? body.receiver : {};
  const receiver = { fullName: [r.firstName, r.lastName].filter(Boolean).join(' ').slice(0, 50), phone: r.phone };
  if (r.secondPhone) receiver.secondPhone = r.secondPhone;
  return { notes: body.notes, receiver, dropOffAddress: body.dropOffAddress, goodsInfo: body.goodsInfo, specs: body.specs, cod: body.cod };
}

// a shipment Bosta has finished (Safwat 2 Dec — «تحصيل بوسطة ماتحدثش» on old orders: Bosta refuses any edit once a shipment is delivered
// or back): its cash is never edited and its refusal is no alert. Bosta's own state words (orders.bosta_state), any letter case; the
// same list as bosta_state_done() in 0206.
export const BOSTA_DONE = Object.freeze(['delivered', 'returned to business', 'lost', 'damaged', 'terminated', 'canceled', 'cancelled', 'archived']);
export function bostaDone(state) { return BOSTA_DONE.includes(String(state ?? '').trim().toLowerCase()); }

// Bosta's answer to an edit: ok, or why (the courier has the parcel already → refused with Bosta's message)
export function editedOf(status, data) {
  const msg = isObj(data) && typeof data.message === 'string' ? data.message.replace(/\s+/g, ' ').slice(0, 160) : null;
  if (status === 401 || status === 403) return { error: 'bad_key', message: msg };
  if (status === 404) return { error: 'gone', message: msg };
  if (status < 200 || status >= 300 || (isObj(data) && data.success === false)) return { error: 'refused', message: msg };
  return { ok: true };
}

// the waybills of deliveries (GET {BOSTA_API}/deliveries/mass-awb?ids=…&lang=ar → { data: base64 PDF }) — the plugin's print
export const AWB_MAX = 50;
export function awbPath(ids) {
  const list = [...new Set((Array.isArray(ids) ? ids : []).filter((x) => typeof x === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(x)))].slice(0, AWB_MAX);
  return list.length ? '/deliveries/mass-awb?ids=' + list.join(',') + '&lang=ar' : null;
}
export function awbOf(status, data) {
  if (status === 401 || status === 403) return { error: 'bad_key' };
  if (status < 200 || status >= 300) return { error: 'refused', message: isObj(data) && typeof data.message === 'string' ? data.message.slice(0, 160) : null };
  const b64 = isObj(data) && typeof data.data === 'string' ? data.data.replace(/\s+/g, '') : '';
  // a PDF in base64 starts with «JVBER» (%PDF)
  return /^JVBER[A-Za-z0-9+/=]+$/.test(b64) ? { pdf: b64 } : { error: 'bad_answer' };
}

// ---- the return address (Safwat 7 Dec — the shipping plan's decision 14, task 7; moved to the send 14 Dec) ----
// Where a returned parcel goes: one of the business's pickup locations on Bosta (locationsOf). Bosta's own API spec (docs.bosta.co
// api.yaml, read 14 Dec): the update's returnAddress is «For Exchange orders only» — a normal delivery's return address is set when it is
// created and never after (the live edit on 184271 came back «returnAddress can't be updated»). So the question is asked at «ابعت
// لبوسطة» (and for a pickup's orders to their customers) and the address goes in the create body — the spec's
// AddressCreateDelivery_returnAddress: firstLine (more than 5 characters), city and districtId required; secondLine, buildingNumber,
// floor, apartment optional. A location missing one of the three is never sent half (null → the page says so). The server reads the
// delivery back after it (returnOf / returnIs) and says when Bosta did not keep it — never a guess.
// Safwat 21 Dec: Bosta's dashboard names the return by the location id it pinned on the address (its default «مكتب فيصل» when we
// sent the street alone — the waybill was right, the dashboard was not). So the chosen location's id rides inside the returnAddress
// (Bosta's own read-back carries returnAddress.businessLocationId) — never the top-level businessLocationId, which is the PICKUP
// location too. The spec's create shape does not list it, so a create Bosta refuses with it is tried once more without it
// (returnPlainOf) — the waybill stays right either way, and the read-back says 'street' when only the street was kept.
export const LOC_ID = /^[A-Za-z0-9_-]{1,40}$/;
// loc = a location of locationsOf → the create body's returnAddress, or null
export function returnCreateOf(loc) {
  if (!isObj(loc) || typeof loc.id !== 'string' || !LOC_ID.test(loc.id)) return null;
  const a = addressOf(loc);
  const city = isObj(loc) ? (loc.cityEn || loc.city || '') : '';
  if (!a || String(a.firstLine).length <= 5 || !city || !a.districtId) return null;
  return { ...a, city, businessLocationId: loc.id };
}
// the same address without the location id — the spec's create shape exactly (the retry when Bosta refused the one with the id)
export function returnPlainOf(addr) {
  if (!isObj(addr)) return null;
  const { businessLocationId: _id, ...rest } = addr;
  return rest;
}
// the read-back against the chosen location: 'set' (Bosta kept the location — the dashboard names it) · 'street' (the street only —
// the waybill is right, the dashboard names another location) · 'ignored'
export function returnState(now, loc) {
  if (!returnIs(now, loc)) return 'ignored';
  return now.location && isObj(loc) && now.location === loc.id ? 'set' : 'street';
}
// GET deliveries/business/{id} → { location (the return location's id or null), line, district, done (Bosta finished the shipment) }
// or null
export function returnOf(body) {
  const d = isObj(body) && isObj(body.data) ? body.data : null;
  if (!d) return null;
  const r = isObj(d.returnAddress) ? d.returnAddress : null;
  const loc = r && typeof r.businessLocationId === 'string' && LOC_ID.test(r.businessLocationId) ? r.businessLocationId : null;
  const dist = r ? (isObj(r.district) ? r.district._id || r.district.id : r.districtId || r.district) : null;
  const word = isObj(d.state) && typeof d.state.value === 'string' ? d.state.value : '';
  return { location: loc, line: r ? str(r.firstLine, 200) : '', district: typeof dist === 'string' ? dist.slice(0, 40) : '', done: bostaDone(word) };
}
// the delivery's return address is the location: its id, or the same first line (and the same area when both say one) — Bosta may
// pin a location id of its own on an address sent without one, so a different id does not overrule the same street
export function returnIs(now, loc) {
  if (!now || !isObj(loc)) return false;
  if (now.location && now.location === loc.id) return true;
  return !!now.line && now.line === loc.firstLine && (!now.district || !loc.districtId || now.district === loc.districtId);
}

// the business's pickup locations (GET {BOSTA_API}/pickup-locations → data.list): id, name, city, district and the contact person
export function locationsOf(data) {
  const list = isObj(data) && isObj(data.data) && Array.isArray(data.data.list) ? data.data.list : isObj(data) && Array.isArray(data.data) ? data.data : [];
  return list.filter((x) => isObj(x) && typeof x._id === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(x._id)).map((x) => {
    const a = isObj(x.address) ? x.address : {};
    const c = isObj(x.contactPerson) ? x.contactPerson : {};
    return {
      id: x._id, name: str(x.locationName, 80) || str(x.name, 80) || x._id,
      city: isObj(a.city) ? str(a.city.nameAr, 40) || str(a.city.name, 40) : '',
      cityEn: isObj(a.city) ? str(a.city.name, 40) : '',
      district: isObj(a.district) ? str(a.district.nameAr, 60) || str(a.district.name, 60) : '',
      districtId: isObj(a.district) && typeof a.district._id === 'string' ? a.district._id.slice(0, 40) : '',
      firstLine: str(a.firstLine, 200), secondLine: str(a.secondLine, 200),
      building: str(a.buildingNumber, 20), floor: str(a.floor, 20), apartment: str(a.apartment, 20),
      contact: str(c.name, 60), phone: phoneOf(c.phone) || '',
      isDefault: x.isDefault === true,
    };
  });
}

// the warehouse as a drop-off address (a location of locationsOf)
export function addressOf(loc) {
  if (!isObj(loc) || !loc.firstLine) return null;
  const a = { firstLine: loc.firstLine, secondLine: loc.secondLine || '' };
  if (loc.cityEn) a.city = loc.cityEn;
  if (loc.districtId) a.districtId = loc.districtId;
  if (loc.building) a.buildingNumber = loc.building;
  if (loc.floor) a.floor = loc.floor;
  if (loc.apartment) a.apartment = loc.apartment;
  return a;
}

export const SLOTS = ['10:00 to 13:00', '13:00 to 16:00'];

// a pickup's day: YYYY-MM-DD from today (Cairo) to 30 days on, else null
function pickupDayOf(v, today) {
  const date = typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
  const max = new Date(Date.parse(today + 'T00:00:00Z') + 30 * 86400000).toISOString().slice(0, 10);
  return date && date >= today && date <= max ? date : null;
}

// the order numbers the member typed (spaces, commas, «IB-», Arabic digits) → unique ids, 30 at most
export function orderIdsOf(v) {
  const t = Array.isArray(v) ? v.join(' ') : String(v ?? '');
  const ids = t.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).match(/\d{3,12}/g) || [];
  return [...new Set(ids.map(Number))].slice(0, 30);
}

// the pickup's input checked (0145 — several waybills): the maker's location, a day from today (Cairo) to 30 days on, a slot; the
// warehouse waybills — rows { note (the order numbers coming, ≤ 300, no < >), parcels 1–99 }, up to 10 — with the receiver's name
// (2–60) and phone; the orders going to their customers straight from the maker, by their numbers. At least one waybill.
// → { ok: { location, date, slot, receiver, phone, rows, orders } } or { error: field }. The old one-row shape (note / parcels) is one row.
export function pickupInputOf(a, today) {
  if (!isObj(a)) return { error: 'input' };
  const loc = typeof a.location === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(a.location) ? a.location : null;
  if (!loc) return { error: 'location' };
  const date = pickupDayOf(a.date, today);
  if (!date) return { error: 'date' };
  if (!SLOTS.includes(a.slot)) return { error: 'slot' };
  const orders = orderIdsOf(a.orders);
  const raw = Array.isArray(a.warehouse) ? a.warehouse : (a.warehouse === undefined && !orders.length ? [{ note: a.note, parcels: a.parcels }] : []);
  if (raw.length > 10) return { error: 'warehouse' };
  const rows = [];
  for (const r of raw) {
    if (!isObj(r)) return { error: 'warehouse' };
    const note = str(r.note, 300);
    if (/[<>]/.test(note)) return { error: 'note' };
    const parcels = Math.trunc(Number(r.parcels ?? 1));
    if (!(parcels >= 1 && parcels <= 99)) return { error: 'parcels' };
    rows.push({ note, parcels });
  }
  if (!rows.length && !orders.length) return { error: 'empty' };
  let receiver = ''; let phone = '';
  if (rows.length) {
    receiver = str(a.receiver, 60);
    if (receiver.length < 2 || /[<>]/.test(receiver)) return { error: 'receiver' };
    phone = phoneOf(a.phone);
    if (!phone) return { error: 'phone' };
  }
  // the owner 19 Nov («احدد هل فيه منتجات قابلة للكسر - تتضمن شحنة ثقيلة - تتضمن عناصر كبيرة»): Bosta's own pickup flags — a bulky
  // shipment is Bosta's «Light Bulky» package and always has big items (Bosta's screen ticks and locks it)
  const fragile = a.fragile === true; const bulky = a.bulky === true; const big = bulky || a.big === true;
  return { ok: { location: loc, date, slot: a.slot, receiver, phone, rows, orders, fragile, bulky, big } };
}

// «اطلب المندوب يوم تاني» (Safwat 23 Dec — live pickup 15: Bosta made the waybill and refused the courier, «You can schedule only one
// pickup per district per day»): the row whose waybills stand without a courier, another day and slot, Bosta's pickup flags
// → { ok: { id, date, slot, fragile, bulky, big } } or { error: field }
export function pickupAgainOf(a, today) {
  if (!isObj(a)) return { error: 'input' };
  const id = Number(a.id);
  if (!Number.isInteger(id) || id <= 0) return { error: 'id' };
  const date = pickupDayOf(a.date, today);
  if (!date) return { error: 'date' };
  if (!SLOTS.includes(a.slot)) return { error: 'slot' };
  const fragile = a.fragile === true; const bulky = a.bulky === true; const big = bulky || a.big === true;
  return { ok: { id, date, slot: a.slot, fragile, bulky, big } };
}
// the waybills a pickup row made (deliveries with a Bosta delivery id), the old one-waybill row by its delivery_id
export function pickupMadeWaybills(row) {
  if (!isObj(row)) return [];
  const list = (Array.isArray(row.deliveries) ? row.deliveries : []).filter((d) => isObj(d) && typeof d.delivery === 'string' && d.delivery);
  return list.length ? list : typeof row.delivery_id === 'string' && row.delivery_id ? [{ delivery: row.delivery_id, tracking: row.tracking ?? null }] : [];
}

// one warehouse waybill of a maker pickup: from the maker's location (businessLocationId) to the warehouse, to the receiver, the
// row's note and cartons, cash 0; ref = «<pickup>-<row>» (Bosta's unique reference IBP_<pickup>_<row>)
export function pickupDeliveryOf(row, input, warehouse, ref, makerName) {
  const to = addressOf(warehouse);
  if (!to) return { error: 'no_warehouse' };
  const [first, ...rest] = String(input.receiver).split(' ');
  const r = String(ref).replace(/[^\d-]/g, '');
  return { body: {
    type: 10,
    businessLocationId: input.location,
    notes: row.note,
    uniqueBusinessReference: 'IBP_' + r.replace('-', '_'),
    businessReference: 'Ibtekr_pickup_' + r,
    specs: { packageDetails: { itemsCount: row.parcels, description: ('استلام من ' + str(makerName, 80) + (row.note ? ' — ' + row.note : '')).trim().slice(0, 500) } },
    receiver: { firstName: first.slice(0, 50), lastName: rest.join(' ').slice(0, 50), phone: input.phone },
    dropOffAddress: to,
    cod: 0,
  } };
}

// the courier's visit (POST {BOSTA_V0}/pickups — the plugin's own call) and the id of what was made
export const BOSTA_V0 = 'https://app.bosta.co/api/v0';
export function pickupBodyOf(input) {
  return { scheduledDate: input.date, scheduledTimeSlot: input.slot, businessLocationId: input.location,
    packageType: input.bulky ? 'Light Bulky' : 'Normal', hasBigItems: !!(input.bulky || input.big), hasFragileItems: !!input.fragile }; // the names Bosta's own pickups carry (read 19 Nov)
}
export function pickupMadeOf(status, data) {
  const msg = isObj(data) && typeof data.message === 'string' ? data.message.slice(0, 160) : null;
  if (status === 401 || status === 403) return { error: 'bad_key', message: msg };
  if (status < 200 || status >= 300 || (isObj(data) && data.success === false)) return { error: 'refused', message: msg };
  const id = isObj(data) && isObj(data.message) ? data.message._id : isObj(data) && isObj(data.data) ? data.data._id : isObj(data) ? data._id : null;
  return typeof id === 'string' && id ? { id: id.slice(0, 40) } : { error: 'bad_answer' };
}

// ---- the tracking (Safwat 7 Dec — docs/superpowers/plans/2026-12-07-shipping-tracking.md, task 1) ----

// bosta_probe: the shape of an answer of Bosta's — the keys and their kinds, never a value, so the fields the tracking reads (the state,
// the fees) are known from Bosta itself and not guessed. Kept as values: the state / type codes and words (Bosta's own vocabulary) and
// the numbers under a money-sounding key (an amount is no one's data). Depth 6, the first item of a list, 60 keys an object.
const ECHO_WORD = /^(code|value|name)$/;
const ECHO_IN = /^(state|type|status|masterState)$/i;
const MONEY = /(fee|fees|price|pricing|cod|amount|vat|cost|total|charge|collect)/i;
export function shapeOf(v, depth = 0, key = '', parent = '') {
  if (depth > 6) return '…';
  if (Array.isArray(v)) return v.length ? [shapeOf(v[0], depth + 1, key, parent), v.length] : [];
  if (isObj(v)) {
    const out = {};
    for (const k of Object.keys(v).slice(0, 60)) out[k] = shapeOf(v[k], depth + 1, k, key);
    return out;
  }
  if (v === null) return null;
  if (ECHO_IN.test(parent) && ECHO_WORD.test(key) && (typeof v === 'number' || (typeof v === 'string' && v.length <= 60))) return v;
  if (typeof v === 'number' && MONEY.test(key)) return v;
  return typeof v;
}

// the tracking table like Bosta's (decision 40 — Safwat 22 Dec): one delivery's GET (deliveries/business/{id}) → the values the table
// reads, none of them about a person — the type, the size, the attempts, the promised dates, the times, the cash, the state words and the
// drop-off's area by Bosta's own names (its city — the governorate —, zone and district). Never the receiver, the street, building,
// floor, apartment or landmark, the courier («star» — his name and phone), a note or an attempt's free reason text. bosta_probe shows
// it so every value is read from Bosta before the table shows it (the plan's fixed rule); null = Bosta did not answer a delivery.
export function isoOf(v) {
  if (typeof v === 'number' && Number.isFinite(v) && v > 0) { const t = new Date(v); return Number.isNaN(t.getTime()) ? null : t.toISOString(); }
  if (typeof v !== 'string' || !v.trim() || v.length > 80) return null;
  const t = Date.parse(v);
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
}
export function factsOf(body) {
  const d = isObj(body) && isObj(body.data) ? body.data : null;
  if (!d) return null;
  const n = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const w = (v) => (typeof v === 'string' && v.trim() ? v.replace(/\s+/g, ' ').trim().slice(0, 60) : null);
  const b = (v) => (typeof v === 'boolean' ? v : null);
  const sla = isObj(d.sla) ? d.sla : {}; const os = isObj(sla.orderSla) ? sla.orderSla : {}; const es = isObj(sla.e2eSla) ? sla.e2eSla : {};
  const specs = isObj(d.specs) ? d.specs : {}; const flex = isObj(d.flexShippingInfo) ? d.flexShippingInfo : null;
  // the drop-off's area: a place's Arabic name, else its own (an object { name, nameAr } or a plain word); the address lines never
  const drop = isObj(d.dropOffAddress) ? d.dropOffAddress : {};
  const place = (v) => (isObj(v) ? w(v.nameAr) || w(v.name) : w(v));
  const zone = [...new Set([place(drop.zone), place(drop.district)].filter(Boolean))];
  return {
    type: isObj(d.type) ? { code: n(d.type.code), value: w(d.type.value) } : null,
    size: w(specs.size), package: w(specs.packageType), weight: n(specs.weight), items: isObj(specs.packageDetails) ? n(specs.packageDetails.itemsCount) : null,
    handling: w(d.packageHandlingOption),
    attempts: n(d.attemptsCount), delivery_attempts: n(d.deliveryAttemptsLength), return_attempts: n(d.returnAttemptsLength), allowed: n(d.numberOfAttempts),
    tries: Array.isArray(d.attempts) ? d.attempts.slice(0, 6).map((a) => (isObj(a) ? { type: w(a.type), state: n(a.state), at: isoOf(a.attemptDate), done: isoOf(a.succeededAt),
      code: isObj(a.exception) ? n(a.exception.code) : null } : null)) : null,
    order_sla: isoOf(os.orderSlaTimestamp), order_late: b(os.isExceededOrderSla), e2e_sla: isoOf(es.e2eSlaTimestamp), e2e_late: b(es.isExceededE2ESla),
    scheduled: isoOf(d.scheduledAt), after_scheduled: isoOf(d.nextWorkingDayAfterScheduledAt), after_rescheduled: isoOf(d.nextWorkingDayAfterRescheduledAt),
    last_chance: isoOf(d.lastChanceToDeliverDate), delayed: b(d.isDelayed),
    created: isoOf(d.createdAt), updated: isoOf(d.updatedAt), cod: n(d.cod), fees: n(d.shipmentFees),
    state: isObj(d.state) ? { code: n(d.state.code), value: w(d.state.value), exception: n(d.state.lastExceptionCode) } : null, masked: w(d.maskedState),
    flex: flex ? { amount: n(flex.amountToBeCollected), collected: b(flex.isAmountCollected), status: w(flex.status), eligible: b(flex.isOrderEligible) } : null,
    area: { city: place(drop.city), zone: zone.length ? zone.join(' - ').slice(0, 120) : null },
  };
}

// decision 40: the carrier's info on our shipment — 0286's columns — from one delivery's GET (factsOf's values in our names); null when
// Bosta said nothing usable. Read against Bosta's own table on live (the plan's decision 40, 22 Dec — three deliveries Safwat's
// screenshot shows): the day it promised = the order SLA, its latest («بحد أقصى») = the next working day after the scheduled one (the
// end-to-end SLA is a later day Bosta's table does not show); the attempts = attemptsCount (else deliveryAttemptsLength) — of 3, always:
// numberOfAttempts is the count again, not the most; the cash = cod as Bosta has it now (none = nothing to collect: a return to origin
// says «بدون تحصيل» there); the package words as Bosta keeps them (its type «Small», its handling option, the weight) — the page names
// them. The area by Bosta's own Arabic names (city · zone - district); nothing about a person.
export function infoOf(body) {
  const f = factsOf(body);
  if (!f) return null;
  const int = (v, lo) => (Number.isInteger(v) && v >= lo && v <= 99 ? v : null);
  const word = (v) => (typeof v === 'string' && v ? v.slice(0, 40) : null);
  const money = (v) => (typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 1e9 ? Math.round(v * 100) / 100 : null);
  const kg = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1000 ? Math.round(v * 100) / 100 : null);
  return {
    pkg_size: word(f.size), pkg_type: word(f.package), pkg_handling: word(f.handling), pkg_weight: kg(f.weight),
    carrier_type: word(f.type && f.type.value), // decision 42: Bosta's delivery type — «Return to Origin» walks its words back (stageOf)
    attempts: int(f.attempts ?? f.delivery_attempts, 0),
    promise_at: f.order_sla, promise_max_at: f.after_scheduled, promise_late: f.order_late,
    carrier_cod: money(f.cod), carrier_created_at: f.created, carrier_updated_at: f.updated,
    area_city: f.area.city, area_zone: f.area.zone,
  };
}

// Bosta's own word → our stage (decision 6) — the same table as bosta_stage_of() (0236, 0259, 0293 — a test compares them); a word not
// here → null (the page shows the word itself). The stages: label · waiting · picked · transit · out · delivered · failed · returning ·
// returned · lost · damaged · cancelled; delivered and the last four end the shipment (STAGE_DONE).
// Decision 42 (23 Dec — Bosta's own answer on live): «Picked up from business» (Bosta's state 21) is the courier taking it from us;
// «Picked up» alone (state 41) is the courier carrying it to the customer — Bosta's own maskedState for it says «Out for delivery», and its
// word «Out for delivery» never came on our shipments (30 days of the pull: 52 «Picked up», 0 «Out for delivery», 32 delivered).
export const STAGE_OF = Object.freeze({
  'created': 'label', 'pending': 'label', 'new': 'label',
  'pickup requested': 'waiting', 'route assigned': 'waiting', 'pickup in progress': 'waiting',
  'picked up from business': 'picked', 'picked up': 'out',
  'received at warehouse': 'transit', 'in transit': 'transit', 'in transit between hubs': 'transit', 'at hub': 'transit',
  'out for delivery': 'out',
  'delivered': 'delivered',
  'exception': 'failed', 'delivery failed': 'failed', 'on hold': 'failed', 'rescheduled': 'failed', 'awaiting your action': 'failed',
  'returning to business': 'returning', 'out for return': 'returning', 'return in progress': 'returning',
  'returned to business': 'returned', 'returned': 'returned',
  'lost': 'lost', 'damaged': 'damaged', // decision 27: «تالفة» a stage of its own (it was «lost»)
  'canceled': 'cancelled', 'cancelled': 'cancelled', 'terminated': 'cancelled',
});
export const STAGES = Object.freeze(['label', 'waiting', 'picked', 'transit', 'out', 'delivered', 'failed', 'returning', 'returned', 'lost', 'damaged', 'cancelled']);
export const STAGE_DONE = Object.freeze(['delivered', 'returned', 'lost', 'damaged', 'cancelled']);
// decision 42: a delivery Bosta turned into a return to us («Return to Origin» — its type, read by the 30-minute GET into
// order_tracking.carrier_type) walks the same words back: every leg before it reaches us — with the courier, at a hub, a failed try — is
// «returning» («راجعة لينا»), and «Returned to business» ends it. A delivery of any other type (or not read yet) reads the table as it is.
export const RETURN_TYPES = Object.freeze(['return to origin']);
const BACK_LEGS = Object.freeze(['waiting', 'picked', 'transit', 'out', 'failed']);
export const isReturnType = (type) => RETURN_TYPES.includes(String(type ?? '').replace(/\s+/g, ' ').trim().toLowerCase());
export function stageOf(word, type) {
  const s = STAGE_OF[String(word ?? '').replace(/\s+/g, ' ').trim().toLowerCase()] ?? null;
  return s && isReturnType(type) && BACK_LEGS.includes(s) ? 'returning' : s;
}

// the shipping plan's decisions 29, 30 and 33 (Safwat 15 Dec):
// · TERMINABLE — a Bosta shipment the courier has not taken yet («Created» / «Pickup requested»), the only ones Bosta's own terminate
//   (DELETE deliveries/business/{trackingNumber}/terminate — docs.bosta.co/api/api.yaml) is asked for; a cancelled order's shipment there
//   is terminated by the 30-minute pull after CANCEL_GRACE_MS (a cancel undone in a few minutes never reaches Bosta)
// · SHIP_ON / SHIP_FROM — an order still «جاري التنفيذ» / «جاهز للشحن» whose shipment the courier has picked up («مع المندوب») or any
//   stage after it (not delivered or back yet) becomes «قيد الشحن» by the same pull (shipPlan); «مستني المندوب» is not enough (decision
//   33, Safwat 15 Dec: a shipment just sent to Bosta is «Pickup requested» at once, and the order is not shipping yet); an order with
//   pieces gathered in the hub never does — its pieces leave the stock only from the orders page (block 16 shipOut), so the tab offers
//   it there instead
export const TERMINABLE = Object.freeze(['label', 'waiting']);
export const terminable = (stage) => TERMINABLE.includes(stage);
export const CANCEL_GRACE_MS = 15 * 60000;
export const SHIP_ON = Object.freeze(['picked', 'transit', 'out', 'failed']);
export const SHIP_FROM = Object.freeze(['جاري التنفيذ', 'جاهز للشحن']);
// rows: the open tracking rows; orders: { id, status, archived_at, deleted_at }; hub: the order ids with pieces in the hub → the ids to move
export function shipPlan(rows, orders, hub) {
  const held = new Set((hub || []).map(String));
  const by = new Map((orders || []).map((o) => [String(o.id), o]));
  const out = [];
  for (const r of rows || []) {
    if (!r || r.finished_at || !SHIP_ON.includes(r.stage)) continue;
    const o = by.get(String(r.order_id));
    if (!o || o.deleted_at || o.archived_at || !SHIP_FROM.includes(o.status) || held.has(String(o.id))) continue;
    if (!out.includes(Number(o.id))) out.push(Number(o.id));
  }
  return out;
}
// rows: open Bosta rows; orders: { id, status }; cancelledAt: { [order id]: the last «ملغي» ISO time }; past: the order ids whose
// shipment went past «مستني المندوب» (wentOut — never stopped) → the rows whose shipment to stop
export function terminatePlan(rows, orders, cancelledAt, now, past) {
  const by = new Map((orders || []).map((o) => [String(o.id), o]));
  const out = new Set((past || []).map(String));
  const t = Date.parse(now);
  return (rows || []).filter((r) => {
    if (!r || r.finished_at || r.company !== 'bosta' || !terminable(r.stage) || !r.tracking || out.has(String(r.order_id))) return false;
    const o = by.get(String(r.order_id));
    if (!o || o.status !== 'ملغي') return false;
    const at = cancelledAt && cancelledAt[String(r.order_id)];
    return !at || t - Date.parse(at) >= CANCEL_GRACE_MS;
  });
}

// ---- decision 35 (19 Dec — the stops of decision 29 on live, 15–19 Dec): what Bosta does with a terminated shipment and a refused stop ----
// · A terminated delivery leaves Bosta's business API: the plugin's read (woocommerce-data) drops it and its own GET answers «Delivery not
//   found» (400, errorCode 1066 — the spec says 404). So a delivery missing from the read whose GET says that is gone at Bosta: its row
//   takes Bosta's word for it, Terminated → «اتلغت», finished (trackRun) — never left «مستني المندوب» with the pull stopping it again.
// · Bosta's answer to a stop (stopWordOf): stopped · refused (its own «no», a 4xx — the same next time) · forbidden (401 / 403 — the key, or
//   this one shipment: the caller reads the key once before it says «bad key») · unreachable (no answer, 408 / 429 / 5xx — asked again).
// · The pull asks a refused shipment once and an unreachable one up to STOP_TRIES runs, then leaves it to a person — one fault
//   (woo_sync_log error stop_refused) — and never asks it again unless the order is cancelled again or has another shipment; the memory is
//   sync_state «bosta_stop» { [order id]: { n, at, last, code?, s (the shipment's started_at), done } } — no tracking number, counts and
//   Bosta's numeric codes only (sync_state is read by whoever sees the settings).
// · A shipment that went past «مستني المندوب» is never stopped (wentOut): Bosta's «Route Assigned» after the hub is its delivery route or its
//   trip back (183872 — refused with a 403 that read as a bad key), and its row's stage never goes back to «مستني المندوب» (trackStep).
export const GONE_CODE = '1066';
export const GONE_WORD = 'Terminated';
export const STOP_TRIES = 3;
export const STOP_KEEP_MS = 30 * 86400000;
// Bosta's own error code of an answer (digits only), or null
export function bostaCodeOf(body) {
  const c = isObj(body) && body.errorCode != null ? String(body.errorCode).trim() : '';
  return /^\d{1,6}$/.test(c) ? c : null;
}
// GET deliveries/business/{trackingNumber} answered «Delivery not found»
export function goneOf(status, body) {
  return (status === 400 || status === 404) && bostaCodeOf(body) === GONE_CODE;
}
// the state word of one delivery's own GET — null when the answer has none
export function oneStateOf(body) {
  const d = isObj(body) && isObj(body.data) ? body.data : null;
  const v = d && isObj(d.state) && typeof d.state.value === 'string' ? d.state.value.replace(/\s+/g, ' ').trim().slice(0, 60) : '';
  return v || null;
}
// Bosta's answer to DELETE deliveries/business/{trackingNumber}/terminate
export function stopWordOf(status, body) {
  if (status >= 200 && status < 300) return isObj(body) && body.success === false ? 'refused' : 'stopped';
  if (status === 401 || status === 403) return 'forbidden';
  if (!status || status === 408 || status === 429 || status >= 500) return 'unreachable';
  return 'refused';
}
// rows: { order_id, started_at }; events: order_tracking_events { order_id, stage, at } → the order ids whose current shipment (its events
// since started_at) reached a stage past «مستني المندوب»
export function wentOut(rows, events) {
  const start = new Map((rows || []).filter((r) => r && r.order_id != null).map((r) => [String(r.order_id), Date.parse(r.started_at || '') || 0]));
  const out = new Set();
  for (const e of events || []) {
    if (!e || !e.stage || terminable(e.stage)) continue;
    const k = String(e.order_id); const at = Date.parse(e.at || '');
    if (start.has(k) && Number.isFinite(at) && at >= start.get(k)) out.add(Number(e.order_id));
  }
  return [...out];
}
// the pull asks a shipment again only while its memory allows: none yet, not given up, another shipment of the order (started), or the
// order cancelled again since the last ask
export function stopDue(mem, id, cancelledAt, started) {
  const m = isObj(mem) ? mem[String(id)] : null;
  if (!isObj(m)) return true;
  if (started && m.s && m.s !== started) return true;
  if (cancelledAt && Date.parse(cancelledAt) > Date.parse(m.at || '')) return true;
  return !m.done;
}
// the memory after one ask (decisions 34 / 35): stopped or refused → never asked again (Bosta may still read «Pickup requested» after
// its own stop); unreachable → given up on its STOP_TRIES-th ask. A new shipment of the order, or a new cancel, starts again from one
export function stopRemember(mem, id, word, code, now, started) {
  const next = { ...(isObj(mem) ? mem : {}) }; const k = String(id);
  const was = isObj(next[k]) && (!started || !next[k].s || next[k].s === started) ? next[k] : {};
  const n = (Number(was.n) || 0) + 1; const unsure = word === 'unreachable';
  const last = word === 'stopped' ? 'stopped' : unsure ? 'unreachable' : 'refused';
  next[k] = { n, at: now, last, ...(code ? { code } : {}), ...(started ? { s: started } : {}), done: !unsure || n >= STOP_TRIES };
  return next;
}
// the memory of the orders whose shipment is still open at a stage the pull may stop, none older than STOP_KEEP_MS
export function stopPrune(mem, open, now) {
  const keep = new Set((open || []).map(String)); const t = Date.parse(now); const out = {};
  for (const [k, v] of Object.entries(isObj(mem) ? mem : {})) if (keep.has(k) && isObj(v) && t - Date.parse(v.at || '') < STOP_KEEP_MS) out[k] = v;
  return out;
}

// the woocommerce-data answer for many deliveries (the plugin's read): { <delivery id>: { tracking, state } }
export function statesOf(data) {
  const list = isObj(data) && Array.isArray(data.data) ? data.data : [];
  const out = {};
  for (const d of list) {
    if (!isObj(d) || typeof d._id !== 'string' || !/^[A-Za-z0-9_-]{1,40}$/.test(d._id)) continue;
    const state = isObj(d.state) && typeof d.state.value === 'string' ? d.state.value.replace(/\s+/g, ' ').trim().slice(0, 60) : null;
    out[d._id] = { tracking: d.trackingNumber == null ? null : String(d.trackingNumber).slice(0, 40), state };
  }
  return out;
}

// what changes on a tracking row from Bosta's word: null = nothing; else { stage, carrier_state, finished } — a finished row stays
// finished (Bosta archiving a delivered shipment never re-opens it), and an unknown word keeps the last stage we knew. Decision 34: a
// shipment past «مستني المندوب» never goes back to it — Bosta's «Route Assigned» / «Pickup requested» then is its next leg (the delivery
// route from the hub, or its trip back), so the stage stays and the word is kept.
export function trackStep(row, word) {
  if (!isObj(row) || typeof word !== 'string' || !word.trim()) return null;
  const w = word.replace(/\s+/g, ' ').trim().slice(0, 60);
  if (row.carrier_state === w) return null;
  const known = stageOf(w, row.carrier_type);
  if (w.toLowerCase() === 'archived') return { stage: row.stage ?? null, carrier_state: w, finished: !!row.finished_at };
  let stage = known ?? row.stage ?? null;
  if (terminable(stage) && row.stage && !terminable(row.stage)) stage = row.stage;
  return { stage, carrier_state: w, finished: !!row.finished_at || STAGE_DONE.includes(stage) };
}

// decision 42: the stage the row's own word gives now — its type just learned (a delivery Bosta turned into a return), or the table
// fixed (Bosta's «Picked up» was «picked» before 0293) — null = nothing moves: a finished row, an unknown word, the same stage, or a move
// into «label» / «waiting»: back to before the courier took it is never (decision 34), and between the two the pickup run decides by
// Bosta's open pickups (decision 36 — the word stays «Pickup requested» on both). The 30-minute GET (infoRun) asks it for every open
// shipment it reads.
export function restage(row) {
  if (!isObj(row) || row.finished_at || typeof row.carrier_state !== 'string') return null;
  const want = stageOf(row.carrier_state, row.carrier_type);
  if (!want || want === row.stage) return null;
  if (terminable(want) && row.stage) return null;
  return { stage: want, finished: STAGE_DONE.includes(want) };
}

// the URL Bosta calls for a delivery the system creates (decision 5): our function + the token (bosta_hook_token — never the secret)
export function hookUrlOf(base, token) {
  const b = typeof base === 'string' ? base.trim().replace(/\/+$/, '') : '';
  return /^https:\/\//.test(b) && typeof token === 'string' && /^[0-9a-f]{64}$/.test(token) ? b + '/functions/v1/bosta-hook?t=' + token : null;
}

// Bosta's call: the delivery ids / tracking numbers it names — any of the usual keys, nothing else read
export function hookIdsOf(body) {
  const out = { ids: [], tracking: [] };
  const take = (o) => {
    if (!isObj(o)) return;
    for (const k of ['_id', 'deliveryId', 'delivery_id', 'id']) if (typeof o[k] === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(o[k])) out.ids.push(o[k]);
    for (const k of ['trackingNumber', 'tracking_number']) if (o[k] != null && /^[0-9A-Za-z-]{1,40}$/.test(String(o[k]))) out.tracking.push(String(o[k]));
  };
  take(body); if (isObj(body)) { take(body.data); take(body.delivery); }
  return { ids: [...new Set(out.ids)].slice(0, 20), tracking: [...new Set(out.tracking)].slice(0, 20) };
}

// task 5 (decision 12): a delivered shipment's money from Bosta itself — GET deliveries/business/{id} → { data: { cod, shipmentFees } }
// (the names read with bosta_probe, 12 Dec). null = Bosta did not say (the shipment waits for the next pull); never a guess.
// 0279 (decision 13 — Safwat 21 Dec): a returned shipment = Bosta's fees only (cod 0 — nothing was collected; Bosta charges a return).
export function moneyOf(body) {
  const d = isObj(body) && isObj(body.data) ? body.data : null;
  if (!d) return null;
  const cod = typeof d.cod === 'number' && Number.isFinite(d.cod) ? d.cod : d.cod == null ? 0 : NaN;
  const fees = typeof d.shipmentFees === 'number' && Number.isFinite(d.shipmentFees) ? d.shipmentFees : NaN;
  if (!Number.isFinite(cod) || !Number.isFinite(fees) || cod < 0 || fees < 0 || cod > 1e9 || fees > 1e6) return null;
  const state = isObj(d.state) && typeof d.state.value === 'string' ? d.state.value.trim().toLowerCase() : '';
  const stage = stageOf(state);
  if (stage === 'returned') return { cod: 0, fees: Math.round(fees * 100) / 100, returned: true };
  if (stage !== 'delivered') return null;
  return { cod: Math.round(cod * 100) / 100, fees: Math.round(fees * 100) / 100 };
}

// ship-money-pickup ج3 (Safwat 15 / 19 Dec, decision 23): a maker with no pickup location on Bosta → POST /pickup-locations in the
// shape of Bosta's own spec (docs.bosta.co/api/api.yaml «Add business pickup location»: locationName, contacts [{ firstName, lastName,
// phone, isDefault }], address { city, districtId, firstLine, buildingNumber?, floor?, apartment? } — locationName / contacts / address
// and the address's city / districtId / firstLine are required). The input: { name, first, last, phone, address, state, district,
// building?, floor?, apartment? } with the city's name and the district checked against Bosta's own list by the caller.
// → { ok: input } or { missing: field } (a field missing or not right — nothing is sent)
const PHONE_EG = /^01[0125][0-9]{8}$/;
const plain = (v, n) => { const s = str(v, n + 1); return s.length <= n && !/[<>]/.test(s) ? s : null; };
export function locationInputOf(a) {
  if (!isObj(a)) return { missing: 'input' };
  const name = plain(a.name, 60); if (!name || name.length < 2) return { missing: 'name' };
  const first = plain(a.first, 40); if (!first) return { missing: 'first' };
  const last = plain(a.last, 40); if (!last) return { missing: 'last' };
  const phone = String(a.phone ?? '').replace(/[\s-]/g, '').replace(/^\+?20/, '0'); if (!PHONE_EG.test(phone)) return { missing: 'phone' };
  const address = plain(a.address, 200); if (!address || address.length <= 5) return { missing: 'address' }; // Bosta's own floor: firstLine > 5
  const state = typeof a.state === 'string' && /^[A-Za-z0-9_-]{1,20}$/.test(a.state) ? a.state : null; if (!state) return { missing: 'state' };
  const district = typeof a.district === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(a.district) ? a.district : null; if (!district) return { missing: 'district' };
  const opt = (k) => { const v = plain(a[k], 20); return v === null ? undefined : v || undefined; };
  for (const k of ['building', 'floor', 'apartment']) if (a[k] != null && a[k] !== '' && plain(a[k], 20) === null) return { missing: k };
  return { ok: { name, first, last, phone, address, state, district, building: opt('building'), floor: opt('floor'), apartment: opt('apartment') } };
}
// the input + the city's name on Bosta (zonesOf → en) → the request's body
export function locationBodyOf(i, city) {
  const address = { city, districtId: i.district, firstLine: i.address };
  if (i.building) address.buildingNumber = i.building;
  if (i.floor) address.floor = i.floor;
  if (i.apartment) address.apartment = i.apartment;
  return { locationName: i.name, contacts: [{ firstName: i.first, lastName: i.last, phone: i.phone, isDefault: true }], address };
}

// ---- «عناوين المبتكر» (Safwat 21 Dec — docs/superpowers/plans/2026-12-21-maker-addresses.md; 0281 vendor_addresses) ----
// A maker's pickup address as the page types it → the row's columns, or { missing: field }. The same floor as Bosta's own form
// (locationInputOf) plus the landmark («علامة مميزة» = the address's secondLine). The governorate and area are Bosta's own list's
// (state = the city code, district = the area id) — checked against zonesOf by the server before anything is written.
export function makerAddressOf(a) {
  if (!isObj(a)) return { missing: 'input' };
  const b = locationInputOf({ name: a.name, first: a.first, last: a.last, phone: a.phone, address: a.address, state: a.state, district: a.district, building: a.building, floor: a.floor, apartment: a.apartment });
  if (b.missing) return b;
  const land = a.landmark == null || a.landmark === '' ? '' : plain(a.landmark, 200);
  if (land === null) return { missing: 'landmark' };
  const i = b.ok;
  return { ok: { name: i.name, first_name: i.first, last_name: i.last, phone: i.phone, state: i.state, district: i.district, first_line: i.address,
    second_line: land || null, building: i.building || null, floor: i.floor || null, apartment: i.apartment || null } };
}
// the address's names from Bosta's list (zonesOf): { state_name, district_name, city (English — the create's city) } or null when the
// governorate / area is not Bosta's
export function zoneNamesOf(zones, state, district) {
  const c = (Array.isArray(zones) ? zones : []).find((z) => z && z.code === state);
  const d = c && Array.isArray(c.areas) ? c.areas.find((x) => x && x.id === district) : null;
  return c && d ? { state_name: c.name || null, district_name: d.name || null, city: c.en || c.name } : null;
}
// a vendor_addresses row → Bosta's pickup-location body (the spec's POST /pickup-locations; the PUT takes the same minus the city)
export function makerLocationBodyOf(row, city) {
  const address = { districtId: row.district, firstLine: row.first_line };
  if (city) address.city = city;
  if (row.second_line) address.secondLine = row.second_line;
  if (row.building) address.buildingNumber = row.building;
  if (row.floor) address.floor = row.floor;
  if (row.apartment) address.apartment = row.apartment;
  return { locationName: row.name, contacts: [{ firstName: row.first_name, lastName: row.last_name, phone: row.phone, isDefault: true }], address };
}
// the id Bosta gave a new pickup location (the spec answers data.pickupId; older answers _id / id / locationId)
export function madeLocationIdOf(body) {
  const d = isObj(body) && isObj(body.data) ? body.data : {};
  return ['pickupId', '_id', 'id', 'locationId'].map((k) => d[k]).find((v) => typeof v === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(v)) ?? null;
}
// a Bosta location (locationsOf) linked to a maker → a row, the governorate from the zones by its English name (Bosta's city name);
// { missing: field } when Bosta's location lacks what the row needs (it stays unlinked — the page says which)
export function rowFromLocation(loc, zones) {
  if (!isObj(loc)) return { missing: 'input' };
  const c = (Array.isArray(zones) ? zones : []).find((z) => z && (z.en === loc.cityEn || z.name === loc.city));
  if (!c) return { missing: 'state' };
  const d = (c.areas || []).find((x) => x && x.id === loc.districtId);
  if (!d) return { missing: 'district' };
  const who = String(loc.contact || '').trim().split(/\s+/).filter(Boolean);
  const phone = String(loc.phone || '').replace(/[\s-]/g, '').replace(/^\+?20/, '0');
  const r = makerAddressOf({ name: String(loc.name || '').slice(0, 60), first: who[0] || loc.name, last: who.slice(1).join(' ') || who[0] || loc.name, phone,
    address: loc.firstLine, state: c.code, district: d.id, building: loc.building, floor: loc.floor, apartment: loc.apartment, landmark: loc.secondLine });
  if (r.missing) return r;
  return { ok: Object.assign(r.ok, { state_name: c.name || null, district_name: d.name || null }) };
}
