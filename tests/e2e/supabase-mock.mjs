// Test-only stand-in for the Supabase project: answers exactly the auth / PostgREST / Storage / Edge Function calls supabase-js
// 2.118 makes for the login flow, the dashboard, the orders page and the vendors page, with the three dev users of
// tools/seed-dev-users.sql (+ M03, a mock-only 2FA user, M04, a mock-only accounts user: orders.status N,
// sensitive.customer_phone N, sensitive.vendor_bank F, and M05, a mock-only «متابعة الموردين» user: vendors.edit F,
// vendors.toggle N, no sensitive key).
// Strict like the real thing: apikey required, PostgREST bearer must be the anon key or a token issued here,
// `select` columns checked against supabase/migrations (0001, 0002, 0006, 0007, 0009, 0010, 0011), RLS of each emulated table, the column-level
// grants and guard triggers of the orders tables (0007) and of the vendors tables (0011: the per-column guard of phase 3's
// decision 8, vendor_rates / vendor_bank behind their sensitive keys, the private bucket vendor-contracts with its size / mime /
// layout rules and signed URLs), the maker logins of phase 3.1 as the plan's contract for 0012 (vendor_logins: column-list
// select without secret_id, insert / update for the admin or vendors.edit = F, the guard refusing status = active and the
// server columns, 23505 on a duplicate username, the two Vault RPCs vendor_login_set_password / vendor_login_reveal with
// 42501 / 22023 / 0A000, every reveal and every password set logged by the server; vendors.status taking leave), woo-sync's
// push_status contract, the aal2 rule of has_perm and the 2FA RPCs (0008) with GoTrue's MFA endpoints (enroll / challenge /
// verify / unenroll), and the brands of phase 3.2 as the plan's contract for 0013 (brands / brand_owners / brand_rates: column-list
// insert grants, update of name / code / aliases on brands only, no upsert and no delete, RLS by vendors.view / vendors.edit = F /
// sensitive.commission, the guards brand_owners_guard (22023 'since before the last transfer' / 'same vendor') and the name index
// (23505 brands_name_key), the vendors insert trigger making the automatic brand + owner row, the delete guard
// vendors_brands_guard_delete (23503 naming brand_owners_vendor_id_fkey) and the cascade of the origin's brands). Not a product feature.
// Spec files call installSupabaseMock(page) unless E2E_SUPABASE_LIVE=1: then installLiveConfig(page) points the app at the
// staging project in E2E_SUPABASE_URL / E2E_SUPABASE_ANON_KEY (never at whatever app/config.js holds), or skips without them.
import { DESIGN_FIELDS, cleanDesignWords, parseDesignWords } from '../../supabase/functions/_shared/design-words.js';
import { browserShift } from './clock.mjs'; // the e2e clock moved off a month's first and last days (1 Dec) — first, before the other mocks
import { cairoDay, cairoDayOf, cairoMonth, cairoStamp, isDay } from './cairo.mjs'; // the days are Cairo's, as the app's and the server's — never the UTC day of an instant
import { buildStudio, matchWooBrand, sheetCsvUrl, wooBrandIds } from '../../supabase/functions/_shared/woo-studio.js';
import { parseWrite, parseStudio, parsePrompts, parseExtract, parseCategoryName, cleanWrite, cleanStudio, cleanPrompts, cleanExtract, cleanCategoryName, shotPromptRows, aiSettings } from '../../supabase/functions/_shared/ai-content.js';
import { parseBundle, cleanBundle } from '../../supabase/functions/_shared/ai-content.js'; // B2: «الطقم»'s copy — the pieces go by their ids, the server reads them
import { parseAlertWrite, cleanAlertWrite } from '../../supabase/functions/_shared/alert-write.js';
import { parseSellerWords, cleanSellerWords } from '../../supabase/functions/_shared/ai-content.js'; // 0326: the seller's words translated at save time
import { parseGenerate, parseEdit, parseCreate, imageSettings, creditsFor, usdOf, studioPathOk, studioGenPath, studioEditPath, toolPath, renameInState, flowShotPrompt, MODEL_IDS } from '../../supabase/functions/_shared/ai-images.js';
import { hrState, hrRoute } from './hr-mock.mjs'; // phase 10 (0046): the HR tables, RPCs, team-admin and the bucket hr-docs
import { mktState, mktRoute } from './mkt-mock.mjs'; // phase 9.5.1 (0049): the marketing tables, RPCs, the bucket marketing and its AI actions
import { settingsState, settingsRoute } from './settings-mock.mjs';
import { shippingState, shippingRoute } from './shipping-mock.mjs'; // 0237 — the shipping companies
import { photoState, photoRoute } from './photo-mock.mjs';
import { sellerState, sellerRoute } from './seller-mock.mjs'; // 0310 — «البائع الذكي»: the seller's line on each product // 0290 — the products' photos as prints (opts.photos; without it the database answers as before 0290)
import { notifState, notifRoute } from './notif-mock.mjs'; // the notifications' new structure (0157): the tree and the alerts' rule / sub-section / hide_at (opts.notifTree)
// phase 11 (0056): the team RPCs, settings-admin / notify, company_docs, the buckets company-docs / settings, activity_log filters
import { designState, designRoute } from './design-mock.mjs'; // 0344–0348: «اعمل تصميمك» for the team
import { imagineState, imagineRoute, imagineAdminRoute, imagineSigned, imagineCanEdit } from './imagine-mock.mjs'; // 0291: «تخيّل مع ابتكر» — the public page's Edge Function
import { portalState, portalRoute } from './portal-mock.mjs'; // phase 13 T4 (0065): the maker portal's Edge Function on the mock's rows
const BOSTA_LOCS = [{ id: 'WH1', name: 'مكتب فيصل', city: 'الجيزه', district: 'فيصل', districtId: 'dst1', firstLine: 'طلعت عبد الدايم - فيصل', contact: 'أحمد التشغيل', phone: '01001112223', isDefault: true }, { id: 'ZAAN', name: 'Zaan', city: 'القاهرة', district: 'النزهة', districtId: 'dZ', firstLine: 'شارع النزهة الكبير', contact: '', phone: '' }, { id: 'ARTC', name: 'Art Craft', city: 'الإسكندرية', district: '', contact: '', phone: '' }]; // the business's pickup locations on Bosta (0144; the return address — shipping decision 25: ARTC has no area → no_return_address)
import { thirdpartyState, thirdpartyRoute } from './thirdparty-mock.mjs'; // 0329 — «الطرف التالت»: tp_stores / tp_products / tp_rates / tp_orders and the eight tp_* RPCs
import { arState, arRoute } from './ar-mock.mjs'; // «الرد الآلي» on live (0222 / 0223): ar_items / ar_subs / ar_hidden, the readers, the settings row «ar»
export const SUPABASE_URL = 'https://fsynculhaupcktzkfkdd.supabase.co';
// what the developer's «تحديثات ووردبريس» check answers when a spec gives no list of its own (the demo copy shows this)
const WP_STATUS = { core: { version: '6.7.2', latest: '6.8.3', update: true, known: true }, woo: { version: '9.8.1' }, php: '8.2.20',
  theme: { name: 'Woodmart', version: '8.0.4', latest: '8.1.0', active: true, update: true },
  plugins: [{ name: 'Dokan Pro', version: '4.0.2', latest: '4.0.5', active: true, update: true }, { name: 'WPML Multilingual CMS', version: '4.7.1', latest: '4.7.3', active: true, update: true },
    { name: 'Rank Math SEO', version: '1.0.240', latest: '', active: true, update: false }, { name: 'WooCommerce', version: '9.8.1', latest: '', active: true, update: false },
    { name: 'WP All Import Pro', version: '4.9.9', latest: '', active: true, update: false }, { name: 'Hello Dolly', version: '1.7.2', latest: '', active: false, update: false }], updates: 4 };
// ش45: what the developer's «أداء الموقع» check keeps when a spec gives none (the demo copy shows this) — _shared/site-speed.js's shape
const SPEED_LAB = (lcp, tbt, cls, bytes) => ({ lcp, cls, tbt, fcp: Math.round(lcp * 0.45), si: Math.round(lcp * 0.8), bytes });
const SPEED_REPORT = { score: 41, ok: 6, pages: [
  { kind: 'home', path: '/', mobile: { score: 41, lab: SPEED_LAB(6200, 940, 0.18, 4200000), field: { lcp: 4300, inp: 290, cls: 0.12, rating: 'poor' },
    opps: [{ title: 'Eliminate render-blocking resources', ms: 1450 }, { title: 'Reduce unused JavaScript', ms: 1100 }, { title: 'Properly size images', ms: 620 }] },
    desktop: { score: 78, lab: SPEED_LAB(1900, 120, 0.05, 4100000), field: null, opps: [] } },
  { kind: 'product', path: '/product/macrame-wall/', mobile: { score: 55, lab: SPEED_LAB(4100, 520, 0.08, 2600000), field: null, opps: [{ title: 'Serve images in next-gen formats', ms: 800 }] },
    desktop: { score: 86, lab: SPEED_LAB(1400, 80, 0.02, 2500000), field: null, opps: [] } },
  { kind: 'shop', path: '/shop/', mobile: { score: 47, lab: SPEED_LAB(5300, 700, 0.1, 3500000), field: null, opps: [] }, desktop: { score: 91, lab: SPEED_LAB(1100, 40, 0.01, 3300000), field: null, opps: [] } }] };
export const LIVE = process.env.E2E_SUPABASE_LIVE === '1';
const LIVE_URL = process.env.E2E_SUPABASE_URL || ''; const LIVE_KEY = process.env.E2E_SUPABASE_ANON_KEY || '';
export const LIVE_MISSING = LIVE && !(LIVE_URL && LIVE_KEY) ? 'E2E_SUPABASE_URL/E2E_SUPABASE_ANON_KEY (staging project) not set' : '';
export async function installLiveConfig(page) {
  await page.addInitScript(([url, key]) => { window.IB_CONFIG = { supabaseUrl: url, supabaseAnonKey: key }; }, [LIVE_URL, LIVE_KEY]);
}
export const DEV_PW = 'IbtekrDev-2026'; // same as tools/seed-dev-users.sql
export const TEST_PW = 'Test1234'; // the fake temporary password of the mock's maker login (Antikiano) and of the specs
export const TOTP_CODE = '123456'; // the code every mocked authenticator accepts (M03's and any factor enrolled in a spec)
export const TOTP_SECRET = 'MOCKTOTPSECRETAAAAAAAAAA'; // the base32 key a mocked enrolment hands out (not a real secret)
// GoTrue answers the QR as raw SVG markup (supabase-js prefixes `data:image/svg+xml;utf-8,`); the '#' must survive as an <img>
export const QR_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4" viewBox="0 0 4 4"><path d="M0 0h2v2H0zM2 2h2v2H2z" fill="#000"/></svg>';
const ANON_KEY = 'mock-anon-key';
const ACC_NAMES = ['حساب البنك', 'حساب بوسطة', 'حساب باي موب', 'محفظة إلكترونية', 'أوبريشن']; // 0143 — the five real accounts

const ADMIN = '00000000-0000-4000-8000-000000000001';
const T0 = '2026-10-22T00:00:00Z';
// the days below are worked out again for every install (freshDays): a worker lives longer than a day lasts
export let CONTRACT_EXPIRES = cairoDay(20); // within 30 days of the clock: the «expiring» branch
export const USERS = [
  { id: ADMIN, member_code: 'M01', name: 'صفوت كمال', email: 'admin.dev@ibtekr.local', phone: '01000000001', role_id: 'admin', title: 'المؤسس والمدير العام', dept: 'الإدارة', manager_id: null, status: 'active', twofa: false, custom_perms: {}, created_at: T0 },
  { id: '00000000-0000-4000-8000-000000000002', member_code: 'M02', name: 'سارة أحمد', email: 'ops.dev@ibtekr.local', phone: '01000000002', role_id: 'ops', title: 'مديرة العمليات', dept: 'العمليات', manager_id: ADMIN, status: 'active', twofa: false, custom_perms: {}, created_at: T0 },
  { id: '00000000-0000-4000-8000-000000000003', member_code: 'M03', name: 'محمد علي', email: 'twofa.dev@ibtekr.local', phone: '01000000003', role_id: 'ops', title: 'العمليات', dept: 'العمليات', manager_id: ADMIN, status: 'active', twofa: true, custom_perms: {}, created_at: T0 },
  { id: '00000000-0000-4000-8000-000000000004', member_code: 'M04', name: 'منى حسن', email: 'accounts.dev@ibtekr.local', phone: '01000000004', role_id: 'accounts', title: 'الحسابات', dept: 'الحسابات', manager_id: ADMIN, status: 'active', twofa: false, custom_perms: {}, created_at: T0 },
  { id: '00000000-0000-4000-8000-000000000005', member_code: 'M05', name: 'هدى سمير', email: 'vf.dev@ibtekr.local', phone: '01000000005', role_id: 'vendors_followup', title: 'متابعة الموردين', dept: 'العمليات', manager_id: ADMIN, status: 'active', twofa: false, custom_perms: {}, created_at: T0 },
  { id: '00000000-0000-4000-8000-000000000099', member_code: 'M99', name: 'مشاهد تجريبي', email: 'viewer.dev@ibtekr.local', phone: '01000000099', role_id: 'viewer', title: 'مشاهد', dept: 'الإدارة', manager_id: ADMIN, status: 'suspended', twofa: false, custom_perms: {}, created_at: T0 },
];
// permissions: the keys the emulated tables read, as in 0003_seed_roles.sql (+ 0021: products.view / edit / trash; 0034: cs.view / reply / manage)
const ROLES = [
  { id: 'admin', name: 'أدمن', description: 'كل الصلاحيات — المالك والمديرين', is_system: true, permissions: { 'hr.view': 'F', 'hr.edit': 'F', 'hr.approve': 'F', 'sensitive.salaries': 'F', 'reports.view': 'F', 'reports.export': 'F', 'marketing.view': 'F', 'marketing.create': 'F', 'marketing.publish': 'F', 'tickets.view': 'F', 'tickets.manage': 'F', 'inventory.view': 'F', 'inventory.edit': 'F', 'inventory.approve': 'F', 'cs.view': 'F', 'cs.reply': 'F', 'cs.manage': 'F', 'settings.view': 'F', 'orders.view': 'F', 'orders.status': 'F', 'orders.edit': 'F', 'vendors.view': 'F', 'vendors.edit': 'F', 'vendors.toggle': 'F', 'sensitive.customer_phone': 'F', 'sensitive.vendor_bank': 'F', 'sensitive.commission': 'F' }, sort: 1 },
  { id: 'ops', name: 'عمليات', description: 'الأوردرات والمخزن والتجميع والشحن', is_system: true, permissions: { 'hr.view': 'P', 'hr.edit': 'N', 'hr.approve': 'N', 'sensitive.salaries': 'N', 'reports.view': 'F', 'reports.export': 'F', 'marketing.view': 'F', 'marketing.create': 'F', 'marketing.publish': 'F', 'tickets.view': 'F', 'tickets.manage': 'F', 'inventory.view': 'F', 'inventory.edit': 'F', 'inventory.approve': 'N', 'cs.view': 'F', 'cs.reply': 'F', 'cs.manage': 'N', 'products.view': 'F', 'products.edit': 'F', 'products.bulk': 'F', 'products.trash': 'N', 'products.add': 'F', 'accounts.view': 'P', 'accounts.add': 'N', 'accounts.approve': 'N', 'settings.view': 'P', 'orders.view': 'F', 'orders.status': 'F', 'orders.edit': 'P', 'vendors.view': 'F', 'vendors.edit': 'P', 'vendors.toggle': 'N', 'sensitive.customer_phone': 'F', 'sensitive.vendor_bank': 'N', 'sensitive.commission': 'N', 'thirdparty.view': 'F', 'thirdparty.manage': 'F' /* 0329 */ }, sort: 2 },
  { id: 'cs', name: 'خدمة العملاء', description: 'الرسايل وتأكيد الأوردرات ومتابعة العملاء', is_system: true, permissions: { 'hr.view': 'P', 'hr.edit': 'N', 'hr.approve': 'N', 'sensitive.salaries': 'N', 'reports.view': 'F', 'reports.export': 'F', 'marketing.view': 'N', 'marketing.create': 'N', 'marketing.publish': 'N', 'tickets.view': 'F', 'tickets.manage': 'F', 'inventory.view': 'N', 'inventory.edit': 'N', 'inventory.approve': 'N', 'cs.view': 'F', 'cs.reply': 'F', 'cs.manage': 'F', 'products.view': 'F', 'products.edit': 'N', 'products.bulk': 'N', 'products.trash': 'N', 'products.add': 'N', 'accounts.view': 'N', 'accounts.add': 'N', 'accounts.approve': 'N', 'settings.view': 'N', 'orders.view': 'F', 'orders.status': 'F', 'orders.edit': 'N', 'vendors.view': 'P', 'vendors.edit': 'N', 'vendors.toggle': 'N', 'sensitive.customer_phone': 'F', 'sensitive.vendor_bank': 'N', 'sensitive.commission': 'N' }, sort: 2 },
  { id: 'accounts', name: 'حسابات', description: 'المصروفات والتحويلات وكشوف الموردين', is_system: true, permissions: { 'hr.view': 'P', 'hr.edit': 'N', 'hr.approve': 'N', 'sensitive.salaries': 'F' /* 0115 */, 'reports.view': 'F', 'reports.export': 'F', 'marketing.view': 'N', 'marketing.create': 'N', 'marketing.publish': 'N', 'tickets.view': 'P', 'tickets.manage': 'F', 'inventory.view': 'F', 'inventory.edit': 'N', 'inventory.approve': 'N', 'cs.view': 'N', 'cs.reply': 'N', 'cs.manage': 'N', 'products.view': 'F', 'products.edit': 'N', 'products.trash': 'N', 'accounts.view': 'F', 'accounts.add': 'F', 'accounts.approve': 'P', 'settings.view': 'N', 'orders.view': 'F', 'orders.status': 'N', 'orders.edit': 'N', 'vendors.view': 'F', 'vendors.edit': 'N', 'vendors.toggle': 'N', 'sensitive.customer_phone': 'N', 'sensitive.vendor_bank': 'F', 'sensitive.commission': 'N' }, sort: 4 },
  { id: 'vendors_followup', name: 'متابعة الموردين', description: 'تبليغ الموردين ومتابعة التأخير', is_system: true, permissions: { 'hr.view': 'P', 'hr.edit': 'N', 'hr.approve': 'N', 'sensitive.salaries': 'N', 'reports.view': 'P', 'reports.export': 'N', 'marketing.view': 'N', 'marketing.create': 'N', 'marketing.publish': 'N', 'tickets.view': 'P', 'tickets.manage': 'F', 'inventory.view': 'F', 'inventory.edit': 'N', 'inventory.approve': 'N', 'cs.view': 'F', 'cs.reply': 'F', 'cs.manage': 'N', 'products.view': 'F', 'products.edit': 'N', 'products.trash': 'N', 'accounts.view': 'N', 'accounts.add': 'N', 'accounts.approve': 'N', 'settings.view': 'N', 'orders.view': 'F', 'orders.status': 'F', 'orders.edit': 'N', 'vendors.view': 'F', 'vendors.edit': 'F', 'vendors.toggle': 'N', 'sensitive.customer_phone': 'N', 'sensitive.vendor_bank': 'N', 'sensitive.commission': 'N' }, sort: 5 },
  { id: 'viewer', name: 'مشاهد', description: 'عرض بس من غير تعديل', is_system: true, permissions: { 'hr.view': 'N', 'hr.edit': 'N', 'hr.approve': 'N', 'sensitive.salaries': 'N', 'reports.view': 'P', 'reports.export': 'N', 'marketing.view': 'N', 'marketing.create': 'N', 'marketing.publish': 'N', 'tickets.view': 'P', 'tickets.manage': 'N', 'inventory.view': 'F', 'inventory.edit': 'N', 'inventory.approve': 'N', 'cs.view': 'P', 'cs.reply': 'N', 'cs.manage': 'N', 'products.view': 'F', 'products.edit': 'N', 'products.trash': 'N', 'accounts.view': 'N', 'accounts.add': 'N', 'accounts.approve': 'N', 'settings.view': 'N', 'orders.view': 'P', 'orders.status': 'N', 'orders.edit': 'N', 'vendors.view': 'P', 'vendors.edit': 'N', 'vendors.toggle': 'N', 'sensitive.customer_phone': 'N', 'sensitive.vendor_bank': 'N', 'sensitive.commission': 'N' }, sort: 6 },
];
// 0081 (the owner 12 Nov): designer / media buyer / developer — the viewer's permissions + marketing and the team requests
ROLES.push(...[['designer', 'ديزاينر', 'التصميم والبوستات والفيديوهات وطلبات الديزاين', { 'marketing.view': 'F', 'marketing.create': 'F', 'marketing.publish': 'N', 'tickets.view': 'P', 'tickets.manage': 'F' }, 7],
  ['media_buyer', 'ميديا باير', 'الحملات الإعلانية وأرقامها وطلبات الإعلانات', { 'marketing.view': 'F', 'marketing.create': 'F', 'marketing.publish': 'F', 'reports.view': 'F', 'tickets.view': 'P', 'tickets.manage': 'F' }, 8],
  ['developer', 'مبرمج', 'الموقع والسيستم وطلبات البرمجة', { 'marketing.view': 'F', 'marketing.create': 'F', 'marketing.publish': 'N', 'tickets.view': 'P', 'tickets.manage': 'F' }, 9]]
  // 0090 (owner batch 14 Nov decision 15): their work only — no orders, makers, inventory or conversations; the reports for the media buyer
  .map(([id, name, description, perms, sort]) => ({ id, name, description, is_system: true, permissions: { ...ROLES.find((r) => r.id === 'viewer').permissions, 'orders.view': 'N', 'vendors.view': 'N', 'inventory.view': 'N', 'cs.view': 'N', ...(id === 'media_buyer' ? {} : { 'reports.view': 'N' }), ...perms }, sort })));
const COLUMNS = { // supabase/migrations/0001_identity.sql, 0002_system.sql (activity_log, alerts, status_map), 0006_dashboard.sql (user_prefs,
  // alert_reads), 0007_orders.sql (orders_v; order_items / sub_orders: the columns granted to authenticated, i.e. all but raw),
  // 0009 (products.permalink), 0010 (orders_v.customer_state: the governorate's code on the website; woo_states: its names),
  // 0011 (order_items.commission_rate / fee; the team's vendors columns; vendor_rates; vendor_bank)
  profiles: ['id', 'member_code', 'name', 'email', 'phone', 'role_id', 'extra_roles', 'level', 'title', 'dept', 'manager_id', 'manager_fixed', 'status', 'twofa', 'custom_perms', 'created_at'], // 0092: manager_fixed; 0096: level
  roles: ['id', 'name', 'description', 'is_system', 'permissions', 'level_perms', 'sort', 'hidden', 'manager_id'], // 0056: hidden; 0092: manager_id; 0096: level_perms
  user_prefs: ['user_id', 'key', 'data', 'updated_at'],
  activity_log: ['id', 'at', 'actor', 'action', 'entity', 'entity_id', 'old_value', 'new_value'],
  alerts: ['id', 'at', 'kind', 'title', 'body', 'role_id', 'user_id', 'entity', 'entity_id', 'read_at'],
  alert_reads: ['alert_id', 'user_id', 'read_at'],
  orders_v: ['id', 'origin', 'number', 'customer_name', 'customer_phone', 'customer_state', 'customer_city', 'customer_address', 'payment_method', 'payment_title', 'status', 'woo_status', 'confirm', 'confirm_at', 'confirm_note', 'deposit', 'total', 'currency', 'note', 'customer_note', 'placed_at', 'woo_updated_at', 'cancel', 'ret', 'synced_at', 'created_at', 'updated_at', 'bosta_tracking', 'bosta_state', 'bosta_delivery', 'bosta_cod', 'bosta_cod_error', 'bosta_district', 'archived_at', 'came_back', 'bosta_rate', 'bosta_rate_state', 'bosta_rate_trend', 'bosta_rate_at', 'sold_on'], // archived_at: 0182 (the orders archive); came_back: 0244 (a cancelled order that came back = a return); bosta_rate*: 0284 (the customer's Bosta success rate)
  order_items: ['id', 'order_id', 'sub_order_id', 'product_id', 'sku', 'name', 'qty', 'total', 'vendor_id', 'status', 'expected_at', 'comment', 'ready_at', 'waybill', 'pulled', 'ret', 'store', 'removed', 'updated_at', 'commission_rate', 'commission_fee', 'special', 'special_total', 'note_files'], // special…: 0245
  sub_orders: ['id', 'order_id', 'vendor_id', 'woo_order_id', 'woo_status', 'total', 'dokan_earning', 'commission', 'updated_at', 'shop_no'],
  vendors: ['id', 'woo_vendor_id', 'site_removed_at', 'name', 'aliases', 'phone', 'email', 'status', 'commission_pct', 'raw', 'created_at', 'updated_at', 'legal_name', 'category', 'main_categories', 'alt_phone', 'address', 'instagram', 'store_url', 'lead_days', 'deposit_policy', 'notes', 'joined_at', 'contract', 'opening_balance',
    'contact_name', 'address_parts', 'social', 'logo_url', 'banner_url', 'woo_payment_methods', 'woo_snapshot', 'push_pending', 'woo_synced_at', 'photo_path', 'store_error', 'archived_at', 'label', 'label_note', 'label_at', 'label_by', 'exec_orders_max', 'exec_pieces_max', 'sub_categories', 'own'], // 0307 sub_categories; 0246 the execution limits; 0178 the follow-up label; 0112 store_error / archived_at; 0075 photo_path; 0014 (phase 3.3): woo_snapshot is service_role only (a select naming it → 42501, like commission_pct)
  vendor_rates: ['id', 'vendor_id', 'rate', 'flat', 'since', 'set_by', 'created_at', 'commission_type'], // 0014: flat; 0016: commission_type
  vendor_category_rates: ['id', 'vendor_id', 'woo_category_id', 'rate', 'flat', 'since', 'set_by', 'created_at'], // 0014: sensitive.commission, add-only
  woo_categories: ['id', 'name', 'slug', 'parent_id', 'image_url', 'menu_order', 'ar_id', 'updated_at'], // 0014: the sync's, vendors.view; image_url 0088; menu_order 0108 (mock.noCatOrder = before it is applied); ar_id 0121
  vendor_bank: ['vendor_id', 'method', 'bank_name', 'holder', 'iban', 'wallet', 'updated_by', 'updated_at', 'account_number', 'account_type', 'bank_address', 'routing_number', 'swift'], // 0017: + Dokan's bank fields
  vendor_logins: ['vendor_id', 'username', 'email', 'pw_mode', 'status', 'must_change', 'invite_sent_at', 'password_set_at', 'secret_id', 'created_by', 'created_at', 'updated_at', 'fails', 'locked_until', 'own_password', 'last_login_at'], // 0065 (phase 13 T4): the portal's four columns, readable // 0012 (plan 3.1): secret_id is never granted to the client; created_by is the member's name
  products: ['id', 'sku', 'name', 'image_url', 'permalink', 'vendor_id', 'price', 'status', 'raw', 'updated_at',
    'lang', 'translation_ids', 'type', 'regular_price', 'sale_price', 'stock_quantity', 'stock_status', 'manage_stock', 'backorders', 'low_stock_amount',
    'total_sales', 'category_ids', 'brand_ids', 'image_count', 'weight', 'featured', 'desc_filled', 'short_desc_filled', 'woo_modified_at', 'trashed_at', 'attrs'], // 0021 (phase 5); attrs: 0221 (mock.noAttrs = before it is applied)
  woo_brands: ['id', 'name', 'slug', 'parent_id', 'updated_at'], // 0021: the site's brands (products.view or vendors.view)
  product_commissions: ['product_id', 'rate', 'type', 'fee', 'updated_at'], // 0021 decision 12: sensitive.commission = F
  status_map: ['id', 'system_status', 'woo_status', 'direction', 'sort', 'base'], // base: 0095 (an added status «بتتحسب زي»)
  orders: ['id', 'status_custom'], // 0095: the column grants a member reads on orders itself (the rest through orders_v)
  woo_states: ['code', 'name', 'updated_at'],
  brands: ['id', 'name', 'code', 'aliases', 'store_vendor_id', 'origin_vendor_id', 'created_by', 'created_at', 'updated_at'], // 0013 (phase 3.2): the select grants are table-level
  brand_owners: ['id', 'brand_id', 'vendor_id', 'since', 'return_on', 'reason', 'set_by', 'created_at'],
  brand_rates: ['id', 'brand_id', 'rate', 'since', 'set_by', 'created_at'],
};
// the alerts table at sign-in: one for the admin role, one addressed to ops.dev (M02) only
const ALERTS = () => [
  { id: 1, at: T0, kind: 'woo.sync.failed', title: 'فشل مزامنة WooCommerce', body: 'آخر محاولة 09:00', role_id: 'admin', user_id: null, entity: 'settings-integrations', entity_id: null },
  { id: 2, at: T0, kind: 'stock.cons.late', title: 'تجميع متأخر IB-1042', body: null, role_id: null, user_id: '00000000-0000-4000-8000-000000000002', entity: 'inventory-consolidate', entity_id: null },
];
// has_perm('settings.view') (0001 + the aal2 rule of 0008)
const viewPerm = (u) => hasPerm(u, 'settings.view');
const EMBEDS = { activity_log: { actor: 'profiles' } }; // FKs a select may embed (0002: activity_log.actor → profiles = USERS)
// a PostgREST `select` → { pick(row) } projecting a row to it, or { bad: 'table.column' }; embeds as alias:table(cols) along EMBEDS
function readSelect(table, select) {
  const parts = [];
  for (const c of (select || '*').match(/[^,(]+(\([^)]*\))?/g).map((x) => x.trim())) {
    const e = /^(\w+):(\w+)\(([^)]*)\)$/.exec(c);
    if (e) {
      const sub = e[3].split(',').map((x) => x.trim()); const miss = sub.find((x) => !(COLUMNS[e[2]] || []).includes(x));
      if ((EMBEDS[table] || {})[e[1]] !== e[2] || miss) return { bad: miss ? e[2] + '.' + miss : table + '.' + c };
      parts.push((r) => [[e[1], r[e[1]] == null ? null : Object.fromEntries(sub.map((x) => [x, (USERS.find((p) => p.id === r[e[1]]) || {})[x] ?? null]))]]);
    } else if (c === '*') parts.push((r) => Object.entries(r));
    else if (COLUMNS[table].includes(c)) parts.push((r) => [[c, r[c] ?? null]]);
    else return { bad: table + '.' + c };
  }
  return { pick: (r) => Object.fromEntries(parts.flatMap((p) => p(r))) };
}
const NOT_FILTERS = new Set(['select', 'order', 'limit', 'offset', 'on_conflict', 'columns']);
// the in.(…) filters the app sends: alerts.js asks the marks of the loaded alert ids; orders.js the lines / sub-orders of the
// loaded orders, the images / permalinks of their skus and (Realtime) the names of makers it does not know yet
const LIKE_FILTERS = { activity_log: ['action'], products: ['permalink'] };
const ILIKE_FILTERS = { products: ['sku', 'name'] }; // count-add-piece: «إضافة قطعة» searches the mirror by a part of the SKU or the name (ilike.%x%) // the HR page's «سجل الحركات»: action=like.hr.% (PostgREST's like, % or * as the wildcard)
const IN_FILTERS = { alert_reads: ['alert_id'], orders_v: ['id'], order_items: ['order_id', 'id'], sub_orders: ['order_id', 'id'], products: ['sku', 'id', 'permalink'], vendors: ['id'], image_imports: ['status'], activity_log: ['action'] }; // image_imports: the sets still to import (0026)
// products.js (phase 5): the records are the rows that are not Arabic — or=(lang.is.null,lang.neq.ar) is the one `or` it sends
const OR_FILTERS = { products: { '(lang.is.null,lang.neq.ar)': (r) => r.lang == null || r.lang !== 'ar' } };
// products.js: product_commissions with a rate only (rate=not.is.null)
const NOT_NULL = { product_commissions: ['rate'], orders: ['status_custom'], orders_v: ['archived_at'] }; // orders_v: 0182 — the archive's count and its orders older than the 12 months
const GTE_FILTERS = { orders_v: ['placed_at'], orders: ['placed_at'], activity_log: ['at'] }; // orders.js: the last 12 months; the logs' period (gte. + lte. on at)
const LTE_FILTERS = { activity_log: ['at'] };
const LT_FILTERS = { orders_v: ['placed_at'] }; // 0182: the archived orders older than the page's 12 months (lt. on placed_at)
// the horizontal filters of a PostgREST request (eq. everywhere; in.(a,b) on IN_FILTERS, gte. on GTE_FILTERS only) → { match(row) } | { bad: 'param=value' }
function readFilters(params, table) {
  const f = [...params].filter(([k]) => !NOT_FILTERS.has(k));
  const bad = f.find(([k, v]) => !(k === 'or' && (OR_FILTERS[table] || {})[v]) && !((NOT_NULL[table] || []).includes(k) && v === 'not.is.null') && !v.startsWith('eq.') && !/^is\.(null|true|false)$/.test(v) && !((IN_FILTERS[table] || []).includes(k) && /^in\.\(.*\)$/.test(v)) && !((GTE_FILTERS[table] || []).includes(k) && v.startsWith('gte.')) && !((LTE_FILTERS[table] || []).includes(k) && v.startsWith('lte.')) && !((LT_FILTERS[table] || []).includes(k) && v.startsWith('lt.')) && !((LIKE_FILTERS[table] || []).includes(k) && v.startsWith('like.')) && !((ILIKE_FILTERS[table] || []).includes(k) && v.startsWith('ilike.')));
  const one = ([k, v]) => {
    if (k === 'or') return OR_FILTERS[table][v];
    if (v === 'not.is.null') return (r) => r[k] != null;
    if (v === 'is.null') return (r) => r[k] == null;
    if (v === 'is.true' || v === 'is.false') return (r) => r[k] === (v === 'is.true');
    // null = anything is never true; a json column is compared as json (PostgREST casts the literal), never as «[object Object]»
    if (v.startsWith('eq.')) return (r) => { if (r[k] == null) return false; if (typeof r[k] !== 'object') return String(r[k]) === v.slice(3); try { return JSON.stringify(JSON.parse(v.slice(3))) === JSON.stringify(r[k]); } catch (e) { return false; } };
    if (v.startsWith('gte.')) { const t = Date.parse(v.slice(4)); return (r) => Date.parse(r[k]) >= t; }
    if (v.startsWith('lte.')) { const t = Date.parse(v.slice(4)); return (r) => Date.parse(r[k]) <= t; }
    if (v.startsWith('lt.')) { const t = Date.parse(v.slice(3)); return (r) => Date.parse(r[k]) < t; }
    if (v.startsWith('like.')) { const re = new RegExp('^' + v.slice(5).replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/[%*]/g, '.*') + '$', 's'); return (r) => re.test(String(r[k] ?? '')); }
    if (v.startsWith('ilike.')) { const re = new RegExp('^' + v.slice(6).replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/[%*]/g, '.*').replace(/_/g, '.') + '$', 'is'); return (r) => re.test(String(r[k] ?? '')); }
    const set = v.slice(4, -1).split(',').map((x) => x.replace(/^"(.*)"$/, '$1')); return (r) => set.includes(String(r[k]));
  };
  return bad ? { bad: bad.join('=') } : { match: (r) => f.every((p) => one(p)(r)) };
}
const MAX_ROWS = 1000; // the project's PostgREST max_rows
// a GET's order=a.desc,b.asc, then offset / limit (capped at max_rows)
function pageOf(rows, params) {
  const keys = (params.get('order') || '').split(',').filter(Boolean).map((k) => { const [col, dir] = k.split('.'); return [col, dir === 'desc' ? -1 : 1]; });
  const cmp = (a, b) => { for (const [col, d] of keys) { if (a[col] < b[col]) return -d; if (a[col] > b[col]) return d; } return 0; };
  const off = Number(params.get('offset')) || 0; const lim = Math.min(Number(params.get('limit')) || MAX_ROWS, MAX_ROWS);
  return [...rows].sort(cmp).slice(off, off + lim);
}

// ---- the orders tables (0007_orders.sql), seeded per install: three orders of the last days — a multi-maker one with two
// Dokan sub-orders, a single-maker one (no sub-order; one line removed from WooCommerce) and one whose customer name is HTML —
// plus one older than 12 months that the orders page never asks for. Images are inline data: URLs (no outside request);
// permalinks are https URLs on a fake staging host (SITE), never reached (a spec that opens one answers it itself).
// Governorates (0010): 181668 is EG-01 (a name in woo_states), 180656 EG-14 (a code the list has no name for), 180686 none.
export const XSS_NAME = '<img src=x onerror="window.__xss=1">';
export const IBAN = 'EG38000300010000000000000482'; // a made-up IBAN (Bian eg's bank row)
export const CONTRACT_PATH = 'a0000000-0000-4000-8000-000000000002/1700000000000-antikiano.pdf'; // Antikiano's stored contract in vendor-contracts
const SECRET_ID = 'c0000000-0000-4000-8000-000000000001'; // the vault id of Antikiano's temporary password
export const CONTRACT_BYTES = Buffer.from('%PDF-1.4\n% mock contract of Antikiano\n%%EOF\n');
export const SITE = 'https://ibtekr.stage.test';
// a 1×1 PNG for the studio's thumbnails (signed URLs of the bucket studio)
const THUMB_PNG = 'iVBORw0KGgoAAAANSUhEUgAAABgAAAAYCAIAAABvFaqvAAAAKElEQVR4nGNgCHOiDhrEBh1fHEUGGjVo1KBRg0YNGgkGUa2oHSwGAQBmztHPx/YxxQAAAABJRU5ErkJggg=='; // a 24 px gold tile in a green frame: what woo-sync thumbs answers for a site upload (comments decision 10)
const PNG_1PX = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
export const IMG = { cushion: 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==', curtain: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=' };
const VND = (n) => 'a0000000-0000-4000-8000-00000000000' + n;
// phase 3.3 (0014): Art Craft's synced store data (no real person: a made-up owner name, a made-up address, links on the fake staging host)
export const ART_PARTS = { street_1: '12 شارع المعز', street_2: '', city: 'القاهرة', state: 'الجمالية', zip: '11511', country: 'EG' };
export const ART_ADDRESS = '12 شارع المعز، القاهرة، الجمالية';
export const ART_SOCIAL = { fb: 'https://www.facebook.com/artcraft.dev', instagram: 'https://www.instagram.com/artcraft.dev', twitter: '', youtube: '', linkedin: '', pinterest: '', threads: '', flickr: '' };
export const ART_LOGO = SITE + '/wp-content/uploads/artcraft-logo.png'; // never reached: a spec that needs the image answers it itself
export const BRAND = (n) => 'd0000000-0000-4000-8000-00000000000' + n; // the automatic brand of maker n (0013 backfill)
export const NEW_BRAND = (n) => 'e0000000-0000-4000-8000-' + String(n).padStart(12, '0'); // the n-th brand inserted on this install (by the popup or the trigger)
// phase 3.2 (decision 7): with installSupabaseMock(page, { transfer: true }) Antikiano's brand is with Bian eg from 8 days ago,
// temporarily (back in 30 days) — order 181668 (6 days ago) falls after that date, 180656 (10 days ago) before it
export let TRANSFER_SINCE = cairoDay(-8); export let TRANSFER_RETURN = cairoDay(30);
const freshDays = () => { CONTRACT_EXPIRES = cairoDay(20); TRANSFER_SINCE = cairoDay(-8); TRANSFER_RETURN = cairoDay(30); };
// status_map after 0009 (system status ↔ WooCommerce slug): 0007's «تم RTC» row (id 6) became «فشل» = failed, from_woo, sort 10
const STATUS_MAP = [['قيد الانتظار', 'pending', 'both'], ['جاري التنفيذ', 'processing', 'both'], ['معلّق', 'on-hold', 'both'], ['جاهز للشحن', 'ready-shipping', 'both'], ['قيد الشحن', 'in-shipping', 'both'],
  ['فشل', 'failed', 'from_woo', 10], ['مكتمل', 'completed', 'both'], ['استرجاع', 'refunded', 'both'], ['ملغي', 'cancelled', 'both']].map(([system_status, woo_status, direction, sort], i) => ({ id: i + 1, system_status, woo_status, direction, sort: sort || i + 1, base: null }));
const CONFIRMS = ['مؤكد بعربون', 'مؤكد بدون عربون', 'غير مؤكد', 'في انتظار الرد']; // orders.confirm base list (0007; 0095 adds the admin's)
// order_items.status check list (0007): block 29's 11 sub-statuses or ''
const ITEM_STATUSES = ['', 'غير مؤكد', 'مؤكد', 'قيد التنفيذ', 'جاهز للشحن من المبتكر للعميل', 'جاهز للشحن من المخزن للعميل', 'جاهز للشحن من المبتكر للمخزن', 'تم الشحن للمخزن', 'وصل المخزن', 'تم الشحن للعميل', 'مرتجع للمخزن', 'مرتجع للمبتكر', 'ملغي']; // 'ملغي': 0094
function ordersSeed(opts = {}) {
  const ago = (d) => cairoStamp(-d); // d days ago on Cairo's calendar, at its noon: the order's age is d at any hour
  const vendor = (n, woo, name, status = 'active', more = {}) => ({ id: VND(n), woo_vendor_id: woo, name, aliases: [], phone: null, email: null, status, commission_pct: null, raw: { id: woo, shop_url: SITE + '/store/' + name.toLowerCase().replace(/\s+/g, '-') + '/' }, created_at: T0, updated_at: T0,
    legal_name: null, category: null, main_categories: [], alt_phone: null, address: null, instagram: null, store_url: null, lead_days: 7, deposit_policy: null, notes: null, joined_at: '2026-03-01', contract: null, opening_balance: 0,
    contact_name: null, address_parts: null, social: null, logo_url: null, banner_url: null, woo_payment_methods: null, woo_snapshot: null, push_pending: null, woo_synced_at: null, photo_path: null, ...more }); // 0014 (phase 3.3)
  // 0021 (phase 5): the mirror columns — English rows (lang en) by default; extra: a translation, a trash row, another status
  const product = (id, sku, name, image_url, v, slug, extra = {}) => ({ id, sku, name, image_url, permalink: SITE + '/product/' + slug + '/', vendor_id: VND(v), price: null, status: 'publish', raw: { id }, updated_at: T0,
    lang: 'en', translation_ids: { en: id }, type: 'simple', regular_price: 1500, sale_price: 1200, stock_quantity: 8, stock_status: 'instock', manage_stock: true, backorders: 'no', low_stock_amount: 2,
    total_sales: 5, category_ids: [151], brand_ids: [3], image_count: 3, weight: '1', featured: false, desc_filled: true, short_desc_filled: true, woo_modified_at: T0, trashed_at: null, ...extra });
  const order = (o) => ({ number: String(o.id), status_custom: null, customer_state: null, customer_city: null, customer_address: null, payment_method: 'cod', payment_title: 'الدفع عند الاستلام', confirm: 'غير مؤكد', confirm_at: null, confirm_note: null, deposit: 0, currency: 'EGP', note: null, customer_note: null, cancel: null, ret: null, bosta_tracking: null, bosta_state: null, bosta_delivery: null, bosta_cod: null, bosta_cod_due: false, bosta_cod_error: null, bosta_district: null, address_set_at: null, came_back: false, bosta_rate: null, bosta_rate_state: null, bosta_rate_trend: null, bosta_rate_at: null, sold_on: 'site', bosta_rate_tries: 0, raw: { id: o.id }, woo_updated_at: o.placed_at, synced_at: o.placed_at, created_at: o.placed_at, updated_at: o.placed_at, ...o });
  const sub = (id, order_id, v, woo_order_id, woo_status, total) => ({ id, order_id, vendor_id: VND(v), woo_order_id, woo_status, total, dokan_earning: null, commission: null, raw: { id: woo_order_id }, updated_at: T0 });
  const line = (o) => ({ sub_order_id: null, product_id: null, qty: 1, status: '', expected_at: null, comment: null, ready_at: null, waybill: null, pulled: false, ret: null, store: null, removed: false, commission_rate: null, commission_fee: null, raw: { id: o.id }, updated_at: T0, ...o, vendor_id: VND(o.vendor_id) });
  const rate = (id, v, rate, since, flat = null, type = 'fixed') => ({ id, vendor_id: VND(v), rate, flat, since, set_by: 'صفوت كمال', created_at: T0, commission_type: type });
  return {
    // 0011: Art Craft and Antikiano with a rate (Antikiano's raised in October), Antikiano with a stored contract, Bian eg (inactive, no order) with a bank row
    // 0014 (phase 3.3): Art Craft carries the synced store data (the owner's name, the address parts, two social links, the site's logo,
    // the payout methods, a last sync); Antikiano has a phone waiting for the site (push_pending); Bian eg is inactive with a store there
    vendors: [vendor(1, 2376, 'Art Craft', 'active', { aliases: ['ArtCraft'], phone: '01000000003', category: 'ديكور', main_categories: [15] /* 0080: the site's «ديكور»; Antikiano keeps an old text */, store_url: SITE + '/store/art-craft/', notes: 'الشحن على المبتكر داخل القاهرة', commission_pct: 35,
      contact_name: 'منى عادل', address: ART_ADDRESS, address_parts: ART_PARTS, social: ART_SOCIAL, instagram: ART_SOCIAL.instagram, logo_url: ART_LOGO, banner_url: SITE + '/wp-content/uploads/artcraft-banner.png', woo_payment_methods: ['bank'], woo_snapshot: { name: 'Art Craft', phone: '01000000003' }, woo_synced_at: T0 }),
      vendor(2, 44, 'Antikiano', 'active', { aliases: ['Antikiano store'], phone: '01000000001', category: 'إكسسوارات ومجوهرات', commission_pct: 45, contract: { path: CONTRACT_PATH, file_name: 'antikiano.pdf', size: CONTRACT_BYTES.length, expires: CONTRACT_EXPIRES, uploaded_by: 'منى حسن', uploaded_at: T0 }, push_pending: ['phone'], woo_synced_at: T0 }),
      vendor(3, 2047, 'Bian eg', 'inactive', { aliases: ['Bian'], phone: '01000000000', category: 'ديكور منزلي' })],
    vendorRates: [rate(1, 1, 35, '2026-03-01', null, 'category_based'), rate(2, 2, 40, '2026-03-01'), rate(3, 2, 45, '2026-10-01', 10)], // Antikiano's current rate carries the site's flat fee (0014 vendor_rates.flat)
    // 0014: Art Craft's commission on the site's category 15 (set by the sync), and the two category names the sync pulled
    vendorCategoryRates: [{ id: 1, vendor_id: VND(1), woo_category_id: 15, rate: 30, flat: 0, since: '2026-03-01', set_by: 'الموقع', created_at: T0 }],
    // the site's categories (0014), a tree since phase 3.4: ديكور → إضاءة → أباجورات; هدايا alone
    wooCategories: [{ id: 15, name: 'ديكور', slug: 'decor', parent_id: null, updated_at: T0 }, { id: 22, name: 'هدايا', slug: 'gifts', parent_id: null, updated_at: T0 },
      { id: 151, name: 'إضاءة', slug: 'lighting', parent_id: 15, updated_at: T0 }, { id: 152, name: 'أباجورات', slug: 'lamps', parent_id: 151, updated_at: T0 }],
    // the server's sync rows on Art Craft (actor null, new_value the field names): a change taken from the site, a conflict the site won
    syncActivity: [{ id: 1, at: T0, actor: null, action: 'vendor.sync', entity: 'vendor', entity_id: VND(1), old_value: null, new_value: 'phone, address_parts' }, { id: 2, at: T0, actor: null, action: 'vendor.sync.conflict', entity: 'vendor', entity_id: VND(1), old_value: null, new_value: 'name' }, { id: 3, at: T0, actor: null, action: 'vendor.sync.refused', entity: 'vendor', entity_id: VND(1), old_value: null, new_value: 'social' }],
    vendorBank: [{ vendor_id: VND(3), method: 'bank', bank_name: 'البنك الأهلي المصري', holder: 'Bian Egypt', iban: IBAN, wallet: '01000000000', updated_by: 'منى حسن', updated_at: T0 }],
    // 0012 (plan 3.1): Antikiano with a temporary password in the vault (secret_id → the vault entry), Bian eg with a row but no password yet
    vendorLogins: [{ vendor_id: VND(2), username: 'antikiano', email: 'antikiano.dev@ibtekr.local', pw_mode: 'temp', status: 'invited', must_change: true, invite_sent_at: null, password_set_at: T0, secret_id: SECRET_ID, created_by: 'صفوت كمال', created_at: T0, updated_at: T0, fails: 0, locked_until: null, own_password: false, last_login_at: null },
      { vendor_id: VND(3), username: 'bian.eg', email: 'bian.dev@ibtekr.local', pw_mode: 'temp', status: 'invited', must_change: true, invite_sent_at: null, password_set_at: null, secret_id: null, created_by: 'صفوت كمال', created_at: T0, updated_at: T0, fails: 0, locked_until: null, own_password: false, last_login_at: null }], // bian.eg: a row whose password step was refused (no password yet)
    vault: new Map([[SECRET_ID, TEST_PW]]), // vault.secrets: id → the decrypted secret (never read by the client)
    objects: new Map([[CONTRACT_PATH, { type: 'application/pdf', bytes: CONTRACT_BYTES }]]), // the bucket vendor-contracts
    // attrs (0221): the site's colours / sizes / materials / styles — the Arabic translation's names where it has one («التفاصيل» in the reports)
    products: [product(9001, 'IBTA4040PAHC000013', 'Cushion', IMG.cushion, 1, 'cushion', { translation_ids: { en: 9001, ar: 9101 }, total_sales: 40, sizes: ['50×50 cm'], attrs: { colors: ['Beige'], size: ['50×50 cm'], material: ['Cotton'] } }), // sizes: the site's pa_size values (product_get → editView.sizes, decision 15)
      product(9002, 'IBTAMCTOWM200X10014', 'Macrame Curtain', IMG.curtain, 2, 'macrame-curtain', { type: 'variable', manage_stock: false, stock_quantity: null, stock_status: 'onbackorder', total_sales: 12, brand_ids: [4], category_ids: [22], attrs: { colors: ['White', 'Beige'], material: ['Cotton'], style: ['Bohemian'] } }),
      product(9003, 'IBTB0CSW6RFTM', 'Macrame Feathers', null, 2, 'macrame-feathers', { status: 'draft', stock_quantity: 0, weight: null, image_count: 0, total_sales: 0, brand_ids: [4], attrs: {} }),
      product(9004, 'IBTK20035BBLM000003214', 'Boho mirror', IMG.cushion, 3, 'boho-mirror', { status: 'pending', stock_quantity: 1, total_sales: 2, attrs: { colors: ['Gold'], style: ['Boho'] } }),
      product(9101, 'IBTA4040PAHC000013', 'كيس مخدة', IMG.cushion, 1, 'cushion-ar', { lang: 'ar', translation_ids: { en: 9001, ar: 9101 }, attrs: { colors: ['بيج'], size: ['50×50 سم'], material: ['قطن'] } }),
      product(9005, 'IBTOLDTRAY01', 'Old Tray', null, 1, 'old-tray', { status: 'trash', trashed_at: ago(4) })],
    // Dokan's own commission on a product (0021 decision 12): Macrame Feathers 20% + 10
    productCommissions: [{ product_id: 9003, rate: 20, type: 'percentage', fee: 10, updated_at: T0 }],
    // the site's WooCommerce Brands (0021)
    wooBrands: [{ id: 3, name: 'Art Craft', slug: 'art-craft', parent_id: null, updated_at: T0 }, { id: 4, name: 'Antikiano', slug: 'antikiano', parent_id: null, updated_at: T0 }],
    orders: [
      order({ id: 181668, bosta_tracking: '70123456', bosta_state: 'Pickup requested', bosta_delivery: 'dlv181668', bosta_cod: 3541, customer_name: 'سلوى زيتوني', customer_phone: '01200007052', customer_state: 'EG-01', customer_city: 'مدينة نصر', customer_address: 'شارع عباس العقاد', status: 'جاري التنفيذ', woo_status: 'processing', total: 3541, customer_note: 'اتصلوا قبل التوصيل\nالدور التالت\nالشقة 12', placed_at: ago(6) }),
      order({ id: 180686, customer_name: 'هدير عميل', customer_phone: '01000007030', status: 'جاري التنفيذ', woo_status: 'processing', confirm: 'مؤكد بدون عربون', confirm_at: cairoDay(-5), total: 1002, placed_at: ago(8) }),
      order({ id: 180656, customer_name: XSS_NAME, customer_phone: '01000007016', customer_state: 'EG-14', customer_address: 'ش التحرير', status: 'معلّق', woo_status: 'on-hold', confirm: 'في انتظار الرد', total: 899, note: 'هتأكد الأسبوع الجاي', placed_at: ago(10) }),
      order({ id: 150001, customer_name: 'أوردر قديم', customer_phone: '01000000000', status: 'مكتمل', woo_status: 'completed', total: 500, placed_at: ago(400) }),
    ],
    subOrders: [sub(1, 181668, 1, 181669, 'processing', 1002), sub(2, 181668, 2, 181670, 'on-hold', 2539)],
    orderItems: [
      line({ id: 5001, order_id: 181668, sub_order_id: 1, product_id: 9001, sku: 'IBTA4040PAHC000013', name: 'Cushion', qty: 2, total: 1002, vendor_id: 1, commission_rate: 35, commission_fee: 0 }), // 0011: the website's commission on the line
      line({ id: 5002, order_id: 181668, sub_order_id: 2, product_id: 9002, sku: 'IBTAMCTOWM200X10014', name: 'Macrame Curtain', total: 2539, vendor_id: 2, status: 'مؤكد', comment: 'تم تبليغ المورد', commission_rate: 40, commission_fee: 10 }),
      line({ id: 5003, order_id: 180686, product_id: 9001, sku: 'IBTA4040PAHC000013', name: 'Cushion', qty: 2, total: 1002, vendor_id: 1 }),
      line({ id: 5004, order_id: 180686, sku: 'IBTK5050MRHC000010', name: 'Cushion Cover', total: 601, vendor_id: 1, removed: true }),
      line({ id: 5005, order_id: 180656, product_id: 9003, sku: 'IBTB0CSW6RFTM', name: 'Macrame Feathers', total: 899, vendor_id: 2 }),
      line({ id: 5006, order_id: 150001, sku: 'IBT-OLD-1', name: 'قطعة قديمة', total: 500, vendor_id: 1 }),
    ],
    // 0013: the automatic brand of each maker (code = the first Latin letter, aliases = the maker's, the store tied, owned since joined_at)
    brands: [[1, 'Art Craft', 'A', ['ArtCraft']], [2, 'Antikiano', 'A', ['Antikiano store']], [3, 'Bian eg', 'B', ['Bian']]].map(([n, name, code, aliases]) => ({ id: BRAND(n), name, code, aliases, store_vendor_id: VND(n), origin_vendor_id: VND(n), created_by: 'system', created_at: T0, updated_at: T0 })),
    brandOwners: [1, 2, 3].map((n) => ({ id: n, brand_id: BRAND(n), vendor_id: VND(n), since: '2026-03-01', return_on: null, reason: null, set_by: 'system', created_at: T0 }))
      .concat(opts.transfer ? [{ id: 4, brand_id: BRAND(2), vendor_id: VND(3), since: TRANSFER_SINCE, return_on: TRANSFER_RETURN, reason: 'إجازة الصيف', set_by: 'صفوت كمال', created_at: T0 }] : []),
    brandRates: [],
    statusMap: STATUS_MAP.map((r) => ({ ...r })),
    wooStates: [['EG-01', 'القاهرة'], ['EG-02', 'الجيزة'], ['EG-03', 'الإسكندرية']].map(([code, name]) => ({ code, name, updated_at: T0 })), // no EG-14
  };
}
// `u` below is the caller: its profile row plus the token's aal (tokenUser). 0008: a profile enrolled in 2FA (twofa) on a token
// that is not aal2 gets nothing from has_perm / is_admin.
// 0056: while the security policy force2fa is on, every session that is not aal2 is gated (enrolled or not) — the mock's
// security row is read through the tokenUser's `force2fa` flag.
const aalGated = (u) => u.aal !== 'aal2' && (!!u.twofa || !!u.force2fa);
// has_perm of 0001 + 0008: 'N' for a profile that is not active or aal-gated, 'F' for admin, else custom_perms, then the role's matrix
// 0081: the highest of the main and the extra roles (a hidden role gives nothing as an extra); custom_perms first
const permOfRoles = (u, key) => { let best = 0; [u.role_id].concat(Array.isArray(u.extra_roles) ? u.extra_roles : []).forEach((id, i) => { const r = (LIVE_ROLES.list || ROLES).find((x) => x.id === id); if (!r || (i > 0 && (r.hidden || id === 'admin'))) return; const lv = i === 0 && u.level && u.level !== 'employee' && r.level_perms && r.level_perms[u.level]; const p = (lv || r.permissions)[key]; /* 0096: the main role at the member's level */ best = Math.max(best, p === 'F' ? 2 : p === 'P' ? 1 : 0); }); return best === 2 ? 'F' : best === 1 ? 'P' : 'N'; };
const LIVE_ROLES = { list: null }; // the mock's roles (settings-mock writes them), so a level's group counts
const hasPerm = (u, key) => (u.status !== 'active' || aalGated(u) ? 'N' : u.role_id === 'admin' ? 'F' : (u.custom_perms || {})[key] || permOfRoles(u, key));
const isAdmin = (u) => u.status === 'active' && u.role_id === 'admin' && !aalGated(u);
// 0045 (phase 8): the ticket roles of a system role (ticket_role_labels) and the v2 lists the server checks
const TK_ROLES = { admin: ['مدير النظام'], cs: ['خدمة العملاء'], vendors_followup: ['متابعة المبتكرين'], accounts: ['الحسابات'], ops: ['اللوجستيك والشحن', 'المحتوى والتصوير'] };
// the shop's styles the mocked site answers by default (woo-sync `styles`) — the owner 18 Nov: the studio picks only from the site's
const SITE_STYLES = [['Modern', 'مودرن'], ['Minimalist', 'مينيمال'], ['Boho', 'بوهيمي'], ['Classic', 'كلاسيك'], ['Vintage', 'فينتدج'], ['Rustic', 'ريفي'],
  ['Scandinavian', 'إسكندنافي'], ['Oriental', 'شرقي'], ['Handmade', 'هاند ميد'], ['Floral', 'فلورال']].map(([en, ar], i) => ({ id: 70 + i, en, ar }));
const TK_ALL_ROLES = ['مدير النظام', 'خدمة العملاء', 'متابعة المبتكرين', 'الحسابات', 'اللوجستيك والشحن', 'المحتوى والتصوير'];
// 0081: a request goes to any role — the six old labels + every other role (not hidden) by its name; my roles = the main + the extras
const TK_OLD_IDS = { admin: ['مدير النظام'], cs: ['خدمة العملاء'], vendors_followup: ['متابعة المبتكرين'], accounts: ['الحسابات'], ops: ['اللوجستيك والشحن', 'المحتوى والتصوير'], viewer: [] };
const tkRolesOf = (mock) => { const all = (mock.st && mock.st.roles) || mock.roles || ROLES; return TK_ALL_ROLES.map((label) => ({ label, role_id: Object.keys(TK_OLD_IDS).find((k) => TK_OLD_IDS[k].includes(label)) }))
  .concat(all.filter((r) => !TK_OLD_IDS[r.id] && !r.hidden).sort((a, b) => (a.sort || 0) - (b.sort || 0)).map((r) => ({ label: r.name, role_id: r.id }))); };
const tkRoleOk = (mock, label) => tkRolesOf(mock).some((x) => x.label === label);
const TK_CUSTOMER = ['تأخير في التسليم', 'منتج تالف', 'منتج مختلف عن الطلب', 'مشكلة دفع أو استرجاع', 'العميل مش بيرد', 'أخرى'];
const TK_VENDOR = ['تأخير تسليم', 'جودة', 'خامة ناقصة', 'خلاف على الحساب أو العمولة', 'مش بيرد', 'أخرى'];
const TK_OUTCOMES = ['اتحلت المشكلة', 'مش مشكلة', 'مكرر', 'العميل / المبتكر ما ردش'];
const TK_STATUS = { open: 'مفتوح', in_progress: 'جاري العمل', waiting: 'بانتظار الرد', resolved: 'تم الحل', closed: 'مغلق' };
const TK_PRIO = { urgent: 'عاجل', high: 'عالي', normal: 'عادي', low: 'منخفض' };
const TK_MIME = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'application/pdf'];
const TK_AUDIO = ['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg']; // 0113: a voice note (≤ 3 MB, 1–60 s)
const tkClean = (v, n) => String(v ?? '').replace(/[\u0001-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const tkRoles = (u) => (u && u.status === 'active' ? [...new Set([u.role_id].concat(Array.isArray(u.extra_roles) ? u.extra_roles : []).flatMap((id) => { if (TK_ROLES[id]) return TK_ROLES[id]; if (id === 'viewer') return []; const r = ROLES.find((x) => x.id === id && !x.hidden); return r ? [r.name] : []; }))] : []);
const tkSees = (u, t) => { const v = hasPerm(u, 'tickets.view'); return v === 'F' || (v === 'P' && (t.created_by === u.id || tkRoles(u).includes(t.assignee_role))) || (v !== 'N' && !!t.assignee_member && t.assignee_member === u.id) || (v !== 'N' && Array.isArray(t.members) && t.members.includes(u.id)); }; // 0097: the assigned member; 0113: the group
// mask_phone of 0007: the first 3 and last 4 characters (10 or more), else •••• and the last 2
// norm_phone (0034): Arabic / Persian digits → ASCII, digits only, 0020 / 20 (12 digits) stripped, a 10-digit number starting with 1 gets its 0
const normPhone = (p) => { let d = String(p ?? '').replace(/[٠-٩۰-۹]/g, (ch) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(ch) >= 0 ? '٠١٢٣٤٥٦٧٨٩'.indexOf(ch) : '۰۱۲۳۴۵۶۷۸۹'.indexOf(ch))).replace(/\D/g, ''); if (d.startsWith('0020')) d = d.slice(4); else if (d.startsWith('20') && d.length === 12) d = d.slice(2); return d.length === 10 && d[0] === '1' ? '0' + d : d; };
const maskPhone = (p) => (!p ? p : p.length < 10 ? '••••' + p.slice(-2) : p.slice(0, 3) + '••••' + p.slice(-4));
// a row of orders_v as `u` reads it: every column but raw, the phone through order_customer_phone (full with
// sensitive.customer_phone = F, masked otherwise, null without orders.view)
const viewRow = (u, o) => ({ ...Object.fromEntries(COLUMNS.orders_v.map((c) => [c, o[c] ?? null])), customer_phone: hasPerm(u, 'orders.view') === 'N' ? null : hasPerm(u, 'sensitive.customer_phone') === 'F' ? o.customer_phone : maskPhone(o.customer_phone) });
// the columns the guard triggers and the update grants of 0007 allow, by the permission they need
const ORDER_STATUS_COLS = ['status', 'status_custom', 'confirm', 'confirm_at', 'confirm_note', 'cancel', 'ret']; const ORDER_EDIT_COLS = ['note', 'customer_city', 'customer_address', 'deposit'];
const ITEM_COLS = ['status', 'expected_at', 'comment', 'ready_at', 'waybill', 'pulled', 'ret', 'store'];
// 0011: the vendors columns granted for insert / update to authenticated (never woo_vendor_id, commission_pct, raw, opening_balance), by the rule they need
const VENDOR_IDENTITY_COLS = ['name', 'legal_name', 'category', 'aliases', 'lead_days', 'deposit_policy', 'joined_at']; const VENDOR_CONTACT_COLS = ['phone', 'alt_phone', 'email', 'address', 'address_parts', 'contact_name', 'social', 'instagram', 'store_url', 'notes']; // 0014: the three synced contact columns under the contact rule
// 0014: contact_name / address_parts / social granted with the contact columns; logo_url / banner_url / woo_payment_methods / woo_snapshot / push_pending / woo_synced_at are the server's (no grant); vendor_rates.flat
const VT_INSERT = { vendors: ['name', 'aliases', 'phone', 'email', 'status', 'legal_name', 'category', 'alt_phone', 'address', 'instagram', 'store_url', 'lead_days', 'deposit_policy', 'notes', 'joined_at', 'contact_name', 'address_parts', 'social'], vendor_rates: ['vendor_id', 'rate', 'flat', 'since', 'set_by'], vendor_bank: ['vendor_id', 'method', 'bank_name', 'holder', 'iban', 'wallet', 'updated_by', 'updated_at', 'account_number', 'account_type', 'bank_address', 'routing_number', 'swift'], vendor_logins: ['vendor_id', 'username', 'email', 'pw_mode', 'created_by'],
  vendor_category_rates: ['vendor_id', 'woo_category_id', 'rate', 'flat', 'since', 'set_by'] };
const SYNC_FIELDS = ['name', 'phone', 'email', 'contact_name', 'address_parts', 'social', 'status', 'rate', 'category_rates', 'bank']; // + bank (phase 3.5) // woo-core SYNC_FIELDS: push_vendor's fields
const VT_UPDATE = { vendors: VT_INSERT.vendors.concat(['contract']), vendor_bank: VT_INSERT.vendor_bank.filter((c) => c !== 'vendor_id'), vendor_logins: ['username', 'email', 'pw_mode', 'status'] }; // 0012: must_change / invite_sent_at / password_set_at / secret_id are the server's
const USERNAME_RE = /^[a-z0-9][a-z0-9._]{2,29}$/; const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const canLogin = (u) => isAdmin(u) || hasPerm(u, 'vendors.edit') === 'F'; // 0012: vendor_logins insert / update and the two RPCs
const VENDOR_DEFAULTS = () => ({ woo_vendor_id: null, site_removed_at: null, aliases: [], phone: null, email: null, status: 'active', commission_pct: null, raw: null, legal_name: null, category: null, main_categories: [], alt_phone: null, address: null, instagram: null, store_url: null, lead_days: 7, deposit_policy: null, notes: null, joined_at: null, contract: null, opening_balance: 0,
  contact_name: null, address_parts: null, social: null, logo_url: null, banner_url: null, woo_payment_methods: null, woo_snapshot: null, push_pending: null, woo_synced_at: null, photo_path: null });
const b64url = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const authUser = (u, factors) => ({ id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email, phone: '', app_metadata: { provider: 'email', providers: ['email'] }, user_metadata: {}, identities: [], factors, created_at: T0 });
const claims = (token) => { try { return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()); } catch { return null; } };

export async function installSupabaseMock(page, opts = {}) {
  await browserShift(page); // the page's Date on the worker's moved clock (clock.mjs)
  freshDays();
  const issued = new Set(); const refresh = new Map(); let n = 0;
  // logoutScopes: the ?scope= of each /logout; afterLogout: each request that reached the origin after the first logout, as
  // 'METHOD /path' (so a failing check names it);
  // activityDelayMs: hold every log_activity call that long (a stalled network); recovers: emails sent a reset link;
  // lookups: the ident of each email_for_identifier call. activity: each log_activity body; activityRows: the activity_log
  // table it fills ({ id, at, actor, action, new_value }; a spec may seed older rows); prefs: the user_prefs table
  // ({ user_id, key, data }); prefsDown: every user_prefs write answers 503 (the server is unreachable).
  // alerts: the alerts table (ALERTS; a spec may change it before sign-in); alertReads: the alert_reads table ({ alert_id, user_id }).
  // orders tables: orders (with the full phone and raw), orderItems, subOrders, vendors, products, statusMap, wooStates (ordersSeed());
  // patches: each successful PATCH as { table: 'orders'|'order_items', id, ...columns }; ordersDown: those tables answer 503.
  // ratings: the customer_ratings rows order_complete (0018, phase 3.6) wrote ({ order_id, sat, manners, note, by_user }).
  // pushes: each woo-sync push_status as { action, order_id, status, result, reason? }; syncs: each other woo-sync call ({ action });
  // wooDown: woo-sync answers 502 (WooCommerce unreachable). vendors / vendorRates / vendorBank: the 0011 tables (ordersSeed());
  // vendorWrites: each insert / update / delete the vendors tables took as { table, op, ...columns }; vendorsDown: those tables
  // answer 503. objects: the bucket vendor-contracts (path → { type, bytes }); uploads: each upload attempt as { path, type,
  // size, upsert, by, ok: 'ok' | the refusal }; signs: each signed-URL request ({ path, expiresIn, by }); signed: token → { path, exp }.
  // profiles: this install's copy of USERS (the 2FA RPCs change twofa there); factors: auth.mfa_factors ({ id, user_id,
  // friendly_name, factor_type, status }; M03's verified factor seeded); enrolls / unenrolls: each POST / DELETE of a factor;
  // twofaCalls: each mark_twofa_enrolled / mark_twofa_disabled call as { fn, aal, result }; twofaRefused: both answer 42501
  // aal2_required whatever the token (a server that does not take the flag).
  const profiles = USERS.map((x) => ({ ...x, custom_perms: { ...x.custom_perms } }));
  const factors = profiles.filter((x) => x.twofa).map((x) => ({ id: 'f-' + x.member_code, user_id: x.id, friendly_name: 'Authenticator', factor_type: 'totp', status: 'verified', created_at: T0, updated_at: T0 }));
  // phase 5.4 decision 11: magnific — the bridge's state on the server (configured = the OAuth client in Vault; linked / account = the
  // tokens; results = the project's creations the site would list: { id, name, family, tool, url, lineage? }); bridgeCalls: every bridge_* call;
  // oauthStates: the PKCE states handed out
  const mock = { orderEvents: [{ order_id: 181668, at: new Date(Date.now() - 864e5).toISOString(), kind: 'item_status', source: 'user', actor: null, item_id: 5002, old_value: '', new_value: 'قيد التنفيذ' }, { order_id: 181668, at: new Date(Date.now() - 2 * 864e5).toISOString(), kind: 'confirm', source: 'woo', old_value: 'في انتظار الرد', new_value: 'غير مؤكد' }, { order_id: 181668, at: new Date(Date.now() - 3 * 864e5).toISOString(), kind: 'note', source: 'user', old_value: 'secret', new_value: 'secret' }], aiRuns: [], aiCalls: [], aiFail: null, aiAnswer: null, imgCalls: [], webpCalls: [], importCalls: [], imageImports: [], shareCalls: [], imageShares: [], imgFail: null,
    magnific: { configured: true, linked: false, account: null, results: [], space: null, pages: {}, flows: [], flowResults: {} }, bridgeCalls: [], oauthStates: [],
    // phase 6.2: the Meta channel (cs-channel) — configured: the app secrets on the server; pages: what /me/accounts answers (one page = linked at once); metaCalls: each member action
    meta: { configured: true, verify: true, linked: false, page: null, candidates: [], pages: [{ id: '111', name: 'Ibtekr Club', ig: { id: '777', username: 'ibtekr.club' } }], igProbe: null }, metaCalls: [], // igProbe: the admin's Instagram DMs check (2026-11-29-cs-phase-2.md decision 6)
    // decision 12: shot_prompts (0030) — the owner's template categories; flows: the flows made on the one Space; flowResults[batchId] = { 1: [ids], 2: [...], 3: [...] } the site's output lists
    shotPrompts: [['كرسي', 1, 'كرسي 1 — تركيز على المنتج', 'CHAIR FOCUS PROMPT'], ['كرسي', 2, 'كرسي 2 — المنتج في بيئة محيطة', 'CHAIR ENV PROMPT'], ['كرسي', 3, 'كرسي 3 — Closeup للتفاصيل', 'CHAIR DETAIL PROMPT'], ['مرآة', 1, 'مرآة 1 — تركيز على المنتج', 'MIRROR FOCUS PROMPT']].map(([category, shot, name, prompt], i) => ({ id: i + 1, category, shot, name, prompt, negative: null, model: 'imagen-nano-banana-2', aspect: '3:4', resolution: '1k', updated_at: new Date().toISOString() })), imgObjects: new Map(), imgSeq: 0, settings: [], studioBatches: [], studioSeq: 0, studioWrites: [], studioObjects: new Map(), studioUploads: [], serialTakes: [], skuSerial: 999, categoriesCreated: [], sheetLinks: {}, sheetReads: [],
    skuColors: [['Beige', 'بيج', 'BE', '#d9c3a0'], ['Black', 'أسود', 'BK', '#1d1d1b'], ['White', 'أبيض', 'WH', '#ffffff'], ['Multicolor', 'ملون', 'MC', null]].map(([name_en, name_ar, code, hex], i) => ({ id: i + 1, name_en, name_ar, code, hex })),
    profiles, profileWrites: [], factors, enrolls: [], unenrolls: [], twofaCalls: [], twofaRefused: false, rateLimited: false, logouts: 0, logoutScopes: [], afterLogout: [], activityDelayMs: 0, activity: [], activityRows: [], prefs: [], prefsDown: false, alerts: ALERTS(), alertReads: [], userUpdates: [], recovers: [], lookups: [], requests: [], unhandled: [],
    ...ordersSeed(opts), patches: [], ordersDown: false, pushes: [], syncs: [], wooDown: false, wooRefuses: false, functionsDown: false, vendorWrites: [], vendorsDown: false, uploads: [], signs: [], signed: new Map(),
    // 0178: the seven seeded follow-up labels (opts.vendorLabels to change), each RPC call in labelCalls; opts.noLabels = before 0178
    vendorLabels: (opts.vendorLabels || [['late', 'عنده تأخير'], ['deposit', 'عربون'], ['lost', 'منتج مفقود'], ['exchange', 'استبدال'], ['waybill', 'إصدار بوليصة'], ['new_products', 'منتجات جديدة'], ['price', 'تغيير سعر']].map(([id, name], i) => ({ id, name, sort: i + 1 }))),
    labelCalls: [], labelSeq: 0, noLabels: !!opts.noLabels, rpcs: [], vaultDown: false, brandWrites: [], vendorPushes: [], pushEnabled: true, ratings: [], deletes: [], trashes: [], csMedia: new Map(), orderCreates: [], vendorPhotos: new Map(), photoCalls: [], productLeads: (opts && opts.productLeads) || [], leadWrites: [] }; // phase 13 decision 51: vendor-photos objects and the vendor_photo calls; phase 13 T3: cs-media objects, the orders made from the chat
  // phase 3.3: vendorCategoryRates / wooCategories: the 0014 tables (ordersSeed()); vendorPushes: each woo-sync push_vendor as { vendor_id, fields, by, result, reason? }
  // (the body names the fields only — the mock reads the row like the server); pushEnabled: WOO_PUSH_ENABLED on the server (false → skipped/push_disabled,
  // the fields added to push_pending); wooDown → 502 pending:true with the fields in push_pending; wooRefuses → 502 pending:false, nothing
  // pending (the site's final answer); functionsDown → the request is aborted (the adapter queues the fields through vendor_push_pending). installSupabaseMock(page, { syncRows: true }) seeds the
  // server's sync rows (ordersSeed().syncActivity) into activity_log — opt-in, so the dashboard's «newest 5» expectations stay exact.
  if (opts.syncRows) mock.activityRows.push(...mock.syncActivity);
  // phase 4 (0019): acc: the three ledgers + the two Dokan mirrors (acc.dokan_balances / acc.dokan_withdrawals: a spec may seed them);
  // accWrites: each insert / update a ledger took as { table, op, ...columns }; accountsDown: those tables answer 503;
  // statements: each woo-sync `statement` call ({ vendor_id, from, to, by }); statementRows: what it answers.
  // phase 4.1 (0020): acc.acc_list_items (subs / ads, add F, unique per list without case); approvals: each woo-sync
  // withdraw_approve call ({ id, by, result, reason? }) — mock.pushEnabled is the same WOO_PUSH_ENABLED gate.
  // 0078: acc.acc_vendor_settlements (the server's, read with accounts.view); a move's settled_by / settled_at (the server's; a settled
  // move is final: 42501); a «إيداع» is a correction (kind أخرى, else 23514); withdrawCreates: each woo-sync withdraw_create
  // ({ vendor_id, by, result, reason?, id?, amount? }); withdraw_approve settles the maker's open moves like acc_settle_withdrawal.
  mock.acc = { acc_expenses: [], acc_vendor_moves: [], acc_account_moves: [], acc_list_items: [], dokan_balances: (opts.dokanBalances || []).map((x) => ({ ...x })), dokan_withdrawals: (opts.dokanWithdrawals || []).map((x) => ({ ...x })),
    acc_vendor_settlements: (opts.settlements || []).map((x) => ({ ...x })) };
  mock.accSubs = (opts.accSubs || []).map((x) => ({ ...x })); mock.subsCalls = []; // 0203 (Safwat 2 Dec): a subscription's state — acc_subs_set / acc_subs_rename (accounts.add F)
  mock.badDebts = (opts.badDebts || []).map((x) => ({ ...x })); // 0154 (the meeting 23 Nov #39): «ديون معدومة» — written by acc_bad_debt_add only
  mock.approvals = []; mock.withdrawCreates = []; mock.rejects = []; // rejects: each woo-sync withdraw_reject ({ id, by, note, result, reason? }) — the owner 18 Nov
  mock.shareMails = []; mock.shareMailDown = false; // share-mail (the owner 16 Nov): each mail { to, subject, kind, size, by }; shareMailDown = Resend not set (503)
  // phase 6 (0034): the customer-service tables. cs.customers: one row per normalised phone of the seeded orders (the backfill)
  // plus a manual lead; one open customer conversation (assigned to M02, two messages) and one closed maker conversation; the
  // five channels disconnected; csWrites: each insert / update / delete a member sent as { table, op, ...columns } (never the phone).
  const CS_C = (n) => 'c0000000-0000-4000-8000-' + String(n).padStart(12, '0'); const CS_K = (n) => 'd1000000-0000-4000-8000-' + String(n).padStart(12, '0');
  const csAgo = (minutes) => new Date(Date.now() - minutes * 60000).toISOString();
  // a time «أمس» at any hour: yesterday's noon (Cairo's, as the page labels it) minus minutes — an offset from now alone lands on today
  // late in the evening (the closed vendors' conversation read «12:20 ص» at 23:40 UTC, 6 Nov)
  const csYday = (minutes) => new Date(Date.parse(cairoStamp(-1)) - minutes * 60000).toISOString();
  mock.cs = {
    customers: mock.orders.map((o) => ({ phone: normPhone(o.customer_phone), name: o.customer_name, city: o.customer_city || null, address: o.customer_address || null, province: o.customer_state || null }))
      .filter((c, i, a) => c.phone && a.findIndex((x) => x.phone === c.phone) === i)
      .map((c, i) => ({ id: CS_C(i + 1), ...c, ig: null, address2: null, mood: null, tags: [], consent: true, auto_consent: true, source: null, created_from: 'orders', blocked_at: null, blocked_by: null, merged_into: null, created_by: null, created_at: T0, updated_at: null }))
      .concat([{ id: CS_C(9), phone: '01277766655', name: 'يوسف حامد', ig: null, city: 'المنصورة', province: null, address: null, address2: null, mood: 'متوسط', tags: ['مهتم'], consent: true, auto_consent: true, source: 'إعلان فيسبوك', created_from: 'manual', blocked_at: null, blocked_by: null, merged_into: null, created_by: ADMIN, created_at: T0, updated_at: null }]),
    notes: [{ id: 1, customer_id: CS_C(1), text: 'بتحب التغليف كهدية دايماً — اسألها قبل الشحن.', author: '00000000-0000-4000-8000-000000000002', at: csAgo(90) }],
    overrides: [], teamRatings: [],
    // decision 19: the post the comments thread is on (the pull keeps it)
    posts: [{ id: '111_p1', platform: 'facebook', caption: 'مراية خشب دهبي بمقاس 60×90 — متاحة دلوقتي', permalink: 'https://www.facebook.com/ibtekr/posts/1', thumb: null, kind: 'added_photos', posted_at: csAgo(600), seen_at: csAgo(1) },
      { id: '111_p2', platform: 'facebook', caption: 'ترابيزة قهوة رخام', permalink: 'https://www.facebook.com/ibtekr/posts/2', thumb: null, kind: 'added_video', posted_at: csAgo(300), seen_at: csAgo(1) }],
    conversations: [
      { id: CS_K(1), seg: 'customers', platform: 'whatsapp', channel: 'wa1', customer_id: CS_C(1), vendor_id: null, handle: null, external_id: null, status: 'مستنية ردنا', assignee: '00000000-0000-4000-8000-000000000002', outcome: null, tags: ['شكوى'], last_in_at: csAgo(18), last_out_at: null, waiting_since: csAgo(18), unread: 1, snoozed_until: null, closed_at: null, closed_by: null, created_by: null, created_at: csAgo(200), updated_at: csAgo(18) },
      { id: CS_K(2), seg: 'vendors', platform: 'whatsapp', channel: 'wa2', customer_id: null, vendor_id: VND(1), handle: null, external_id: null, status: 'اتحلت', assignee: ADMIN, outcome: 'اتحل', tags: [], last_in_at: csYday(100), last_out_at: csYday(40), waiting_since: null, unread: 0, snoozed_until: null, closed_at: csYday(0), closed_by: ADMIN, created_by: ADMIN, created_at: csYday(200), updated_at: csYday(0) },
      // phase 6.2: a Messenger thread (the server's: external_id = the PSID) waiting for the customer, and a Facebook comments thread (post × commenter)
      { id: CS_K(3), seg: 'customers', platform: 'messenger', channel: 'messenger', customer_id: CS_C(2), vendor_id: null, handle: null, external_id: '900', status: 'مستنية العميل', assignee: null, outcome: null, tags: [], last_in_at: csAgo(60), last_out_at: csAgo(50), waiting_since: null, unread: 0, snoozed_until: null, closed_at: null, closed_by: null, created_by: null, created_at: csAgo(60), updated_at: csAgo(50) },
      { id: CS_K(4), seg: 'comments', platform: 'facebook', channel: 'messenger', customer_id: null, vendor_id: null, handle: 'Noha H', external_id: '111_p1:42', status: 'جديدة', assignee: null, outcome: null, tags: [], last_in_at: csAgo(30), last_out_at: null, waiting_since: csAgo(30), unread: 1, snoozed_until: null, closed_at: null, closed_by: null, created_by: null, created_at: csAgo(30), updated_at: csAgo(30) },
      { id: CS_K(5), seg: 'comments', platform: 'facebook', channel: 'messenger', customer_id: null, vendor_id: null, handle: 'Ali S', external_id: '111_p2:43', status: 'جديدة', assignee: null, outcome: null, tags: [], last_in_at: csAgo(20), last_out_at: null, waiting_since: csAgo(20), unread: 1, snoozed_until: null, closed_at: null, closed_by: null, created_by: null, created_at: csAgo(20), updated_at: csAgo(20) }],
    messages: [
      { id: CS_K(11), conversation_id: CS_K(1), kind: 'in', text: 'لو سمحت الأوردر 181668 اتأخر ليه؟', author: null, external_id: null, delivery: null, meta: {}, created_at: csAgo(18) },
      { id: CS_K(12), conversation_id: CS_K(1), kind: 'note', text: 'كلموا المبتكر على واتساب 2', author: '00000000-0000-4000-8000-000000000002', external_id: null, delivery: null, meta: {}, created_at: csAgo(15) },
      { id: CS_K(13), conversation_id: CS_K(3), kind: 'in', text: 'عندكم المراية دي بمقاس أكبر؟', author: null, external_id: 'm.1', delivery: null, meta: {}, created_at: csAgo(60) },
      { id: CS_K(14), conversation_id: CS_K(3), kind: 'out', text: 'أيوه، 60×90 متاحة', author: ADMIN, external_id: 'm.2', delivery: 'read', meta: {}, created_at: csAgo(50) },
      { id: CS_K(15), conversation_id: CS_K(4), kind: 'in', text: 'السعر كام؟', author: null, external_id: '111_c1', delivery: null, meta: { post_id: '111_p1', comment_id: '111_c1' }, created_at: csAgo(30) },
      { id: CS_K(21), conversation_id: CS_K(2), kind: 'out', text: 'إمتى تقدروا تسلّموا الأوردر الفرعي؟', author: ADMIN, external_id: null, delivery: 'read', meta: {}, created_at: csYday(40) }],
    segments: [{ id: CS_K(31), name: 'VIP راضيين', min_total: 1000, min_orders: null, moods: [], last_kind: null, last_from: null, last_to: null, ranges: { sat: [4, 5] }, include_unrated: false, add_ids: [], remove_ids: [], created_by: ADMIN, created_at: T0, updated_at: null }],
    campaigns: [{ id: CS_K(41), name: 'عرض العملاء المتكررين — أكتوبر', segment_id: CS_K(31), channel: 'wa1', body: 'خصم 10% بالكود {كود_الخصم}', image_path: null, discount_code: 'OCT10', scheduled_at: null, cap_per_day: 300, min_delay_s: 20, test_phone: null, status: 'مسودة', size: 2, stats: {}, exclude_ids: [], skip_open_orders: true, run_from: null, created_by: ADMIN, created_at: T0, updated_at: null }],
    channels: [['wa1', 'واتساب 1 · العملاء', 'customers', 'meta', 300], ['wa2', 'واتساب 2 · المبتكرين', 'vendors', 'qr', 150], ['messenger', 'ماسنجر', 'customers', 'meta', 1000], ['instagram', 'إنستجرام', 'customers', 'meta', 1000], ['tiktok', 'تيك توك', 'customers', 'none', 0]]
      .map(([id, name, audience, kind, cap_per_day]) => ({ id, name, audience, kind, status: 'disconnected', number: null, cap_per_day, uses: 'both', campaigns: false, since: null, last_message_at: null, meta: {}, updated_at: null })), // 0283: uses · 0285: campaigns
  };
  // 0058 (phase 6.5): one template with a quick key, one quick reply, one rule on it (off), an empty run log
  mock.cs.templates = [{ id: CS_K(61), lib: 'customers', name: 'تأكيد الأوردر', cat: 'حالة الأوردر', tone: 'brand', body: 'أهلاً {اسم_العميل} 👋 أوردرك {رقم_الأوردر} اتأكد بإجمالي {الإجمالي}.', trig_kind: 'auto', trig_on: ['جاري التنفيذ'], trig_when: 'فورًا', channels: 'كل القنوات', quick_key: '/تأكيد', wa_template: 'order_confirmed_v1', wa_vars: ['اسم_العميل', 'رقم_الأوردر', 'الإجمالي'], used: 0, active: true, created_by: ADMIN, created_at: T0, updated_by: null, updated_at: T0 }];
  mock.cs.quick = [{ id: CS_K(71), key: '/شحن', label: 'مواعيد ومصاريف الشحن', text: 'الشحن جوه القاهرة والجيزة 2–3 أيام بعد التصنيع (65 ج.م)، وباقي المحافظات 3–5 أيام (85 ج.م).', created_by: ADMIN, created_at: T0, updated_by: null, updated_at: T0 }];
  mock.cs.rules = [{ id: CS_K(81), name: 'تأكيد الأوردر', grp: 'العملاء — حالة الأوردر', event: 'status', event_to: 'جاري التنفيذ', conds: [['القناة', '=', 'واتساب 1']], action: 'send', template_id: CS_K(61), role_id: null, tag: null, delay_min: 5, once: true, ticket_if_silent: false, enabled: false, runs: 0, last_run_at: null, created_by: ADMIN, created_at: T0, updated_by: null, updated_at: T0 }];
  mock.cs.autoRuns = [];
  mock.csWrites = []; mock.csDown = false; let csSeq = 100;
  // phase 7 (0044): the inventory hub — places seeded like the migration; lots / moves from opts; every write in invWrites
  mock.productStock = (opts.productStock || []).map((x) => ({ maker_ready: 0, site_sync: false, when_out: 'demand', ...x })); // 0271
  mock.inv = { inv_locations: [['T', 'منطقة التجميع', 'zone'], ['R', 'المرتجعات', 'zone'], ['P', 'التصوير', 'zone'], ['A', 'رف A', 'rack'], ['B', 'رف B', 'rack'], ['C', 'رف C', 'rack'], ['D', 'رف D', 'rack']].map(([code, label, kind]) => ({ code, label, kind, note: null })),
    inv_lots: (opts.invLots || []).map((x) => ({ product_id: null, vendor_id: null, order_id: null, item_id: null, ref: null, loc: null, mode: 'أمانة', cost: 0, condition: null, condition_note: null, note: null, closed_at: null, created_by: ADMIN, created_at: T0, since: '2026-11-01', ...x })),
    inv_moves: (opts.invMoves || []).map((x, i) => ({ id: i + 1, label: null, reason: null, ref: null, note: null, by: ADMIN, at: T0, ...x })),
    inv_consolidations: (opts.invConsolidations || []).map((x) => ({ zone: 'T', status: 'open', carrier: null, since: '2026-11-01', created_by: ADMIN, created_at: T0, ...x })),
    inv_consolidation_items: (opts.invConsolidationItems || []).map((x) => ({ ...x })), inv_counts: [], inv_count_lines: [] };
  mock.invWrites = [];
  // phase 8 (0045): team tickets — rows as the database holds them (opts.tickets / opts.ticketEvents), the files of the bucket
  // «tickets» (path → { type, size }), and every RPC call the client sent as { fn, ...args }
  mock.tickets = (opts.tickets || []).map((x) => ({ order_number: null, order_id: null, customer: null, cs_customer_id: null, cs_conversation_id: null, vendor_id: null, vendor: null, reason: null, follow_up: null,
    attachments: [], members: [], status: 'open', created_by: ADMIN, created_by_name: 'صفوت كمال', created_by_role: 'مدير النظام', created_at: T0, last_update: T0, reopen_count: 0, resolution_outcome: null, resolution_note: null,
    resolved_by: null, resolved_by_name: null, resolved_at: null, closed_by: null, closed_by_name: null, closed_at: null, ...x }));
  mock.ticketEvents = (opts.ticketEvents || []).map((x, i) => ({ id: i + 1, kind: 'event', at: T0, actor: ADMIN, actor_name: 'صفوت كمال', actor_role: 'مدير النظام', old_value: null, new_value: null, attachments: [], ...x }));
  mock.ticketObjects = new Map(Object.entries(opts.ticketObjects || {})); mock.ticketWrites = []; mock.ticketsDown = false;
  // phase 10 (0046): the HR rows (hr-mock.mjs hrState: opts.hrMembers / hrPay / hrAttendance / hrOvertime / hrRequests / …), hr.calls / hr.writes
  mock.hr = hrState(opts);
  // phase 9.5.1 (0049): the marketing rows (mkt-mock.mjs mktState: opts.mktCampaigns / mktPosts / mktTemplates / mktObjects / mktCap / mktUsed), mkt.calls / mkt.writes
  mock.mkt = mktState(opts);
  // phase 11 (0056): the settings page's server side (settings-mock.mjs settingsState: opts.vault / companyDocs / settingsObjects / sessions / probeOk), st.calls / st.writes; the roles copy of this install
  mock.st = settingsState(opts, ROLES); mock.ship = shippingState(opts); mock.photos = photoState(opts); mock.seller = sellerState(opts); mock.roles = mock.st.roles; LIVE_ROLES.list = mock.roles; mock.notif = notifState(opts); // 0157
  mock.portal = portalState(); // phase 13 T4
  mock.imagine = imagineState(); // 0291
  mock.design = designState(); // 0344–0348
  // «الرد الآلي» on live (ar-mock.mjs arState: the 197 starters of 0223 and its settings row; opts.arMissing = a project before 0222)
  // «الطرف التالت» (thirdparty-mock.mjs thirdpartyState: Amazon connected with a matched product and one needing review plus its rate,
  // Noon / Jumia / Etsy needing a link; opts.tpMissing = a project before 0329; opts.thirdparty replaces the seeded rows)
  mock.tp = thirdpartyState(opts);
  mock.ar = arState(opts); if (mock.ar && !mock.settings.some((x) => x.section === 'ar')) mock.settings.push({ section: 'ar', data: mock.ar.settings, updated_at: new Date(Date.now() - 864e5).toISOString(), updated_by: null });
  mock.thumbs = []; mock.thumbsDown = false; // comments decision 10: woo-sync thumbs
  mock.accWrites = []; mock.accountsDown = false; mock.statements = []; mock.statementRows = opts.statementRows || [];
  let accSeq = 0;
  // brands / brandOwners / brandRates: the 0013 tables (ordersSeed(opts): opts.transfer seeds the temporary transfer); brandWrites: each
  // insert / update the client sent them as { table, op, ...columns } — the trigger's own rows (the automatic brand) are not writes of the client
  let brandSeq = 0; let ownerSeq = mock.brandOwners.length; let brandRateSeq = 0;
  const nameKey = (n) => String(n ?? '').trim().toLowerCase(); // brands_name_key: unique on lower(btrim(name))
  // vendors_brand_after_insert (0013): a brand of the maker's own name (code = the first Latin letter upper-cased, else X; the store tied
  // when woo_vendor_id is set) and its first owner row, unless the name is blank / over 80 / taken — then nothing, and the insert passes
  const autoBrand = (v, now) => {
    const name = String(v.name ?? '').trim();
    if (!name || name.length > 80 || mock.brands.some((b) => b.origin_vendor_id === v.id || b.store_vendor_id === v.id) || mock.brands.some((b) => nameKey(b.name) === nameKey(name))) return;
    brandSeq += 1; const m = /[A-Za-z]/.exec(name); const id = NEW_BRAND(brandSeq);
    mock.brands.push({ id, name, code: m ? m[0].toUpperCase() : 'X', aliases: v.aliases ?? [], store_vendor_id: v.woo_vendor_id != null ? v.id : null, origin_vendor_id: v.id, created_by: 'system', created_at: now, updated_at: now });
    ownerSeq += 1; mock.brandOwners.push({ id: ownerSeq, brand_id: id, vendor_id: v.id, since: v.joined_at || now.slice(0, 10) /* the trigger's current_date: the database's (UTC) day — the page always sends joined_at */, return_on: null, reason: null, set_by: 'system', created_at: now });
  };
  // vendorLogins / vault: the 0012 table and vault.secrets (ordersSeed()); rpcs: each vendor_login_set_password / vendor_login_reveal call
  // as { fn, vendor_id, by, result } — never the password; vaultDown: both RPCs answer 0A000 (a Postgres without Vault).
  let vendorSeq = 0; let rateSeq = 3;
  // the after-insert trigger of vendor_rates: vendors.commission_pct = the rate effective today
  const effectiveRate = (vid) => { const today = cairoDay(); const v = mock.vendors.find((x) => x.id === vid); if (!v) return; const cur = mock.vendorRates.filter((r) => r.vendor_id === vid && r.since <= today).sort((a, b) => (a.since < b.since ? -1 : 1)).pop(); v.commission_pct = cur ? cur.rate : null; };
  let activityId = mock.activityRows.length; let catRateSeq = mock.vendorCategoryRates.length;
  const profileOf = (id) => mock.profiles.find((x) => x.id === id) || null;
  const userJson = (u) => authUser(u, mock.factors.filter((x) => x.user_id === u.id).map(({ user_id, ...x }) => ({ ...x })));
  const session = (u, aal = 'aal1') => {
    const iat = Math.floor(Date.now() / 1000); n += 1;
    const access_token = [b64url({ alg: 'HS256', typ: 'JWT' }), b64url({ sub: u.id, email: u.email, role: 'authenticated', aud: 'authenticated', aal, amr: [{ method: aal === 'aal2' ? 'totp' : 'password', timestamp: iat }], iat, exp: iat + 3600, session_id: 's-' + u.id, n }), 'mock'].join('.');
    const refresh_token = 'rt-' + n; issued.add(access_token); refresh.set(refresh_token, { id: u.id, aal });
    return { access_token, token_type: 'bearer', expires_in: 3600, expires_at: iat + 3600, refresh_token, user: userJson(u) };
  };
  // URL fragment of a password-recovery link for `email`, as GoTrue's implicit flow puts it on the redirect.
  mock.recoveryFragment = (email) => { const s = session(mock.profiles.find((u) => u.email === email)); return new URLSearchParams({ access_token: s.access_token, expires_at: String(s.expires_at), expires_in: '3600', refresh_token: s.refresh_token, token_type: 'bearer', type: 'recovery' }).toString(); };
  // mock.attach(otherPage): a second tab of the same context answered by this same mock (same sessions, same counters)
  const attach = async (p) => {
  await p.addInitScript(([url, key]) => { window.IB_CONFIG = { supabaseUrl: url, supabaseAnonKey: key, realtime: false }; }, [SUPABASE_URL, ANON_KEY]); // no Realtime socket to mock
  // owner batch 2 decision 7's «ميعاد الدوام بدأ» toast comes 4 s after any page opens on a work day past the start time — on CI in Cairo
  // working hours it covered the toast a test was reading. Marked as shown for today in every test; the test of the reminder itself opts
  // back in with sessionStorage «ib.e2e.remind» = 1 before it reloads.
  await p.addInitScript(() => { try { if (sessionStorage.getItem('ib.e2e.remind') !== '1') localStorage.setItem('ib.start.reminded', new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date())); } catch (e) { /* storage blocked */ } });
  await p.route(SUPABASE_URL + '/**', async (route) => {
    const req = route.request(); const url = new URL(req.url()); const path = url.pathname; const method = req.method(); const hd = req.headers();
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS', 'access-control-allow-headers': hd['access-control-request-headers'] || '*', 'access-control-expose-headers': 'x-supabase-api-version' };
    const json = (status, body) => route.fulfill({ status, headers: { ...cors, 'content-type': 'application/json', 'x-supabase-api-version': '2024-01-01' }, body: JSON.stringify(body) });
    const empty = (status) => route.fulfill({ status, headers: cors });
    const body = () => { try { return req.postDataJSON() || {}; } catch { return {}; } };
    // 0094 (2026-11-14-order-edit-tabs.md decision 2): the order or the maker's sub-order cancelled → its lines «ملغي» (not the returned)
    function cancelLines(pick) { mock.orderItems.filter((i) => !i.removed && pick(i) && !['ملغي', 'مرتجع للمخزن', 'مرتجع للمبتكر'].includes(i.status)).forEach((i) => { i.status = 'ملغي'; }); }
    // 0182 (the orders archive): an order in it is read-only for a member until taken out; the statuses it takes (the base status)
    const archivedOrder = (id) => mock.orders.some((o) => Number(o.id) === Number(id) && !!o.archived_at);
    const ARCHIVABLE = ['مكتمل', 'ملغي', 'استرجاع', 'فشل'];
    if (method === 'OPTIONS') return empty(204);
    if (mock.logouts > 0) mock.afterLogout.push(method + ' ' + path);
    mock.requests.push(method + ' ' + path);
    // a stored object's content type by its name (every body is the 1×1 PNG — browsers decode by the bytes, not the header)
    const ctOf = (key) => (/\.webp$/i.test(key) ? 'image/webp' : /\.jpe?g$/i.test(key) ? 'image/jpeg' : 'image/png');
    // phase 5.2: a signed URL of the bucket studio (a thumbnail) — any token the mock signed opens the object
    const sgs = /^\/storage\/v1\/object\/sign\/studio\/(.+)$/.exec(path);
    if (method === 'GET' && sgs) { const obj = mock.studioObjects.get(decodeURIComponent(sgs[1])); return obj ? route.fulfill({ status: 200, headers: { ...cors, 'content-type': ctOf(sgs[1]) }, body: PNG_1PX }) : json(400, { statusCode: '400', error: 'not_found', message: 'Object not found' }); }
    // phase 5.4: a signed URL of the bucket ai-images (the images tool's results) — same rule
    const sgi = /^\/storage\/v1\/object\/sign\/ai-images\/(.+)$/.exec(path);
    if (method === 'GET' && sgi) { const obj = mock.imgObjects.get(decodeURIComponent(sgi[1])); return obj ? route.fulfill({ status: 200, headers: { ...cors, 'content-type': ctOf(sgi[1]) }, body: PNG_1PX }) : json(400, { statusCode: '400', error: 'not_found', message: 'Object not found' }); }
    // phase 8: a signed URL of the bucket tickets (an attachment's thumbnail / link) — any token the mock signed opens the object
    // phase 13 T3: a signed URL of the bucket cs-media (a bubble's image / file) — any token the mock signed opens the object
    const sgof = /^\/storage\/v1\/object\/sign\/order-files\/(.+)$/.exec(path); // 0245
    if (method === 'GET' && sgof) { const obj = (mock.orderFiles || new Map()).get(decodeURIComponent(sgof[1])); return obj ? route.fulfill({ status: 200, headers: { ...cors, 'content-type': obj.type || 'image/png' }, body: PNG_1PX }) : json(400, { statusCode: '400', error: 'not_found', message: 'Object not found' }); }
    const sgm = /^\/storage\/v1\/object\/sign\/cs-media\/(.+)$/.exec(path);
    if (method === 'GET' && sgm) { const obj = mock.csMedia.get(decodeURIComponent(sgm[1])); return obj ? route.fulfill({ status: 200, headers: { ...cors, 'content-type': obj.type || 'image/png' }, body: obj.type === 'application/pdf' ? Buffer.from('%PDF-1.4\n%mock\n') : PNG_1PX }) : json(400, { statusCode: '400', error: 'not_found', message: 'Object not found' }); }
    const sgt = /^\/storage\/v1\/object\/sign\/tickets\/(.+)$/.exec(path);
    if (method === 'GET' && sgt) { const obj = mock.ticketObjects.get(decodeURIComponent(sgt[1])); return obj ? route.fulfill({ status: 200, headers: { ...cors, 'content-type': obj.type || 'image/png' }, body: obj.type === 'application/pdf' ? Buffer.from('%PDF-1.4\n%mock\n') : PNG_1PX }) : json(400, { statusCode: '400', error: 'not_found', message: 'Object not found' }); }
    // a signed URL of vendor-contracts is opened with no api key (a new tab, an <a>): its token alone opens the object
    const sg = /^\/storage\/v1\/object\/sign\/vendor-contracts\/(.+)$/.exec(path);
    if (method === 'GET' && sg) {
      const tok = url.searchParams.get('token'); const sig = tok && mock.signed.get(tok); const obj = sig && sig.path === sg[1] && sig.exp > Date.now() ? mock.objects.get(sig.path) : null;
      return obj ? route.fulfill({ status: 200, headers: { ...cors, 'content-type': obj.type, 'content-length': String(obj.bytes.length) }, body: obj.bytes }) : json(400, { statusCode: '400', error: 'InvalidJWT', message: 'invalid signature' });
    }
    if (method === 'GET' && /^\/storage\/v1\/object\/(sign\/design|public\/design-lib\/)/.test(path)) return designRoute({ method, path, json, mock, route, png: PNG_1PX, cors });
    { const ims = imagineSigned({ method, path, json, mock, route, cors, png: PNG_1PX }); if (ims) return ims; } // 0291: a signed link of the bucket «imagine» (an <img>, no api key)
    if (method === 'GET' && /^\/storage\/v1\/object\/sign\/hr-docs\//.test(path)) return hrRoute({ method, path, url, hd, body, u: null, hasPerm, isAdmin, json, mock, route }); // phase 10: a signed hr-docs link
    if (method === 'GET' && /^\/storage\/v1\/object\/sign\/marketing\//.test(path)) return mktRoute({ method, path, url, hd, body, u: null, hasPerm, isAdmin, json, mock, route }); // phase 9.5.1: a signed marketing link
    if (method === 'GET' && path === '/functions/v1/imagine') return imagineRoute({ method, path, url, hd, body, json, mock, route }); // 0306: the store's line reads its buttons with no key (verify_jwt = false, like the webhooks)
    if (hd.apikey !== ANON_KEY) return json(401, { message: 'No API key found in request' });
    const bearer = (hd.authorization || '').replace(/^Bearer /, '');
    // the caller: a snapshot of its profile row with the token's aal (writes go through profileOf)
    const force2fa = () => { const r = mock.settings.find((x) => x.section === 'security'); return !!(r && r.data && r.data.force2fa === true); };
    const tokenUser = () => { const row = issued.has(bearer) ? profileOf(claims(bearer).sub) : null; return row ? { ...row, aal: claims(bearer).aal, force2fa: force2fa() } : null; };
    const aal = () => (issued.has(bearer) ? claims(bearer).aal : null);
    { const hr = hrRoute({ method, path, url, hd, body, u: path.startsWith('/rest/v1/') && bearer !== ANON_KEY && !issued.has(bearer) ? null : tokenUser(), hasPerm, isAdmin, json, mock, route }); if (hr) return hr; } // phase 10 (0046)
    { const mk = mktRoute({ method, path, url, hd, body, u: path.startsWith('/rest/v1/') && bearer !== ANON_KEY && !issued.has(bearer) ? null : tokenUser(), hasPerm, isAdmin, json, mock, route }); if (mk) return mk; } // phase 9.5.1 (0049)
    { const nt = notifRoute({ method, path, url, hd, body, u: path.startsWith('/rest/v1/') && bearer !== ANON_KEY && !issued.has(bearer) ? null : tokenUser(), hasPerm, isAdmin, json, mock, route }); if (nt) return nt; } // 0157 (opts.notifTree)
    { const sh = shippingRoute({ method, path, url, hd, body, u: path.startsWith('/rest/v1/') && bearer !== ANON_KEY && !issued.has(bearer) ? null : tokenUser(), hasPerm, isAdmin, json, mock, route }); if (sh) return sh; } // 0237 — the shipping companies
    { const sl = sellerRoute({ method, path, url, hd, body, u: path.startsWith('/rest/v1/') && bearer !== ANON_KEY && !issued.has(bearer) ? null : tokenUser(), hasPerm, isAdmin, json, mock, route }); if (sl) return sl; } // 0310 — «البائع الذكي»
    { const ph = photoRoute({ method, path, url, hd, body, u: path.startsWith('/rest/v1/') && bearer !== ANON_KEY && !issued.has(bearer) ? null : tokenUser(), hasPerm, isAdmin, json, mock, route }); if (ph) return ph; } // 0290 — the products' photos
    // SF-041: منتج واحد للتركيبات — خصايصه وتركيباته
    if (path.endsWith('/rpc/shop_product_doc')) {
      return json(200, {
        id: 100000301,
        fields: { name: 'شال كتان', status: 'publish', attributes: [
          { key: 'pa_color', terms: [100000001], variation: true },
          { key: 'pa_size', terms: [100000003], variation: true },
        ] },
        variations: [{ id: 7001, options: { pa_color: 'Brown', pa_size: 'Camel' }, regular_price: '100', sale_price: '', sku: 'SH-BR-C', picture: '', is_on: true }],
      });
    }
    // SF-041: «منتجات فيها مشكلة» — صفحة واحدة بالعدد الكلي معاها
    if (path.endsWith('/rpc/shop_product_problems')) {
      return json(200, {
        page: 1, total: 120,
        rows: [
          { id: 100000301, name: 'شال كتان', checks: [{ field: 'regular_price', word: 'price_missing', stops: true }, { field: 'categories', word: 'category_missing', stops: true }] },
          { id: 100000302, name: 'كوب فخار', checks: [{ field: 'description', word: 'no_description', stops: false }] },
        ],
      });
    }
    // SF-040: the words screen's list — three words, one with no Arabic and one that looks like another
    if (path.endsWith('/rpc/shop_terms_list')) {
      return json(200, [
        { id: 100000001, taxonomy: 'pa_color', slug: 'brown', name_en: 'Brown', name_ar: 'بني', color: '#8b5a2b', image: null, sort: 0, uses: 12, similar_key: null },
        { id: 100000002, taxonomy: 'pa_color', slug: 'camel', name_en: 'Camel', name_ar: 'Camel', color: null, image: null, sort: 0, uses: 0, similar_key: null },
        { id: 100000003, taxonomy: 'pa_size', slug: 'camel', name_en: 'Camel', name_ar: '', color: null, image: null, sort: 0, uses: 4, similar_key: null },
        { id: 100000004, taxonomy: 'pa_size', slug: 'camel-2', name_en: 'Camel', name_ar: '', color: null, image: null, sort: 0, uses: 1, similar_key: 100000003 },
      ]);
    }
    { const st = settingsRoute({ method, path, url, hd, body, u: path.startsWith('/rest/v1/') && bearer !== ANON_KEY && !issued.has(bearer) ? null : tokenUser(), hasPerm, isAdmin, json, mock, route }); if (st) return st; } // phase 11 (0056)
    { const im = imagineRoute({ method, path, url, hd, body, u: null, hasPerm, isAdmin, json, mock, route }); if (im) return im; } // 0291: «تخيّل» (no sign-in)
    { const ds = designRoute({ method, path, url, hd, body, u: issued.has(bearer) ? tokenUser() : null, isAdmin, json, mock, route, req, png: PNG_1PX, cors }); if (ds) return ds; } // «اعمل تصميمك»: the review
    { const ia = imagineAdminRoute({ method, path, url, hd, body, u: issued.has(bearer) ? tokenUser() : null, hasPerm, isAdmin, json, mock, route, req }); if (ia) return ia; } // 0291: «تخيّل» for the team (phase 3)
    { const pt = portalRoute({ method, path, url, hd, body, u: null, hasPerm, isAdmin, json, mock, route }); if (pt) return pt; } // phase 13 T4: the maker portal (no member token — its own x-portal-token)
    // 0260 — the words the assistants learn (Safwat 15 Dec): ai_brain_words / ai_phrase_teach / ai_phrase_miss / ai_phrase_decide and the
    // admin's read of ai_phrases; the phrase folded without digits (ai_phrase_norm), the meanings of ai_meaning_ok
    if (/^\/rest\/v1\/(rpc\/(ai_brain_words|ai_phrase_teach|ai_phrase_miss|ai_phrase_decide)|ai_phrases)$/.test(path)) {
      const u0 = bearer !== ANON_KEY && issued.has(bearer) ? tokenUser() : null; if (!u0 || u0.status !== 'active') return json(401, { code: '42501', message: 'permission denied' });
      mock.aiPhrases = mock.aiPhrases || []; const P = mock.aiPhrases; const b0 = (() => { try { return body(); } catch (e) { return {}; } })();
      const fold = (t) => String(t || '').toLowerCase().replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[0-9٠-٩]/g, '').replace(/\s+/g, ' ').trim();
      const OK = ['الأوردرات المتأخرة', 'الأوردرات القابلة للتأخير', 'الأوردرات المعلقة', 'أوردرات النهارده', 'مبيعات الشهر ده', 'مصروفات الشهر ده', 'ملخص النهارده', 'افتح حسابات المبتكرين', 'طلبات الفريق العاجلة', 'افتح طلبات الفريق', 'افتح المخزن', 'افتح المنتجات', 'افتح خدمة العملاء', 'افتح التقارير'];
      const now0 = new Date().toISOString();
      if (path.endsWith('/ai_phrases')) return json(200, isAdmin(u0) ? P.slice() : []);
      if (path.endsWith('ai_brain_words')) return json(200, { phrases: P.filter((x) => x.aud === 'assistants' && x.status === 'learned' && x.meaning).map((x) => ({ phrase: x.phrase, meaning: x.meaning })), dict: (((mock.settings || []).find((x) => x.section === 'ar') || {}).data || {}).dict || [] });
      const ph = fold(b0.p_phrase);
      if (path.endsWith('ai_phrase_miss')) { if (ph.length >= 2 && !P.some((x) => x.phrase === ph)) P.push({ id: P.length + 1, aud: 'assistants', phrase: ph, meaning: null, status: 'review', others: [], picks: 0, created_at: now0, updated_at: now0 }); return json(200, null); }
      if (path.endsWith('ai_phrase_teach')) {
        if (!OK.includes(b0.p_meaning)) return json(400, { code: '22023', message: 'invalid: meaning' });
        const r = P.find((x) => x.phrase === ph);
        if (!r) { P.push({ id: P.length + 1, aud: 'assistants', phrase: ph, meaning: b0.p_meaning, status: 'learned', others: [], picks: 1, created_at: now0, updated_at: now0 }); return json(200, 'learned'); }
        if (r.status === 'dismissed') return json(200, 'dismissed');
        if (!r.meaning || r.meaning === b0.p_meaning) { r.meaning = b0.p_meaning; r.status = r.status === 'review' && r.others.length ? 'review' : 'learned'; r.picks += 1; return json(200, r.status); }
        r.status = 'review'; if (!r.others.includes(b0.p_meaning)) r.others.push(b0.p_meaning); r.picks += 1; return json(200, 'review');
      }
      if (!isAdmin(u0)) return json(403, { code: '42501', message: 'forbidden' });
      const r = P.find((x) => x.id === Number(b0.p_id)); if (!r) return json(404, { code: 'P0002', message: 'not found' });
      if (b0.p_status === 'learned' && !OK.includes(b0.p_meaning)) return json(400, { code: '22023', message: 'invalid: meaning' });
      r.status = b0.p_status; if (b0.p_status === 'learned') r.meaning = b0.p_meaning; r.others = []; r.updated_at = now0; return json(200, null);
    }
    { const tp = thirdpartyRoute({ method, path, url, hd, body, u: path.startsWith('/rest/v1/') && bearer !== ANON_KEY && !issued.has(bearer) ? null : tokenUser(), hasPerm, isAdmin, json, mock, route }); if (tp) return tp; } // 0329 — «الطرف التالت»
    { const ar = arRoute({ method, path, url, hd, body, u: path.startsWith('/rest/v1/') && bearer !== ANON_KEY && !issued.has(bearer) ? null : tokenUser(), hasPerm, isAdmin, json, mock, route }); if (ar) return ar; } // «الرد الآلي» on live (0222 / 0223)

    if (path.startsWith('/auth/v1/')) {
      if (method === 'POST' && path === '/auth/v1/token') {
        const b = body();
        if (url.searchParams.get('grant_type') === 'refresh_token') { const r = refresh.get(b.refresh_token); return r ? json(200, session(profileOf(r.id), r.aal)) : json(400, { code: 'refresh_token_not_found', message: 'Invalid Refresh Token' }); }
        const u = mock.profiles.find((x) => x.email === b.email && b.password === DEV_PW);
        return u ? json(200, session(u)) : json(400, { code: 'invalid_credentials', message: 'Invalid login credentials' });
      }
      if (method === 'POST' && path === '/auth/v1/recover') { mock.recovers.push(body().email); return json(200, {}); } // answers the same for unknown emails
      const u = tokenUser();
      if (!u) return json(401, { code: 'bad_jwt', message: 'invalid JWT' });
      if (method === 'GET' && path === '/auth/v1/user') return json(200, userJson(u));
      if (method === 'PUT' && path === '/auth/v1/user') { mock.userUpdates.push({ email: u.email, ...body() }); return json(200, userJson(u)); }
      if (method === 'POST' && path === '/auth/v1/logout') { // GoTrue: local = this session, others = every other one, global = all
        const scope = url.searchParams.get('scope') || 'global'; mock.logouts += 1; mock.logoutScopes.push(scope);
        for (const t of [...issued]) { const mine = claims(t).sub === u.id; if (scope === 'local' ? t === bearer : scope === 'others' ? mine && t !== bearer : mine) issued.delete(t); }
        return empty(204);
      }
      // MFA: enroll a TOTP factor (unverified until its first verify; GoTrue refuses a second factor with the same friendly
      // name), challenge / verify one of the caller's factors (→ an aal2 session; the factor becomes verified), unenroll
      // (a verified factor needs an aal2 token: 403 insufficient_aal).
      if (method === 'POST' && path === '/auth/v1/factors') {
        const b = body();
        if (b.factor_type !== 'totp') return json(422, { code: 'validation_failed', message: 'mock: only totp factors are enrolled' });
        if (mock.factors.some((x) => x.user_id === u.id && x.friendly_name === b.friendly_name)) return json(422, { code: 'mfa_factor_name_conflict', message: `A factor with the friendly name "${b.friendly_name}" for this user already exists` });
        n += 1; const id = 'f-new-' + n;
        mock.factors.push({ id, user_id: u.id, friendly_name: b.friendly_name, factor_type: 'totp', status: 'unverified', created_at: T0, updated_at: T0 });
        mock.enrolls.push({ id, friendly_name: b.friendly_name, aal: u.aal });
        return json(200, { id, type: 'totp', friendly_name: b.friendly_name, totp: { qr_code: QR_SVG, secret: TOTP_SECRET, uri: `otpauth://totp/Ibtekr:${encodeURIComponent(u.email)}?secret=${TOTP_SECRET}&issuer=Ibtekr` } });
      }
      const f = /^\/auth\/v1\/factors\/([^/]+)\/(challenge|verify)$/.exec(path);
      const factor = f ? mock.factors.find((x) => x.id === f[1] && x.user_id === u.id) : null;
      if (method === 'POST' && factor) {
        if (f[2] === 'challenge') return json(200, { id: 'ch-' + f[1], type: 'totp', expires_at: Math.floor(Date.now() / 1000) + 300 });
        const b = body();
        if (b.challenge_id !== 'ch-' + f[1] || b.code !== TOTP_CODE) return json(422, { code: 'mfa_verification_failed', message: 'Invalid TOTP code entered' });
        factor.status = 'verified';
        return json(200, session(u, 'aal2'));
      }
      const del = /^\/auth\/v1\/factors\/([^/]+)$/.exec(path);
      if (method === 'DELETE' && del) {
        const i = mock.factors.findIndex((x) => x.id === del[1] && x.user_id === u.id);
        if (i < 0) return json(404, { code: 'mfa_factor_not_found', message: 'Factor not found' });
        if (mock.factors[i].status === 'verified' && u.aal !== 'aal2') return json(403, { code: 'insufficient_aal', message: 'AAL2 required to unenroll verified factor' });
        mock.unenrolls.push({ id: del[1], aal: u.aal }); mock.factors.splice(i, 1);
        return json(200, { id: del[1] });
      }
    }

    if (path.startsWith('/rest/v1/')) {
      if (bearer !== ANON_KEY && !issued.has(bearer)) return json(401, { code: 'PGRST301', message: 'JWT could not be decoded', details: null, hint: null });
      const u = tokenUser();
      if (method === 'POST' && path === '/rest/v1/rpc/email_for_identifier') {
        if (mock.rateLimited) return json(400, { code: 'P0001', details: null, hint: null, message: 'rate_limited' });
        mock.lookups.push(String(body().ident || ''));
        const d = String(body().ident || '').replace(/[\s-]/g, ''); // phone-only, like 0001_identity.sql: anything else → no rows
        const x = /^[0-9]{11}$/.test(d) ? mock.profiles.find((y) => y.phone === d) : null;
        return json(200, x ? [{ email: x.email, status: x.status }] : []);
      }
      // 0102 (owner batch 2 decision 27): the login lock counter — login_gate / login_failed for anon, login_cleared for the member,
      // login_locks / login_unlock for the admin; a member's phone counts on his email; the policy from settings «security»
      if (method === 'POST' && /^\/rest\/v1\/rpc\/login_(gate|failed|cleared|locks|unlock)$/.test(path)) {
        const name = path.slice('/rest/v1/rpc/'.length); mock.loginLocks = mock.loginLocks || {};
        const sec = ((mock.settings || []).find((x) => x.section === 'security') || {}).data || {};
        const n = Number(sec.lockAttempts) >= 3 && Number(sec.lockAttempts) <= 10 ? Number(sec.lockAttempts) : 5;
        const mins = Number(sec.lockMinutes) >= 5 && Number(sec.lockMinutes) <= 1440 ? Number(sec.lockMinutes) : 15;
        const keyOf = (ident) => { const v = String(ident || '').trim().toLowerCase(); const d = v.replace(/[\s-]/g, ''); const p0 = /^[0-9]{11}$/.test(d) ? mock.profiles.find((y) => y.phone === d) : null; return p0 ? String(p0.email).toLowerCase() : v; };
        const left = (r) => Math.max(1, Math.ceil((r.until - Date.now()) / 60000));
        if (name === 'login_gate') { const r = mock.loginLocks[keyOf(body().p_ident)]; return json(200, r && r.until > Date.now() ? { locked: true, minutes: left(r) } : { locked: false, minutes: 0 }); }
        if (name === 'login_failed') {
          const k = keyOf(body().p_ident); const r = mock.loginLocks[k] || (mock.loginLocks[k] = { fails: 0, until: 0 });
          if (r.until > Date.now()) return json(200, { locked: true, left: 0, minutes: left(r) });
          r.fails += 1; if (r.fails >= n) { r.fails = 0; r.until = Date.now() + mins * 60000; return json(200, { locked: true, left: 0, minutes: mins }); }
          return json(200, { locked: false, left: n - r.fails, minutes: mins });
        }
        if (!u) return json(401, { code: '42501', message: 'permission denied', details: null, hint: null });
        if (name === 'login_cleared') { delete mock.loginLocks[String(u.email || '').toLowerCase()]; return json(200, null); }
        const prof = mock.profiles.find((x) => x.id === u.id); if (!prof || prof.role_id !== 'admin') return json(403, { code: '42501', message: 'admin only', details: null, hint: null });
        if (name === 'login_locks') return json(200, mock.profiles.filter((x) => { const r = mock.loginLocks[String(x.email).toLowerCase()]; return r && r.until > Date.now(); })
          .map((x) => ({ member_id: x.id, name: x.name, locked_until: new Date(mock.loginLocks[String(x.email).toLowerCase()].until).toISOString() })));
        if (name === 'login_unlock') { const x = mock.profiles.find((y) => y.id === body().p_member); if (!x) return json(400, { code: '22023', message: 'invalid: member', details: null, hint: null });
          const had = !!mock.loginLocks[String(x.email).toLowerCase()]; delete mock.loginLocks[String(x.email).toLowerCase()]; mock.activity.push({ action: 'settings.login.unlock', entity: 'profile', entity_id: x.id }); return json(200, had); }
      }
      if (!u) return json(401, { code: '42501', message: 'permission denied', details: null, hint: null }); // anon: no grants below
      // 0034 (phase 6): the customer-service tables as RLS + the guards + the column grants read them. cs_customers: a member never
      // reads the phone (the rpc below masks it), inserts a manual / import lead with cs.manage, updates mood / tags with cs.reply
      // or the rest with cs.manage (phone / created_* fixed); conversations: cs.view F all, P the assigned ones; insert / update
      // with cs.reply (a plain conversation only; identity fixed; closed_* stamped); messages: note / event / out only (out → queued);
      // notes / overrides / team ratings insert with cs.reply as oneself; segments / campaigns cs.manage (a draft or a schedule;
      // delete a draft); channels read-only. Filters: id / customer_id / conversation_id eq. or in.(…), or=(status.neq.اتحلت,updated_at.gte.X).
      // phase 7 (0044): the inventory tables — select with inventory.view; insert / update with inventory.edit (a manual adjust with
      // inventory.approve); moves append-only; a count line's system quantity the server's (the lot's on hand); a closed
      // consolidation final. Filters: eq. / in.(…) / is.null. inv_count_approve: inventory.approve, the adjustments = counted − on hand.
      const invT = /^\/rest\/v1\/(inv_locations|inv_lots|inv_moves|inv_consolidations|inv_consolidation_items|inv_counts|inv_count_lines)$/.exec(path);
      const onHand = (lot) => mock.inv.inv_moves.filter((m) => m.lot_id === lot).reduce((n, m) => n + (['in', 'adjust'].includes(m.type) ? m.qty : ['out', 'ship'].includes(m.type) ? -m.qty : 0), 0);
      if (invT) {
        const t = invT[1]; const rows = mock.inv[t]; const refuse = (status, code, message) => json(status, { code, details: null, hint: null, message });
        const single = /vnd\.pgrst\.object\+json/.test(hd.accept || ''); const now = new Date().toISOString();
        const fns = [...url.searchParams].filter(([k]) => !NOT_FILTERS.has(k)).map(([k, v]) => (v.startsWith('eq.') ? (r) => String(r[k]) === v.slice(3) : v === 'is.null' ? (r) => r[k] == null : /^in\.\(.*\)$/.test(v) ? ((set) => (r) => set.includes(String(r[k])))(v.slice(4, -1).split(',').map((x) => x.replace(/^"(.*)"$/, '$1'))) : null));
        if (fns.some((f) => !f)) return refuse(400, 'PGRST100', 'mock: unsupported filter on ' + t);
        const match = (r) => fns.every((f) => f(r)); const view = hasPerm(u, 'inventory.view') !== 'N'; const edit = hasPerm(u, 'inventory.edit') === 'F';
        const out = (list) => (single ? (list.length ? json(200, { ...list[0] }) : refuse(406, 'PGRST116', 'no rows')) : json(method === 'POST' ? 201 : 200, list.map((r) => ({ ...r }))));
        if (method === 'GET') {
          if (!view) return json(200, []);
          if (t === 'inv_counts' && mock.noCountPause && /paused_at/.test(url.searchParams.get('select') || '')) return refuse(400, '42703', 'column inv_counts.paused_at does not exist');
          // 0292 not applied yet (count-add-piece decision 8): who cancelled a count and when are not columns
          if (t === 'inv_counts' && mock.noCountCancel && /cancelled_(at|by)/.test(url.searchParams.get('select') || '')) return refuse(400, '42703', 'column inv_counts.cancelled_at does not exist');
          let list = rows.filter(match); if (t === 'inv_moves') list = list.slice().sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : b.id - a.id)); if (t === 'inv_counts') list = list.slice().sort((a, b) => b.id - a.id);
          return out(list);
        }
        if (mock.invDown) return json(503, { message: 'mock: inventory down' });
        const rls = () => refuse(403, '42501', 'new row violates row-level security policy for table "' + t + '"');
        if (method === 'POST') {
          if (!edit) return rls();
          const made = [];
          for (const r of [].concat(body())) {
            let rec;
            if (t === 'inv_moves') {
              if (r.type === 'adjust' && hasPerm(u, 'inventory.approve') !== 'F') return refuse(403, '42501', 'a manual adjustment needs inventory.approve');
              if (!(r.type === 'move' ? r.qty === 0 : r.type === 'adjust' ? r.qty !== 0 : r.qty > 0)) return refuse(400, '23514', 'inv_moves_check');
              if (!mock.inv.inv_lots.some((l) => l.id === r.lot_id)) return refuse(409, '23503', 'inv_moves_lot_id_fkey');
              rec = { label: null, reason: null, ref: null, note: null, ...r, id: mock.inv.inv_moves.reduce((n, m) => Math.max(n, m.id), 0) + 1, by: u.id, at: now };
            } else if (t === 'inv_lots') rec = { product_id: null, vendor_id: null, order_id: null, item_id: null, ref: null, loc: null, cost: 0, condition: null, condition_note: null, note: null, ...r, closed_at: null, created_by: u.id, created_at: now };
            else if (t === 'inv_consolidations') { if (rows.some((x) => x.order_id === r.order_id && x.status === 'open')) return refuse(409, '23505', 'inv_consolidations_open_idx'); rec = { zone: 'T', ...r, status: 'open', carrier: null, since: cairoDay(), created_by: u.id, created_at: now }; }
            else if (t === 'inv_consolidation_items') { const c = mock.inv.inv_consolidations.find((x) => x.id === r.consolidation_id); const it = mock.orderItems.find((x) => String(x.id) === String(r.item_id)); if (!c || c.status !== 'open' || !it || Number(it.order_id) !== Number(c.order_id)) return rls(); rec = { ...r }; }
            else if (t === 'inv_counts') rec = { note: null, ...r, id: rows.reduce((n, x) => Math.max(n, x.id), 0) + 1, status: 'open', started_by: u.id, started_at: now, approved_by: null, approved_at: null, paused_at: null, paused_by: null, cancelled_at: null, cancelled_by: null };
            else if (t === 'inv_count_lines') { const cnt = mock.inv.inv_counts.find((x) => x.id === r.count_id) || {}; if (cnt.paused_at) return refuse(403, '42501', 'the count is paused');
              if (cnt.status !== 'open') return refuse(403, '42501', 'the lines of a closed count are frozen'); if (!mock.inv.inv_lots.some((l) => l.id === r.lot_id)) return refuse(409, '23503', 'inv_count_lines_lot_id_fkey');
              // count-add-piece decision 5: upsert(…, { ignoreDuplicates }) = on conflict (count_id, lot_id) do nothing; a plain insert of a line already there = 23505
              if (rows.concat(made).some((x) => x.count_id === r.count_id && x.lot_id === r.lot_id)) { if (/resolution=ignore-duplicates/.test(hd.prefer || '')) continue; return refuse(409, '23505', 'inv_count_lines_pkey'); }
              rec = { counted: null, note: null, ...r, system: onHand(r.lot_id) }; }
            else { if (rows.some((x) => x.code === r.code)) return refuse(409, '23505', 'inv_locations_pkey'); rec = { note: null, ...r }; }
            made.push(rec);
          }
          made.forEach((rec) => { rows.push(rec); mock.invWrites.push({ table: t, op: 'insert', ...rec }); });
          return out(made);
        }
        if (method === 'PATCH') {
          if (!['inv_lots', 'inv_consolidations', 'inv_count_lines', 'inv_counts'].includes(t)) return refuse(403, '42501', 'permission denied for table ' + t);
          if (!edit) return json(200, []);
          const b = body(); const list = rows.filter(match);
          // 0107 (comments decision 32): a count paused / resumed — the pause is the server's stamp (now, the member); with
          // mock.noCountPause the columns are not there yet (the migration not applied): PostgREST refuses the unknown column
          if (t === 'inv_counts') {
            if ('paused_at' in b && mock.noCountPause) return refuse(400, 'PGRST204', "Could not find the 'paused_at' column of 'inv_counts' in the schema cache");
            for (const r of list) {
              if (r.status !== 'open') return refuse(403, '42501', 'a closed count stays closed');
              if (b.status && b.status !== r.status && b.status !== 'cancelled') return refuse(403, '42501', 'a count is approved through inv_count_approve');
              if ('paused_at' in b) { if (b.paused_at && !r.paused_at) Object.assign(r, { paused_at: now, paused_by: u.id }); else if (!b.paused_at) Object.assign(r, { paused_at: null, paused_by: null }); }
              if (b.status === 'cancelled') Object.assign(r, { status: 'cancelled', paused_at: null, paused_by: null, cancelled_at: now, cancelled_by: u.id }); // 0292: the server's stamp
              if ('note' in b) r.note = b.note;
              mock.invWrites.push({ table: t, op: 'update', id: r.id, ...('paused_at' in b ? { paused: !!r.paused_at } : {}), ...(b.status ? { status: b.status } : {}) });
            }
            return out(list);
          }
          for (const r of list) {
            if (t === 'inv_consolidations' && r.status !== 'open') return refuse(403, '42501', 'a closed consolidation is final');
            if (t === 'inv_count_lines' && (mock.inv.inv_counts.find((x) => x.id === r.count_id) || {}).status !== 'open') return refuse(403, '42501', 'an approved count is final');
            if (t === 'inv_count_lines' && (mock.inv.inv_counts.find((x) => x.id === r.count_id) || {}).paused_at) return refuse(403, '42501', 'the count is paused');
            const { system, created_by, created_at, ...patch } = b; Object.assign(r, patch); if (t === 'inv_consolidations' && patch.status && patch.status !== 'open') Object.assign(r, { closed_at: now, closed_by: u.id });
            mock.invWrites.push({ table: t, op: 'update', ...patch, id: r.id || r.lot_id });
          }
          if (/count=exact/.test(hd.prefer || '')) return route.fulfill({ status: 204, headers: { ...cors, 'content-range': '*/' + list.length, 'access-control-expose-headers': 'content-range' } }); // live-sync decision 6
          return out(list);
        }
        return refuse(403, '42501', 'permission denied for table ' + t);
      }
      // phase 8 (0045): tickets / ticket_events — read through ticket_can_see (F all; P my role's + the ones I opened); no direct
      // write for a member; ticket_create / ticket_act apply the v2 domain's rules and write the timeline (the server's texts).
      const tkT = /^\/rest\/v1\/(tickets|ticket_events)$/.exec(path);
      if (tkT) {
        const refuse = (status, code, message) => json(status, { code, details: null, hint: null, message });
        if (method !== 'GET') return refuse(403, '42501', 'permission denied for table ' + tkT[1]);
        if (!u) return json(200, []);
        if (mock.ticketsDown) return json(503, { message: 'mock: tickets down' });
        const fns = [...url.searchParams].filter(([k]) => !NOT_FILTERS.has(k)).map(([k, v]) => (v.startsWith('eq.') ? (r) => String(r[k]) === v.slice(3) : v.startsWith('gte.') ? (r) => String(r[k]) >= v.slice(4) : null));
        if (fns.some((f) => !f)) return refuse(400, 'PGRST100', 'mock: unsupported filter on ' + tkT[1]);
        const seen = new Set(mock.tickets.filter((t) => tkSees(u, t)).map((t) => t.id));
        const ord = url.searchParams.get('order') || ''; const lim = Number(url.searchParams.get('limit')) || 0;
        let list = (tkT[1] === 'tickets' ? mock.tickets.filter((t) => seen.has(t.id)) : mock.ticketEvents.filter((e) => seen.has(e.ticket_id))).filter((r) => fns.every((f) => f(r)));
        const [col, dir] = ord.split('.'); if (col) list = list.slice().sort((a, b) => (a[col] < b[col] ? -1 : a[col] > b[col] ? 1 : a.id - b.id) * (dir === 'desc' ? -1 : 1));
        if (lim) list = list.slice(0, lim);
        return json(200, list.map((r) => JSON.parse(JSON.stringify(r))));
      }
      // 0113: who can be in a request — the active members who read the requests, names only, for tickets.manage F
      if (method === 'POST' && path === '/rest/v1/rpc/ticket_people') return u ? json(200, hasPerm(u, 'tickets.manage') === 'F' ? mock.profiles.filter((p) => p.status === 'active' && hasPerm(p, 'tickets.view') !== 'N').map((p) => ({ id: p.id, name: String(p.name).slice(0, 120), role_id: p.role_id })) : []) : json(401, { code: '42501', message: 'permission denied' });
      if (method === 'POST' && path === '/rest/v1/rpc/ticket_roles') return u ? json(200, tkRolesOf(mock)) : json(401, { code: '42501', message: 'permission denied' });
      if (method === 'POST' && (path === '/rest/v1/rpc/ticket_create' || path === '/rest/v1/rpc/ticket_act' || path === '/rest/v1/rpc/ticket_request_create')) {
        const refuse = (status, code, message) => json(status, { code, details: null, hint: null, message });
        const bad = (f) => refuse(400, '22023', 'invalid: ' + f); const deny = (m) => refuse(403, '42501', m);
        if (!u || hasPerm(u, 'tickets.manage') !== 'F') return deny('tickets.manage required');
        if (mock.ticketsDown) return json(503, { message: 'mock: tickets down' });
        const b = body(); const now = new Date().toISOString(); const roles = tkRoles(u);
        const who = { name: u.name, role: roles[0] || (ROLES.find((r) => r.id === u.role_id) || {}).name || 'عضو' };
        const ev = (tk, kind, text, oldV, newV, files) => { mock.ticketEvents.push({ id: mock.ticketEvents.reduce((m, e) => Math.max(m, e.id), 0) + 1, ticket_id: tk.id, kind, at: now, actor: u.id, actor_name: who.name, actor_role: who.role, text, old_value: oldV ?? null, new_value: newV ?? null, attachments: files || [] }); tk.last_update = now; };
        const day = (v) => { if (v == null || String(v).trim() === '') return null; const x = String(v).trim(); return isDay(x) ? x : undefined; };
        const filesOf = (a) => { if (a == null) return []; if (!Array.isArray(a) || a.length > 10) return undefined; const out = [];
          for (const f of a) { if (!f || typeof f.path !== 'string' || !new RegExp('^' + u.id + '/[A-Za-z0-9][A-Za-z0-9._-]{0,159}$').test(f.path)) return undefined; if (out.some((x) => x.path === f.path)) continue;
            const obj = mock.ticketObjects.get(f.path); const type = String(obj ? obj.type : f.type || '').split(';')[0]; const size = obj ? obj.size : Number(f.size);
            const item = { path: f.path, name: tkClean(f.name, 120) || f.path.replace(/^.*\//, ''), type, size };
            if (TK_AUDIO.includes(type)) { const d = Math.round(Number(f.duration) * 10) / 10; if (!(size >= 0 && size <= 3145728) || !(d >= 1 && d <= 60)) return undefined; item.duration = d; }
            else if (!TK_MIME.includes(type) || !(size >= 0 && size <= 10485760)) return undefined;
            out.push(item); }
          return out; };
        // 0113: the group — active members with tickets.view <> N, deduped, the skipped (opener / assigned) left out
        const membersOf = (list, skip) => { if (list == null) return []; if (!Array.isArray(list) || list.length > 30) return null; const out = [];
          for (const id of list) { if (typeof id !== 'string') return null; if (skip.includes(id) || out.includes(id)) continue; const p = mock.profiles.find((x) => x.id === id);
            if (!p || p.status !== 'active' || hasPerm(p, 'tickets.view') === 'N') return null; out.push(id); }
          return out; };
        const namesOf = (ids) => ids.map((id) => String((mock.profiles.find((x) => x.id === id) || {}).name || '').slice(0, 60)).join('، ');
        // 0082: ticket_request_create(kind, project, input) = ticket_create as an internal request of a kind, to the kind's role unless picked
        const reqKind = path.endsWith('ticket_request_create') ? b.p_kind : null;
        if (path.endsWith('ticket_request_create')) {
          if (!['design', 'dev', 'media'].includes(reqKind)) return bad('kind');
          const KR = { design: 'ديزاينر', dev: 'مبرمج', media: 'ميديا باير' }; const i0 = b.p_input || {};
          b.p_input = Object.assign({}, i0, { type: 'internal' }, i0.assigneeRole ? {} : { assigneeRole: tkRoleOk(mock, KR[reqKind]) ? KR[reqKind] : 'مدير النظام' });
        }
        if (path.endsWith('ticket_create') || reqKind) {
          const i = b.p_input || {}; mock.ticketWrites.push({ fn: reqKind ? 'ticket_request_create' : 'ticket_create', ...(reqKind ? { kind: reqKind, project: b.p_project || null } : {}), ...JSON.parse(JSON.stringify(i)) });
          if (!['customer', 'vendor', 'internal'].includes(i.type)) return bad('type');
          const title = tkClean(i.title, 1000); if (!title || title.length > 80) return bad('title');
          const description = tkClean(i.description, 5000); if (!description) return bad('description');
          if (!TK_PRIO[i.priority]) return bad('priority'); if (!tkRoleOk(mock, i.assigneeRole)) return bad('assigneeRole');
          // 0097 (owner batch 2 decision 32): one active member who holds the role, or the whole role
          const mem = i.assigneeMember ? mock.profiles.find((x) => x.id === i.assigneeMember) : null;
          if (i.assigneeMember && (!mem || !tkRoles(mem).includes(i.assigneeRole))) return bad('assigneeMember');
          const follow = day(i.followUp); if (follow === undefined) return bad('followUp');
          const group = membersOf(i.members, [u.id, mem ? mem.id : null]); if (!group) return bad('members');
          const attachments = filesOf(i.attachments); if (!attachments) return bad('attachments');
          const rec = { id: mock.tickets.reduce((m, t) => Math.max(m, t.id), 0) + 1, type: i.type, title, description, priority: i.priority, assignee_role: i.assigneeRole, assignee_member: mem ? mem.id : null, assignee_member_name: mem ? String(mem.name).slice(0, 120) : null, members: group, order_number: null, order_id: null,
            customer: tkClean(i.customer, 80) || null, cs_customer_id: null, cs_conversation_id: null, vendor_id: null, vendor: null, reason: null, follow_up: follow, attachments, status: 'open',
            created_by: u.id, created_by_name: who.name, created_by_role: who.role, created_at: now, last_update: now, reopen_count: 0, resolution_outcome: null, resolution_note: null,
            resolved_by: null, resolved_by_name: null, resolved_at: null, closed_by: null, closed_by_name: null, closed_at: null };
          if (i.csConversationId) { if (hasPerm(u, 'cs.view') === 'N') return bad('csConversationId'); const cv = mock.cs.conversations.find((x) => x.id === i.csConversationId && (hasPerm(u, 'cs.view') === 'F' || x.assignee === u.id)); if (!cv) return bad('csConversationId'); rec.cs_conversation_id = cv.id; rec.cs_customer_id = cv.customer_id || null; }
          if (i.csCustomerId) { if (hasPerm(u, 'cs.view') === 'N' || !mock.cs.customers.some((x) => x.id === i.csCustomerId)) return bad('csCustomerId'); rec.cs_customer_id = i.csCustomerId; }
          if (i.type === 'customer') {
            rec.order_number = tkClean(i.orderId, 20) || null; if (!rec.order_number) return bad('orderId'); if (!TK_CUSTOMER.includes(i.reason)) return bad('reason'); rec.reason = i.reason;
            const o = hasPerm(u, 'orders.view') === 'F' ? mock.orders.find((x) => String(x.number) === rec.order_number || String(x.id) === rec.order_number) : null;
            if (o) { rec.order_id = Number(o.id); rec.customer = rec.customer || String(o.customer_name || '').slice(0, 80) || null;
              if (!rec.cs_customer_id && o.customer_phone && hasPerm(u, 'cs.view') !== 'N') { const cu = mock.cs.customers.find((x) => x.phone === normPhone(o.customer_phone)); if (cu) rec.cs_customer_id = cu.id; } }
          } else if (i.type === 'vendor') {
            const v = mock.vendors.find((x) => x.id === i.vendorId); if (!v) return bad('vendor'); if (!TK_VENDOR.includes(i.reason)) return bad('reason'); rec.vendor_id = v.id; rec.vendor = String(v.name).slice(0, 80); rec.reason = i.reason;
          }
          rec.kind = reqKind || null; rec.project = reqKind ? (tkClean(b.p_project, 60) || null) : null;
          mock.tickets.push(rec); ev(rec, 'event', who.name + ' أنشأ التذكرة وعيّنها لدور «' + rec.assignee_role + '»' + (mem ? ' — ' + rec.assignee_member_name : '')); if (group.length) ev(rec, 'event', who.name + ' ضاف للطلب: ' + namesOf(group)); ev(rec, 'message', description);
          return json(200, rec.id);
        }
        const tk = mock.tickets.find((t) => t.id === Number(b.p_id)); const a = b.p_args || {}; mock.ticketWrites.push({ fn: 'ticket_act', id: Number(b.p_id), action: b.p_action, ...JSON.parse(JSON.stringify(a)) });
        if (!tk || !tkSees(u, tk)) return refuse(404, 'P0002', 'ticket not found');
        const inGroup = Array.isArray(tk.members) && tk.members.includes(u.id);
        const work = isAdmin(u) || roles.includes(tk.assignee_role) || (!!tk.assignee_member && tk.assignee_member === u.id) || inGroup; const closer = isAdmin(u) || tk.created_by === u.id;
        const act = b.p_action;
        if (act === 'set_status') {
          if (!['open', 'in_progress', 'waiting'].includes(a.status)) return bad('status'); if (!work) return deny('not the role of this ticket'); if (tk.status === 'closed') return bad('closed');
          if (tk.status !== a.status) { const old = tk.status; tk.status = a.status; ev(tk, 'event', who.name + ' غيّر الحالة من «' + TK_STATUS[old] + '» إلى «' + TK_STATUS[a.status] + '»', old, a.status); }
        } else if (act === 'resolve') {
          if (!work) return deny('not the role of this ticket'); if (!TK_OUTCOMES.includes(a.outcome)) return bad('outcome'); if (tk.status === 'closed') return bad('closed');
          const note = tkClean(a.note, 1000) || null; const old = tk.status;
          Object.assign(tk, { status: 'resolved', resolution_outcome: a.outcome, resolution_note: note, resolved_by: u.id, resolved_by_name: who.name, resolved_at: now });
          ev(tk, 'event', who.name + ' حوّل التذكرة إلى «تم الحل» — ' + a.outcome + (note ? ' · ' + note : ''), old, 'resolved');
        } else if (act === 'close') {
          if (!closer) return deny('not the opener of this ticket');
          if (tk.status !== 'closed') { const old = tk.status; Object.assign(tk, { status: 'closed', closed_by: u.id, closed_by_name: who.name, closed_at: now }); ev(tk, 'event', who.name + ' قفل التذكرة نهائيًا', old, 'closed'); }
        } else if (act === 'reopen') {
          const r = tkClean(a.reason, 1000); if (!r) return bad('reason'); if (!closer) return deny('not the opener of this ticket'); if (!['resolved', 'closed'].includes(tk.status)) return bad('status');
          const old = tk.status; tk.reopen_count += 1;
          Object.assign(tk, { status: 'open', closed_by: null, closed_by_name: null, closed_at: null, resolution_outcome: null, resolution_note: null, resolved_by: null, resolved_by_name: null, resolved_at: null });
          ev(tk, 'event', who.name + ' أُعيد فتحه (×' + tk.reopen_count + ') — السبب: ' + r + ' · رجع لدور «' + tk.assignee_role + '»', old, 'open');
        } else if (act === 'update') {
          if (!work && !closer) return deny('not the role or the opener of this ticket');
          let nRole = tk.assignee_role; let nMem = tk.assignee_member || null;
          if ('assigneeRole' in a) { if (!tkRoleOk(mock, a.assigneeRole)) return bad('assigneeRole'); if (a.assigneeRole !== tk.assignee_role) { nRole = a.assigneeRole; nMem = null; } }
          if ('assigneeMember' in a) nMem = a.assigneeMember || null;
          const nm = nMem ? mock.profiles.find((x) => x.id === nMem) : null;
          if (nMem && (nMem !== tk.assignee_member || nRole !== tk.assignee_role) && (!nm || nm.status !== 'active' || !tkRoles(nm).includes(nRole))) return bad('assigneeMember');
          if (nRole !== tk.assignee_role) { const old = tk.assignee_role; tk.assignee_role = nRole; ev(tk, 'event', who.name + ' غيّر المسؤول من «' + old + '» إلى «' + nRole + '»', old, nRole); }
          if (nMem !== (tk.assignee_member || null)) { const old = tk.assignee_member_name || null; tk.assignee_member = nMem; tk.assignee_member_name = nm ? String(nm.name).slice(0, 120) : null;
            ev(tk, 'event', who.name + ' خلّى الطلب ' + (nm ? 'مع ' + tk.assignee_member_name : 'لكل دور «' + nRole + '»'), old, tk.assignee_member_name); }
          if ('priority' in a) { if (!TK_PRIO[a.priority]) return bad('priority'); if (a.priority !== tk.priority) { const old = tk.priority; tk.priority = a.priority; ev(tk, 'event', who.name + ' غيّر الأولوية من «' + TK_PRIO[old] + '» إلى «' + TK_PRIO[a.priority] + '»', old, a.priority); } }
          if ('followUp' in a) { const d = day(a.followUp); if (d === undefined) return bad('followUp'); if (d !== tk.follow_up) { const old = tk.follow_up; tk.follow_up = d; ev(tk, 'event', who.name + ' غيّر تاريخ المتابعة من «' + (old || '—') + '» إلى «' + (d || '—') + '»', old, d); } }
        } else if (act === 'add_members') {
          if (!work && !closer) return deny('not in this request'); if (tk.status === 'closed') return bad('closed');
          const have = Array.isArray(tk.members) ? tk.members : []; const add = membersOf(a.members, [tk.created_by, tk.assignee_member].concat(have)); if (!add) return bad('members');
          if (add.length) { if (have.length + add.length > 30) return bad('members'); tk.members = have.concat(add); ev(tk, 'event', who.name + ' ضاف للطلب: ' + namesOf(add)); }
        } else if (act === 'remove_member') {
          const have = Array.isArray(tk.members) ? tk.members : []; if (!a.member || !have.includes(a.member)) return bad('member');
          if (!closer && a.member !== u.id) return deny('not the opener of this ticket');
          tk.members = have.filter((x) => x !== a.member); ev(tk, 'event', a.member === u.id ? who.name + ' خرج من الطلب' : who.name + ' شال من الطلب: ' + namesOf([a.member]));
        } else if (act === 'reply') {
          let text = tkClean(a.text, 5000); if (tk.status === 'closed') return bad('closed');
          const files = filesOf(a.attachments); if (!files) return bad('attachments');
          if (!text) { if (!files.length) return bad('text'); text = files.some((f) => String(f.type).startsWith('audio/')) ? 'رسالة صوتية' : 'مرفق'; }
          ev(tk, 'message', text, null, null, files);
        } else return bad('action');
        return json(200, null);
      }
      if (method === 'POST' && path === '/rest/v1/rpc/inv_count_approve') {
        if (hasPerm(u, 'inventory.approve') !== 'F') return json(403, { code: '42501', details: null, hint: null, message: 'inventory.approve is needed' });
        const b = body(); const c = mock.inv.inv_counts.find((x) => x.id === Number(b.p_id)); if (!c || c.status !== 'open') return json(400, { code: '22023', details: null, hint: null, message: 'not an open count' });
        if (c.paused_at) return json(400, { code: '22023', details: null, hint: null, message: 'the count is paused' });
        let n = 0; const now = new Date().toISOString();
        for (const l of mock.inv.inv_count_lines.filter((x) => x.count_id === c.id && x.counted != null)) { const d = l.counted - onHand(l.lot_id); if (d) { n += 1; mock.inv.inv_moves.push({ id: mock.inv.inv_moves.reduce((k, m) => Math.max(k, m.id), 0) + 1, lot_id: l.lot_id, type: 'adjust', qty: d, label: 'تسوية جرد', reason: 'جرد', ref: 'CNT-' + c.id, note: l.note, by: u.id, at: now }); } }
        Object.assign(c, { status: 'approved', approved_by: u.id, approved_at: now }); mock.invWrites.push({ table: 'inv_counts', op: 'approve', id: c.id, adjusted: n });
        return json(200, n);
      }
      // «المتجر الإلكتروني» (SF-022): the board, one document, its history, saving, publishing and the preview key.
      // The shape is the one storefront/lib/doc-shapes.js writes for `contact` — the page draws from it and the mock
      // answers the same judgement the database would.
      // SF-023: the pages and articles — a published page, a draft, and an article missing its Arabic
      if (method === 'POST' && path === '/rest/v1/rpc/shop_pages_list') {
        if (!u || hasPerm(u, 'store.view') === 'N') return json(403, { code: '42501', message: 'no permission: store.view' });
        mock.pagesCalls = (mock.pagesCalls || 0) + 1;
        return json(200, [
          { no: 1001, path: '/', ar_path: '/ar/', title_en: 'Home', title_ar: 'الرئيسية', state: 'published', kind: 'page', updated_at: '2027-01-01T00:00:00Z' },
          { no: 1002, path: '/about-us', ar_path: '/ar/about-us', title_en: 'About us', title_ar: 'من نحن', state: 'draft', kind: 'page', updated_at: '2027-01-01T00:00:00Z' },
          { no: 1003, path: '/blog/how-we-pack/', ar_path: '/ar/blog/how-we-pack/', title_en: 'How we pack', title_ar: null, state: 'missing', kind: 'post', updated_at: '2027-01-01T00:00:00Z' },
        ]);
      }
      // SF-039: the collections and their live counts
      if (method === 'POST' && /^\/rest\/v1\/rpc\/shop_(collections_rows|collection_on)$/.test(path)) {
        const name = path.slice('/rest/v1/rpc/'.length); const b = body() || {};
        if (!u || hasPerm(u, 'store.view') === 'N') return json(403, { code: '42501', message: 'no permission: store.view' });
        mock.collCalls = mock.collCalls || [];
        mock.collCalls.push({ name, body: b });
        mock.collections = mock.collections || [
          { id: 1, slug_en: 'boho-under-1000', slug_ar: 'boho-taht-1000', name_en: 'Boho under 1,000', name_ar: 'بوهيمي بأقل من ١٠٠٠', kind: 'rule', sort: 1, is_on: true, count: 12 },
          { id: 2, slug_en: 'chosen', slug_ar: 'mokhtar', name_en: 'Chosen', name_ar: 'مختار', kind: 'hand', sort: 2, is_on: false, count: 0 },
        ];
        if (name === 'shop_collections_rows') return json(200, mock.collections);
        const one = mock.collections.find((c) => c.id === Number(b.p_id));
        if (!one) return json(200, { missing: true });
        one.is_on = !!b.p_on;
        return json(200, { id: one.id, is_on: one.is_on });
      }
      // SF-024: the selling screens — coupons, fields, and the trial (all `store.money`)
      if (method === 'POST' && /^\/rest\/v1\/rpc\/shop_(coupon_list|coupon_save|coupon_close|coupon_on|coupon_orders|field_list|field_save|field_close|try_facts)$/.test(path)) {
        const name = path.slice('/rest/v1/rpc/'.length); const b = body() || {};
        if (!u || hasPerm(u, 'store.money') !== 'F') return json(403, { code: '42501', message: 'no permission: store.money' });
        mock.sellCalls = mock.sellCalls || [];
        mock.sellCalls.push({ name, body: b });
        mock.coupons = mock.coupons || [
          { code: 'WELCOME10', kind: 'percent', amount: 10, words: ['نسبة 10%', 'لأول أوردر'], state: 'live', used: 3, uses: null, uses_each: 1, is_on: true, is_public: true, note: 'كود الترحيب' },
          { code: 'SAVE50', kind: 'cart', amount: 50, words: ['مبلغ ثابت 50 جنيه', 'من 500 جنيه'], state: 'off', used: 0, uses: 100, uses_each: null, is_on: false, is_public: false, note: null },
        ];
        mock.fields = mock.fields || [
          { id: 'f-name', kind: 'text', label_ar: 'اسم على القطعة', label_en: 'Name on the piece', required: true, price: { kind: 'none' }, is_on: true, shown: 26 },
          { id: 'f-size', kind: 'number', label_ar: 'مقاس', label_en: 'Size', required: false, price: { kind: 'add', amount: 100 }, is_on: true, shown: 8 },
        ];
        if (name === 'shop_coupon_list') return json(200, mock.coupons);
        if (name === 'shop_coupon_orders') return json(200, [{ no: '1042', day: '2027-01-01', discount: 265 }]);
        if (name === 'shop_coupon_save') {
          const doc = b.p || {};
          if (!/^[A-Z0-9_-]{3,30}$/.test(String(doc.code || '').toUpperCase())) return json(200, { bad: { path: 'code', why: 'code' } });
          const found = mock.coupons.find((c) => c.code === doc.code);
          if (found && found.used > 0) return json(200, { bad: { path: 'amount', why: 'used-code' } });
          const row = { code: doc.code, kind: doc.kind, amount: doc.amount, words: [doc.kind === 'percent' ? `نسبة ${doc.amount}%` : `مبلغ ثابت ${doc.amount} جنيه`], state: 'live', used: found ? found.used : 0, is_on: true, is_public: !!doc.is_public, note: doc.note || null };
          if (found) Object.assign(found, row); else mock.coupons.push(row);
          return json(200, { ok: true, code: row.code, state: 'live', words: row.words });
        }
        if (name === 'shop_coupon_on' || name === 'shop_coupon_close') {
          const one = mock.coupons.find((c) => c.code === b.p_code);
          const on = name === 'shop_coupon_on' ? b.p_on !== false : false;
          if (one) { one.is_on = on; one.state = on ? 'live' : 'off'; }
          return json(200, { ok: true, code: b.p_code, state: on ? 'live' : 'off' });
        }
        if (name === 'shop_coupon_close') {
          const one = mock.coupons.find((c) => c.code === b.p_code);
          if (one) { one.is_on = false; one.state = 'off'; }
          return json(200, { ok: true, code: b.p_code, state: 'off' });
        }
        if (name === 'shop_field_list') return json(200, mock.fields);
        if (name === 'shop_field_save') {
          const doc = b.p || {};
          if (!doc.label_ar && !doc.label_en) return json(200, { bad: { path: 'label_ar', why: 'required' } });
          const found = mock.fields.find((f) => f.id === doc.id);
          if (found && found.kind !== doc.kind) return json(200, { bad: { path: 'kind', why: 'kind-fixed' } });
          const row = { id: doc.id, kind: doc.kind, label_ar: doc.label_ar, label_en: doc.label_en, required: !!doc.required, price: doc.price || { kind: 'none' }, is_on: doc.is_on !== false, shown: found ? found.shown : 26 };
          if (found) Object.assign(found, row); else mock.fields.push(row);
          return json(200, { ok: true, id: row.id, shown: row.shown });
        }
        if (name === 'shop_field_close') {
          const one = mock.fields.find((f) => f.id === b.p_id);
          if (one) one.is_on = false;
          return json(200, { ok: true, id: b.p_id, is_on: false });
        }
        const isDraft = b.p_draft !== false;
        return json(200, {
          lang: 'ar',
          lines: [{ found: true, name: 'لمبة', path: '/product/lamp/', price: 2650, was: 3690, stock: 'in', varies: false,
            picked: [], fields: [], store: 'Ibtekr', days: 5, class: 'plain', owner: null, left: null }],
          coupons: {}, deposit: { usual: 50, custom: 30 },
          free: { open: false, from: 20000 },
          // المسودة بتحمل سعر شحن مختلف، عشان العمودين يبانوا مختلفين فعلاً
          shipDoc: { zones: [{ key: 'cairo', name: 'القاهرة', states: ['EG-01', 'EG-25'], cost: isDraft ? 200 : 150, plain: 0, classes: {}, sum: false }] },
          tiers: [], usedBy: null });
      }
      // SF-039: the shapes — the site default and one category exception, and a save that rewrites the row
      if (method === 'POST' && /^\/rest\/v1\/rpc\/shop_(templates_rows|put_template|layout_of)$/.test(path)) {
        const name = path.slice('/rest/v1/rpc/'.length); const b = body() || {};
        if (!u || hasPerm(u, 'store.view') === 'N') return json(403, { code: '42501', message: 'no permission: store.view' });
        mock.tplCalls = mock.tplCalls || [];
        mock.tplCalls.push({ name, body: b });
        mock.templates = mock.templates || [
          { id: 1, scope: 'site', ref: '', list_layout: 'side', product_layout: 'side', columns: 4, count: 24, show_was: true, add_button: true, updated_at: '2027-01-01T00:00:00Z' },
          { id: 2, scope: 'category', ref: '/product-category/decor/', list_layout: 'tiles', product_layout: null, columns: null, count: 12, show_was: null, add_button: null, updated_at: '2027-01-01T00:00:00Z' },
        ];
        if (name === 'shop_templates_rows') return json(200, mock.templates);
        if (name === 'shop_layout_of') return json(200, { list_layout: 'tiles', columns: 4, count: 12, show_was: true });
        const doc = b.p || {};
        if (doc.clear) {
          mock.templates = mock.templates.filter((t) => !(t.scope === doc.scope && String(t.ref).toLowerCase() === String(doc.ref || '').toLowerCase()));
          return json(200, { cleared: true, scope: doc.scope, ref: doc.ref || '' });
        }
        const found = mock.templates.find((t) => t.scope === doc.scope && String(t.ref || '').toLowerCase() === String(doc.ref || '').toLowerCase());
        const keep = { id: found ? found.id : 9, scope: doc.scope, ref: doc.ref || '', list_layout: null, product_layout: null, columns: null, count: null, show_was: null, add_button: null };
        for (const f of ['list_layout', 'product_layout', 'columns', 'count', 'show_was', 'add_button']) if (doc[f] != null) keep[f] = doc[f];
        if (found) Object.assign(found, keep); else mock.templates.push(keep);
        return json(200, keep);
      }
      // SF-026: the picture library — two rows, and a name saved where it is
      if (method === 'POST' && /^\/rest\/v1\/rpc\/shop_media_(rows|social|taken)$/.test(path)) {
        const name = path.slice('/rest/v1/rpc/'.length); const b = body() || {};
        if (!u || hasPerm(u, 'store.view') === 'N') return json(403, { code: '42501', message: 'no permission: store.view' });
        mock.mediaCalls = mock.mediaCalls || [];
        mock.mediaCalls.push({ name, body: b });
        const rows = [
          { id: 'm1', kind: 'picture', path: '/media/2027/01/bamboo-set-01-0123abcd-640.webp', url: 'https://ibtekr.club/media/2027/01/bamboo-set-01-0123abcd-640.webp', set_name: 'bamboo', alt_ar: 'طقم البامبو', alt_en: 'Bamboo set', bytes: 84210, w: 640, h: 427, at: '2027-01-01T00:00:00Z' },
          { id: 'm2', kind: 'social', path: '/media/social/6f1c2a3e-1111-4222-8333-444455556666.webp', url: 'https://ibtekr.club/media/social/6f1c2a3e-1111-4222-8333-444455556666.webp', set_name: null, alt_ar: 'صورة إنستجرام', alt_en: 'Instagram picture', bytes: 51200, w: 1080, h: 1080, at: '2027-01-01T00:00:00Z' },
        ];
        if (name === 'shop_media_rows') {
          const q = String((b.p && b.p.q) || '').toLowerCase();
          return json(200, q ? rows.filter((r) => r.path.includes(q) || String(r.alt_ar).includes(q) || String(r.alt_en).toLowerCase().includes(q)) : rows);
        }
        if (name === 'shop_media_social') return json(200, rows.filter((r) => r.kind === 'social'));
        const p = b.p || {};
        return json(200, { id: 'm1', path: p.path, url: p.url, alt_ar: p.alt_ar, alt_en: p.alt_en, bytes: p.bytes, w: p.w, h: p.h });
      }
      if (method === 'POST' && /^\/rest\/v1\/rpc\/shop_(board|doc|doc_save|publish|history_of|restore|preview_open)$/.test(path)) {
        const name = path.slice('/rest/v1/rpc/'.length); const b = body();
        const kind = String(b.p_kind || 'contact'); const key = String(b.p_key || '');
        const CONTACT_SHAPE = { both: { whatsapp: { t: 'words', label: 'واتساب', req: true, max: 20 }, phone: { t: 'words', label: 'تليفون', max: 20 }, mail: { t: 'words', label: 'إيميل', max: 120 } }, en: { hours: { t: 'rich', label: 'Opening hours', max: 600 } }, ar: { hours: { t: 'rich', label: 'المواعيد', max: 600 } } };
        const LOOK_SHAPE = { both: { brand_default: { t: 'color', label: 'الأخضر الأساسي', req: true }, brand_hover: { t: 'color', label: 'الأخضر عند اللمس', req: true }, mark: { t: 'color', label: 'لون الأزرار', req: true }, mark_hover: { t: 'color', label: 'لون الأزرار عند اللمس', req: true }, bg_base: { t: 'color', label: 'خلفية الصفحة', req: true }, bg_tint: { t: 'color', label: 'الخلفية الثانية', req: true }, text_primary: { t: 'color', label: 'لون الكلام', req: true }, text_on_brand: { t: 'color', label: 'الكلام فوق الأخضر', req: true }, radius: { t: 'choice', of: ['sharp', 'soft', 'round', 'pill'], label: 'استدارة الزراير' }, badge: { t: 'choice', of: ['circle', 'rect', 'none'], label: 'الشارة' } }, en: {}, ar: {} };
        const TEXTS_SHAPE = { both: {}, en: { list: { t: 'list', max: 400, each: { key: { t: 'words', req: true, max: 80 }, text: { t: 'rich', max: 600 } } } }, ar: { list: { t: 'list', max: 400, each: { key: { t: 'words', req: true, max: 80 }, text: { t: 'rich', max: 600 } } } } };
        const PAGE_SHAPE = { both: { path: { t: 'words', req: true, max: 200 }, image: { t: 'pic' } }, en: { title: { t: 'words', max: 120 }, name: { t: 'words', max: 120 }, seo_description: { t: 'words', max: 160 }, blocks: { t: 'blocks' } }, ar: { title: { t: 'words', max: 120 }, name: { t: 'words', max: 120 }, seo_description: { t: 'words', max: 160 }, blocks: { t: 'blocks' } } };
        const MENUS_SHAPE = { both: {}, en: { items: { t: 'list', max: 40, each: { label: { t: 'words', req: true, max: 40 }, to: { t: 'link', req: true }, hide: { t: 'choice', of: ['none', 'mobile', 'desktop'] }, sub: { t: 'list', max: 40, each: { label: { t: 'words', req: true, max: 40 }, to: { t: 'link', req: true }, hide: { t: 'choice', of: ['none', 'mobile', 'desktop'] } } } } } }, ar: { items: { t: 'list', max: 40, each: { label: { t: 'words', req: true, max: 40 }, to: { t: 'link', req: true }, hide: { t: 'choice', of: ['none', 'mobile', 'desktop'] } } } } };
        const SHOP_LOOK = { both: { brand_default: '#005642', brand_hover: '#054b39', mark: '#c39e57', mark_hover: '#b28f4d', bg_base: '#fff7ef', bg_tint: '#f0e5cf', text_primary: '#2e2a1b', text_on_brand: '#fff7ef', radius: 'soft', badge: 'circle' }, en: {}, ar: {} };
        const rows60 = (lang) => Array.from({ length: 60 }, (_, i) => ({ label: (lang === 'ar' ? 'قسم ' : 'Section ') + (i + 1), to: (lang === 'ar' ? '/ar/shop/s' : '/shop/s') + (i + 1) + '/', hide: i % 7 === 0 ? 'mobile' : 'none' }));
        mock.shop = mock.shop || { docs: { 'contact|': { live: { both: { whatsapp: '201000000000', mail: 'hi@ibtekr.club' }, ar: { hours: 'السبت للخميس، 10 لـ 6' }, en: { hours: 'Sat to Thu, 10 to 6' } }, draft: null, version: 1 },
          'look|': { live: SHOP_LOOK, draft: null, version: 1 },
          'texts|': { live: { both: {}, en: { list: [] }, ar: { list: [] } }, draft: null, version: 1 },
          'page|1002': { live: { both: { path: '/about-us' }, en: { title: 'About us', name: 'About us', seo_description: 'Who we are', blocks: [{ kind: 'prose', title: 'About us', rich: 'We pack by hand.' }, { kind: 'products', ask: 'under 500' }] }, ar: { title: 'من نحن', name: 'من نحن', seo_description: 'إحنا مين', blocks: [{ kind: 'prose', title: 'من نحن', rich: 'بنغلّف بإيدينا.' }, { kind: 'products', ask: 'under 500' }] } }, draft: null, version: 3 },
          'page|new': { live: null, draft: null, version: 0 },
          'menus|': { live: { both: {}, en: { items: (opts && opts.shopMenus60) ? rows60('en') : [{ label: 'Shop', to: '/shop/', hide: 'none' }] }, ar: { items: (opts && opts.shopMenus60) ? rows60('ar') : [{ label: 'المتجر', to: '/ar/shop/', hide: 'none' }] } }, draft: null, version: 1 } }, history: [] };
        const rowOf = (k2, key2) => (mock.shop.docs[k2 + '|' + key2] = mock.shop.docs[k2 + '|' + key2] || { live: null, draft: null, version: 0 });
        const permOf = () => (u && hasPerm(u, 'store.money')) || 'N';
        if (name === 'shop_board') return permOf() === 'N' ? json(403, { code: '42501', message: 'no permission: store.view' })
          : json(200, { live: false, last: mock.shop.history[0] || null, today: 3,
            drafts: Object.entries(mock.shop.docs).filter(([, d]) => d.draft).map(([kk, d]) => ({ kind: kk.split('|')[0], key: kk.split('|')[1], at: d.draft_at || null })) });
        if (name === 'shop_doc') { (mock.docCalls = mock.docCalls || []).push({ kind, key }); const r = rowOf(kind, key);
          if (kind === 'shipping' && !r.live) r.live = { zones: [{ key: 'cairo', name: 'القاهرة والجيزة', states: ['EG-01', 'EG-25'], cost: 150, plain: 0, classes: {}, sum: false }] }; return permOf() === 'N' ? json(403, { code: '42501', message: 'no permission' }) : json(200, Object.assign({ kind, key, shape: kind === 'contact' ? CONTACT_SHAPE : kind === 'look' ? LOOK_SHAPE : kind === 'menus' ? MENUS_SHAPE : kind === 'texts' ? TEXTS_SHAPE : kind === 'page' ? PAGE_SHAPE : (kind === 'shipping') ? { both: { free_from: { t: 'number', label: 'الشحن المجاني من مبلغ' } }, en: {}, ar: {} }
      : (kind === 'checkout') ? { both: { call: { t: 'words', label: 'هنكلّمك خلال', max: 80 } }, en: {}, ar: {} } : null }, r)); }
        if (name === 'shop_history_of') return json(200, mock.shop.history.slice(0, 50));
        if (name === 'shop_doc_save') {
          (mock.docSaves = mock.docSaves || []).push({ name, body: b, kind, key });
          const r = rowOf(kind, key); if (permOf() !== 'F') return json(403, { code: '42501', message: 'no permission' });
          if (Number(b.p_version) !== r.version) return json(200, { stale: true });
          r.draft = b.p_draft; r.draft_at = new Date().toISOString(); r.version += 1; return json(200, { version: r.version });
        }
        if (name === 'shop_publish') {
          const r = rowOf(kind, key); if (permOf() !== 'F') return json(403, { code: '42501', message: 'no permission' });
          if (Number(b.p_version) !== r.version) return json(200, { stale: true });
          if (!r.draft) return json(200, { nothing: true });
          r.live = r.draft; r.draft = null; r.version += 1;
          mock.shop.history.unshift({ id: mock.shop.history.length + 1, kind, key, version: r.version, at: new Date().toISOString(), by: u && u.id, why: b.p_why || '' });
          return json(200, { version: r.version });
        }
        if (name === 'shop_restore') { const h = mock.shop.history.find((x) => x.id === Number(b.p_history)); if (!h) return json(400, { code: '22023', message: 'no such history' }); const r = rowOf(h.kind, h.key); r.draft = h.live; r.version += 1; return json(200, { version: r.version }); }
        if (name === 'shop_preview_open') return json(200, { token: 'a'.repeat(64), dies_at: new Date(Date.now() + 1800000).toISOString() });
      }
      // «عقل السيستم» (system-map.js): the last hour's sync runs from the site — the admin reads them; none here unless mock.wooSyncLog
      if (method === 'GET' && path === '/rest/v1/woo_sync_log') return u && u.role_id === 'admin' ? json(200, (mock.wooSyncLog || []).slice(0, 3)) : json(200, []);
      const csT = /^\/rest\/v1\/(cs_customers|cs_customer_notes|cs_rating_overrides|cs_team_ratings|cs_conversations|cs_messages|cs_segments|cs_campaigns|cs_channels|cs_contacts|cs_campaign_recipients|cs_posts|cs_templates|cs_quick_replies|cs_auto_rules|cs_auto_runs)$/.exec(path);
      if (csT) {
        if (mock.csDown) return json(503, { message: 'mock: cs down' });
        const t = csT[1]; const refuse = (status, code, message) => json(status, { code, details: null, hint: null, message });
        const view = hasPerm(u, 'cs.view'); const reply = hasPerm(u, 'cs.reply') === 'F'; const manage = hasPerm(u, 'cs.manage') === 'F';
        const STORE = { cs_customers: 'customers', cs_customer_notes: 'notes', cs_rating_overrides: 'overrides', cs_team_ratings: 'teamRatings', cs_conversations: 'conversations', cs_messages: 'messages', cs_segments: 'segments', cs_campaigns: 'campaigns', cs_channels: 'channels', cs_contacts: 'contacts', cs_campaign_recipients: 'recipients', cs_posts: 'posts', cs_templates: 'templates', cs_quick_replies: 'quick', cs_auto_rules: 'rules', cs_auto_runs: 'autoRuns' };
        const rows = mock.cs[STORE[t]] || (mock.cs[STORE[t]] = []);
        const now = new Date().toISOString(); const single = /vnd\.pgrst\.object\+json/.test(hd.accept || '');
        const convVisible = (id) => { const v0 = mock.cs.conversations.find((v) => v.id === id); if (v0 && v0.seg === 'team') return isAdmin(u); // 0215: the team's threads — the admin's only
          return view === 'F' || (view === 'P' && !!v0 && v0.assignee === u.id); };
        const visible = (r) => (view === 'N' ? false : t === 'cs_conversations' ? convVisible(r.id) : t === 'cs_messages' ? r.kind !== 'gone' && convVisible(r.conversation_id) : true); // 0272: a deleted message's trace is nobody's to read
        // the horizontal filters the adapter sends
        const filters = [...url.searchParams].filter(([k]) => !NOT_FILTERS.has(k));
        const one = ([k, v]) => {
          if (k === 'or') { const m = /^\(status\.neq\.([^,]+),updated_at\.gte\.(.+)\)$/.exec(v); if (!m) return null; const T = Date.parse(m[2]); return (r) => r.status !== m[1] || (r.updated_at && Date.parse(r.updated_at) >= T); }
          if (v.startsWith('eq.')) return (r) => String(r[k]) === v.slice(3);
          if (/^in\.\(.*\)$/.test(v)) { const set = v.slice(4, -1).split(',').map((x) => x.replace(/^"(.*)"$/, '$1')); return (r) => set.includes(String(r[k])); }
          return null;
        };
        const fns = filters.map(one); if (fns.some((f) => !f)) return refuse(400, 'PGRST100', 'mock: unsupported filter on ' + t + ': ' + filters.map((f) => f.join('=')).join('&'));
        const match = (r) => fns.every((f) => f(r));
        const NO_READ = { cs_customers: ['phone'], cs_campaigns: ['test_phone'], cs_campaign_recipients: ['phone'] }; // the columns never granted to a member
        const strip = (r) => { const o = { ...r }; (NO_READ[t] || []).forEach((k) => { delete o[k]; }); if (t === 'cs_channels') delete o.meta; return o; };
        const asked = (url.searchParams.get('select') || '*').split(',').map((x) => x.trim());
        if (!asked.includes('*') && asked.some((c) => (NO_READ[t] || []).includes(c))) return refuse(401, '42501', 'permission denied for table ' + t);
        const pick = (r) => (asked.includes('*') ? strip(r) : Object.fromEntries(asked.map((c) => [c, r[c] === undefined ? null : r[c]])));
        if (method === 'GET') { const all = rows.filter(visible).filter(match); const out = pageOf(all, url.searchParams).map(pick);
          if (/count=exact/.test(hd.prefer || '')) { const off = Number(url.searchParams.get('offset')) || 0; return route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'application/json', 'content-range': (out.length ? off + '-' + (off + out.length - 1) : '*') + '/' + all.length, 'access-control-expose-headers': 'content-range' }, body: JSON.stringify(out) }); }
          return json(200, single ? out[0] || null : out); }
        if (['cs_channels', 'cs_contacts', 'cs_campaign_recipients', 'cs_auto_runs'].includes(t)) return refuse(401, '42501', 'permission denied for table ' + t);
        const AUTO_T = ['cs_templates', 'cs_quick_replies', 'cs_auto_rules']; // 0058: cs.manage writes; used / runs are the server's
        const b = body(); const rowIn = Array.isArray(b) ? b[0] : b;
        const deny = () => refuse(401, '42501', 'new row violates row-level security policy for table "' + t + '"');
        const returning = (list) => { const prefer = hd.prefer || ''; const out = list.filter(visible).map(pick); return /return=representation/.test(prefer) || url.searchParams.has('select') ? json(method === 'POST' ? 201 : 200, single ? out[0] || null : out) : empty(204); };
        if (method === 'POST') {
          csSeq += 1; const uid = () => (t === 'cs_customers' || t === 'cs_conversations' || t === 'cs_segments' || t === 'cs_campaigns' ? 'c' + t.slice(3, 4) + '000000-0000-4000-8000-' + String(csSeq).padStart(12, '0') : csSeq);
          if (t === 'cs_customers') {
            if (!manage) return deny();
            if (!['manual', 'import'].includes(rowIn.created_from || 'manual')) return refuse(403, '42501', 'a member adds a customer as manual or import');
            if (rowIn.phone != null && !/^\d{6,15}$/.test(rowIn.phone)) return refuse(400, '23514', 'cs_customers_phone_check');
            if (rowIn.phone != null && rows.some((r) => r.phone === rowIn.phone)) return refuse(409, '23505', 'duplicate key value violates unique constraint "cs_customers_phone_key"');
            if (!String(rowIn.name || '').trim()) return refuse(400, '23514', 'cs_customers_name_check');
            const rec = { id: uid(), phone: rowIn.phone ?? null, name: rowIn.name, ig: rowIn.ig ?? null, city: rowIn.city ?? null, province: rowIn.province ?? null, address: rowIn.address ?? null, address2: rowIn.address2 ?? null, mood: rowIn.mood ?? null, tags: rowIn.tags ?? [], consent: rowIn.consent ?? true, auto_consent: rowIn.auto_consent ?? true, source: rowIn.source ?? null, created_from: rowIn.created_from || 'manual', blocked_at: null, blocked_by: null, merged_into: null, created_by: u.id, created_at: now, updated_at: null };
            rows.push(rec); const { phone, ...logged } = rowIn; mock.csWrites.push({ table: t, op: 'insert', ...logged }); return returning([rec]);
          }
          if (t === 'cs_conversations') {
            if (!reply) return deny();
            if (rowIn.external_id != null || rowIn.seg === 'comments' || rowIn.last_in_at != null) return refuse(403, '42501', 'a member opens a plain conversation: no channel thread, no comment');
            if (rowIn.seg === 'team' && !isAdmin(u)) return refuse(403, '42501', 'new row violates row-level security policy for table "cs_conversations"'); // 0215
            { // 0215 cs_conv_channel_ok: a WhatsApp number takes the threads of its own kind only
              const chId = rowIn.channel || (rowIn.seg === 'vendors' ? 'wa2' : 'wa1'); const waId = /^wa[1-9][0-9]?$/.test(String(chId)); const chRow = waId ? mock.cs.channels.find((c) => c.id === chId) : null;
              if (waId && (!chRow || (chRow.audience === 'both' ? !['customers', 'vendors'].includes(rowIn.seg) : chRow.audience !== rowIn.seg))) return refuse(403, '42501', 'new row violates row-level security policy for table "cs_conversations"');
            }
            if (!['customers', 'vendors', 'team'].includes(rowIn.seg) || (rowIn.seg === 'vendors' ? !rowIn.vendor_id || rowIn.customer_id : rowIn.seg === 'team' ? rowIn.customer_id || rowIn.vendor_id : rowIn.vendor_id || rowIn.member_id)) return refuse(400, '23514', 'cs_conversations_party');
            const rec = { id: uid(), seg: rowIn.seg, platform: rowIn.platform || 'whatsapp', channel: rowIn.channel || 'wa1', customer_id: rowIn.customer_id ?? null, vendor_id: rowIn.vendor_id ?? null, member_id: rowIn.member_id ?? null, handle: rowIn.handle ?? null, external_id: null, status: rowIn.status || 'جديدة', assignee: rowIn.assignee ?? null, outcome: rowIn.outcome ?? null, tags: rowIn.tags ?? [], last_in_at: null, last_out_at: null, waiting_since: null, unread: 0, snoozed_until: rowIn.snoozed_until ?? null, closed_at: null, closed_by: null, created_by: u.id, created_at: now, updated_at: null };
            rows.push(rec); mock.csWrites.push({ table: t, op: 'insert', ...rowIn }); return returning([rec]);
          }
          if (t === 'cs_messages') {
            if (!reply || !convVisible(rowIn.conversation_id)) return deny();
            if (!['note', 'event', 'out'].includes(rowIn.kind)) return refuse(403, '42501', 'incoming and automatic messages are written by the server');
            if (!String(rowIn.text || '').trim() || String(rowIn.text).length > 4000) return refuse(400, '23514', 'cs_messages_text_check');
            const rec = { id: 'd1000000-0000-4000-8000-' + String(csSeq).padStart(12, '0'), conversation_id: rowIn.conversation_id, kind: rowIn.kind, text: rowIn.text, author: u.id, external_id: null, delivery: rowIn.kind === 'out' ? 'queued' : null, meta: rowIn.meta ?? {}, created_at: now };
            rows.push(rec); const v = mock.cs.conversations.find((x) => x.id === rec.conversation_id); if (v) { v.updated_at = now; if (rec.kind === 'out') { v.last_out_at = now; v.waiting_since = null; } }
            mock.csWrites.push({ table: t, op: 'insert', conversation_id: rec.conversation_id, kind: rec.kind, meta: rec.meta }); return returning([rec]);
          }
          if (t === 'cs_customer_notes' || t === 'cs_rating_overrides' || t === 'cs_team_ratings') {
            if (!reply) return deny();
            if (t === 'cs_rating_overrides' && !(rowIn.stars >= 1 && rowIn.stars <= 5 && String(rowIn.reason || '').trim())) return refuse(400, '23514', 'cs_rating_overrides check');
            if (t === 'cs_team_ratings' && !(rowIn.sat >= 1 && rowIn.sat <= 5 && rowIn.manners >= 1 && rowIn.manners <= 5)) return refuse(400, '23514', 'cs_team_ratings check');
            const rec = { id: csSeq, ...rowIn, ...(t === 'cs_customer_notes' ? { author: u.id } : { by_user: u.id }), at: now };
            rows.push(rec); const { text, note, ...logged } = rowIn; mock.csWrites.push({ table: t, op: 'insert', ...logged }); return returning([rec]);
          }
          if (AUTO_T.includes(t)) {
            if (!manage) return deny();
            if ('used' in rowIn || 'runs' in rowIn || 'last_run_at' in rowIn) return refuse(401, '42501', 'permission denied for table ' + t);
            if (t === 'cs_templates' && rowIn.quick_key && rows.some((r) => r.quick_key === rowIn.quick_key)) return refuse(409, '23505', 'duplicate key value violates unique constraint "cs_templates_quick_key_idx"');
            if (t === 'cs_quick_replies' && rows.some((r) => r.key === rowIn.key)) return refuse(409, '23505', 'duplicate key value violates unique constraint "cs_quick_replies_key_key"');
            if (t === 'cs_auto_rules' && rowIn.action === 'send' && !rowIn.template_id && rowIn.event !== 'afterhours') return refuse(400, '23514', 'cs_auto_rules_action_target');
            const defaults = t === 'cs_templates' ? { lib: 'customers', cat: 'متابعة', tone: 'brand', trig_kind: 'manual', trig_on: [], trig_when: 'فورًا', channels: 'كل القنوات', quick_key: null, wa_template: null, wa_vars: [], used: 0, active: true }
              : t === 'cs_quick_replies' ? {} : { grp: null, event_to: null, conds: [], action: 'send', template_id: null, role_id: null, tag: null, delay_min: 0, once: true, ticket_if_silent: false, enabled: false, runs: 0, last_run_at: null };
            const rec = Object.assign(defaults, rowIn, { id: 'c' + t.slice(3, 4) + '000000-0000-4000-8000-' + String(csSeq).padStart(12, '0'), created_by: u.id, created_at: now, updated_by: u.id, updated_at: now });
            rows.push(rec); const { body: _b, text: _t, ...logged } = rowIn; mock.csWrites.push({ table: t, op: 'insert', ...logged }); return returning([rec]);
          }
          if (t === 'cs_segments' || t === 'cs_campaigns') {
            if (!manage) return deny();
            if (t === 'cs_segments' && rows.some((r) => r.name.trim().toLowerCase() === String(rowIn.name || '').trim().toLowerCase())) return refuse(409, '23505', 'duplicate key value violates unique constraint "cs_segments_name_idx"');
            if (t === 'cs_campaigns' && !['مسودة', 'مجدولة'].includes(rowIn.status || 'مسودة')) return refuse(403, '42501', 'a member saves a draft or a schedule');
            const rec = Object.assign(t === 'cs_segments' ? { min_total: null, min_orders: null, moods: [], last_kind: null, last_from: null, last_to: null, ranges: {}, include_unrated: false, add_ids: [], remove_ids: [], filters: {} } : { segment_id: null, channel: 'wa1', body: null, image_path: null, discount_code: null, scheduled_at: null, cap_per_day: 300, min_delay_s: 20, test_phone: null, status: 'مسودة', exclude_ids: [], skip_open_orders: true, run_from: null, size: 0 }, rowIn, { id: uid(), stats: {}, created_by: u.id, created_at: now, updated_at: null });
            if (t === 'cs_segments') delete rec.stats;
            rows.push(rec); const { test_phone, ...logged } = rowIn; mock.csWrites.push({ table: t, op: 'insert', ...logged }); return returning([rec]);
          }
        }
        if (method === 'PATCH') {
          const targets = rows.filter(visible).filter(match);
          const LIGHT = ['mood', 'tags']; const CONV_OK = ['status', 'assignee', 'tags', 'outcome', 'snoozed_until', 'unread'];
          const may = (r) => (t === 'cs_customers' ? (reply || manage) : t === 'cs_conversations' ? reply : manage);
          const list = targets.filter(may); if (!list.length) return returning([]);
          for (const r of list) {
            if (t === 'cs_customers') {
              if (['phone', 'created_from', 'created_by', 'created_at', 'merged_into'].some((k) => k in b)) return refuse(401, '42501', 'permission denied for table cs_customers');
              if (Object.keys(b).some((k) => !LIGHT.includes(k)) && !manage) return refuse(403, '42501', 'cs.manage = F is required to edit a customer (cs.reply changes mood and tags only)');
              if ('blocked_at' in b) b.blocked_by = b.blocked_at ? u.id : null;
            }
            if (t === 'cs_conversations') {
              if (Object.keys(b).some((k) => !CONV_OK.includes(k))) return refuse(403, '42501', 'only the status, assignee, tags, outcome, snooze and read state of a conversation can be changed here');
              if (b.status === 'اتحلت' && r.status !== 'اتحلت') { b.closed_at = now; b.closed_by = u.id; } else if (b.status && b.status !== 'اتحلت') { b.closed_at = null; b.closed_by = null; }
            }
            if (AUTO_T.includes(t) && ('used' in b || 'runs' in b || 'last_run_at' in b || 'created_by' in b)) return refuse(401, '42501', 'permission denied for table ' + t);
            if (t === 'cs_campaigns') { const stop = r.status === 'شغالة' && b.status === 'متوقفة'; if (['شغالة', 'خلصت'].includes(r.status) && ['status', 'body', 'segment_id'].some((k) => k in b && b[k] !== r[k] && !(stop && k === 'status'))) return refuse(403, '42501', 'a running or finished campaign is not edited'); if (r.status === 'متوقفة' && b.status === 'مجدولة') { b.run_from = now; const { stopped, ...left } = r.stats || {}; r.stats = left; } if (b.status && !['مسودة', 'مجدولة', 'متوقفة'].includes(b.status)) return refuse(403, '42501', 'a member sets draft, scheduled or paused'); delete b.stats; }
            Object.assign(r, b, { updated_at: now }); const { phone, test_phone, ...logged } = b; mock.csWrites.push({ table: t, op: 'update', id: r.id, ...logged });
          }
          return returning(list);
        }
        if (method === 'DELETE') {
          if (!['cs_segments', 'cs_campaigns', 'cs_templates', 'cs_quick_replies', 'cs_auto_rules'].includes(t)) return refuse(401, '42501', 'permission denied for table ' + t);
          if (t === 'cs_templates' && manage) { const used = rows.filter(visible).filter(match).find((r) => mock.cs.rules.some((x) => x.template_id === r.id)); if (used) return refuse(409, '23503', 'update or delete on table "cs_templates" violates foreign key constraint "cs_auto_rules_template_id_fkey"'); }
          const list = rows.filter(visible).filter(match).filter(() => manage).filter((r) => t !== 'cs_campaigns' || r.status === 'مسودة');
          list.forEach((r) => { rows.splice(rows.indexOf(r), 1); mock.csWrites.push({ table: t, op: 'delete', id: r.id }); if (t === 'cs_segments') mock.cs.campaigns.forEach((k) => { if (k.segment_id === r.id) k.segment_id = null; }); });
          return returning(list);
        }
      }
      // cs_customers_list (0034): every customer not merged with the figures from the seeded orders of the same normalised phone
      // (deleted orders left out), the chat figures, the ratings (customer_ratings + cs_team_ratings), the latest override, the
      // last five orders; the phone masked without sensitive.customer_phone; the orders' figures only with orders.view; cs.view N → 42501
      if (method === 'POST' && path === '/rest/v1/rpc/cs_customers_list') {
        if (mock.csDown) return json(503, { message: 'mock: cs down' });
        if (hasPerm(u, 'cs.view') === 'N') return json(403, { code: '42501', details: null, hint: null, message: 'cs.view is needed' });
        const full = isAdmin(u) || hasPerm(u, 'sensitive.customer_phone') === 'F'; const ov = hasPerm(u, 'orders.view') !== 'N';
        const OPEN = ['جاري التنفيذ', 'جاهز للشحن', 'قيد الشحن']; const DEAD = ['ملغي', 'فشل', 'استرجاع']; const r1 = (xs) => (xs.length ? Math.round(xs.reduce((a, x) => a + x, 0) / xs.length * 10) / 10 : null);
        const out = mock.cs.customers.filter((c) => !c.merged_into).map((c) => {
          const os = c.phone && ov ? mock.orders.filter((o) => !o.deleted_at && normPhone(o.customer_phone) === c.phone).sort((a, b) => (a.placed_at < b.placed_at ? 1 : -1)) : [];
          const live = os.filter((o) => !DEAD.includes(o.status)); const convs = mock.cs.conversations.filter((v) => v.customer_id === c.id);
          const rates = (ov ? mock.ratings.filter((x) => os.some((o) => Number(o.id) === Number(x.order_id))) : []).concat(mock.cs.teamRatings.filter((x) => x.customer_id === c.id));
          const o1 = mock.cs.overrides.filter((x) => x.customer_id === c.id).sort((a, b) => (a.at < b.at ? 1 : -1))[0];
          const lastConv = convs.map((v) => v.updated_at || v.created_at).sort().pop() || null; const lastOrder = os[0] ? os[0].placed_at : null;
          return { id: c.id, phone: c.phone == null ? null : full ? c.phone : maskPhone(c.phone), name: c.name, ig: c.ig, city: c.city, province: c.province, address: c.address, address2: c.address2, mood: c.mood, tags: c.tags, consent: c.consent, auto_consent: c.auto_consent, source: c.source, created_from: c.created_from, blocked_at: c.blocked_at, merged_into: c.merged_into, created_at: c.created_at,
            orders: live.length, total: live.reduce((a, o) => a + Number(o.total || 0), 0), last_order_at: lastOrder, refused: os.filter((o) => o.status === 'فشل').length, returned: os.filter((o) => o.status === 'استرجاع').length,
            open_complaints: convs.filter((v) => v.status !== 'اتحلت' && (v.tags || []).includes('شكوى')).length, late_open: os.filter((o) => OPEN.includes(o.status) && Date.parse(o.placed_at) < Date.now() - 11 * 864e5).length,
            conversations: convs.length, last_active_at: [lastConv, lastOrder, c.created_at].filter(Boolean).sort().pop(), rating_sat: r1(rates.map((x) => Number(x.sat))), rating_manners: r1(rates.map((x) => Number(x.manners))), rating_count: rates.length,
            override_stars: o1 ? o1.stars : null, override_reason: o1 ? o1.reason : null, order_list: os.slice(0, 5).map((o) => ({ id: o.id, status: o.status, total: Number(o.total || 0), placed_at: o.placed_at })) };
        });
        return json(200, out);
      }
      // cs_customers_more (0199 — Safwat 2 Dec, his drawing of the customers): per customer what his orders say of him — the payment
      // kinds, the confirmations and the sources (order_pay_kind / order_source_kind), kinds only; cs.view N → 42501, without orders.view
      // nothing. `mock.csMoreOff` = before the migration (the function is not there)
      if (method === 'POST' && path === '/rest/v1/rpc/cs_customers_more') {
        if (mock.csMoreOff) return json(404, { code: 'PGRST202', details: null, hint: null, message: 'Could not find the function public.cs_customers_more without parameters in the schema cache' });
        if (hasPerm(u, 'cs.view') === 'N') return json(403, { code: '42501', details: null, hint: null, message: 'cs.view is needed' });
        if (hasPerm(u, 'orders.view') === 'N') return json(200, []);
        const payKind = (m) => { const x = String(m || '').toLowerCase().trim(); return !x ? null : x === 'cod' ? 'cod' : x.includes('souhoola') ? 'souhoola' : x.includes('installment') ? 'installments' : x.includes('-uig-') || x.includes('wallet') ? 'wallet' : x.startsWith('paymob') || x.includes('card') || x.includes('migs') ? 'card' : 'other'; };
        const srcKind = (o) => { const x = String(o.utm_source || '').toLowerCase().replace(/\+/g, ' '); const t = String(o.attr_type || '').toLowerCase(); const pf = String(o.ad_platform || '').toLowerCase();
          return t === 'organic' ? 'organic' : x.includes('tiktok') || pf === 'tiktok' ? 'tiktok' : x.includes('snap') ? 'snapchat' : ['x', 'twitter', 't.co', 'x.com'].includes(x) || x.includes('twitter') ? 'x' : x.includes('whatsapp') || x.startsWith('wa.me') ? 'whatsapp'
            : (x === 'ig' || x.includes('instagram')) && !x.includes('facebook') ? 'instagram' : x.includes('facebook') || /^(fb|meta)([^a-z]|$)/.test(x) || pf === 'meta' ? 'facebook' : x.includes('google') || pf === 'google' ? 'google' : 'site'; };
        const uniq = (l) => [...new Set(l.filter(Boolean))].sort();
        return json(200, mock.cs.customers.filter((c) => !c.merged_into && c.phone).map((c) => { const os = mock.orders.filter((o) => !o.deleted_at && normPhone(o.customer_phone) === c.phone); if (!os.length) return null;
          return { id: c.id, payments: uniq(os.map((o) => payKind(o.payment_method))), confirms: uniq(os.map((o) => (o.confirm === 'مؤكد بعربون' ? 'deposit' : o.confirm === 'مؤكد بدون عربون' ? 'nodeposit' : null))), sources: uniq(os.map(srcKind)) }; }).filter(Boolean));
      }
      // cs_customers_bosta (0284 — Safwat 22 Dec): the customers' latest Bosta success rate (cs.view; the rate, never the phone) from each
      // customer's own bosta_rate* fields; `mock.csBostaOff` = before the migration
      if (method === 'POST' && path === '/rest/v1/rpc/cs_customers_bosta') {
        if (mock.csBostaOff) return json(404, { code: 'PGRST202', details: null, hint: null, message: 'Could not find the function public.cs_customers_bosta without parameters in the schema cache' });
        if (hasPerm(u, 'cs.view') === 'N') return json(403, { code: '42501', details: null, hint: null, message: 'cs.view is needed' });
        return json(200, mock.cs.customers.filter((c) => !c.merged_into && c.bosta_rate_at).map((c) => ({ id: c.id, rate: c.bosta_rate ?? null, state: c.bosta_rate_state ?? null, trend: c.bosta_rate_trend ?? null, at: c.bosta_rate_at })));
      }
      // 0285 (2026-12-22-campaign-safety.md): who still waits for an order — any order not finished whose shipment was not delivered
      const campOpen = () => { const DONE = ['مكتمل', 'ملغي', 'استرجاع', 'فشل']; const got = new Set(((mock.ship && mock.ship.track) || []).filter((t) => t.stage === 'delivered' && !t.vendor_id).map((t) => Number(t.order_id)));
        return mock.cs.customers.filter((c) => !c.merged_into && c.phone && mock.orders.some((o) => !o.deleted_at && normPhone(o.customer_phone) === c.phone && !DONE.includes(o.status) && !got.has(Number(o.id)))).map((c) => c.id); };
      // … and what the campaigns page reads: is the sending on, the safety settings, each campaigns' number's pace; who waits, who got one
      // and when, who wrote to us (cs.manage); the orders after a message (orders.view). mock.campPace / mock.campOrders by a test;
      // mock.campOff = before 0285 (the function is not there)
      if (method === 'POST' && path === '/rest/v1/rpc/cs_campaign_info') {
        if (mock.campOff) return json(404, { code: 'PGRST202', details: null, hint: null, message: 'Could not find the function public.cs_campaign_info without parameters in the schema cache' });
        if (hasPerm(u, 'cs.view') === 'N') return json(403, { code: '42501', details: null, hint: null, message: 'cs.view is needed' });
        const set = (k) => (mock.settings.find((x) => x.section === k) || {}).data || null; const cs = set('cs') || {}; const GOT = ['sent', 'delivered', 'read', 'replied', 'ordered']; (mock.campInfo = mock.campInfo || []).push(u.id);
        const out = { live: !!(cs.live && cs.live.campaigns === true), safety: set('campaign_safety'), pace: Object.fromEntries(mock.cs.channels.filter((c) => /^wa/.test(c.id) && c.audience === 'customers' && c.campaigns).map((c) => [c.id, { day: 0, hour: 0, hour_at: null, sent_at: null, last_id: null, last_at: null, last_bad: false, claimed_at: null, by: {}, ...((mock.campPace || {})[c.id] || {}) }])) };
        if (isAdmin(u) || hasPerm(u, 'cs.manage') === 'F') Object.assign(out, { open: campOpen(), recent: Object.fromEntries((mock.cs.recipients || []).filter((r) => GOT.includes(r.status) && r.at).sort((a, b) => (a.at < b.at ? -1 : 1)).map((r) => [r.customer_id, r.at])),
          wrote: [...new Set(mock.cs.conversations.filter((v) => v.customer_id && v.seg === 'customers' && v.platform === 'whatsapp' && v.last_in_at).map((v) => v.customer_id))] });
        if (hasPerm(u, 'orders.view') !== 'N') out.orders = mock.campOrders || {};
        return json(200, out);
      }
      // cs_campaign_schedule (0042, decision 23): cs.manage; a draft / paused campaign; the queued recipients = the picked customers who
      // agreed, are not blocked / merged and have a phone; the campaign «مجدولة» at p_at with its size
      if (method === 'POST' && path === '/rest/v1/rpc/cs_campaign_schedule') {
        const b = body(); const refuse = (status, code, message) => json(status, { code, details: null, hint: null, message });
        if (hasPerm(u, 'cs.manage') !== 'F') return refuse(403, '42501', 'not allowed');
        const k = mock.cs.campaigns.find((x) => x.id === b.p_id); if (!k) return refuse(400, 'P0002', 'no campaign');
        if (!['مسودة', 'متوقفة'].includes(k.status)) return refuse(400, '22023', 'campaign is ' + k.status);
        const num = mock.cs.channels.find((c) => c.id === k.channel); if (!num || !/^wa[1-9][0-9]?$/.test(num.id) || num.audience !== 'customers' || !num.campaigns) return refuse(400, '22023', 'invalid: channel'); // 0285
        const open = new Set(k.skip_open_orders === false ? [] : campOpen());
        const rec = mock.cs.recipients || (mock.cs.recipients = []);
        for (let i = rec.length - 1; i >= 0; i--) if (rec[i].campaign_id === k.id && rec[i].status === 'queued') rec.splice(i, 1);
        (b.p_customers || []).forEach((id) => { const c = mock.cs.customers.find((x) => x.id === id); if (c && c.phone && c.consent !== false && !c.blocked_at && !c.merged_into && !(k.exclude_ids || []).includes(c.id) && !open.has(c.id)) rec.push({ id: rec.length + 1, campaign_id: k.id, customer_id: c.id, phone: c.phone, status: 'queued', at: null, reply: null, error: null }); });
        const n = rec.filter((r) => r.campaign_id === k.id && r.status === 'queued').length; if (!n) return refuse(400, '22023', 'empty audience');
        Object.assign(k, { status: 'مجدولة', scheduled_at: b.p_at || new Date().toISOString(), size: n, updated_at: new Date().toISOString() });
        mock.csWrites.push({ table: 'cs_campaigns', op: 'schedule', id: k.id, size: n });
        return json(200, n);
      }
      // cs_merge_customers (0034): cs.manage; two distinct unmerged customers; the other's conversations / notes / ratings move, tags join, empties fill
      // cs_auto_settings (0058): the defaults over settings «cs».auto; cs.view N → 42501
      if (method === 'POST' && path === '/rest/v1/rpc/cs_auto_settings') {
        if (hasPerm(u, 'cs.view') === 'N') return json(403, { code: '42501', details: null, hint: null, message: 'cs.view is needed' });
        const row = mock.settings.find((x) => x.section === 'cs'); const auto = row && row.data && row.data.auto && typeof row.data.auto === 'object' ? row.data.auto : {};
        return json(200, Object.assign({ live: false, hours: { from: 9, to: 22 }, delayMin: 20, delayMax: 60, daily: { wa1: 250, wa2: 150 }, afterHoursText: 'شكرًا لرسالتك 🙏 مواعيد الرد من 9 ص لـ 10 م — هنرد عليك أول ما نفتح.', cart: { afterMin: 60 } }, auto));
      }
      // cs_link_contact (0064, phase 13 T3): cs.reply on a conversation the member sees → the customer, the contact row, an event line
      if (method === 'POST' && path === '/rest/v1/rpc/cs_link_contact') {
        const b = body(); const refuse = (status, code, message) => json(status, { code, details: null, hint: null, message });
        if (!(isAdmin(u) || hasPerm(u, 'cs.reply') === 'F')) return refuse(403, '42501', 'cs.reply = F is required to link a conversation to a customer');
        const view = isAdmin(u) ? 'F' : hasPerm(u, 'cs.view'); const v = mock.cs.conversations.find((x) => x.id === b.p_conversation && (view === 'F' || (view === 'P' && x.assignee === u.id)));
        if (!v) return refuse(400, 'P0002', 'conversation not found'); if (v.seg === 'vendors') return refuse(400, '22023', 'invalid: conversation');
        const cu = mock.cs.customers.find((x) => x.id === b.p_customer && !x.merged_into); if (!cu) return refuse(400, 'P0002', 'customer not found');
        if (v.customer_id !== cu.id) {
          const old = mock.cs.customers.find((x) => x.id === v.customer_id); v.customer_id = cu.id; v.updated_at = new Date().toISOString();
          if (v.external_id && v.seg === 'customers') { const ct = mock.cs.contacts.find((x) => x.platform === v.platform && x.external_id === v.external_id); if (ct) ct.customer_id = cu.id; else mock.cs.contacts.push({ id: mock.cs.contacts.length + 1, customer_id: cu.id, platform: v.platform, external_id: v.external_id, handle: v.handle || null, created_at: new Date().toISOString() }); }
          csSeq += 1; mock.cs.messages.push({ id: 'd1000000-0000-4000-8000-' + String(csSeq).padStart(12, '0'), conversation_id: v.id, kind: 'event', text: 'المحادثة اتربطت بالعميل «' + cu.name + '»' + (old ? ' (كانت على «' + old.name + '»)' : ''), author: u.id, external_id: null, delivery: null, meta: { link: cu.id }, created_at: new Date().toISOString() });
          mock.csWrites.push({ table: 'cs_conversations', op: 'link', id: v.id, customer_id: cu.id });
        }
        return json(200, cu.id);
      }
      // cs_messages_delete (0272 — Safwat 19 Dec «ضيف مسح الرسايل من الشات»): the admin's and cs.manage's, on a conversation he sees
      // (never a comments thread, never an event). «system» = gone here — a row its platform knows stays as a hidden trace (kind
      // «gone»), one it does not is deleted; «everyone» = an ask on our own message, sent, on a connected QR number, inside two days
      // (revoke_state «queued», read by the pages from its meta). Each message that cannot says why; the thread's stamp moves by a
      // hair. mock.csWrites keeps { table: 'cs_messages', op: 'delete', scope, gone, queued, refused }
      if (method === 'POST' && path === '/rest/v1/rpc/cs_messages_delete') {
        const b = body(); const refuse = (status, code, message) => json(status, { code, details: null, hint: null, message });
        if (mock.csDeleteMissing) return refuse(404, 'PGRST202', 'Could not find the function public.cs_messages_delete'); // before 0272
        if (!(isAdmin(u) || hasPerm(u, 'cs.manage') === 'F')) return refuse(403, '42501', 'cs.manage = F is required to delete a message');
        const scope = b.p_scope == null ? 'system' : b.p_scope; if (!['system', 'everyone'].includes(scope)) return refuse(400, '22023', 'invalid: scope');
        const ids = [...new Set((Array.isArray(b.p_ids) ? b.p_ids : []).filter(Boolean).map(String))]; if (!ids.length || ids.length > 50) return refuse(400, '22023', 'invalid: ids');
        const view = isAdmin(u) ? 'F' : hasPerm(u, 'cs.view'); const nowMs = Date.now();
        const sees = (v) => !!v && (v.seg === 'team' ? isAdmin(u) : view === 'F' || (view === 'P' && v.assignee === u.id));
        const gone = []; const queued = []; const refused = []; const touched = new Set();
        for (const id of ids) {
          const m = mock.cs.messages.find((x) => String(x.id) === id); const v = m ? mock.cs.conversations.find((x) => x.id === m.conversation_id) : null;
          if (!m || !v || !['in', 'out', 'auto', 'note'].includes(m.kind) || v.seg === 'comments' || !sees(v)) { refused.push({ id, why: 'missing' }); continue; }
          const ch = mock.cs.channels.find((x) => x.id === v.channel) || null; const ours = m.kind === 'out' || m.kind === 'auto';
          const fresh = (t) => !!t && nowMs - Date.parse(t) < 120000;
          const why = ours && m.delivery === 'queued' && (fresh(m.claimed_at) || ((!ch || ch.kind !== 'qr') && fresh(m.created_at))) ? 'sending'
            : scope === 'system' ? null
            : !ours ? 'not_ours'
            : !ch || ch.kind !== 'qr' || String(m.external_id || '').startsWith('wamid.') ? 'channel'
            : !m.external_id || !['sent', 'delivered', 'read'].includes(m.delivery) ? 'not_sent'
            : nowMs - Date.parse(m.created_at) > 48 * 3600e3 ? 'late'
            : ch.status !== 'connected' ? 'offline'
            : m.revoke_state === 'queued' && nowMs - Date.parse(m.revoke_at) < 20 * 60e3 ? 'pending' : null;
          if (why) { refused.push({ id, why }); continue; }
          touched.add(v.id);
          if (scope === 'system') {
            gone.push(id);
            if (m.external_id) Object.assign(m, { kind: 'gone', text: '—', author: null, delivery: null, claimed_at: null, revoke_state: null, revoke_at: null, meta: {} });
            else mock.cs.messages.splice(mock.cs.messages.indexOf(m), 1);
          } else {
            queued.push(id); const at = new Date().toISOString(); const { revoke_error, ...meta } = m.meta || {};
            Object.assign(m, { revoke_state: 'queued', revoke_at: at, meta: { ...meta, revoke: 'queued', revoke_at: at } });
          }
        }
        for (const cid of touched) { const v = mock.cs.conversations.find((x) => x.id === cid); v.updated_at = new Date((Date.parse(v.updated_at) || nowMs) + 1).toISOString(); }
        mock.csWrites.push({ table: 'cs_messages', op: 'delete', scope, gone, queued, refused });
        return json(200, { gone, queued, refused });
      }
      // cs_conv_open_number (0220 — «رسالة جديدة» to any WhatsApp number): cs.reply = F on a number linked by QR (the team's — the
      // admin's); the number's thread (channel × the number), else whose number it is on that side — the maker / the customer / the
      // member (nobody's: the number's own thread) — a hand-opened thread of his takes the number; mock.csWrites keeps each
      if (method === 'POST' && path === '/rest/v1/rpc/cs_conv_open_number') {
        const b = body(); const refuse = (status, code, message) => json(status, { code, details: null, hint: null, message });
        if (!(isAdmin(u) || hasPerm(u, 'cs.reply') === 'F')) return refuse(403, '42501', 'forbidden');
        const chRow = /^wa[1-9][0-9]?$/.test(String(b.p_channel || '')) ? mock.cs.channels.find((x) => x.id === b.p_channel) : null;
        if (!chRow) return refuse(400, 'P0002', 'not found');
        if (chRow.kind !== 'qr' || !['customers', 'vendors', 'team'].includes(chRow.audience)) return refuse(400, '22023', 'invalid: channel');
        if (chRow.audience === 'team' && !isAdmin(u)) return refuse(403, '42501', 'forbidden');
        const ph = normPhone(b.p_phone); if (!/^(01[0125]\d{8}|[1-9]\d{7,14})$/.test(ph)) return refuse(400, '22023', 'invalid: phone');
        const view = isAdmin(u) ? 'F' : hasPerm(u, 'cs.view'); const nowS = new Date().toISOString(); const L = mock.cs.conversations;
        const had = L.find((x) => x.channel === chRow.id && x.external_id === ph);
        if (had) {
          if (had.seg !== chRow.audience) return refuse(400, '22023', 'invalid: channel');
          if (chRow.audience !== 'team' && view !== 'F' && had.assignee !== u.id) return refuse(400, '22023', 'invalid: assigned');
          if (had.status === 'اتحلت') { had.status = 'مستنية العميل'; had.closed_at = null; had.closed_by = null; had.updated_at = nowS; }
          return json(200, had.id);
        }
        if (L.filter((x) => x.created_by === u.id && x.external_id && Date.parse(x.created_at) > Date.now() - 864e5).length >= 50) return refuse(400, '22023', 'invalid: limit');
        let vendorId = null; let customerId = null; let memberId = null;
        if (chRow.audience === 'vendors') { const v = mock.vendors.find((x) => normPhone(x.phone) === ph || (x.alt_phone && normPhone(x.alt_phone) === ph)); vendorId = v ? v.id : null; }
        else if (chRow.audience === 'team') { const m = mock.profiles.find((x) => x.phone && normPhone(x.phone) === ph); memberId = m ? m.id : null; }
        else {
          const cu = mock.cs.customers.find((x) => x.phone === ph); customerId = cu ? cu.merged_into || cu.id : null; // nobody's: the number's own thread — no customer is made
        }
        const mine = L.filter((x) => x.channel === chRow.id && x.seg === chRow.audience && !x.external_id && ((vendorId && x.vendor_id === vendorId) || (memberId && x.member_id === memberId) || (customerId && x.customer_id === customerId)) && (chRow.audience === 'team' || view === 'F' || x.assignee === u.id)).sort((a, z) => (a.created_at < z.created_at ? 1 : -1))[0];
        if (mine) { mine.external_id = ph; if (mine.status === 'اتحلت') { mine.status = 'مستنية العميل'; mine.closed_at = null; mine.closed_by = null; } mine.updated_at = nowS; mock.csWrites.push({ table: 'cs_conversations', op: 'open_number', id: mine.id, channel: chRow.id, external_id: ph, took: true }); return json(200, mine.id); }
        csSeq += 1; const rec = { id: 'cc000000-0000-4000-8000-' + String(csSeq).padStart(12, '0'), seg: chRow.audience, platform: 'whatsapp', channel: chRow.id, customer_id: customerId, vendor_id: vendorId, member_id: memberId, handle: null, external_id: ph, status: 'مستنية العميل', assignee: u.id, outcome: null, tags: [], last_in_at: null, last_out_at: null, waiting_since: null, unread: 0, snoozed_until: null, closed_at: null, closed_by: null, created_by: u.id, created_at: nowS, updated_at: nowS };
        L.push(rec); mock.csWrites.push({ table: 'cs_conversations', op: 'open_number', id: rec.id, channel: chRow.id, external_id: ph, seg: rec.seg, vendor_id: vendorId, customer_id: customerId, member_id: memberId });
        return json(200, rec.id);
      }
      // cs_conv_open_for (0261 — the chat popup): the order's customer / the maker on WhatsApp — his thread on a number of his kind
      // (a linked one first), else the home number's thread of his phone, else a new one there; mock.csWrites keeps each
      if (method === 'POST' && path === '/rest/v1/rpc/cs_conv_open_for') {
        const b = body(); const refuse = (status, code, message) => json(status, { code, details: null, hint: null, message });
        if (!(isAdmin(u) || hasPerm(u, 'cs.reply') === 'F')) return refuse(403, '42501', 'forbidden');
        const view = isAdmin(u) ? 'F' : hasPerm(u, 'cs.view'); if (view === 'N') return refuse(403, '42501', 'forbidden');
        let aud; let ph = null; let customerId = null; let vendorId = null;
        if (b.p_kind === 'order') {
          if (!isAdmin(u) && hasPerm(u, 'orders.view') === 'N') return refuse(403, '42501', 'forbidden');
          if (!/^\d{1,12}$/.test(String(b.p_ref || ''))) return refuse(400, '22023', 'invalid: ref');
          const o = mock.orders.find((x) => String(x.id) === String(b.p_ref) && !x.deleted_at); if (!o) return refuse(400, 'P0002', 'not found');
          aud = 'customers'; ph = o.customer_phone ? normPhone(o.customer_phone) : null;
          const cu = ph ? mock.cs.customers.find((x) => x.phone === ph) : null; customerId = cu ? cu.merged_into || cu.id : null;
        } else if (b.p_kind === 'vendor') {
          if (!isAdmin(u) && hasPerm(u, 'vendors.view') === 'N') return refuse(403, '42501', 'forbidden');
          const v = mock.vendors.find((x) => x.id === b.p_ref); if (!v) return refuse(400, 'P0002', 'not found');
          aud = 'vendors'; vendorId = v.id; ph = v.phone ? normPhone(v.phone) : null;
        } else return refuse(400, '22023', 'invalid: kind');
        const chans = mock.cs.channels.filter((x) => /^wa[1-9][0-9]?$/.test(x.id) && x.audience === aud); const anyLive = chans.some((x) => x.status === 'connected');
        const L = mock.cs.conversations; const nowS = new Date().toISOString();
        const mine = L.filter((x) => x.seg === aud && chans.some((ch) => ch.id === x.channel && (ch.status === 'connected' || !anyLive)) && ((customerId && x.customer_id === customerId) || (vendorId && x.vendor_id === vendorId)))
          .sort((a, z) => String(z.updated_at || '').localeCompare(String(a.updated_at || '')))[0];
        if (mine) { if (view !== 'F' && mine.assignee !== u.id) return refuse(400, '22023', 'invalid: assigned'); return json(200, mine.id); }
        const home = chans.slice().sort((a, z) => (a.status === 'connected' ? 0 : 1) - (z.status === 'connected' ? 0 : 1) || (a.id === (aud === 'vendors' ? 'wa2' : 'wa1') ? -1 : z.id === (aud === 'vendors' ? 'wa2' : 'wa1') ? 1 : a.id.localeCompare(z.id)))[0];
        if (!home) return refuse(400, '22023', 'invalid: channel');
        if (!ph || !/^(01[0125]\d{8}|[1-9]\d{7,14})$/.test(ph)) return refuse(400, '22023', 'invalid: phone');
        const had = L.find((x) => x.channel === home.id && x.external_id === ph);
        if (had) { if (view !== 'F' && had.assignee !== u.id) return refuse(400, '22023', 'invalid: assigned'); if (customerId && !had.customer_id) had.customer_id = customerId; if (vendorId && !had.vendor_id) had.vendor_id = vendorId; return json(200, had.id); }
        csSeq += 1; const rec = { id: 'cc000000-0000-4000-8000-' + String(csSeq).padStart(12, '0'), seg: aud, platform: 'whatsapp', channel: home.id, customer_id: customerId, vendor_id: vendorId, member_id: null, handle: null, external_id: ph, status: 'مستنية العميل', assignee: u.id, outcome: null, tags: [], last_in_at: null, last_out_at: null, waiting_since: null, unread: 0, snoozed_until: null, closed_at: null, closed_by: null, created_by: u.id, created_at: nowS, updated_at: nowS };
        L.push(rec); mock.csWrites.push({ table: 'cs_conversations', op: 'open_for', id: rec.id, kind: b.p_kind, channel: home.id, seg: aud, customer_id: customerId, vendor_id: vendorId });
        return json(200, rec.id);
      }
      // 0214 — the admin's WhatsApp numbers: add (the next free wa4 … on Meta, its role and name), set (its role and name — the old
      // conversations move with the role: a makers' thread by its number when no maker has it; a customers' one to the customer of the
      // number, else a new «عميل واتساب»), remove (an extra number never linked, with no conversation); mock.csWrites keeps each
      if (method === 'POST' && /^\/rest\/v1\/rpc\/cs_wa_number_(add|set|kind|remove|uses_set|jobs_set)$/.test(path)) {
        const b = body(); const refuse = (status, code, message) => json(status, { code, details: null, hint: null, message });
        if (!isAdmin(u)) return refuse(403, '42501', 'admin only');
        const fn = path.slice('/rest/v1/rpc/cs_wa_number_'.length); const nowS = new Date().toISOString();
        const isWa = (id) => /^wa[1-9][0-9]?$/.test(String(id || '')); const defName = (id, a) => 'واتساب ' + String(id).slice(2) + ' · ' + (a === 'vendors' ? 'المبتكرين' : a === 'team' ? 'الفريق' : 'العملاء'); const KINDS = ['customers', 'vendors', 'team']; const USES = ['alerts', 'auto', 'both']; // 0215 / 0283
        const nameOk = (n) => n == null || n === '' || (String(n).trim().length >= 2 && String(n).trim().length <= 60 && !/[<>]/.test(n));
        if (fn === 'add') {
          if (!KINDS.includes(b.p_audience)) return refuse(400, '22023', 'invalid: audience'); if (!nameOk(b.p_name)) return refuse(400, '22023', 'invalid: name');
          if (b.p_uses != null && b.p_uses !== '' && !USES.includes(b.p_uses)) return refuse(400, '22023', 'invalid: uses'); // 0283
          const top = mock.cs.channels.filter((c) => isWa(c.id)).map((c) => Number(c.id.slice(2))).reduce((a, x) => Math.max(a, x), 3); if (top >= 99) return refuse(400, '22023', 'invalid: too many'); // cs_wa_number_add's words
          const id = 'wa' + (top + 1); mock.cs.channels.push({ id, name: (b.p_name && String(b.p_name).trim()) || defName(id, b.p_audience), audience: b.p_audience, kind: 'meta', status: 'disconnected', number: null, cap_per_day: b.p_audience === 'vendors' ? 150 : 250, uses: b.p_uses || 'both', campaigns: false, since: null, last_message_at: null, meta: {}, updated_at: nowS });
          mock.csWrites.push({ table: 'cs_channels', op: 'number_add', id, audience: b.p_audience }); return json(200, id);
        }
        const ch = mock.cs.channels.find((c) => c.id === b.p_channel && isWa(c.id)); if (!ch) return refuse(400, '22023', 'invalid: channel');
        // 0283 — what the number does: «تنبيهات» / «رد آلي» / «الاتنين» (its own write, beside the kind and the name)
        if (fn === 'uses_set') {
          if (!USES.includes(b.p_uses)) return refuse(400, '22023', 'invalid: uses');
          ch.uses = b.p_uses; ch.updated_at = nowS; mock.csWrites.push({ table: 'cs_channels', op: 'number_uses', id: ch.id, uses: b.p_uses }); return json(200, null);
        }
        if (fn === 'jobs_set') { // 0285 — the jobs together with «الحملات» (a customers' number); one job at least
          if (!USES.concat('none').includes(b.p_uses) || (b.p_uses === 'none' && b.p_campaigns !== true)) return refuse(400, '22023', 'invalid: uses');
          if (b.p_campaigns === true && ch.audience !== 'customers') return refuse(400, '22023', 'invalid: campaigns');
          Object.assign(ch, { uses: b.p_uses, campaigns: b.p_campaigns === true, updated_at: nowS }); mock.csWrites.push({ table: 'cs_channels', op: 'number_jobs', id: ch.id, uses: b.p_uses, campaigns: ch.campaigns }); return json(200, null);
        }
        if (fn === 'set') {
          if (!KINDS.includes(b.p_audience)) return refuse(400, '22023', 'invalid: audience'); if (!nameOk(b.p_name)) return refuse(400, '22023', 'invalid: name');
          const was = ch.audience; let moved = 0, kept = 0, matched = 0; if (b.p_audience !== 'customers') ch.campaigns = false; // the last: 0285's guard
          const norm = (x) => { const d = String(x || '').replace(/\D/g, ''); return /^20\d{10}$/.test(d) ? '0' + d.slice(2) : d; };
          if (was !== b.p_audience) mock.cs.conversations.filter((v) => v.channel === ch.id && v.seg === was).forEach((v) => { // like the SQL: the thread's number, else its person's
            const pm0 = v.member_id ? mock.profiles.find((x) => x.id === v.member_id) : null; // 0215: a team's thread — its member's phone
            if (b.p_audience === 'team') {
              const cu0 = mock.cs.customers.find((x) => x.id === v.customer_id); const vd0 = mock.vendors.find((x) => x.id === v.vendor_id); const ph = norm(v.external_id || (cu0 && cu0.phone) || (vd0 && vd0.phone));
              const pm = /^\d{6,15}$/.test(ph) ? mock.profiles.find((x) => norm(x.phone) === ph && x.status === 'active') || mock.profiles.find((x) => norm(x.phone) === ph) : null;
              if (!pm && !v.external_id) { kept++; return; } if (pm) matched++; Object.assign(v, { seg: 'team', customer_id: null, vendor_id: null, member_id: pm ? pm.id : null }); moved++; return;
            }
            if (b.p_audience === 'vendors') {
              const cu0 = mock.cs.customers.find((x) => x.id === v.customer_id); const ph = norm(v.external_id || (cu0 && cu0.phone) || (pm0 && pm0.phone));
              const vd = /^\d{6,15}$/.test(ph) ? mock.vendors.find((x) => norm(x.phone) === ph || (x.alt_phone && norm(x.alt_phone) === ph)) : null;
              if (!vd && !v.external_id) { kept++; return; } if (vd) matched++; Object.assign(v, { seg: 'vendors', customer_id: null, vendor_id: vd ? vd.id : null, member_id: null }); moved++; return;
            }
            const vd0 = mock.vendors.find((x) => x.id === v.vendor_id); const ph = norm(v.external_id || (vd0 && vd0.phone) || (pm0 && pm0.phone));
            if (!/^\d{6,15}$/.test(ph)) { kept++; return; }
            let cu = mock.cs.customers.find((x) => norm(x.phone) === ph);
            if (cu) matched++; else { csSeq += 1; cu = { id: 'c1000000-0000-4000-8000-' + String(csSeq).padStart(12, '0'), phone: ph, name: 'عميل واتساب', created_from: 'channel', source: 'واتساب', tags: [], consent: true, auto_consent: true, merged_into: null, created_by: null, created_at: nowS, updated_at: null }; mock.cs.customers.push(cu); }
            Object.assign(v, { seg: 'customers', vendor_id: null, member_id: null, customer_id: cu.merged_into || cu.id }); moved++;
          });
          const was0 = ch.name === defName(ch.id, was);
          ch.audience = b.p_audience; ch.name = (b.p_name && String(b.p_name).trim()) || (was0 ? defName(ch.id, b.p_audience) : ch.name); ch.updated_at = nowS;
          mock.csWrites.push({ table: 'cs_channels', op: 'number_set', id: ch.id, audience: b.p_audience, moved, kept }); return json(200, { channel: ch.id, audience: ch.audience, name: ch.name, moved, kept, matched });
        }
        const qrLinked = !!(mock.wa && mock.wa.states && mock.wa.states[ch.id] && mock.wa.states[ch.id].phone); // 0216: a phone on its bridge session
        if (fn === 'kind') { // 0216 cs_wa_number_kind: a number that is not linked turns to the QR bridge or back to Meta
          if (!['meta', 'qr'].includes(b.p_kind)) return refuse(400, '22023', 'invalid: kind');
          if (ch.kind === b.p_kind) return json(200, b.p_kind);
          if (ch.status === 'connected' || (ch.meta && ch.meta.phone_id) || qrLinked) return refuse(400, '22023', 'invalid: linked');
          Object.assign(ch, { kind: b.p_kind, status: 'disconnected', number: null, since: null, updated_at: nowS });
          if (b.p_kind === 'qr') { const W = mock.wa || (mock.wa = { states: { wa1: { status: 'offline' }, wa2: { status: 'offline' } }, calls: [], script: null }); if (!W.states[ch.id]) W.states[ch.id] = { status: 'offline' }; }
          mock.csWrites.push({ table: 'cs_channels', op: 'number_kind', id: ch.id, kind: b.p_kind }); return json(200, b.p_kind);
        }
        if (['wa1', 'wa2'].includes(ch.id)) return refuse(400, '22023', 'invalid: fixed');
        if (ch.status === 'connected' || (ch.meta && ch.meta.phone_id) || qrLinked) return refuse(400, '22023', 'invalid: linked');
        if (mock.cs.conversations.some((v) => v.channel === ch.id)) return refuse(409, '23503', 'has_conversations');
        mock.cs.channels.splice(mock.cs.channels.indexOf(ch), 1); mock.csWrites.push({ table: 'cs_channels', op: 'number_remove', id: ch.id }); return json(200, null);
      }
      if (method === 'POST' && path === '/rest/v1/rpc/cs_merge_customers') {
        const b = body(); const refuse = (status, code, message) => json(status, { code, details: null, hint: null, message });
        if (hasPerm(u, 'cs.manage') !== 'F') return refuse(403, '42501', 'cs.manage = F is required to merge customers');
        if (!b.p_keep || !b.p_other || b.p_keep === b.p_other) return refuse(400, '22023', 'two different customers are needed');
        const k = mock.cs.customers.find((c) => c.id === b.p_keep && !c.merged_into); const o = mock.cs.customers.find((c) => c.id === b.p_other && !c.merged_into);
        if (!k || !o) return refuse(400, 'P0002', 'customer not found');
        const now = new Date().toISOString();
        mock.cs.conversations.forEach((v) => { if (v.customer_id === o.id) v.customer_id = k.id; }); ['notes', 'overrides', 'teamRatings'].forEach((key) => mock.cs[key].forEach((r) => { if (r.customer_id === o.id) r.customer_id = k.id; }));
        ['ig', 'city', 'province', 'address', 'address2', 'source'].forEach((f) => { if (k[f] == null) k[f] = o[f]; }); k.tags = [...new Set([...(k.tags || []), ...(o.tags || [])])]; k.updated_at = now;
        o.merged_into = k.id; o.updated_at = now; mock.csWrites.push({ table: 'cs_customers', op: 'merge', keep: k.id, other: o.id });
        return json(200, k.id);
      }
      // 0019 (phase 4): the ledgers — read with accounts.view <> N (view P: no «المرتبات»), insert with accounts.add = F as oneself,
      // update one's own row with add F or any row with approve F (others: zero rows, like RLS); a voided row is final (42501); the
      // void is stamped here (voided_at / voided_by). The Dokan mirrors are read-only (42501 on a write). Filters: voided_at=is.null, id=eq.
      const accT = /^\/rest\/v1\/(acc_expenses|acc_vendor_moves|acc_account_moves|acc_list_items|dokan_balances|dokan_withdrawals|acc_vendor_settlements)$/.exec(path);
      if (accT) {
        if (mock.accountsDown) return json(503, { message: 'mock: accounts down' });
        const t = accT[1]; const rows = mock.acc[t]; const view = hasPerm(u, 'accounts.view');
        const refuse = (status, code, message) => json(status, { code, details: null, hint: null, message });
        const visible = (r) => view !== 'N' && (t !== 'acc_expenses' || r.category !== 'المرتبات' || view === 'F');
        const idEq = /^eq\.(\d+)$/.exec(url.searchParams.get('id') || '');
        if (method === 'GET') {
          let out = rows.filter(visible);
          if (url.searchParams.get('voided_at') === 'is.null') out = out.filter((r) => !r.voided_at);
          if (idEq) out = out.filter((r) => String(r.id) === idEq[1]);
          return json(200, out.map((r) => ({ ...r })));
        }
        if (t.startsWith('dokan_') || t === 'acc_vendor_settlements') return refuse(403, '42501', 'permission denied for table ' + t);
        const b = body(); const now = new Date().toISOString();
        if (t === 'acc_list_items') {
          if (method !== 'POST') return refuse(403, '42501', 'permission denied for table ' + t);
          const row = Array.isArray(b) ? b[0] : b;
          if (hasPerm(u, 'accounts.add') !== 'F') return refuse(403, '42501', 'new row violates row-level security policy for table "' + t + '"');
          if (!['subs', 'ads'].includes(row.list) || !String(row.name || '').trim()) return refuse(400, '23514', 'acc_list_items check');
          if (rows.some((x) => x.list === row.list && x.name.trim().toLowerCase() === String(row.name).trim().toLowerCase())) return refuse(409, '23505', 'duplicate key value violates unique constraint "acc_list_items_name_key"');
          accSeq += 1; const rec = { id: accSeq, list: row.list, name: String(row.name), created_by: u.id, created_at: now };
          rows.push(rec); mock.accWrites.push({ table: t, op: 'insert', ...row });
          return json(201, [{ ...rec }]);
        }
        if (method === 'POST') {
          const row = Array.isArray(b) ? b[0] : b;
          if (hasPerm(u, 'accounts.add') !== 'F' || (t === 'acc_expenses' && row.category === 'المرتبات' && view !== 'F')) return refuse(403, '42501', 'new row violates row-level security policy for table "' + t + '"');
          if (!(Number(row.amount) > 0)) return refuse(400, '23514', 'new row for relation "' + t + '" violates check constraint');
          if (t === 'acc_expenses' && row.category === 'الاشتراكات' && row.direction !== 'deposit' && !(row.sub_name && row.sub_ends && (row.sub_alerts || []).length)) return refuse(400, '23514', 'acc_expenses_subscription');
          if (t === 'acc_expenses' && row.reason != null && !['استرجاع مبلغ مدفوع', 'إلغاء اشتراك', 'خصم من مورد', 'تصحيح تسجيل غلط', 'أخرى'].includes(row.reason)) return refuse(400, '23514', 'acc_expenses_reason_check');
          if (t === 'acc_vendor_moves' && row.direction === 'deposit' && row.kind !== 'أخرى') return refuse(400, '23514', 'new row for relation "acc_vendor_moves" violates check constraint "acc_vendor_moves_deposit_correction"');
          if (t === 'acc_expenses' && !expenseKindOk(row.category)) return refuse(400, '23514', 'invalid: category'); // 0093 acc_expenses_category_guard
          // 0105 acc_dup_guard: the same entry (maker + kind / type + beneficiary / account, direction, amount) recorded in the last
          // 10 minutes and not voided → IBDUP with who and how long ago, unless the member said «دي حركة تانية» (dup_ok)
          const whoOf = (x) => (t === 'acc_vendor_moves' ? x.vendor_id + '|' + x.kind : t === 'acc_expenses' ? x.category + '|' + String(x.beneficiary || '').trim() : x.account);
          const twin = row.dup_ok === true || t === 'acc_list_items' ? null : rows.filter((x) => !x.voided_at && Date.now() - Date.parse(x.created_at) < 600000 && x.direction === row.direction && Number(x.amount) === Number(row.amount) && whoOf(x) === whoOf(row)).pop();
          if (twin) return json(400, { code: 'IBDUP', details: JSON.stringify({ by: (profileOf(twin.created_by) || {}).name || '', minutes: Math.floor((Date.now() - Date.parse(twin.created_at)) / 60000) }), hint: null, message: 'duplicate: the same entry was recorded a moment ago' });
          if (t === 'acc_account_moves') { const bad = accBen(row); if (bad) return refuse(400, '22023', bad); }
          accSeq += 1; const rec = { ...row, id: accSeq, amount: Number(row.amount), created_by: u.id, created_at: now, updated_by: null, updated_at: null, voided_by: null, voided_at: null };
          if (t === 'acc_vendor_moves') Object.assign(rec, { settled_by: null, settled_at: null }); // the guard: a member never settles a move
          if (t === 'acc_account_moves') Object.assign(rec, { expense_id: null, vendor_move_id: null, pair_id: null, withdraw_id: null }); // 0143: never a member's link
          rows.push(rec); mock.accWrites.push({ table: t, op: 'insert', ...row });
          accLink(t, rec, u);
          return json(201, [{ ...rec }]);
        }
        if (method === 'PATCH') {
          const r = idEq ? rows.find((x) => String(x.id) === idEq[1]) : null;
          const may = r && visible(r) && ((r.created_by === u.id && hasPerm(u, 'accounts.add') === 'F') || hasPerm(u, 'accounts.approve') === 'F');
          if (!may) return json(200, []);
          if (r.voided_at) return refuse(403, '42501', 'a voided row is final');
          if (t === 'acc_vendor_moves' && r.settled_by != null) return refuse(403, '42501', 'a settled move is final');
          if (t === 'acc_account_moves' && (r.expense_id != null || r.vendor_move_id != null)) return refuse(403, '42501', 'linked: change it from its expense or maker move'); // 0143
          const { created_by, created_at, voided_by, settled_by, settled_at, expense_id, vendor_move_id, pair_id, withdraw_id, ...patch } = b;
          if (t === 'acc_account_moves' && patch.beneficiary_kind !== undefined) { const bad = accBen({ ...r, ...patch }); if (bad) return refuse(400, '22023', bad); }
          if (t === 'acc_expenses' && patch.category !== undefined && patch.category !== r.category && !expenseKindOk(patch.category)) return refuse(400, '23514', 'invalid: category');
          Object.assign(r, patch, { updated_at: now, updated_by: u.id }); if (patch.voided_at) Object.assign(r, { voided_at: now, voided_by: u.id });
          if (t === 'acc_account_moves' && patch.beneficiary_kind !== undefined) Object.assign(r, { beneficiary: accBenName(r) });
          mock.accWrites.push({ table: t, op: 'update', id: r.id, ...patch });
          accLink(t, r, u);
          return json(200, [{ ...r }]);
        }
      }
      // 0143 (the owner 19 Nov): an expense / a maker move with an account owns one live account move; a transfer makes its other side
      function accBen(x) {
        if (x.beneficiary_kind === 'account' && (!ACC_NAMES.includes(x.beneficiary) || x.beneficiary === x.account)) return 'invalid: beneficiary';
        if (x.beneficiary_kind === 'vendor' && !x.vendor_id) return 'invalid: vendor';
        if (x.beneficiary_kind === 'member' && !x.member_id) return 'invalid: member';
        if (x.beneficiary_kind) x.beneficiary = accBenName(x);
        return null;
      }
      function accBenName(x) { if (x.beneficiary_kind === 'vendor') return (mock.vendors.find((v) => v.id === x.vendor_id) || {}).name || x.beneficiary; if (x.beneficiary_kind === 'member') return (profileOf(x.member_id) || {}).name || x.beneficiary; return x.beneficiary; }
      function accLink(t, rec, u) {
        const moves = mock.acc.acc_account_moves; const now = new Date().toISOString();
        const put = (kind, id, live, vals) => {
          const key = kind === 'expense' ? 'expense_id' : 'vendor_move_id'; const child = moves.find((m) => m[key] === id && !m.voided_at);
          if (!live) { if (child) Object.assign(child, { voided_at: now, voided_by: u.id }); return; }
          if (child) Object.assign(child, vals, { updated_at: now, updated_by: u.id });
          else { accSeq += 1; moves.push({ id: accSeq, ...vals, [key]: id, expense_id: kind === 'expense' ? id : null, vendor_move_id: kind === 'vmove' ? id : null, pair_id: null, withdraw_id: null, created_by: rec.created_by, created_at: now, voided_at: null }); }
        };
        if (t === 'acc_expenses') { const pay = rec.category === 'المرتبات';
          put('expense', rec.id, !!rec.account && !rec.voided_at, { account: rec.account, on_date: rec.on_date, direction: rec.direction, amount: Number(rec.amount), note: rec.category + (pay || !rec.beneficiary ? '' : ' — ' + rec.beneficiary), beneficiary_kind: 'other', beneficiary: pay ? 'المرتبات' : rec.beneficiary, vendor_id: null }); }
        if (t === 'acc_vendor_moves') { const name = (mock.vendors.find((v) => v.id === rec.vendor_id) || {}).name || null;
          if (rec.account || moves.some((m) => m.vendor_move_id === rec.id)) put('vmove', rec.id, !!rec.account && !rec.voided_at, { account: rec.account, on_date: rec.on_date, direction: rec.direction, amount: Number(rec.amount), note: (rec.kind_name || rec.kind) + ' — ' + (name || 'مبتكر'), beneficiary_kind: 'vendor', beneficiary: name, vendor_id: rec.vendor_id }); }
        if (t === 'acc_account_moves' && (rec.beneficiary_kind === 'account' || rec.pair_id)) {
          const other = rec.pair_id ? moves.find((m) => m.id === rec.pair_id) : null; const flip = rec.direction === 'withdraw' ? 'deposit' : 'withdraw';
          if (rec.beneficiary_kind === 'account' && !rec.voided_at) {
            const vals = { account: rec.beneficiary, on_date: rec.on_date, direction: flip, amount: Number(rec.amount), beneficiary_kind: 'account', beneficiary: rec.account, note: (rec.direction === 'withdraw' ? 'تحويل من ' : 'تحويل إلى ') + rec.account + (rec.note ? ' — ' + rec.note : '') }; // 0143: the server's note
            if (other) Object.assign(other, vals); else { accSeq += 1; moves.push({ id: accSeq, ...vals, pair_id: rec.id, expense_id: null, vendor_move_id: null, withdraw_id: null, created_by: rec.created_by, created_at: now, voided_at: null }); rec.pair_id = accSeq; }
          } else if (other && !other.voided_at) Object.assign(other, { voided_at: now, voided_by: u.id });
        }
      }
      // 0093 (2026-11-14-settings-lists.md decision 1): an expense's type is a base one or one the admin added in the row «lists»
      function expenseKindOk(c) { const li = ((mock.settings || []).find((x) => x.section === 'lists') || {}).data || {};
        return ['المرتبات', 'المصروفات', 'الاشتراكات', 'الإعلانات', 'شحن'].includes(c) || (Array.isArray(li.expenseKinds) && li.expenseKinds.includes(c)); }
      // 0154 (the meeting of 23 Nov #39 — «فقد»): «ديون معدومة» for accounts.view ≠ N; the decision through acc_bad_debt_add (accounts.add F),
      // once per lost lot — a deposit also writes the maker's «إيداع» (acc_vendor_moves, kind «أخرى»)
      if (method === 'GET' && path === '/rest/v1/acc_subscriptions') return json(200, hasPerm(u, 'accounts.view') === 'N' ? [] : mock.accSubs.map((x) => ({ ...x })));
      if (path === '/rest/v1/acc_subscriptions') return json(403, { code: '42501', details: null, hint: null, message: 'permission denied for table acc_subscriptions' });
      if (method === 'POST' && (path === '/rest/v1/rpc/acc_subs_set' || path === '/rest/v1/rpc/acc_subs_rename')) {
        const b = body(); const bad = (m) => json(400, { code: '22023', details: null, hint: null, message: 'invalid: ' + m });
        if (hasPerm(u, 'accounts.add') !== 'F') return json(403, { code: '42501', details: null, hint: null, message: 'forbidden' });
        const key = (n) => String(n == null ? '' : n).trim().toLowerCase();
        mock.subsCalls.push({ rpc: path.split('/').pop(), ...b });
        if (path.endsWith('acc_subs_rename')) {
          const f = key(b.p_from), t = key(b.p_to); const r = mock.accSubs.find((x) => x.name_key === f); if (!r || f === t) return json(200, false);
          if (mock.accSubs.some((x) => x.name_key === t)) { mock.accSubs = mock.accSubs.filter((x) => x !== r); return json(200, false); }
          r.name_key = t; r.name = String(b.p_to).trim(); return json(200, true);
        }
        const p = b.p_patch || {}; const today = cairoDayOf();
        if (!Array.isArray(b.p_names) || !b.p_names.length) return bad('names');
        if (Object.keys(p).some((k) => !['status', 'hold_until', 'cycle', 'deleted', 'price_usd', 'plan', 'kind', 'prior_usd', 'ends', 'note'].includes(k))) return bad('patch');
        if ('ends' in p && p.ends != null && !/^\d{4}-\d{2}-\d{2}$/.test(p.ends)) return bad('ends');
        if ('prior_usd' in p && p.prior_usd != null && !(typeof p.prior_usd === 'number' && p.prior_usd >= 0)) return bad('prior_usd');
        if ('price_usd' in p && p.price_usd != null && !(typeof p.price_usd === 'number' && p.price_usd >= 0 && p.price_usd <= 1e6)) return bad('price_usd'); // 0209
        if (['plan', 'kind'].some((k) => p[k] != null && (typeof p[k] !== 'string' || /[<>]/.test(p[k]) || p[k].trim().length > (k === 'plan' ? 80 : 40)))) return bad('terms');
        if (p.status && !['active', 'paused', 'hold'].includes(p.status)) return bad('status');
        if (p.status === 'hold' && !(typeof p.hold_until === 'string' && p.hold_until > today)) return bad('hold_until');
        if (p.status !== 'hold' && 'hold_until' in p) return bad('hold_until');
        if ('cycle' in p && p.cycle != null && !['month', 'quarter', 'year', 'life'].includes(p.cycle) && !(/^[1-9][0-9]{0,3}[dwmy]$/.test(p.cycle) && Number(p.cycle.slice(0, -1)) <= ({ d: 1095, w: 156, m: 36, y: 10 })[p.cycle.slice(-1)])) return bad('cycle'); // 0206
        for (const n of b.p_names) {
          const k = key(n); if (!k) return bad('names');
          let r = mock.accSubs.find((x) => x.name_key === k); if (!r) { r = { name_key: k, name: String(n).replace(/\s+/g, ' ').trim(), status: 'active', hold_until: null, cycle: null, deleted_at: null, price_usd: null, plan: null, kind: null, ends: null, prior_usd: null, note: null }; mock.accSubs.push(r); }
          if (p.status) { r.status = p.status; r.hold_until = p.status === 'hold' ? p.hold_until : null; }
          if ('cycle' in p) r.cycle = p.cycle || null;
          if ('deleted' in p) r.deleted_at = p.deleted ? r.deleted_at || new Date().toISOString() : null;
          if ('price_usd' in p) r.price_usd = p.price_usd == null ? null : Math.round(p.price_usd * 100) / 100;
          ['plan', 'kind', 'note'].forEach((k2) => { if (k2 in p) r[k2] = p[k2] && p[k2].trim() ? p[k2].trim() : null; });
          if ('prior_usd' in p) r.prior_usd = p.prior_usd == null ? null : p.prior_usd;
          if ('ends' in p) r.ends = p.ends || null;
        }
        return json(200, b.p_names.length);
      }
      if (method === 'GET' && path === '/rest/v1/acc_bad_debts') return json(200, hasPerm(u, 'accounts.view') === 'N' ? [] : mock.badDebts.slice().reverse().map((x) => ({ ...x })));
      if (path === '/rest/v1/acc_bad_debts') return json(403, { code: '42501', details: null, hint: null, message: 'permission denied for table acc_bad_debts' });
      if (method === 'POST' && path === '/rest/v1/rpc/acc_bad_debt_add') {
        const b = body(); const bad = (m) => json(400, { code: '22023', details: null, hint: null, message: 'invalid: ' + m });
        if (hasPerm(u, 'accounts.add') !== 'F') return json(403, { code: '42501', details: null, hint: null, message: 'forbidden' });
        const lot = mock.inv.inv_lots.find((l) => l.id === b.p_lot); if (!lot) return json(404, { code: 'P0002', details: null, hint: null, message: 'not found' });
        if (lot.status !== 'مفقود') return bad('lot');
        if (mock.badDebts.some((d) => d.lot_id === b.p_lot)) return bad('decided');
        if (!['deposit', 'writeoff'].includes(b.p_kind)) return bad('kind');
        if (!(Number(b.p_amount) > 0)) return bad('amount');
        if (!['فقد المنتج', 'تلف المنتج في المخزن', 'أخرى'].includes(b.p_reason)) return bad('reason');
        if (b.p_reason === 'أخرى' && !String(b.p_note || '').trim()) return bad('note');
        const day = cairoDay(); let move = null;
        if (b.p_kind === 'deposit') { accSeq += 1; move = accSeq; mock.acc.acc_vendor_moves.push({ id: move, vendor_id: lot.vendor_id, on_date: day, direction: 'deposit', kind: 'أخرى', kind_name: 'تعويض فقد' + (lot.order_id ? ' — IB-' + lot.order_id : ''), amount: Number(b.p_amount), note: b.p_reason, account: null, created_by: u.id, created_at: new Date().toISOString(), updated_by: null, updated_at: null, voided_by: null, voided_at: null, settled_by: null, settled_at: null }); }
        const id = mock.badDebts.length + 1;
        mock.badDebts.push({ id, lot_id: b.p_lot, vendor_id: lot.vendor_id, kind: b.p_kind, amount: Number(b.p_amount), reason: b.p_reason, note: String(b.p_note || '').trim() || null, on_date: day, vendor_move_id: move, created_by: u.id, created_at: new Date().toISOString() });
        return json(200, id);
      }
      // maker_collections (0278 — Safwat 21 Dec): the collections with the maker's earning and Ibtekr's share — from mock.acc.collections
      // ({ move_id, earning }) over the «تحصيل المبتكر» moves; a move with no entry has no earning (the page falls back to the whole amount)
      if (method === 'POST' && path === '/rest/v1/rpc/maker_collections') {
        if (hasPerm(u, 'accounts.view') === 'N') return json(200, []);
        const known = new Map(((mock.acc && mock.acc.collections) || []).map((c) => [String(c.move_id), c]));
        return json(200, ((mock.acc && mock.acc.acc_vendor_moves) || []).filter((m) => m.kind === 'تحصيل المبتكر' && !m.voided_at && m.direction === 'withdraw').map((m) => {
          const c = known.get(String(m.id)); const earning = c && c.earning != null ? Number(c.earning) : null;
          return { move_id: m.id, vendor_id: m.vendor_id, order_id: m.order_id ?? null, on_date: m.on_date, amount: Number(m.amount), earning, share: earning == null ? null : Math.round((Number(m.amount) - earning) * 100) / 100, settled: m.settled_by != null, estimated: !(c && c.settled) };
        }));
      }
      // acc_ad_spend (0153 — the meeting of 23 Nov [#29]): the platforms' spend per day (campaign rows), for accounts.view ≠ N
      if (method === 'POST' && path === '/rest/v1/rpc/acc_ad_spend') {
        const b = body(); if (hasPerm(u, 'accounts.view') === 'N') return json(403, { code: '42501', details: null, hint: null, message: 'forbidden' });
        const by = new Map(); ((mock.mkt && mock.mkt.adStats) || []).filter((x) => x.level === 'campaign' && x.day >= b.p_from && x.day <= b.p_to).forEach((x) => { const k = x.day + '|' + x.platform; by.set(k, (by.get(k) || 0) + Number(x.spend || 0)); });
        return json(200, [...by.entries()].filter(([, v]) => v > 0).map(([k, v]) => ({ day: k.split('|')[0], platform: k.split('|')[1], spend: Math.round(v * 100) / 100 })).sort((x, y) => (x.day < y.day ? -1 : 1)));
      }
      // accounts_sales (0019, 0184, 0193 — Safwat 1 Dec [#9, #10]): the groups each on its own — completed / refunded / cancelled / failed by
      // the day the order MOVED to its status (the mock: status_at — set when a write here changes the status, as the system's log does —
      // else the site's completion date, else its last-modified date, else the order's day — each as a Cairo date, like the server), in_progress /
      // on_hold = now whatever the range, placed = the orders placed in the range. A product «ملغي» counts in «cancelled» on its order's
      // day whatever its order's status (the totals' orders stay by the order's own status). accounts_sales_orders: the orders of one group.
      if (method === 'POST' && (path === '/rest/v1/rpc/accounts_sales' || path === '/rest/v1/rpc/accounts_sales_orders')) {
        const b = body(); if (hasPerm(u, 'accounts.view') === 'N') return json(403, { code: '42501', details: null, hint: null, message: 'accounts.view is needed' });
        if (!b.p_from || !b.p_to || b.p_to < b.p_from) return json(400, { code: '22023', details: null, hint: null, message: 'bad range' });
        const grp = (st) => ({ 'مكتمل': 'completed', 'استرجاع': 'refunded', 'ملغي': 'cancelled', 'فشل': 'failed', 'معلّق': 'on_hold' }[st] || (['جاري التنفيذ', 'جاهز للشحن', 'قيد الشحن'].includes(st) ? 'in_progress' : null));
        const NOW = ['in_progress', 'on_hold']; const day = (x) => (x ? cairoDayOf(x) : ''); const inR = (d) => d >= b.p_from && d <= b.p_to;
        const gmtDay = (s) => cairoDayOf(String(s).slice(0, 19) + 'Z'); // the site's GMT text («2026-11-24T10:20:30») is a moment of UTC (site_gmt)
        const moved = (o) => (o.status_at ? [day(o.status_at), 'log'] : o.status === 'مكتمل' && o.raw && o.raw.date_completed_gmt ? [gmtDay(o.raw.date_completed_gmt), 'site_completed'] : o.woo_updated_at ? [day(o.woo_updated_at), 'site_modified'] : [day(o.placed_at), 'placed']);
        const rates = isAdmin(u) || hasPerm(u, 'sensitive.commission') === 'F'; // the agreement stays with its key (security review)
        const shareOf = (i, d) => { const rate = i.commission_rate != null ? Number(i.commission_rate) : !rates ? 0 : Number((mock.vendorRates.filter((r) => r.vendor_id === i.vendor_id && r.since <= d).sort((a, c) => (a.since < c.since ? 1 : -1))[0] || {}).rate || 0); return (Number(i.total) || 0) * rate / 100 + (Number(i.commission_fee) || 0); };
        const itemsOf = (o) => mock.orderItems.filter((x) => Number(x.order_id) === Number(o.id) && !x.removed);
        const base = mock.orders.map((o) => { const [changed, src] = moved(o); return { o, g: grp(o.status), changed, src, placed: day(o.placed_at) }; });
        const counts = (x) => (NOW.includes(x.g) ? true : !!x.g && inR(x.changed));
        if (path === '/rest/v1/rpc/accounts_sales_orders') {
          const G = b.p_group || 'placed'; if (!['placed', 'completed', 'refunded', 'cancelled', 'failed', 'on_hold', 'in_progress'].includes(G)) return json(400, { code: '22023', details: null, hint: null, message: 'invalid: group' });
          const names = hasPerm(u, 'orders.view') !== 'N'; const r2 = (n) => Math.round(n * 100) / 100;
          const pick = base.filter((x) => (G === 'placed' ? inR(x.placed) : NOW.includes(G) ? x.g === G : x.g === G && inR(x.changed)));
          const rows = pick.map((x) => { const its = itemsOf(x.o); const sold = its.filter((i) => G === 'placed' || x.g === 'cancelled' || i.status !== 'ملغي'); const sales = r2(sold.reduce((t, i) => t + (Number(i.total) || 0), 0)); const share = r2(sold.reduce((t, i) => t + shareOf(i, x.placed), 0));
            const raw = x.o.raw || {}; const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
            return { id: x.o.id, number: x.o.number || String(x.o.id), placed: x.placed, changed: x.changed, src: x.src, customer: names ? x.o.customer_name : null,
              makers: [...new Set(its.map((i) => (mock.vendors.find((v) => v.id === i.vendor_id) || {}).name).filter(Boolean))].sort(), status: x.o.status, custom: x.o.status_custom || null, deleted: !!x.o.deleted_at,
              payment: x.o.payment_title || x.o.payment_method || null, total: n(x.o.total), shipping: n(raw.shipping_total), discount: n(raw.discount_total), coupons: (Array.isArray(raw.coupon_lines) ? raw.coupon_lines : []).map((c) => c && c.code).filter(Boolean), sales, share, makers_share: r2(sales - share) }; })
            .sort((p1, p2) => { const k = G === 'placed' ? 'placed' : 'changed'; return p1[k] < p2[k] ? 1 : p1[k] > p2[k] ? -1 : Number(p2.id) - Number(p1.id); });
          return json(200, rows);
        }
        const lines = [];
        for (const x of base) for (const i of itemsOf(x.o)) {
          const dropped = i.status === 'ملغي' && x.g !== 'cancelled'; const one = { v: i.vendor_id || null, o: x.o.id, total: Number(i.total) || 0, share: shareOf(i, x.placed) };
          if (dropped ? inR(x.changed) : counts(x)) lines.push({ ...one, g: dropped ? 'cancelled' : x.g });
          if (inR(x.placed)) lines.push({ ...one, g: 'placed' });
        }
        const out = []; const key = (l) => l.v + '|' + l.g; const groups = new Map();
        for (const l of lines) { if (!groups.has(key(l))) groups.set(key(l), []); groups.get(key(l)).push(l); }
        const row = (v, g, ls, total) => ({ vendor_id: v, grp: g, orders: new Set(ls.map((x) => x.o)).size, sales: Math.round(ls.reduce((t, x) => t + x.total, 0) * 100) / 100, share: Math.round(ls.reduce((t, x) => t + x.share, 0) * 100) / 100, is_total: total });
        for (const ls of groups.values()) if (ls[0].v) out.push(row(ls[0].v, ls[0].g, ls, false));
        for (const g of ['completed', 'refunded', 'cancelled', 'failed', 'in_progress', 'on_hold', 'placed']) { const ls = lines.filter((x) => x.g === g); const n = base.filter((x) => (g === 'placed' ? inR(x.placed) : x.g === g && counts(x))).length; if (ls.length || n) out.push({ ...row(null, g, ls, true), orders: n }); }
        return json(200, out);
      }
      // phase 5.3 (0024): ai_runs — select only (the server writes it): the member's own rows, the admin's all; named columns;
      // eq. filters and gte. on created_at (IBAI.monthSpend)
      if (path === '/rest/v1/ai_runs') {
        if (method !== 'GET') return json(403, { code: '42501', details: null, hint: null, message: 'permission denied for table ai_runs' });
        const COLS = ['id', 'created_at', 'created_by', 'action', 'source', 'tool', 'label', 'product_id', 'batch_id', 'item_index', 'model', 'input_tokens', 'output_tokens', 'cache_read_tokens', 'cache_write_tokens', 'cost_usd', 'credits', 'status', 'error', 'output']; // credits: 0025 · tool: 0187
        const cols = String(url.searchParams.get('select') || '*').split(',').map((x) => x.trim());
        const badCol = cols.find((x) => x !== '*' && !COLS.includes(x)); if (badCol) return json(400, { code: '42703', details: null, hint: null, message: `column ai_runs.${badCol} does not exist` });
        // «سجل الصور» (decision 13 of 2026-12-23-ai-models-live.md): the images only — a run on a tool's cap (source «video») stays when its
        // tool is an image cap's key (`*_img`); the one `or` the app sends here, any other is refused so a change of it shows
        const orF = url.searchParams.get('or');
        if (orF != null && orF !== '(source.is.null,source.neq.video,tool.like.*_img)') return json(400, { code: 'PGRST100', details: null, hint: null, message: `unexpected or filter on ai_runs: ${orF}` });
        const orOk = (x) => orF == null || x.source == null || x.source !== 'video' || /_img$/.test(String(x.tool || ''));
        const eqs = [...url.searchParams.entries()].filter(([k, v]) => COLS.includes(k) && v.startsWith('eq.')).map(([k, v]) => [k, v.slice(3)]);
        const gte = url.searchParams.get('created_at'); const since = gte && gte.startsWith('gte.') ? Date.parse(gte.slice(4)) : null;
        const lim = Number(url.searchParams.get('limit')) || 1000;
        const neqs = [...url.searchParams.entries()].filter(([k, v]) => COLS.includes(k) && v.startsWith('neq.')).map(([k, v]) => [k, v.slice(4)]); // IBAI.spendBreakdown: action=neq.image
        const rows = mock.aiRuns.filter((x) => (isAdmin(u) || x.created_by === u.id) && eqs.every(([k, v]) => String(x[k]) === v) && neqs.every(([k, v]) => String(x[k]) !== v) && orOk(x) && (since === null || Date.parse(x.created_at) >= since)).sort((x, y) => (x.created_at < y.created_at ? 1 : -1)).slice(0, lim);
        return json(200, rows.map((x) => (cols.includes('*') ? { ...x } : Object.fromEntries(cols.map((c) => [c, x[c] === undefined ? null : x[c]])))));
      }
      // phase 5.4 decision 8 (0026): image_imports — select only (a Claude session queues the rows as postgres, the server marks
      // them): the member's own rows, the admin's all; named columns; the in.(…) filter on status; newest first
      // decision 12 (0030): shot_prompts — every member who sees products reads; the admin writes (the mock: read only here, the sync action writes)
      if (path === '/rest/v1/shot_prompts') {
        if (method !== 'GET') return json(403, { code: '42501', details: null, hint: null, message: 'permission denied for table shot_prompts' });
        if (hasPerm(u, 'products.view') === 'N') return json(200, []);
        const COLS = ['id', 'category', 'shot', 'name', 'prompt', 'negative', 'model', 'aspect', 'resolution', 'source_node', 'updated_at', 'updated_by'];
        const cols = String(url.searchParams.get('select') || '*').split(',').map((x) => x.trim());
        const badCol = cols.find((x) => x !== '*' && !COLS.includes(x)); if (badCol) return json(400, { code: '42703', details: null, hint: null, message: `column shot_prompts.${badCol} does not exist` });
        const f = readFilters(url.searchParams, 'shot_prompts'); if (f.bad) return json(400, { code: 'PGRST100', details: null, hint: null, message: 'unexpected filter ' + f.bad });
        const rows = mock.shotPrompts.filter((x) => f.match(x)).sort((x, y) => x.category.localeCompare(y.category, 'ar') || x.shot - y.shot);
        return json(200, rows.map((x) => (cols.includes('*') ? { ...x } : Object.fromEntries(cols.map((c) => [c, x[c] === undefined ? null : x[c]])))));
      }
      if (path === '/rest/v1/image_imports') {
        if (method !== 'GET') return json(403, { code: '42501', details: null, hint: null, message: 'permission denied for table image_imports' });
        const COLS = ['id', 'created_at', 'created_by', 'source', 'folder', 'label', 'product_id', 'urls', 'refs', 'status', 'paths', 'error', 'run_id', 'done_at', 'target', 'items', 'brand_id', 'vendor_id', 'batch_type', 'batch_id']; // 0027: the studio target
        const cols = String(url.searchParams.get('select') || '*').split(',').map((x) => x.trim());
        const badCol = cols.find((x) => x !== '*' && !COLS.includes(x)); if (badCol) return json(400, { code: '42703', details: null, hint: null, message: `column image_imports.${badCol} does not exist` });
        const f = readFilters(url.searchParams, 'image_imports'); if (f.bad) return json(400, { code: 'PGRST100', details: null, hint: null, message: 'unexpected filter ' + f.bad });
        const lim = Number(url.searchParams.get('limit')) || 1000;
        const rows = mock.imageImports.filter((x) => (isAdmin(u) || x.created_by === u.id) && f.match(x)).sort((x, y) => (x.created_at < y.created_at ? 1 : -1)).slice(0, lim);
        return json(200, rows.map((x) => (cols.includes('*') ? { ...x } : Object.fromEntries(cols.map((c) => [c, x[c] === undefined ? null : x[c]])))));
      }
      // phase 5.4 decision 10 (b) (0028): image_shares — select only: the member's own rows, the admin's all; eq. batch_id
      if (path === '/rest/v1/image_shares') {
        if (method !== 'GET') return json(403, { code: '42501', details: null, hint: null, message: 'permission denied for table image_shares' });
        const COLS = ['id', 'created_at', 'created_by', 'batch_id', 'item_index', 'item_key', 'name', 'path', 'url', 'expires_at', 'status', 'creation_ref', 'error', 'sent_at'];
        const cols = String(url.searchParams.get('select') || '*').split(',').map((x) => x.trim());
        const badCol = cols.find((x) => x !== '*' && !COLS.includes(x)); if (badCol) return json(400, { code: '42703', details: null, hint: null, message: `column image_shares.${badCol} does not exist` });
        const f = readFilters(url.searchParams, 'image_shares'); if (f.bad) return json(400, { code: 'PGRST100', details: null, hint: null, message: 'unexpected filter ' + f.bad });
        const rows = mock.imageShares.filter((x) => (isAdmin(u) || x.created_by === u.id) && f.match(x)).sort((x, y) => (x.created_at < y.created_at ? 1 : -1));
        return json(200, rows.map((x) => (cols.includes('*') ? { ...x } : Object.fromEntries(cols.map((c) => [c, x[c] === undefined ? null : x[c]])))));
      }
      // ai_month_credits (0025): this Cairo month's image credits of the rows the member reads (RLS: own rows, the admin's all)
      if (method === 'POST' && path === '/rest/v1/rpc/ai_month_credits') {
        const month = cairoMonth();
        const inMonth = (x) => cairoDayOf(x.created_at).slice(0, 7) === month;
        return json(200, mock.aiRuns.filter((x) => x.action === 'image' && (isAdmin(u) || x.created_by === u.id) && inMonth(x)).reduce((t, x) => t + (Number(x.credits) || 0), 0));
      }
      // ai_month_cost (0024): this Cairo month's cost of the rows the member reads (RLS: own rows, the admin's all)
      if (method === 'POST' && path === '/rest/v1/rpc/ai_month_cost') {
        const month = cairoMonth();
        const inMonth = (x) => cairoDayOf(x.created_at).slice(0, 7) === month;
        return json(200, Math.round(mock.aiRuns.filter((x) => (isAdmin(u) || x.created_by === u.id) && inMonth(x)).reduce((t, x) => t + (Number(x.cost_usd) || 0), 0) * 1e6) / 1e6);
      }
      // settings (0002): read with settings.view <> N; team / integrations / security written with settings.team = F, every other
      // section (the AI settings «ai» of phase 5.3 decision 8) by the admin only; upsert on section
      if (path === '/rest/v1/settings' && ['GET', 'POST', 'PATCH'].includes(method)) {
        if (hasPerm(u, 'settings.view') === 'N') return method === 'GET' ? json(200, []) : json(401, { code: '42501', details: null, hint: null, message: 'new row violates row-level security policy for table "settings"' });
        const eq = url.searchParams.get('section'); const want = eq && eq.startsWith('eq.') ? eq.slice(3) : null;
        const single = /vnd\.pgrst\.object\+json/.test(hd.accept || '');
        const pick = (r) => { const cols = String(url.searchParams.get('select') || '*').split(',').map((x) => x.trim()); return cols.includes('*') ? { ...r } : Object.fromEntries(cols.map((c) => [c, r[c] === undefined ? null : r[c]])); };
        if (method === 'GET') { const rows = mock.settings.filter((r) => want === null || r.section === want).map(pick); return single ? (rows.length ? json(200, rows[0]) : json(200, null)) : json(200, rows); }
        const may = (section) => (['team', 'integrations', 'security'].includes(section) ? hasPerm(u, 'settings.team') === 'F' : isAdmin(u));
        const rows = [].concat(body()); const merge = /resolution=merge-duplicates/.test(hd.prefer || '');
        if (method === 'PATCH') {
          const i = mock.settings.findIndex((r) => r.section === want); if (i < 0 || !may(want)) return json(401, { code: '42501', details: null, hint: null, message: 'permission denied' });
          // live-sync decision 6: «لسه زي ما أنا شايفه» — updated_at=eq.<what was on the screen>; no row written when it moved on
          const ua = url.searchParams.get('updated_at'); const hit = !ua || (ua.startsWith('eq.') && mock.settings[i].updated_at === ua.slice(3));
          if (hit) { mock.settings[i] = { ...mock.settings[i], ...rows[0], updated_at: new Date(Math.max(Date.now(), Date.parse(mock.settings[i].updated_at || 0) + 1)).toISOString(), updated_by: u.id }; mock.settingsWrites = (mock.settingsWrites || []).concat([{ section: want, keys: Object.keys(rows[0].data || {}) }]); }
          if (/count=exact/.test(hd.prefer || '')) return route.fulfill({ status: 204, headers: { ...cors, 'content-range': '*/' + (hit ? 1 : 0), 'access-control-expose-headers': 'content-range' } });
          return empty(204);
        }
        if (rows.some((r) => !may(r.section))) return json(401, { code: '42501', details: null, hint: null, message: 'new row violates row-level security policy for table "settings"' });
        if (!merge && rows.some((r) => mock.settings.some((x) => x.section === r.section))) return json(409, { code: '23505', details: null, hint: null, message: 'duplicate key value violates unique constraint "settings_pkey"' });
        for (const r of rows) { const i = mock.settings.findIndex((x) => x.section === r.section); const row = { section: r.section, data: r.data ?? {}, updated_at: new Date().toISOString(), updated_by: u.id }; if (i >= 0) mock.settings[i] = row; else mock.settings.push(row); }
        return json(201, []);
      }
      // phase 5.2 (0023): studio_batches (products.add = F: select / insert / update of the granted columns, no delete), sku_colors
      // (read products.view <> N, insert products.add = F; 23505 on a taken code / name), sku_serial + sku_serial_take
      const sb = /^\/rest\/v1\/(studio_batches|sku_colors|sku_serial)$/.exec(path);
      if (sb) {
        const t = sb[1]; const add = isAdmin(u) || hasPerm(u, 'products.add') === 'F'; const single = /vnd\.pgrst\.object\+json/.test(hd.accept || '');
        const idEq = (url.searchParams.get('id') || '').replace(/^eq\./, '');
        if (t === 'sku_serial') return json(200, hasPerm(u, 'products.view') === 'N' ? [] : [{ next: mock.skuSerial }]);
        if (t === 'sku_colors') {
          if (method === 'GET') return json(200, hasPerm(u, 'products.view') === 'N' ? [] : mock.skuColors.slice().sort((a, c) => a.name_en.localeCompare(c.name_en)));
          if (!add) return json(403, { code: '42501', details: null, hint: null, message: 'new row violates row-level security policy for table "sku_colors"' });
          const r = body(); if (mock.skuColors.some((c) => c.code === r.code || c.name_en.toLowerCase() === String(r.name_en).toLowerCase())) return json(409, { code: '23505', details: null, hint: null, message: 'duplicate key value violates unique constraint "sku_colors_code_key"' });
          const row = { id: mock.skuColors.length + 100, name_en: r.name_en, name_ar: r.name_ar, code: r.code, hex: r.hex || null }; mock.skuColors.push(row);
          return json(201, single ? row : [row]);
        }
        if (!add) return method === 'GET' ? json(200, []) : json(403, { code: '42501', details: null, hint: null, message: 'new row violates row-level security policy for table "studio_batches"' });
        if (method === 'GET') {
          // B5: the bundles page asks for type = Bundle and reads state->bundle — the mock answers both (the real PostgREST filters and
          // aliases the JSON path itself)
          const typeEq = (url.searchParams.get('type') || '').replace(/^eq\./, '');
          const wantBundle = /state->bundle/.test(url.searchParams.get('select') || '');
          const rows = mock.studioBatches.filter((x) => (idEq ? x.id === idEq : !x.archived_at) && (!typeEq || x.type === typeEq))
            .map((x) => (wantBundle ? { ...x, bundle: x.state && x.state.bundle && typeof x.state.bundle === 'object' ? x.state.bundle : {} } : { ...x }));
          return json(200, single ? rows[0] || null : rows);
        }
        const b = body(); const GRANT = ['title', 'brand_id', 'vendor_id', 'type', 'state', 'step', 'archived_at'];
        if (Object.keys(b).some((k) => !GRANT.includes(k))) return json(403, { code: '42501', details: null, hint: null, message: 'permission denied for table studio_batches' });
        if (method === 'POST') { mock.studioSeq += 1; const row = { id: '0b6f2f5e-1d2c-4a8b-9e3f-' + String(mock.studioSeq).padStart(12, '0'), title: b.title, brand_id: b.brand_id || null, vendor_id: b.vendor_id || null, type: b.type || 'Simple', state: b.state || {}, step: b.step || 1, status: 'draft', result: null, updated_at: new Date().toISOString(), archived_at: null };
          mock.studioBatches.unshift(row); mock.studioWrites.push({ op: 'insert', id: row.id, step: row.step }); return json(201, single ? row : [row]); }
        if (method === 'PATCH') { const row = mock.studioBatches.find((x) => x.id === idEq); if (!row) return json(200, single ? null : []); Object.assign(row, b, { updated_at: new Date().toISOString() }); mock.studioWrites.push({ op: 'update', id: row.id, step: row.step, keys: Object.keys(b) }); return json(200, single ? { ...row } : [{ ...row }]); }
      }
      if (method === 'POST' && path === '/rest/v1/rpc/sku_serial_take') {
        const n = Number(body().n); if (!(isAdmin(u) || hasPerm(u, 'products.add') === 'F')) return json(403, { code: '42501', details: null, hint: null, message: 'products.add is needed' });
        if (!(n >= 1 && n <= 200)) return json(400, { code: '22023', details: null, hint: null, message: 'n is 1..200' });
        const first = mock.skuSerial; mock.skuSerial += n; mock.serialTakes.push(n); return json(200, first);
      }
      // product_stock_list / product_stock_set (0271 — Safwat 19 Dec, product-stock stage 1): the hub's open «متاح للبيع» lots by SKU and owner
      // (on hand less what orders hold), what orders hold, and the maker's ready pieces the team typed (mock.productStock)
      if (method === 'POST' && path === '/rest/v1/rpc/product_stock_list') {
        if (hasPerm(u, 'products.view') === 'N') return json(403, { code: '42501', details: null, hint: null, message: 'forbidden' });
        if (mock.stockListFail) return json(500, { code: 'XX000', details: null, hint: null, message: 'down' }); // product-stock decision 20: a read that fails
        const by = new Map(); const at = (k) => { if (!by.has(k)) by.set(k, { sku: k, hub_mine: 0, hub_trust: 0, hub_held: 0, maker_ready: 0, site_sync: false, when_out: 'demand' }); return by.get(k); };
        for (const l of mock.inv.inv_lots) {
          if (l.closed_at || l.reason !== 'متاح للبيع' || !l.sku) continue;
          const ms = mock.inv.inv_moves.filter((m) => m.lot_id === l.id);
          const on = ms.reduce((n, m) => n + (['in', 'adjust'].includes(m.type) ? m.qty : ['out', 'ship'].includes(m.type) ? -m.qty : 0), 0);
          const held = Math.max(ms.reduce((n, m) => n + (m.type === 'reserve' ? m.qty : ['release', 'ship'].includes(m.type) ? -m.qty : 0), 0), 0);
          const r = at(l.sku); const free = Math.max(on - held, 0); if (l.mode === 'ملك ابتكر') r.hub_mine += free; else r.hub_trust += free; r.hub_held += held;
        }
        for (const x of mock.productStock || []) Object.assign(at(x.sku), { maker_ready: x.maker_ready, site_sync: !!x.site_sync, when_out: x.when_out || 'demand',
          hub_pending: x.hub_pending || 0, product_id: x.product_id || null, variation_id: x.variation_id || null, pushed: x.pushed || null, pushed_at: x.pushed_at || null, push_error: x.push_error || null });
        return json(200, [...by.values()].map((r) => ({ hub_pending: 0, product_id: null, variation_id: null, pushed: null, pushed_at: null, push_error: null, ...r }))
          .filter((r) => r.hub_mine + r.hub_trust + r.hub_held + r.maker_ready > 0 || r.site_sync || r.pushed));
      }
      // product_stock_sync_set (0273 — product stock stage 2): one product's SKUs speak on the site or stop (mock.stockSync records the calls)
      if (method === 'POST' && path === '/rest/v1/rpc/product_stock_sync_set') {
        const b = body(); if (!(isAdmin(u) || hasPerm(u, 'products.edit') === 'F')) return json(403, { code: '42501', details: null, hint: null, message: 'forbidden' });
        const items = Array.isArray(b.p_items) ? b.p_items : [];
        if (!items.length || typeof b.p_sync !== 'boolean' || !(b.p_when == null || ['demand', 'out'].includes(b.p_when))) return json(400, { code: '22023', details: null, hint: null, message: 'invalid' });
        mock.productStock = mock.productStock || [];
        for (const it of items) { let r = mock.productStock.find((x) => x.sku === it.sku); if (!r) { r = { sku: it.sku, maker_ready: 0, site_sync: false, when_out: 'demand' }; mock.productStock.push(r); }
          Object.assign(r, { site_sync: b.p_sync, when_out: b.p_when || r.when_out, product_id: b.p_product, variation_id: it.variation_id || null }); }
        (mock.stockSync = mock.stockSync || []).push({ product: b.p_product, items, sync: b.p_sync, when: b.p_when });
        return json(200, items.length);
      }
      if (method === 'POST' && path === '/rest/v1/rpc/product_stock_set') {
        const b = body(); if (!(isAdmin(u) || hasPerm(u, 'products.edit') === 'F')) return json(403, { code: '42501', details: null, hint: null, message: 'forbidden' });
        const skus = (b.p_skus || []).map((x) => String(x || '').trim()).filter(Boolean); const n = b.p_maker;
        if (!skus.length || (n != null && !(Number.isInteger(n) && n >= 0 && n <= 9999))) return json(400, { code: '22023', details: null, hint: null, message: 'invalid' });
        mock.productStock = mock.productStock || [];
        for (const k of skus) { let r = mock.productStock.find((x) => x.sku === k); if (!r) { r = { sku: k, maker_ready: 0, site_sync: false, when_out: 'demand' }; mock.productStock.push(r); }
          if (n != null) r.maker_ready = n; if (b.p_sync != null) r.site_sync = !!b.p_sync; if (b.p_when != null) r.when_out = b.p_when; }
        (mock.stockSets = mock.stockSets || []).push({ skus, maker: n });
        return json(200, null);
      }
      // products_report (0022, decision 20): the products page's reports tab — totals only, products.view <> N; an Arabic line counts under its English product
      if (method === 'POST' && path === '/rest/v1/rpc/products_report') {
        const b = body(); (mock.reportCalls = mock.reportCalls || []).push({ from: b.p_from, to: b.p_to });
        if (hasPerm(u, 'products.view') === 'N') return json(403, { code: '42501', details: null, hint: null, message: 'products.view is needed' });
        if (!b.p_from || !b.p_to || b.p_to < b.p_from) return json(400, { code: '22023', details: null, hint: null, message: 'bad range' });
        if (mock.reportFail) return json(500, { code: 'XX000', details: null, hint: null, message: 'boom' });
        const sold = mock.orders.filter((o) => { const d = o.placed_at ? cairoDayOf(o.placed_at) : ''; return d >= b.p_from && d <= b.p_to && !['ملغي', 'استرجاع', 'فشل'].includes(o.status); });
        const prod = (id) => mock.products.find((p) => Number(p.id) === Number(id));
        const lines = sold.flatMap((o) => mock.orderItems.filter((i) => Number(i.order_id) === Number(o.id) && !i.removed)).map((i) => {
          const p = i.product_id != null ? prod(i.product_id) : null; const en = p && p.lang === 'ar' && p.translation_ids ? Number(p.translation_ids.en) : null;
          return { ...i, key: en || (i.product_id != null ? Number(i.product_id) : null) }; });
        const groups = new Map();
        for (const l of lines) { const k = l.key != null ? String(l.key) : 'n:' + String(l.name).trim().toLowerCase(); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(l); }
        const sum = (ls, f) => Math.round(ls.reduce((t, x) => t + (Number(x[f]) || 0), 0) * 100) / 100;
        const g = [...groups.values()].map((ls) => ({ key: ls[0].key, name: ls[0].name, skus: [...new Set(ls.map((x) => x.sku).filter(Boolean))], vendor_id: ls[0].vendor_id || null, qty: sum(ls, 'qty'), orders: new Set(ls.map((x) => x.order_id)).size, revenue: sum(ls, 'total') }))
          .sort((x, y) => y.qty - x.qty || y.revenue - x.revenue || String(x.name).localeCompare(String(y.name)));
        const cm = new Map();
        for (const l of lines) { const p = l.key != null ? prod(l.key) : null; for (const c of (p && p.category_ids) || []) { if (!cm.has(c)) cm.set(c, []); cm.get(c).push(l); } }
        const cats = [...cm].map(([id, ls]) => ({ id, sold: sum(ls, 'qty'), revenue: sum(ls, 'total'), orders: new Set(ls.map((x) => x.order_id)).size, products: new Set(ls.map((x) => x.key)).size })).sort((x, y) => y.sold - x.sold || y.revenue - x.revenue);
        return json(200, { orders: sold.length, qty: sum(lines, 'qty'), revenue: sum(lines, 'total'), distinct: g.length, top: g.slice(0, 20), cats });
      }
      // 0008: profiles.twofa follows these two definer RPCs; both need an aal2 token (enrolled: also a verified TOTP factor of the
      // caller), else 42501 'aal2_required' (PostgREST: 403 for a signed-in caller); void → 204
      const mfa = /^\/rest\/v1\/rpc\/(mark_twofa_enrolled|mark_twofa_disabled)$/.exec(path);
      if (method === 'POST' && mfa) {
        const on = mfa[1] === 'mark_twofa_enrolled';
        const ok = !mock.twofaRefused && u.aal === 'aal2' && (!on || mock.factors.some((x) => x.user_id === u.id && x.factor_type === 'totp' && x.status === 'verified'));
        mock.twofaCalls.push({ fn: mfa[1], aal: u.aal, result: ok ? 'ok' : 'aal2_required' });
        if (!ok) return json(403, { code: '42501', details: null, hint: null, message: 'aal2_required' });
        profileOf(u.id).twofa = on;
        return empty(204);
      }
      // 0012 (plan 3.1): the two definer RPCs on the maker's temporary password — the admin or vendors.edit = F (else 42501), the
      // password rules again on the server (22023), 0A000 without Vault; the secret lives in the vault under the row's secret_id;
      // every set and every reveal writes its own activity_log row (actor = the caller, new_value null). Scalars come back as JSON.
      // phase 3.3 (review I-1) vendor_push_pending(p_vendor, p_fields): the push rule of push_vendor (the admin, vendors.edit F — a rate
      // field with sensitive.commission F too —, or vendors.edit P for the contact fields alone), the synced names only (22023 when none),
      // P0002 for an unknown maker; push_pending ∪ fields, sorted; the new list comes back. Recorded in mock.rpcs.
      // 0015 (plan 3.3 decision 12): vendor_rate_set / vendor_category_rate_set — the rate / category rate dated today, a same-day
      // change replacing the day's row; admin or sensitive.commission = F (42501); 22023 out of range; P0002 unknown maker; set_by =
      // the caller's name. Recorded in vendorWrites as { table, op: 'insert' | 'update', vendor_id, [woo_category_id,] rate, since,
      // set_by[, flat] } (flat only when given, like the insert path).
      // 0016 (plan 3.4): vendor_commission_set — the type, the default rate / flat and the hand-set categories at once; today, a same-day
      // change replacing the day's rows; recorded in vendorWrites as { table: 'vendor_commission', vendor_id, type, rate, flat, categories }
      // 0018 (phase 3.6): order_complete — the rating and «مكتمل» in one call; orders.status = F (else 42501, as the guard);
      // figures 1–5 and a note of 500 characters at most (else 22023); an order the caller cannot see → P0002. The status change
      // is recorded in patches like a PATCH, the rating in ratings.
      // 0095 (owner batch 2 decision 22): the admin's order statuses — add («بتتحسب زي» a base, its own slug or none), the slug,
      // delete (an added one with no order on it), the order of the whole list. Recorded in statusWrites.
      const osr = method === 'POST' && /^\/rest\/v1\/rpc\/(order_status_add|order_status_slug|order_status_delete|order_status_order)$/.exec(path);
      if (osr) {
        const b = body(); const refuse = (status, code, message) => json(status, { code, details: null, hint: null, message }); const SM = mock.statusMap;
        if (!isAdmin(u)) return refuse(403, '42501', 'admin only');
        const BASES = ['معلّق', 'قيد الانتظار', 'جاري التنفيذ', 'جاهز للشحن', 'قيد الشحن', 'مكتمل', 'استرجاع', 'ملغي', 'فشل'];
        const slugOk = (x) => x == null || /^[a-z0-9][a-z0-9-]{0,39}$/.test(x);
        mock.statusWrites = mock.statusWrites || []; mock.statusWrites.push({ rpc: osr[1], ...b });
        if (osr[1] === 'order_status_add') {
          const name = String(b.p_name || '').trim();
          if (name.length < 2 || name.length > 30 || /[<>"'&\u0000-\u001f]/.test(name)) return refuse(400, '23514', 'invalid: name');
          if (SM.some((x) => x.system_status === name)) return refuse(409, '23505', 'invalid: exists');
          if (!BASES.includes(b.p_base)) return refuse(400, '22023', 'invalid: base');
          if (!slugOk(b.p_slug)) return refuse(400, '23514', 'status_map_slug_check');
          SM.push({ id: Math.max(...SM.map((x) => x.id)) + 1, system_status: name, woo_status: b.p_slug || null, direction: 'both', sort: Math.max(...SM.map((x) => x.sort)) + 1, base: b.p_base });
          return json(200, null);
        }
        const row = SM.find((x) => x.system_status === b.p_name);
        if (osr[1] === 'order_status_slug') { if (!row) return refuse(404, 'P0002', 'no such status'); if (!slugOk(b.p_slug)) return refuse(400, '23514', 'status_map_slug_check'); row.woo_status = b.p_slug || null; return json(200, null); }
        if (osr[1] === 'order_status_delete') {
          if (!row) return refuse(404, 'P0002', 'no such status'); if (!row.base) return refuse(400, '22023', 'invalid: base status');
          if (mock.orders.some((o) => o.status_custom === row.system_status)) return refuse(409, '23503', 'in_use');
          SM.splice(SM.indexOf(row), 1); return json(200, null);
        }
        const names = Array.isArray(b.p_names) ? b.p_names : [];
        if (names.length !== SM.length || new Set(names).size !== names.length || !SM.every((x) => names.includes(x.system_status))) return refuse(400, '22023', 'invalid: names');
        names.forEach((n, i) => { SM.find((x) => x.system_status === n).sort = i + 1; }); return json(200, null);
      }
      // 0182: orders_archive(p_ids, p_on) — orders.view + orders.status = F (else 42501); in: every order of the list must be «مكتمل» /
      // «ملغي» / «استرجاع» / «فشل» (the base status) or nothing moves and the answer names them; out: the archived ones of the list
      if (method === 'POST' && path === '/rest/v1/rpc/orders_archive') {
        if (mock.ordersDown) return json(503, { message: 'mock: orders down' });
        const b = body(); const refuse = (status, code, message) => json(status, { code, details: null, hint: null, message });
        if (hasPerm(u, 'orders.view') === 'N' || hasPerm(u, 'orders.status') !== 'F') return refuse(403, '42501', 'orders.status = F is required to archive orders');
        if (typeof b.p_on !== 'boolean') return refuse(400, '22023', 'invalid: on');
        const ids = [...new Set((Array.isArray(b.p_ids) ? b.p_ids : []).map(Number).filter((n) => Number.isInteger(n)))];
        if (!ids.length || ids.length > 5000) return refuse(400, '22023', 'invalid: ids');
        const live = mock.orders.filter((o) => ids.includes(Number(o.id)) && !o.deleted_at);
        mock.archiveCalls = (mock.archiveCalls || []).concat([{ ids, on: b.p_on, by: u.email }]);
        if (b.p_on) {
          const blocked = live.filter((o) => !o.archived_at && !ARCHIVABLE.includes(o.status)).sort((x, y) => x.id - y.id).map((o) => ({ id: o.id, number: o.number, status: o.status_custom || o.status }));
          if (blocked.length) return json(200, { archived: 0, blocked });
          const go = live.filter((o) => !o.archived_at); const at = new Date().toISOString();
          go.forEach((o) => { o.archived_at = at; o.archived_by = u.id; });
          return json(200, { archived: go.length, blocked: [] });
        }
        const back = live.filter((o) => o.archived_at); back.forEach((o) => { o.archived_at = null; o.archived_by = null; });
        return json(200, { restored: back.length, blocked: [] });
      }
      // 0246: the makers' execution limits — the counts (vendors.view), a maker's own limits (the admin or vendors.edit = F), the pause rows
      if (method === 'POST' && path === '/rest/v1/rpc/maker_exec_counts') {
        if (hasPerm(u, 'vendors.view') === 'N') return json(403, { code: '42501', details: null, hint: null, message: 'not allowed' });
        return json(200, mock.makerCounts || []);
      }
      if (method === 'POST' && path === '/rest/v1/rpc/vendor_exec_limits_set') {
        const b = body(); if (!(isAdmin(u) || hasPerm(u, 'vendors.edit') === 'F')) return json(403, { code: '42501', details: null, hint: null, message: 'forbidden' });
        const ok = (x) => x == null || (Number.isInteger(x) && x >= 1 && x <= 999); if (!ok(b.p_orders)) return json(400, { code: '22023', details: null, hint: null, message: 'invalid: orders' }); if (!ok(b.p_pieces)) return json(400, { code: '22023', details: null, hint: null, message: 'invalid: pieces' });
        const v = mock.vendors.find((x) => x.id === b.p_vendor); if (!v) return json(400, { code: 'P0002', details: null, hint: null, message: 'missing' });
        v.exec_orders_max = b.p_orders; v.exec_pieces_max = b.p_pieces; (mock.execLimits = mock.execLimits || []).push({ vendor: b.p_vendor, orders: b.p_orders, pieces: b.p_pieces }); return json(200, null);
      }
      if (method === 'GET' && path === '/rest/v1/maker_exec') return json(200, hasPerm(u, 'vendors.view') === 'N' ? [] : (mock.makerExec || []));
      // 0245: «طلبات خاصة» and the note's pictures — orders.view + orders.status = F, not archived, the pictures of this line
      if (method === 'POST' && (path === '/rest/v1/rpc/order_item_special_set' || path === '/rest/v1/rpc/order_item_note_files_set')) {
        const b = body(); const refuse = (status, code, message) => json(status, { code, details: null, hint: null, message });
        if (hasPerm(u, 'orders.view') === 'N' || hasPerm(u, 'orders.status') !== 'F') return refuse(403, '42501', 'forbidden');
        const it = (mock.orderItems || []).find((x) => Number(x.id) === Number(b.p_item)); if (!it) return refuse(400, 'P0002', 'missing');
        if (archivedOrder(it.order_id)) return refuse(403, '42501', 'archived');
        const okFile = (f) => typeof f === 'string' && f.startsWith(it.order_id + '/' + it.id + '/') && (mock.orderFiles || new Map()).has(f);
        mock.specialCalls = mock.specialCalls || []; mock.specialCalls.push({ path, ...b });
        if (path.endsWith('note_files_set')) { const fs = [...new Set(b.p_files || [])]; if (fs.length > 6 || !fs.every(okFile)) return refuse(400, '22023', 'invalid: files'); it.note_files = fs; return json(200, fs); }
        const sp = b.p_special || {}; const fs = [...new Set(sp.files || [])]; if (fs.length > 6 || !fs.every(okFile)) return refuse(400, '22023', 'invalid: files');
        const price = sp.price === '' || sp.price == null ? null : Number(sp.price); if (price != null && !(price >= 0)) return refuse(400, '22023', 'invalid: price');
        const out = !sp.size && !sp.color && price == null && !fs.length ? null : { size: sp.size || null, color: sp.color || null, price, files: fs, at: new Date().toISOString(), by: u.id };
        it.special = out; it.special_total = price; return json(200, out);
      }
      if (method === 'POST' && path === '/rest/v1/rpc/order_complete') {
        if (mock.ordersDown) return json(503, { message: 'mock: orders down' });
        const b = body(); const refuse = (status, code, message) => json(status, { code, details: null, hint: null, message });
        if (archivedOrder(b.p_order)) return refuse(403, '42501', 'archived: take the order out of the archive first'); // 0182
        const ok = (n) => Number.isInteger(n) && n >= 1 && n <= 5; const note = typeof b.p_note === 'string' && b.p_note.trim() ? b.p_note.trim() : null;
        if (!ok(b.p_sat) || !ok(b.p_manners) || (note && note.length > 500)) return refuse(400, '22023', 'the rating figures are 1 to 5');
        const o = hasPerm(u, 'orders.view') === 'N' ? null : mock.orders.find((x) => Number(x.id) === Number(b.p_order));
        if (!o) return refuse(400, 'P0002', 'order not found');
        if (hasPerm(u, 'orders.status') !== 'F') return refuse(403, '42501', 'orders.status = F is required to change an order status or confirmation');
        if (b.p_from != null && o.status !== b.p_from) return refuse(400, 'IBSTL', 'stale: the order is no longer on that status'); // 0105: somebody moved it first
        Object.assign(o, { status: 'مكتمل', updated_at: new Date().toISOString(), status_at: new Date().toISOString() }); mock.patches.push({ table: 'orders', id: o.id, status: 'مكتمل' });
        mock.ratings.push({ order_id: o.id, sat: b.p_sat, manners: b.p_manners, note, by_user: u.id });
        return json(200, mock.ratings.length);
      }
      // 0033 (phase 5.5 decision 10): order_delete — a cancelled order marked deleted with a reason; orders.view N / unknown /
      // already deleted → P0002; orders.status <> F → 42501; not «ملغي» or an empty / long reason → 22023. Recorded in deletes;
      // orders_v leaves the order out afterwards (the row stays in mock.orders with deleted_at).
      // 0151 (the meeting of 23 Nov [#15]): «تم الشحن» — the same shapes as order_shipment_add on the server
      if (method === 'POST' && path === '/rest/v1/rpc/order_shipment_add') {
        const b = body(); const refuse = (status, code, message) => json(status, { code, details: null, hint: null, message });
        if (hasPerm(u, 'orders.view') === 'N' || !(hasPerm(u, 'orders.status') === 'F' || hasPerm(u, 'orders.edit') !== 'N')) return refuse(403, '42501', 'forbidden');
        const o = mock.orders.find((x) => Number(x.id) === Number(b.p_order) && !x.deleted_at); if (!o) return refuse(400, 'P0002', 'not found');
        if (o.archived_at) return refuse(403, '42501', 'archived: take the order out of the archive first'); // 0182: order_shipments_archive_guard
        const app = typeof b.p_app === 'string' ? b.p_app.trim() : ''; const amt = b.p_amount == null ? null : Number(b.p_amount);
        const bad = (f) => refuse(400, '22023', 'invalid: ' + f);
        if (!['warehouse', 'customer'].includes(b.p_leg)) return bad('leg');
        if (!['bosta', 'ride', 'maker', 'courier'].includes(b.p_method) || (b.p_leg === 'customer' && !['bosta', 'ride'].includes(b.p_method))) return bad('method');
        if (app && (app.length > 40 || /[<>]/.test(app))) return bad('app');
        if (b.p_method === 'ride' && (!app || !(amt > 0))) return bad('amount');
        if (b.p_leg === 'warehouse' && b.p_method === 'bosta' && !(amt > 0)) return bad('amount');
        if (b.p_leg === 'customer' && b.p_method === 'ride' && !['company', 'customer'].includes(b.p_payer)) return bad('payer');
        mock.shipments = mock.shipments || []; const id = mock.shipments.length + 1;
        mock.shipments.push({ id, order_id: o.id, item_id: b.p_item, leg: b.p_leg, method: b.p_method, app_name: b.p_method === 'ride' ? app : null, amount: ['ride', 'bosta'].includes(b.p_method) ? amt : null,
          payer: b.p_method === 'ride' && b.p_leg === 'customer' ? b.p_payer : amt != null ? 'maker' : null, vendor_move_id: b.p_vendor_move, expense_id: b.p_expense, by: u.email });
        return json(200, id);
      }
      if (path === '/rest/v1/order_shipments' && method === 'GET') { // 0151: the shipments (orders.view)
        const rows = hasPerm(u, 'orders.view') === 'N' ? [] : (mock.shipments || []).filter((r) => r.payer === 'customer').map((r) => ({ order_id: r.order_id, amount: r.amount }));
        return json(200, rows);
      }
      if (method === 'POST' && path === '/rest/v1/rpc/order_delete') {
        if (mock.ordersDown) return json(503, { message: 'mock: orders down' });
        const b = body(); const refuse = (status, code, message) => json(status, { code, details: null, hint: null, message });
        if (hasPerm(u, 'orders.view') === 'N') return refuse(400, 'P0002', 'order not found');
        if (hasPerm(u, 'orders.status') !== 'F') return refuse(403, '42501', 'orders.status = F is required to delete a cancelled order');
        const reason = typeof b.p_reason === 'string' ? b.p_reason.trim() : '';
        if (!reason || reason.length > 120) return refuse(400, '22023', 'a delete reason of 1 to 120 characters is required');
        const o = mock.orders.find((x) => Number(x.id) === Number(b.p_order) && !x.deleted_at);
        if (!o) return refuse(400, 'P0002', 'order not found');
        if (o.archived_at) return refuse(403, '42501', 'archived: take the order out of the archive first'); // 0182
        if (o.status !== 'ملغي') return refuse(400, '22023', 'only a cancelled order can be deleted');
        Object.assign(o, { deleted_at: new Date().toISOString(), deleted_by: u.id, delete_reason: reason });
        mock.deletes.push({ order_id: o.id, reason, by: u.email });
        return json(200, o.id);
      }
      // 0080 (the owner, 11 Nov — B2): vendor_main_categories_set — the admin or vendors.edit = F; a newly picked id is a main category of
      // the site (no parent), 20 at most, a repeat kept once; writes main_categories and their names in category (none = null)
      if (method === 'POST' && path === '/rest/v1/rpc/vendor_main_categories_set') {
        const b = body(); const vid = String(b.p_vendor || '').toLowerCase();
        const refuse = (status, code, message) => json(status, { code, details: null, hint: null, message });
        if (!(isAdmin(u) || hasPerm(u, 'vendors.edit') === 'F')) return refuse(403, '42501', "vendors.edit = F is required to change a maker's main categories");
        const v = mock.vendors.find((x) => x.id === vid); if (!v) return refuse(400, 'P0002', 'maker not found');
        const ids = [...new Set((Array.isArray(b.p_ids) ? b.p_ids : []).map(Number).filter((x) => Number.isInteger(x)))]; const cur = Array.isArray(v.main_categories) ? v.main_categories : [];
        if (ids.length > 20 || ids.some((x) => !cur.includes(x) && !mock.wooCategories.some((c) => Number(c.id) === x && !Number(c.parent_id)))) return refuse(400, '22023', 'invalid: main_categories');
        const names = ids.map((x) => (mock.wooCategories.find((c) => Number(c.id) === x) || {}).name).filter(Boolean).join('، ').slice(0, 300) || null;
        Object.assign(v, { main_categories: ids, category: names, updated_at: new Date().toISOString() });
        mock.vendorWrites.push({ table: 'vendor_main_categories', vendor_id: vid, ids, category: names, by: u.email });
        return json(200, { main_categories: ids, category: names });
      }
      // 0307 (Instinct item 5): vendor_sub_categories_set — the admin or vendors.edit = F; a newly picked id is a sub-category (a parent), 100 at most
      if (method === 'POST' && path === '/rest/v1/rpc/vendor_sub_categories_set') {
        const b = body(); const vid = String(b.p_vendor || '').toLowerCase();
        const refuse = (status, code, message) => json(status, { code, details: null, hint: null, message });
        if (!(isAdmin(u) || hasPerm(u, 'vendors.edit') === 'F')) return refuse(403, '42501', "vendors.edit = F is required to change a maker's sub-categories");
        const v = mock.vendors.find((x) => x.id === vid); if (!v) return refuse(400, 'P0002', 'maker not found');
        const ids = [...new Set((Array.isArray(b.p_ids) ? b.p_ids : []).map(Number).filter((x) => Number.isInteger(x)))]; const cur = Array.isArray(v.sub_categories) ? v.sub_categories : [];
        if (ids.length > 100 || ids.some((x) => !cur.includes(x) && !mock.wooCategories.some((c) => Number(c.id) === x && Number(c.parent_id)))) return refuse(400, '22023', 'invalid: sub_categories');
        Object.assign(v, { sub_categories: ids, updated_at: new Date().toISOString() });
        mock.vendorWrites.push({ table: 'vendor_sub_categories', vendor_id: vid, ids, by: u.email });
        return json(200, { sub_categories: ids });
      }
      // 0287 (maker portal v2): portal_requests under its RLS (vendors.view ≠ N; the bank kind with sensitive.vendor_bank = F), and the
      // three RPCs — portal_settings (the approvers, the default «متابعة الموردين» at «مدير», can_decide), portal_approvers_set (the admin;
      // null = the default) and portal_request_decide (the approvers only, a pending request only, done | rejected with a reply)
      if (path === '/rest/v1/portal_requests' && method === 'GET') {
        if (!isAdmin(u) && hasPerm(u, 'vendors.view') === 'N') return json(200, []);
        const bankOk = isAdmin(u) || hasPerm(u, 'sensitive.vendor_bank') === 'F';
        return json(200, (mock.portalRequests || []).filter((r) => r.kind !== 'bank' || bankOk).slice().sort((a, b) => (a.created_at < b.created_at ? 1 : -1)));
      }
      if (method === 'POST' && /^\/rest\/v1\/rpc\/portal_(settings|approvers_set|request_decide)$/.test(path)) {
        const fn = path.split('/').pop(); const b = body(); const refuse = (status, code, message) => json(status, { code, details: null, hint: null, message });
        const DEF = { vendors_followup: ['manager'] }; const appr = () => mock.portalApprovers || DEF;
        const canDecide = () => isAdmin(u) || (hasPerm(u, 'vendors.view') !== 'N' && ((appr()[u.role_id] || []).includes(u.level || 'employee') || (u.extra_roles || []).some((r) => (appr()[r] || []).includes('employee'))));
        if (fn === 'portal_settings') return json(200, isAdmin(u) || hasPerm(u, 'vendors.view') !== 'N' ? { approvers: appr(), approvers_custom: !!mock.portalApprovers, approvers_default: DEF, can_decide: canDecide() } : null);
        if (fn === 'portal_approvers_set') {
          if (!isAdmin(u)) return refuse(403, '42501', 'admin only');
          mock.portalApprovers = b.p_access == null ? null : b.p_access; return json(200, appr());
        }
        if (!canDecide()) return refuse(403, '42501', 'not an approver');
        const r = (mock.portalRequests || []).find((x) => x.id === Number(b.p_id));
        if (!r || r.status !== 'pending') return refuse(400, 'P0002', 'not pending');
        if (r.kind === 'bank' && !(isAdmin(u) || hasPerm(u, 'sensitive.vendor_bank') === 'F')) return refuse(403, '42501', 'vendor_bank');
        if (!['done', 'rejected'].includes(b.p_decision)) return refuse(400, '22023', 'invalid: decision');
        Object.assign(r, { status: b.p_decision, reply: b.p_reply || null, decided_at: new Date().toISOString(), decided_by: u.id });
        return json(200, r);
      }
      // 0178 (Safwat 29 Nov — «حالة المتابعة»): vendor_labels (vendors.view ≠ N reads them; mock.noLabels = before 0178) and the four
      // RPCs with the server's rules — set: the admin or vendors.edit ≠ N (an archived maker 42501); add: the admin or vendors.edit = F;
      // rename / delete: the admin; delete clears its makers and returns the count. Each set logs vendor.label with the key only
      if (path === '/rest/v1/vendor_labels' && method === 'GET') {
        if (mock.noLabels) return json(404, { code: '42P01', details: null, hint: null, message: 'relation "public.vendor_labels" does not exist' });
        if (!isAdmin(u) && hasPerm(u, 'vendors.view') === 'N') return json(200, []);
        return json(200, mock.vendorLabels.slice().sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name)).map((l) => ({ id: l.id, name: l.name, sort: l.sort })));
      }
      if (method === 'POST' && /^\/rest\/v1\/rpc\/vendor_label_(set|add|rename|delete)$/.test(path)) {
        const fn = path.split('/').pop(); const b = body(); const refuse = (status, code, message) => json(status, { code, details: null, hint: null, message });
        const clean = (x) => String(x == null ? '' : x).replace(/\s+/g, ' ').trim(); const at = new Date().toISOString();
        const log = (action, entity, id, nv) => { activityId += 1; mock.activityRows.push({ id: activityId, at, actor: u.id, action, entity, entity_id: id, new_value: nv }); };
        mock.labelCalls.push({ fn, by: u.email, ...b });
        if (fn === 'vendor_label_set') {
          if (!(isAdmin(u) || hasPerm(u, 'vendors.edit') !== 'N')) return refuse(403, '42501', "vendors.edit is required to set a maker's follow-up label");
          const vid = String(b.p_vendor || '').toLowerCase(); const v = mock.vendors.find((x) => x.id === vid); if (!v) return refuse(400, 'P0002', 'maker not found');
          if (v.archived_at) return refuse(403, '42501', 'archived');
          const key = clean(b.p_label) || null; if (key && !mock.vendorLabels.some((l) => l.id === key)) return refuse(400, '22023', 'invalid: label');
          const note = key ? clean(b.p_note) || null : null; if (note && (note.length > 300 || /[<>]/.test(note))) return refuse(400, '22023', 'invalid: note');
          Object.assign(v, { label: key, label_note: note, label_at: key ? at : null, label_by: key ? u.id : null, updated_at: at });
          log('vendor.label', 'vendor', vid, key || ''); return json(200, { label: key, note });
        }
        if (fn === 'vendor_label_add') {
          if (!(isAdmin(u) || hasPerm(u, 'vendors.edit') === 'F')) return refuse(403, '42501', 'vendors.edit = F is required to add a follow-up label');
          const name = clean(b.p_name); if (name.length < 2 || name.length > 30 || /[<>]/.test(name)) return refuse(400, '22023', 'invalid: name');
          if (mock.vendorLabels.some((l) => l.name.toLowerCase() === name.toLowerCase())) return refuse(409, '23505', 'label exists');
          mock.labelSeq += 1; const id = 'l_' + String(mock.labelSeq).padStart(10, '0');
          mock.vendorLabels.push({ id, name, sort: Math.max(0, ...mock.vendorLabels.map((l) => l.sort)) + 1 }); log('vendor.label.add', 'vendor_label', id, name); return json(200, { id, name });
        }
        if (!isAdmin(u)) return refuse(403, '42501', 'the admin manages the follow-up labels');
        const l = mock.vendorLabels.find((x) => x.id === b.p_id); if (!l) return refuse(400, 'P0002', 'label not found');
        if (fn === 'vendor_label_rename') {
          const name = clean(b.p_name); if (name.length < 2 || name.length > 30 || /[<>]/.test(name)) return refuse(400, '22023', 'invalid: name');
          if (mock.vendorLabels.some((x) => x.id !== l.id && x.name.toLowerCase() === name.toLowerCase())) return refuse(409, '23505', 'label exists');
          l.name = name; log('vendor.label.rename', 'vendor_label', l.id, name); return json(200, { id: l.id, name });
        }
        let n = 0; mock.vendors.forEach((v) => { if (v.label === l.id) { Object.assign(v, { label: null, label_note: null, label_at: null, label_by: null }); n += 1; } });
        mock.vendorLabels = mock.vendorLabels.filter((x) => x.id !== l.id); log('vendor.label.delete', 'vendor_label', l.id, n); return json(200, { id: l.id, makers: n });
      }
      if (method === 'POST' && path === '/rest/v1/rpc/vendor_commission_set') {
        const b = body(); const vid = String(b.p_vendor || '').toLowerCase();
        const refuse = (status, code, message) => json(status, { code, details: null, hint: null, message });
        if (!(isAdmin(u) || hasPerm(u, 'sensitive.commission') === 'F')) return refuse(403, '42501', 'sensitive.commission = F is required to set a maker commission');
        const type = b.p_type; const rate = b.p_rate == null ? null : Number(b.p_rate); const flat = b.p_flat == null ? null : Number(b.p_flat); const cats = b.p_categories == null ? [] : b.p_categories;
        if (!['fixed', 'category_based'].includes(type) || rate == null || !(rate >= 0 && rate <= 65) || (flat != null && !(flat >= 0)) || !Array.isArray(cats)) return refuse(400, '22023', 'bad commission');
        if (cats.some((c) => !c || !Number.isInteger(c.id) || c.id <= 0 || (c.rate != null && !(c.rate >= 0 && c.rate <= 65)) || (c.flat != null && !(c.flat >= 0)))) return refuse(400, '22023', 'bad category item');
        if (!mock.vendors.some((x) => x.id === vid)) return refuse(400, 'P0002', 'vendor not found');
        const since = cairoDay(); const now = new Date().toISOString(); // v_today: today in Cairo (0015 / 0016)
        const row = mock.vendorRates.find((x) => x.vendor_id === vid && x.since === since);
        if (row) Object.assign(row, { rate, flat, set_by: u.name, commission_type: type }); else { rateSeq += 1; mock.vendorRates.push({ id: rateSeq, vendor_id: vid, rate, flat, since, set_by: u.name, created_at: now, commission_type: type }); }
        for (const c of cats) {
          const cr = mock.vendorCategoryRates.find((x) => x.vendor_id === vid && x.since === since && Number(x.woo_category_id) === c.id);
          if (cr) Object.assign(cr, { rate: c.rate ?? null, flat: c.flat ?? null, set_by: u.name }); else { catRateSeq += 1; mock.vendorCategoryRates.push({ id: catRateSeq, vendor_id: vid, woo_category_id: c.id, rate: c.rate ?? null, flat: c.flat ?? null, since, set_by: u.name, created_at: now }); }
        }
        effectiveRate(vid);
        mock.vendorWrites.push({ table: 'vendor_commission', vendor_id: vid, type, rate, flat, categories: cats, since, set_by: u.name });
        return json(200, since);
      }
      const rateRpc = /^\/rest\/v1\/rpc\/(vendor_rate_set|vendor_category_rate_set)$/.exec(path);
      if (method === 'POST' && rateRpc) {
        const fn = rateRpc[1]; const b = body(); const vid = String(b.p_vendor || '').toLowerCase(); const cat = fn === 'vendor_category_rate_set';
        const refuse = (status, code, message) => json(status, { code, details: null, hint: null, message });
        if (!(isAdmin(u) || hasPerm(u, 'sensitive.commission') === 'F')) return refuse(403, '42501', 'sensitive.commission = F is required to set a ' + (cat ? 'category' : 'maker') + ' rate');
        const rate = b.p_rate == null ? null : Number(b.p_rate); const flat = b.p_flat == null ? null : Number(b.p_flat); const cid = cat ? Number(b.p_category) : null;
        if ((!cat && rate == null) || (rate != null && !(rate >= 0 && rate <= 65))) return refuse(400, '22023', 'the rate must be between 0 and 65');
        if (flat != null && !(flat >= 0)) return refuse(400, '22023', 'the flat fee must be 0 or more');
        if (cat && !(Number.isInteger(cid) && cid > 0)) return refuse(400, '22023', 'the category id must be a positive integer');
        if (!mock.vendors.some((x) => x.id === vid)) return refuse(400, 'P0002', 'vendor not found');
        const since = cairoDay(); // v_today: today in Cairo (0015)
        const list = cat ? mock.vendorCategoryRates : mock.vendorRates; const now = new Date().toISOString();
        const row = list.find((x) => x.vendor_id === vid && x.since === since && (!cat || Number(x.woo_category_id) === cid));
        if (row) Object.assign(row, { rate, flat, set_by: u.name });
        else if (cat) { catRateSeq += 1; list.push({ id: catRateSeq, vendor_id: vid, woo_category_id: cid, rate, flat, since, set_by: u.name, created_at: now }); }
        else { rateSeq += 1; list.push({ id: rateSeq, vendor_id: vid, rate, flat, since, set_by: u.name, created_at: now }); }
        if (!cat) effectiveRate(vid);
        mock.vendorWrites.push({ table: cat ? 'vendor_category_rates' : 'vendor_rates', op: row ? 'update' : 'insert', vendor_id: vid, ...(cat ? { woo_category_id: cid } : {}), rate, since, set_by: u.name, ...(flat != null ? { flat } : {}) });
        return json(200, since);
      }
      if (method === 'POST' && path === '/rest/v1/rpc/vendor_push_pending') {
        const b = body(); const vid = String(b.p_vendor || ''); const asked = (Array.isArray(b.p_fields) ? b.p_fields : []).filter((f) => SYNC_FIELDS.includes(f));
        const rec = { fn: 'vendor_push_pending', vendor_id: vid, fields: asked, by: u.email, result: 'ok' }; mock.rpcs.push(rec);
        const refuse = (status, code, message) => { rec.result = code; return json(status, { code, details: null, hint: null, message }); };
        if (!asked.length) return refuse(400, '22023', 'a vendor and at least one synced field are required');
        const edit = hasPerm(u, 'vendors.edit'); const contact = ['phone', 'email', 'contact_name', 'address_parts', 'social']; const store = asked.filter((f) => f !== 'bank');
        if (store.length && !(isAdmin(u) || edit === 'F' || (edit === 'P' && store.every((f) => contact.includes(f))))) return refuse(403, '42501', 'vendors.edit = F (or P for the contact fields) is required to queue a push to the site');
        if (asked.includes('bank') && !(isAdmin(u) || hasPerm(u, 'sensitive.vendor_bank') === 'F')) return refuse(403, '42501', 'sensitive.vendor_bank = F is required to queue a bank push to the site'); // 0017
        if (asked.some((f) => f === 'rate' || f === 'category_rates') && !(isAdmin(u) || hasPerm(u, 'sensitive.commission') === 'F')) return refuse(403, '42501', 'sensitive.commission = F is required to queue a commission push to the site');
        const v = mock.vendors.find((x) => x.id === vid.toLowerCase());
        if (!v) return refuse(400, 'P0002', 'vendor not found');
        v.push_pending = [...new Set((Array.isArray(v.push_pending) ? v.push_pending : []).concat(asked))].sort();
        return json(200, v.push_pending);
      }
      const vrpc = /^\/rest\/v1\/rpc\/(vendor_login_set_password|vendor_login_reveal)$/.exec(path);
      if (method === 'POST' && vrpc) {
        const fn = vrpc[1]; const b = body(); const vid = String(b.p_vendor || '');
        const rec = { fn, vendor_id: vid, by: u.email, result: 'ok' }; mock.rpcs.push(rec);
        const refuse = (status, code, message) => { rec.result = code; return json(status, { code, details: null, hint: null, message }); };
        if (!canLogin(u)) return refuse(403, '42501', 'vendors.edit = F is required to manage a maker login');
        if (mock.vaultDown) return refuse(400, '0A000', 'vault is not available');
        const row = mock.vendorLogins.find((x) => x.vendor_id === vid); const at = new Date().toISOString();
        const logRow = (action) => { activityId += 1; mock.activityRows.push({ id: activityId, at, actor: u.id, action, entity: 'vendor', entity_id: vid, new_value: null }); };
        if (fn === 'vendor_login_set_password') {
          const pw = String(b.p_password ?? '');
          if (pw.length < 8 || pw.length > 128 || !/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw) || /\s/.test(pw)) return refuse(400, '22023', 'password: 8 to 128 characters, a latin letter, a digit and no spaces');
          if (!row) return refuse(400, 'P0002', 'vendor login not found');
          if (!row.secret_id) { n += 1; row.secret_id = 'c0000000-0000-4000-8000-' + String(n).padStart(12, '0'); }
          mock.vault.set(row.secret_id, pw); Object.assign(row, { password_set_at: at, must_change: true, pw_mode: 'temp', updated_at: at });
          logRow('vendor.login.password');
          return json(200, at);
        }
        logRow('vendor.login.reveal'); // every call, as 0012 does: the row is logged before the read, even without a login row or a password
        if (!row) return json(200, null);
        const secret = row.secret_id ? mock.vault.get(row.secret_id) : null;
        return json(200, secret ?? null);
      }
      const table = /^\/rest\/v1\/(profiles|roles)$/.exec(path);
      if (method === 'GET' && table) {
        const cols = (url.searchParams.get('select') || '*').split(',').map((c) => c.trim());
        const bad = cols.find((c) => c !== '*' && !COLUMNS[table[1]].includes(c));
        if (bad) return json(400, { code: '42703', details: null, hint: null, message: `column ${table[1]}.${bad} does not exist` });
        // RLS profiles_select: own row, or every row with has_perm('settings.view') <> 'N'; roles: everyone signed in.
        const rows = table[1] === 'roles' ? (mock.roles || ROLES) : viewPerm(u) !== 'N' ? mock.profiles : mock.profiles.filter((x) => x.id === u.id);
        return json(200, cols.includes('*') ? rows : rows.map((r) => Object.fromEntries(cols.map((c) => [c, r[c] ?? null]))));
      }
      // «ملفي › تعديل بياناتي» (phase 10): RLS profiles_update (one's own row, or the admin) + profiles_guard_update (a non-admin: name /
      // phone only, 0001); profiles.phone is unique (23505). profileWrites: each PATCH body with its caller.
      if (method === 'PATCH' && table && table[1] === 'profiles') {
        const idf = /^eq\.(.+)$/.exec(url.searchParams.get('id') || ''); const b = body(); const isAdmin = u.role_id === 'admin' && u.status === 'active';
        if (!isAdmin && Object.keys(b).some((k) => !['name', 'phone'].includes(k))) return json(403, { code: '42501', details: null, hint: null, message: 'only an admin can change this profile field' });
        const rows = mock.profiles.filter((x) => idf && x.id === idf[1] && (x.id === u.id || isAdmin));
        if (b.phone != null && mock.profiles.some((x) => x.phone === b.phone && !rows.some((r) => r.id === x.id))) return json(409, { code: '23505', details: null, hint: null, message: 'duplicate key value violates unique constraint "profiles_phone_key"' });
        rows.forEach((r) => Object.assign(r, b)); mock.profileWrites.push({ by: u.id, ...b });
        return json(200, rows.map((r) => ({ id: r.id })));
      }
      const emulated = /^\/rest\/v1\/(user_prefs|activity_log|alerts|alert_reads)$/.exec(path);
      const METHODS = { user_prefs: ['GET', 'POST', 'DELETE'], activity_log: ['GET'], alerts: ['GET'], alert_reads: ['GET', 'POST'] };
      if (emulated && METHODS[emulated[1]].includes(method)) {
        const t = emulated[1]; const f = readFilters(url.searchParams, t); const sel = readSelect(t, url.searchParams.get('select'));
        if (f.bad) return json(400, { code: 'PGRST100', details: null, hint: null, message: 'mock: only eq. filters (and in. on alert_reads.alert_id) are emulated, got ' + f.bad });
        if (method === 'GET' && sel.bad) return json(400, { code: '42703', details: null, hint: null, message: `column ${sel.bad} does not exist` });
        // a GET's order=col.dir and limit, then its select
        const answer = (rows) => {
          const [col, dir] = (url.searchParams.get('order') || 'id.asc').split('.'); const limit = Number(url.searchParams.get('limit')) || Infinity;
          rows.sort((a, b) => (a[col] < b[col] ? -1 : a[col] > b[col] ? 1 : 0) * (dir === 'desc' ? -1 : 1));
          return json(200, rows.slice(0, limit).map(sel.pick));
        };
        // RLS activity_log_select (0006, 0046): an active user's own rows; every row with settings.view — but the HR ones (entity 'hr')
        // with hr.view F too
        if (t === 'activity_log') return answer(mock.activityRows.filter((r) => ((viewPerm(u) !== 'N' && (r.entity !== 'hr' || hasPerm(u, 'hr.view') === 'F') && (r.entity !== 'hr_pay' || hasPerm(u, 'sensitive.salaries') === 'F') /* 0196: the salaries' edits */) || (u.status === 'active' && r.actor === u.id)) && f.match(r)));
        // RLS alerts_select (0002): an active user sees the alerts addressed to them or to their role
        const visible = (a) => u.status === 'active' && (a.user_id === u.id || a.role_id === u.role_id);
        if (t === 'alerts') return answer(mock.alerts.filter((a) => visible(a) && f.match(a)));
        if (t === 'alert_reads') {
          // RLS alert_reads_select (0006): own marks; alert_reads_insert: own marks of a visible alert. Granted select + insert only.
          if (method === 'GET') return answer(mock.alertReads.filter((r) => r.user_id === u.id && f.match(r)));
          const rows = [].concat(body()); const ignore = /resolution=ignore-duplicates/.test(hd.prefer || ''); // upsert(…, { ignoreDuplicates }) = on conflict do nothing
          const oc = url.searchParams.get('on_conflict'); // the primary key (alert_id, user_id) is the only unique constraint
          if (oc && oc !== 'alert_id,user_id') return json(400, { code: '42P10', details: null, hint: null, message: 'there is no unique or exclusion constraint matching the ON CONFLICT specification' });
          if (rows.some((r) => r.user_id !== u.id || !mock.alerts.some((a) => a.id === r.alert_id && visible(a)))) return json(401, { code: '42501', details: null, hint: null, message: 'new row violates row-level security policy for table "alert_reads"' });
          const same = (a) => (b) => a.alert_id === b.alert_id && a.user_id === b.user_id; const fresh = []; let dup = false; // one statement: all rows or none
          for (const r of rows) { if (mock.alertReads.some(same(r)) || fresh.some(same(r))) dup = true; else fresh.push({ alert_id: r.alert_id, user_id: r.user_id }); }
          if (dup && !ignore) return json(409, { code: '23505', details: null, hint: null, message: 'duplicate key value violates unique constraint "alert_reads_pkey"' });
          mock.alertReads.push(...fresh);
          return json(201, []);
        }
        // RLS user_prefs_owner (0006): the active owner only, every operation
        const own = (r) => r.user_id === u.id && u.status === 'active' && f.match(r);
        if (method === 'GET') return json(200, mock.prefs.filter(own).map(sel.pick));
        if (mock.prefsDown) return json(503, { code: 'PGRST000', details: null, hint: null, message: 'mock: user_prefs is down' });
        if (method === 'DELETE') { for (let i = mock.prefs.length - 1; i >= 0; i -= 1) if (own(mock.prefs[i])) mock.prefs.splice(i, 1); return empty(204); }
        const rows = [].concat(body()); const merge = /resolution=merge-duplicates/.test(hd.prefer || ''); // upsert on (user_id, key)
        if (rows.some((r) => r.user_id !== u.id || u.status !== 'active')) return json(401, { code: '42501', details: null, hint: null, message: 'new row violates row-level security policy for table "user_prefs"' });
        if (!merge && rows.some((r) => mock.prefs.some((x) => x.user_id === r.user_id && x.key === r.key))) return json(409, { code: '23505', details: null, hint: null, message: 'duplicate key value violates unique constraint "user_prefs_pkey"' });
        for (const r of rows) { const i = mock.prefs.findIndex((x) => x.user_id === r.user_id && x.key === r.key); const row = { user_id: r.user_id, key: r.key, data: r.data ?? {} }; if (i >= 0) mock.prefs[i] = row; else mock.prefs.push(row); }
        return json(201, []);
      }
      // ---- the vendors tables (0011): column-list grants (no * / commission_pct on vendors), RLS by vendors.view, the per-column
      // guard of decision 8 (42501 with the rule's message), vendor_rates / vendor_bank behind sensitive.commission /
      // sensitive.vendor_bank (RLS using → [] for the others; a write → 42501), the rate trigger, delete by the admin only and
      // refused while order lines point at the maker (23503). One statement: every row or none.
      // 0014 (phase 3.3): vendor_category_rates (select / insert with sensitive.commission; the checks 23514; unique (vendor, category, since) 23505;
      // no update / delete), woo_categories (select with vendors.view; never written by a member)
      const vt = /^\/rest\/v1\/(vendors|vendor_rates|vendor_bank|vendor_logins|vendor_category_rates|woo_categories)$/.exec(path);
      const VT_METHODS = { vendors: ['GET', 'POST', 'PATCH', 'DELETE'], vendor_rates: ['GET', 'POST'], vendor_bank: ['GET', 'POST', 'PATCH'], vendor_logins: ['GET', 'POST', 'PATCH'], vendor_category_rates: ['GET', 'POST'], woo_categories: ['GET'] };
      if (vt && VT_METHODS[vt[1]].includes(method)) {
        const t = vt[1]; const f = readFilters(url.searchParams, t); const now = new Date().toISOString();
        const denied = (message) => json(403, { code: '42501', details: null, hint: null, message });
        const check = (name) => json(400, { code: '23514', details: null, hint: null, message: `new row for relation "${t}" violates check constraint "${name}"` });
        if (f.bad) return json(400, { code: 'PGRST100', details: null, hint: null, message: 'mock: unexpected filter ' + f.bad });
        if (mock.vendorsDown) return json(503, { code: 'PGRST000', details: null, hint: null, message: 'mock: the vendors tables are down' });
        if (t === 'vendors' && method === 'GET' && mock.noLabels && /\blabel/.test(url.searchParams.get('select') || '')) return json(400, { code: '42703', details: null, hint: null, message: 'column vendors.label does not exist' }); // before 0178
        const representation = /return=representation/.test(hd.prefer || '') || url.searchParams.has('select');
        const single = /vnd\.pgrst\.object\+json/.test(hd.accept || '');
        // the key of the writes: sensitive.commission / sensitive.vendor_bank for the money tables, vendors.edit = F (or admin) for the logins
        const F = t === 'vendor_logins' ? canLogin(u) : t === 'woo_categories' ? false : hasPerm(u, t === 'vendor_rates' || t === 'vendor_category_rates' ? 'sensitive.commission' : 'sensitive.vendor_bank') === 'F';
        const rows = () => (t === 'vendors' ? mock.vendors : t === 'vendor_rates' ? mock.vendorRates : t === 'vendor_bank' ? mock.vendorBank : t === 'vendor_category_rates' ? mock.vendorCategoryRates : t === 'woo_categories' ? mock.wooCategories : mock.vendorLogins);
        // the check constraints of 0011 (category, lead_days, status — leave since 0012; rate; method) and 0012 (username, email, pw_mode, status)
        const bad = (r) => (t === 'vendors' ? (r.category != null && String(r.category).length > 300 ? 'vendors_category_len' : r.lead_days != null && !(Number.isInteger(Number(r.lead_days)) && r.lead_days >= 1 && r.lead_days <= 60) ? 'vendors_lead_days_check' : r.status != null && !['active', 'leave', 'inactive'].includes(r.status) ? 'vendors_status_check' : null)
          : t === 'vendor_rates' ? (!(Number(r.rate) >= 0 && Number(r.rate) <= 65) ? 'vendor_rates_rate_check' : r.flat != null && !(Number(r.flat) >= 0) ? 'vendor_rates_flat_check' : null)
          : t === 'vendor_category_rates' ? (!(Number.isInteger(Number(r.woo_category_id)) && Number(r.woo_category_id) > 0) ? 'vendor_category_rates_woo_category_id_check' : r.rate != null && !(Number(r.rate) >= 0 && Number(r.rate) <= 65) ? 'vendor_category_rates_rate_check' : r.flat != null && !(Number(r.flat) >= 0) ? 'vendor_category_rates_flat_check' : null)
          : t === 'vendor_logins' ? (!USERNAME_RE.test(String(r.username ?? '')) ? 'vendor_logins_username_check' : r.email != null && !EMAIL_RE.test(String(r.email)) ? 'vendor_logins_email_check' : r.pw_mode != null && !['link', 'temp'].includes(r.pw_mode) ? 'vendor_logins_pw_mode_check' : r.status != null && !['invited', 'active', 'disabled'].includes(r.status) ? 'vendor_logins_status_check' : null)
          : (r.method != null && !['bank', 'instapay', 'wallet', 'cash'].includes(r.method) ? 'vendor_bank_method_check' : null));
        const usernameTaken = (name, except) => mock.vendorLogins.some((x) => x !== except && x.username.toLowerCase() === String(name).toLowerCase()); // the unique index on lower(username)
        const dupUser = () => json(409, { code: '23505', details: null, hint: null, message: 'duplicate key value violates unique constraint "vendor_logins_username_key"' });
        if (method === 'GET') {
          const asked = url.searchParams.get('select') || '*';
          if (t === 'vendors' && asked.split(',').some((c) => c.trim() === '*' || c.trim() === 'commission_pct' || c.trim() === 'woo_snapshot')) return denied('permission denied for table vendors'); // the select grant is a column list without commission_pct / woo_snapshot (0014)
          if (t === 'vendor_logins' && asked.split(',').some((c) => c.trim() === '*' || c.trim() === 'secret_id')) return denied('permission denied for table vendor_logins'); // 0012: the select grant is a column list without secret_id
          const sel = readSelect(t, asked);
          if (sel.bad) return json(400, { code: '42703', details: null, hint: null, message: `column ${sel.bad} does not exist` });
          if (t === 'woo_categories' && mock.noCatOrder && /menu_order/.test(asked || '')) return json(400, { code: '42703', details: null, hint: null, message: 'column woo_categories.menu_order does not exist' }); // before 0108 is applied
          const visible = t === 'woo_categories' ? hasPerm(u, 'vendors.view') !== 'N' || hasPerm(u, 'products.view') !== 'N' : t === 'vendors' || t === 'vendor_logins' ? hasPerm(u, 'vendors.view') !== 'N' : F;
          return json(200, pageOf(visible ? rows().filter(f.match) : [], url.searchParams).map(sel.pick));
        }
        if (t !== 'vendors' && !F) return denied(`new row violates row-level security policy for table "${t}"`);
        if (representation && (url.searchParams.get('select') || 'id') !== 'id') return denied('permission denied for table ' + t); // mock: a returning row names id only
        if (method === 'POST') {
          const b = body(); const list = Array.isArray(b) ? b : [b]; const cols = VT_INSERT[t];
          if (t === 'vendor_logins' && (url.searchParams.has('on_conflict') || /resolution=/.test(hd.prefer || ''))) return denied('permission denied for table vendor_logins'); // 0012: no update grant on vendor_id / created_by — an upsert needs it
          if (list.some((r) => Object.keys(r).some((k) => !cols.includes(k)))) return denied('permission denied for table ' + t);
          if (t === 'vendor_logins' && list.some((r) => r.email == null || r.email === '')) return json(400, { code: '23502', details: null, hint: null, message: 'null value in column "email" of relation "vendor_logins" violates not-null constraint' });
          if (t === 'vendors' && !(isAdmin(u) || hasPerm(u, 'vendors.edit') === 'F')) return denied('new row violates row-level security policy for table "vendors"');
          for (const r of list) { const c = bad(r); if (c) return check(c); if (t !== 'vendors' && !mock.vendors.some((v) => v.id === r.vendor_id)) return json(409, { code: '23503', details: null, hint: null, message: `insert or update on table "${t}" violates foreign key constraint "${t}_vendor_id_fkey"` }); }
          if (t === 'vendor_rates' && list.some((r) => mock.vendorRates.some((x) => x.vendor_id === r.vendor_id && x.since === r.since))) return json(409, { code: '23505', details: null, hint: null, message: 'duplicate key value violates unique constraint "vendor_rates_vendor_id_since_key"' });
          if (t === 'vendor_category_rates' && (url.searchParams.has('on_conflict') || /resolution=/.test(hd.prefer || ''))) return denied('permission denied for table vendor_category_rates'); // add-only: no update grant, so no upsert
          if (t === 'vendor_category_rates' && list.some((r) => mock.vendorCategoryRates.some((x) => x.vendor_id === r.vendor_id && Number(x.woo_category_id) === Number(r.woo_category_id) && x.since === r.since))) return json(409, { code: '23505', details: null, hint: null, message: 'duplicate key value violates unique constraint "vendor_category_rates_vendor_id_woo_category_id_since_key"' });
          if (t === 'vendor_bank' && list.some((r) => mock.vendorBank.some((x) => x.vendor_id === r.vendor_id))) return json(409, { code: '23505', details: null, hint: null, message: 'duplicate key value violates unique constraint "vendor_bank_pkey"' });
          if (t === 'vendor_logins' && list.some((r) => mock.vendorLogins.some((x) => x.vendor_id === r.vendor_id))) return json(409, { code: '23505', details: null, hint: null, message: 'duplicate key value violates unique constraint "vendor_logins_pkey"' });
          if (t === 'vendor_logins' && list.some((r) => usernameTaken(r.username, null))) return dupUser();
          const out = [];
          for (const r of list) {
            if (t === 'vendors') { vendorSeq += 1; const row = { ...VENDOR_DEFAULTS(), ...r, id: 'b0000000-0000-4000-8000-' + String(vendorSeq).padStart(12, '0'), created_at: now, updated_at: now }; mock.vendors.push(row); autoBrand(row, now); out.push({ id: row.id }); }
            else if (t === 'vendor_rates') { rateSeq += 1; const row = { id: rateSeq, vendor_id: r.vendor_id, rate: Number(r.rate), flat: r.flat == null ? null : Number(r.flat), since: r.since, set_by: r.set_by ?? null, created_at: now }; mock.vendorRates.push(row); effectiveRate(r.vendor_id); out.push({ id: row.id }); }
            else if (t === 'vendor_category_rates') { catRateSeq += 1; const row = { id: catRateSeq, vendor_id: r.vendor_id, woo_category_id: Number(r.woo_category_id), rate: r.rate == null ? null : Number(r.rate), flat: r.flat == null ? null : Number(r.flat), since: r.since, set_by: r.set_by ?? null, created_at: now }; mock.vendorCategoryRates.push(row); out.push({ id: row.id }); }
            else if (t === 'vendor_logins') { mock.vendorLogins.push({ fails: 0, locked_until: null, own_password: false, last_login_at: null, vendor_id: r.vendor_id, username: r.username, email: r.email ?? null, pw_mode: r.pw_mode ?? 'link', status: 'invited', must_change: true, invite_sent_at: null, password_set_at: null, secret_id: null, created_by: r.created_by ?? u.name, created_at: now, updated_at: now }); out.push({ vendor_id: r.vendor_id }); } // created_by: the member's name (0012, like set_by / updated_by)
            else { mock.vendorBank.push({ method: 'bank', bank_name: null, holder: null, iban: null, wallet: null, updated_by: null, updated_at: now, ...r }); out.push({ vendor_id: r.vendor_id }); }
            mock.vendorWrites.push({ table: t, op: 'insert', ...r });
          }
          return representation ? json(201, single ? out[0] : out) : json(201, []);
        }
        if (method === 'PATCH') {
          const key = t === 'vendor_bank' || t === 'vendor_logins' ? 'vendor_id' : 'id';
          if (!(url.searchParams.get(key) || '').startsWith('eq.')) return json(400, { code: '21000', details: null, hint: null, message: 'mock: a PATCH on ' + t + ' names its row (' + key + '=eq.…): UPDATE requires a WHERE clause' });
          const b = body(); const keys = Object.keys(b); const cols = VT_UPDATE[t];
          if (representation || keys.some((k) => !cols.includes(k))) return denied('permission denied for table ' + t);
          const target = t === 'vendors' ? (hasPerm(u, 'vendors.view') === 'N' ? [] : mock.vendors.filter(f.match)) : t === 'vendor_logins' ? mock.vendorLogins.filter(f.match) : mock.vendorBank.filter(f.match);
          const same = (x, y) => JSON.stringify(x ?? null) === JSON.stringify(y ?? null);
          for (const r of target) {
            const changed = keys.filter((k) => !same(r[k], b[k]));
            if (t === 'vendor_logins') { // vendor_logins_guard (0012): the client sets invited / disabled only; the unique username
              if (changed.includes('status') && b.status === 'active') return denied('vendor_logins.status: the client may set invited or disabled only (active is set by the portal)');
              if (changed.includes('username') && usernameTaken(b.username, r)) return dupUser();
            }
            if (t === 'vendors') { // vendors_guard_update (decision 8, amended: a member with sensitive.vendor_bank = F may change the contract and nothing else), then the policy's with check
              if (changed.includes('status') && hasPerm(u, 'vendors.toggle') !== 'F') return denied('vendors.toggle = F is required to change a vendor status');
              if (changed.includes('contract') && !F) return denied('sensitive.vendor_bank = F is required to change a vendor contract');
              if (changed.some((k) => VENDOR_IDENTITY_COLS.includes(k)) && hasPerm(u, 'vendors.edit') !== 'F') return denied('vendors.edit = F is required to change a vendor name, category, aliases or terms');
              if (changed.some((k) => VENDOR_CONTACT_COLS.includes(k)) && hasPerm(u, 'vendors.edit') === 'N') return denied('vendors.edit (F or P) is required to change a vendor contact or notes');
              if (!(isAdmin(u) || hasPerm(u, 'vendors.edit') !== 'N' || F)) return denied('new row violates row-level security policy for table "vendors"');
            }
            const c = bad({ ...r, ...b }); if (c) return check(c);
          }
          for (const r of target) { Object.assign(r, b, { updated_at: now }); mock.vendorWrites.push({ table: t, op: 'update', [key]: r[key], ...b }); } // updated_at: the server bumps it on every write
          if (/count=exact/.test(hd.prefer || '')) return route.fulfill({ status: 204, headers: { ...cors, 'content-range': '*/' + target.length, 'access-control-expose-headers': 'content-range' } }); // live-sync decision 6: the guarded writes
          return empty(204);
        }
        // DELETE (vendors): the policy admits the admin only (0 rows for anyone else); the fk from order_items / sub_orders refuses
        if (!(url.searchParams.get('id') || '').startsWith('eq.')) return json(400, { code: '21000', details: null, hint: null, message: 'mock: a DELETE on vendors names its row (id=eq.…)' });
        const target = isAdmin(u) ? mock.vendors.filter(f.match) : [];
        // vendors_brands_guard_delete (0013, before delete): a maker in the ownership history of another maker's brand stays
        if (target.some((r) => mock.brandOwners.some((o) => o.vendor_id === r.id && (mock.brands.find((b) => b.id === o.brand_id) || {}).origin_vendor_id !== r.id))) return json(409, { code: '23503', details: null, hint: null, message: 'the maker holds or held a brand of another maker (brand_owners_vendor_id_fkey): transfer or return it first' });
        if (target.some((r) => mock.orderItems.some((x) => x.vendor_id === r.id) || mock.subOrders.some((x) => x.vendor_id === r.id))) return json(409, { code: '23503', details: null, hint: null, message: 'update or delete on table "vendors" violates foreign key constraint "order_items_vendor_id_fkey" on table "order_items"' });
        for (const r of target) { mock.vendors.splice(mock.vendors.indexOf(r), 1); mock.vendorRates = mock.vendorRates.filter((x) => x.vendor_id !== r.id); mock.vendorBank = mock.vendorBank.filter((x) => x.vendor_id !== r.id); mock.vendorLogins = mock.vendorLogins.filter((x) => x.vendor_id !== r.id); mock.vendorWrites.push({ table: t, op: 'delete', id: r.id }); // the sensitive rows and the login cascade
          const gone = new Set(mock.brands.filter((b) => b.origin_vendor_id === r.id || b.store_vendor_id === r.id).map((b) => b.id)); // 0013: the maker's own brands cascade with their history and rates
          mock.brands = mock.brands.filter((b) => !gone.has(b.id)); mock.brandOwners = mock.brandOwners.filter((o) => !gone.has(o.brand_id)); mock.brandRates = mock.brandRates.filter((o) => !gone.has(o.brand_id)); }
        return representation ? json(200, target.map((r) => ({ id: r.id }))) : empty(204);
      }
      // ---- the brands tables (0013, phase 3.2): table-level select (RLS by vendors.view; brand_rates by sensitive.commission → [] for the
      // others), column-list inserts (brands: name / code / aliases / origin_vendor_id / created_by — never store_vendor_id; brand_owners;
      // brand_rates), update of name / code / aliases on brands only, no upsert (no update grant on the keys), no delete; the policies
      // (admin or vendors.edit = F; sensitive.commission = F for the rates) → 42501; the check constraints (23514), the name index and
      // the (brand_id, since) keys (23505), the foreign keys (23503), brand_owners_guard (22023). One statement: every row or none.
      const bt = /^\/rest\/v1\/(brands|brand_owners|brand_rates)$/.exec(path);
      const BT_METHODS = { brands: ['GET', 'POST', 'PATCH'], brand_owners: ['GET', 'POST'], brand_rates: ['GET', 'POST'] };
      const BT_INSERT = { brands: ['name', 'code', 'aliases', 'origin_vendor_id', 'created_by'], brand_owners: ['brand_id', 'vendor_id', 'since', 'return_on', 'reason', 'set_by'], brand_rates: ['brand_id', 'rate', 'since', 'set_by'] };
      if (bt && BT_METHODS[bt[1]].includes(method)) {
        const t = bt[1]; const f = readFilters(url.searchParams, t); const now = new Date().toISOString();
        const denied = (message) => json(403, { code: '42501', details: null, hint: null, message });
        const check = (name) => json(400, { code: '23514', details: null, hint: null, message: `new row for relation "${t}" violates check constraint "${name}"` });
        const dup = (name) => json(409, { code: '23505', details: null, hint: null, message: `duplicate key value violates unique constraint "${name}"` });
        const fk = (name) => json(409, { code: '23503', details: null, hint: null, message: `insert or update on table "${t}" violates foreign key constraint "${name}"` });
        const ISO = /^\d{4}-\d{2}-\d{2}$/; const CODE_RE = /^[A-Z0-9]{1,3}$/;
        if (f.bad) return json(400, { code: 'PGRST100', details: null, hint: null, message: 'mock: unexpected filter ' + f.bad });
        if (mock.vendorsDown) return json(503, { code: 'PGRST000', details: null, hint: null, message: 'mock: the vendors tables are down' });
        if (t === 'vendors' && method === 'GET' && mock.noLabels && /\blabel/.test(url.searchParams.get('select') || '')) return json(400, { code: '42703', details: null, hint: null, message: 'column vendors.label does not exist' }); // before 0178
        const representation = /return=representation/.test(hd.prefer || '') || url.searchParams.has('select');
        const single = /vnd\.pgrst\.object\+json/.test(hd.accept || '');
        const rows = () => (t === 'brands' ? mock.brands : t === 'brand_owners' ? mock.brandOwners : mock.brandRates);
        const visible = t === 'brand_rates' ? hasPerm(u, 'sensitive.commission') === 'F' : hasPerm(u, 'vendors.view') !== 'N';
        const mayWrite = t === 'brand_rates' ? hasPerm(u, 'sensitive.commission') === 'F' : isAdmin(u) || hasPerm(u, 'vendors.edit') === 'F';
        if (method === 'GET') {
          const sel = readSelect(t, url.searchParams.get('select') || '*');
          if (sel.bad) return json(400, { code: '42703', details: null, hint: null, message: `column ${sel.bad} does not exist` });
          return json(200, pageOf(visible ? rows().filter(f.match) : [], url.searchParams).map(sel.pick));
        }
        if (representation && (url.searchParams.get('select') || 'id') !== 'id') return denied('permission denied for table ' + t); // mock: a returning row names id only
        if (url.searchParams.has('on_conflict') || /resolution=/.test(hd.prefer || '')) return denied('permission denied for table ' + t); // no upsert: no update grant on the key columns
        if (method === 'POST') {
          const list = [].concat(body()); const cols = BT_INSERT[t];
          if (list.some((r) => Object.keys(r).some((k) => !cols.includes(k)))) return denied('permission denied for table ' + t);
          if (!mayWrite) return denied(`new row violates row-level security policy for table "${t}"`);
          for (const r of list) {
            if (t === 'brands') {
              const n = String(r.name ?? '').trim(); if (!(n.length >= 1 && n.length <= 80)) return check('brands_name_check');
              if (!CODE_RE.test(String(r.code ?? ''))) return check('brands_code_check');
              if (!mock.vendors.some((v) => v.id === r.origin_vendor_id)) return fk('brands_origin_vendor_id_fkey');
              if (mock.brands.some((b) => nameKey(b.name) === nameKey(n))) return dup('brands_name_key');
            } else {
              if (!mock.brands.some((b) => b.id === r.brand_id)) return fk(t + '_brand_id_fkey');
              if (!ISO.test(String(r.since ?? ''))) return json(400, { code: '22007', details: null, hint: null, message: 'invalid input syntax for type date' });
              if (rows().some((x) => x.brand_id === r.brand_id && x.since === r.since)) return dup(t + '_brand_id_since_key');
            }
            if (t === 'brand_owners') {
              if (!mock.vendors.some((v) => v.id === r.vendor_id)) return fk('brand_owners_vendor_id_fkey');
              if (r.return_on != null && !(ISO.test(String(r.return_on)) && r.return_on > r.since)) return check('brand_owners_return_on_check');
              if (r.reason != null && String(r.reason).length > 200) return check('brand_owners_reason_check');
              // brand_owners_guard (before insert): against the latest row by (since, id)
              const last = mock.brandOwners.filter((o) => o.brand_id === r.brand_id).sort((a, b) => (a.since < b.since ? 1 : a.since > b.since ? -1 : b.id - a.id))[0];
              if (last && r.since < last.since) return json(400, { code: '22023', details: null, hint: null, message: 'since before the last transfer' });
              if (last && r.vendor_id === last.vendor_id) return json(400, { code: '22023', details: null, hint: null, message: 'same vendor' });
            }
            if (t === 'brand_rates' && r.rate != null && !(Number(r.rate) >= 0 && Number(r.rate) <= 65)) return check('brand_rates_rate_check');
          }
          const out = [];
          for (const r of list) {
            if (t === 'brands') { brandSeq += 1; const row = { id: NEW_BRAND(brandSeq), name: r.name, code: r.code, aliases: r.aliases ?? [], store_vendor_id: null, origin_vendor_id: r.origin_vendor_id, created_by: r.created_by ?? null, created_at: now, updated_at: now }; mock.brands.push(row); out.push({ id: row.id }); }
            else if (t === 'brand_owners') { ownerSeq += 1; mock.brandOwners.push({ id: ownerSeq, brand_id: r.brand_id, vendor_id: r.vendor_id, since: r.since, return_on: r.return_on ?? null, reason: r.reason ?? null, set_by: r.set_by ?? null, created_at: now }); out.push({ id: ownerSeq }); }
            else { brandRateSeq += 1; mock.brandRates.push({ id: brandRateSeq, brand_id: r.brand_id, rate: r.rate == null ? null : Number(r.rate), since: r.since, set_by: r.set_by ?? null, created_at: now }); out.push({ id: brandRateSeq }); }
            mock.brandWrites.push({ table: t, op: 'insert', ...r });
          }
          return representation ? json(201, single ? out[0] : out) : json(201, []);
        }
        // PATCH brands: one row by id; name / code / aliases only (the column grants, then brands_guard); RLS using vendors.view, with check the editors
        if (!(url.searchParams.get('id') || '').startsWith('eq.')) return json(400, { code: '21000', details: null, hint: null, message: 'mock: a PATCH on brands names its row (id=eq.…): UPDATE requires a WHERE clause' });
        const b = body(); const keys = Object.keys(b);
        if (representation || keys.some((k) => !['name', 'code', 'aliases'].includes(k))) return denied('permission denied for table brands');
        const target = visible ? mock.brands.filter(f.match) : [];
        if (target.length && !mayWrite) return denied('new row violates row-level security policy for table "brands"');
        for (const r of target) {
          const next = { ...r, ...b }; const n = String(next.name ?? '').trim();
          if (!(n.length >= 1 && n.length <= 80)) return check('brands_name_check');
          if (!CODE_RE.test(String(next.code ?? ''))) return check('brands_code_check');
          if (mock.brands.some((x) => x !== r && nameKey(x.name) === nameKey(n))) return dup('brands_name_key');
        }
        for (const r of target) { Object.assign(r, b, { updated_at: now }); mock.brandWrites.push({ table: 'brands', op: 'update', id: r.id, ...b }); }
        return empty(204);
      }
      // phase 13 decision 52 — product_lead_days (0076): read with orders / products / vendors view; written by the admin or products.edit F
      if (path === '/rest/v1/product_lead_days') {
        const pf = url.searchParams.get('product_id') || ''; const m = /^(eq|in)\.\(?([0-9,]*)\)?$/.exec(pf); const ids = m ? m[2].split(',').filter(Boolean) : null;
        const pick = (r) => (ids ? ids.includes(String(r.product_id)) : true);
        if (method === 'GET') {
          const vis = hasPerm(u, 'orders.view') !== 'N' || hasPerm(u, 'products.view') !== 'N' || hasPerm(u, 'vendors.view') !== 'N';
          const rows = vis ? mock.productLeads.filter(pick) : []; const sel = (url.searchParams.get('select') || '').split(',').map((x) => x.trim());
          const out = rows.map((r) => Object.fromEntries(sel.map((k) => [k, r[k]])));
          return /vnd\.pgrst\.object/.test(hd.accept || '') ? (out.length ? json(200, out[0]) : json(406, { code: 'PGRST116', details: null, hint: null, message: 'no rows' })) : json(200, out);
        }
        if (!(isAdmin(u) || hasPerm(u, 'products.edit') === 'F')) return json(403, { code: '42501', details: null, hint: null, message: 'new row violates row-level security policy for table "product_lead_days"' });
        if (method === 'POST') { const b = body(); const row = Array.isArray(b) ? b[0] : b; const d = Number(row.days); if (!(d >= 1 && d <= 90)) return json(400, { code: '23514', details: null, hint: null, message: 'check' });
          const ex = mock.productLeads.find((x) => String(x.product_id) === String(row.product_id)); if (ex) ex.days = d; else mock.productLeads.push({ product_id: Number(row.product_id), days: d }); mock.leadWrites.push({ op: 'upsert', product_id: String(row.product_id), days: d, by: u.email }); return empty(201); }
        if (method === 'DELETE') { mock.productLeads = mock.productLeads.filter((x) => !pick(x)); mock.leadWrites.push({ op: 'delete', product_id: ids && ids[0], by: u.email }); return empty(204); }
      }
      if (path === '/rest/v1/vendor_addresses') { // 0280 «عناوين المبتكر»: vendors.view reads; vendors.edit F / P writes a row not on Bosta
        mock.vendorAddresses = mock.vendorAddresses || [];
        const single = /vnd\.pgrst\.object\+json/.test(hd.accept || ''); const idf = (url.searchParams.get('id') || '').replace(/^eq\./, '');
        const may = isAdmin(u) || ['F', 'P'].includes(hasPerm(u, 'vendors.edit'));
        if (method === 'GET') return json(200, hasPerm(u, 'vendors.view') === 'N' ? [] : mock.vendorAddresses.slice());
        if (!may) return json(403, { code: '42501', details: null, hint: null, message: 'mock: vendor_addresses' });
        if (method === 'POST') {
          const b = body(); const row = Object.assign({ id: 'va-' + (mock.vendorAddresses.length + 1) + '-' + Math.random().toString(36).slice(2, 8), bosta_id: null, bosta_at: null, is_store: false, created_at: new Date().toISOString(), updated_at: new Date().toISOString() }, b);
          if (row.is_store && mock.vendorAddresses.some((r) => r.vendor_id === row.vendor_id && r.is_store)) return json(409, { code: '23505', details: null, hint: null, message: 'vendor_addresses_one_store' });
          mock.vendorAddresses.push(row); (mock.addrWrites = mock.addrWrites || []).push({ op: 'insert', id: row.id, by: u.email });
          return json(201, single ? row : [row]);
        }
        const row = mock.vendorAddresses.find((r) => r.id === idf);
        if (method === 'PATCH') { if (!row) return json(200, single ? null : []); if (row.bosta_id) return json(403, { code: '42501', details: null, hint: null, message: 'invalid: on_bosta' }); Object.assign(row, body(), { updated_at: new Date().toISOString() }); (mock.addrWrites = mock.addrWrites || []).push({ op: 'update', id: row.id, by: u.email }); return json(200, single ? row : [row]); }
        if (method === 'DELETE') { if (!row || row.bosta_id) return json(200, []); mock.vendorAddresses = mock.vendorAddresses.filter((r) => r !== row); (mock.addrWrites = mock.addrWrites || []).push({ op: 'delete', id: row.id, by: u.email }); return json(200, [{ id: row.id }]); }
      }
      if (path === '/rest/v1/bosta_pickups' && method === 'GET') { // 0144: the maker pickups (orders.view)
        const vid = (url.searchParams.get('vendor_id') || '').replace(/^eq\./, '');
        const rows = hasPerm(u, 'orders.view') === 'N' ? [] : (mock.bostaPickups || []).filter((r) => !vid || r.vendor_id === vid).slice().reverse();
        return json(200, rows);
      }
      // usage plan decision 24 (0300): orders_screen — the orders page in one call, read as the member (security invoker): the rows the
      // separate reads give (orders.view for the orders, their lines, sub-orders, added statuses and charges; products with orders /
      // products view; the making days with orders / products / vendors view; vendors with vendors.view); p_ids = those orders only,
      // with the vendors their lines name and no lists. ordersScreenOff = before 0300 (PGRST202); screenCalls counts the calls.
      if (method === 'POST' && path === '/rest/v1/rpc/orders_screen') {
        if (mock.ordersScreenOff) return json(404, { code: 'PGRST202', details: null, hint: null, message: 'Could not find the function public.orders_screen(p_from, p_old) in the schema cache' });
        if (mock.ordersDown) return json(503, { code: 'PGRST000', details: null, hint: null, message: 'mock: the orders tables are down' });
        if (!u) return json(401, { code: '42501', details: null, hint: null, message: 'permission denied for function orders_screen' });
        mock.screenCalls = (mock.screenCalls || 0) + 1;
        const b = body(); const see = hasPerm(u, 'orders.view') !== 'N';
        const ids = Array.isArray(b.p_ids) ? b.p_ids.map(Number) : null; const from = Date.parse(b.p_from || '');
        // SF-035: the same columns the real orders_screen carries (0329 + 0459): origin on the order, answers and
        // variation_id on the lines, shop_no on the sub-orders
        const SC = { order: ['id', 'origin', 'customer_name', 'customer_phone', 'customer_state', 'customer_city', 'customer_address', 'payment_method', 'payment_title', 'status', 'woo_status', 'confirm', 'confirm_at', 'deposit', 'total', 'note', 'customer_note', 'placed_at', 'cancel', 'ret', 'bosta_tracking', 'bosta_state', 'bosta_delivery', 'bosta_cod', 'bosta_cod_error', 'bosta_district', 'archived_at', 'came_back', 'bosta_rate', 'bosta_rate_state', 'bosta_rate_trend', 'bosta_rate_at', 'sold_on'],
          item: ['id', 'order_id', 'sub_order_id', 'product_id', 'sku', 'name', 'qty', 'total', 'vendor_id', 'status', 'expected_at', 'comment', 'ready_at', 'answers', 'variation_id', 'waybill', 'pulled', 'ret', 'store', 'removed', 'commission_rate', 'commission_fee', 'special', 'special_total', 'note_files'],
          sub: ['id', 'order_id', 'vendor_id', 'woo_order_id', 'shop_no', 'woo_status'] };
        const pick = (cols) => (r) => Object.fromEntries(cols.map((c) => [c, r[c] ?? (c === 'removed' || c === 'pulled' ? false : null)]));
        const newest = (a, z) => (Date.parse(z.placed_at) - Date.parse(a.placed_at)) || (Number(z.id) - Number(a.id));
        const live = see ? mock.orders.filter((o) => !o.deleted_at) : [];
        const shown = (ids ? live.filter((o) => ids.includes(Number(o.id))).slice(0, 500)
          : live.filter((o) => Date.parse(o.placed_at) >= from).sort(newest).slice(0, 5000)
            .concat(b.p_old ? live.filter((o) => Date.parse(o.placed_at) < from && o.archived_at).sort(newest).slice(0, 5000) : [])).sort(newest);
        const oids = new Set(shown.map((o) => Number(o.id)));
        const items = (see ? mock.orderItems : []).filter((i) => oids.has(Number(i.order_id))).sort((a, z) => Number(a.id) - Number(z.id)).map(pick(SC.item));
        const subs = (see ? mock.subOrders : []).filter((x) => oids.has(Number(x.order_id))).sort((a, z) => Number(a.id) - Number(z.id)).map(pick(SC.sub));
        const skus = new Set(items.filter((i) => !i.removed && i.sku).map((i) => i.sku)); const pids = new Set(items.filter((i) => i.product_id != null).map((i) => Number(i.product_id)));
        const seeProducts = see || hasPerm(u, 'products.view') !== 'N'; const seeLeads = see || hasPerm(u, 'products.view') !== 'N' || hasPerm(u, 'vendors.view') !== 'N';
        const ships = new Map(); (see ? mock.shipments || [] : []).filter((r) => r.payer === 'customer' && oids.has(Number(r.order_id))).forEach((r) => ships.set(Number(r.order_id), Math.round(((ships.get(Number(r.order_id)) || 0) + (Number(r.amount) || 0)) * 100) / 100));
        const named = new Set(items.concat(subs).map((x) => x.vendor_id).filter(Boolean).map(String));
        return json(200, {
          orders: shown.map((o) => pick(SC.order)(viewRow(u, o))), items, subs,
          customs: shown.filter((o) => o.status_custom).map((o) => ({ id: o.id, status_custom: o.status_custom })),
          products: seeProducts ? mock.products.filter((x) => skus.has(x.sku)).map((x) => ({ sku: x.sku, image_url: x.image_url ?? null, permalink: x.permalink ?? null, lang: x.lang ?? null })) : [],
          leads: seeLeads ? (mock.productLeads || []).filter((x) => pids.has(Number(x.product_id))).map((x) => ({ product_id: x.product_id, days: x.days })) : [],
          ships: [...ships].map(([order_id, amount]) => ({ order_id, amount })),
          vendors: hasPerm(u, 'vendors.view') !== 'N' ? mock.vendors.filter((v) => !ids || named.has(String(v.id))).map((v) => ({ id: v.id, name: v.name, lead_days: v.lead_days ?? null })).sort((a, z) => String(a.id).localeCompare(String(z.id))) : [],
          statuses: ids ? null : (see ? mock.statusMap : []).slice().sort((a, z) => (a.sort ?? 0) - (z.sort ?? 0)).map((x) => ({ system_status: x.system_status, woo_status: x.woo_status ?? null, direction: x.direction ?? null, sort: x.sort ?? null, base: x.base ?? null })),
          states: ids ? null : mock.wooStates.slice().sort((a, z) => String(a.code).localeCompare(String(z.code))).map((x) => ({ code: x.code, name: x.name })),
          archived: ids ? null : live.filter((o) => o.archived_at).length,
        });
      }
      // order_events (0007 — orders.view reads; the drawer's «سجل الأوردر», docs/superpowers/plans/2026-12-26-order-drawer.md)
      if (path === '/rest/v1/order_events' && method === 'GET') {
        if (mock.ordersDown) return json(503, { message: 'mock: orders down' });
        const oid = Number((url.searchParams.get('order_id') || '').replace(/^eq\./, ''));
        const rows = (mock.orderEvents || []).filter((e) => e.order_id === oid).sort((x, z) => String(z.at).localeCompare(String(x.at)));
        return json(200, rows.map((e) => ({ at: e.at, kind: e.kind, source: e.source, actor: e.actor || null, item_id: e.item_id || null, old_value: e.old_value ?? null, new_value: e.new_value ?? null })));
      }
      const ot = /^\/rest\/v1\/(orders|orders_v|order_items|sub_orders|products|status_map|woo_states|woo_brands|product_commissions)$/.exec(path);
      const OT_METHODS = { orders: ['GET', 'PATCH'], orders_v: ['GET', 'HEAD'], order_items: ['GET', 'PATCH'], sub_orders: ['GET'], products: ['GET'], status_map: ['GET'], woo_states: ['GET'], woo_brands: ['GET'], product_commissions: ['GET'] };
      if (ot && OT_METHODS[ot[1]].includes(method)) {
        const t = ot[1]; const f = readFilters(url.searchParams, t);
        const denied = (message) => json(403, { code: '42501', details: null, hint: null, message });
        if (f.bad) return json(400, { code: 'PGRST100', details: null, hint: null, message: 'mock: unexpected filter ' + f.bad });
        if (mock.ordersDown) return json(503, { code: 'PGRST000', details: null, hint: null, message: 'mock: the orders tables are down' });
        if (method === 'GET' || method === 'HEAD') {
          const asked = url.searchParams.get('select') || '*'; const graded = t === 'order_items' || t === 'sub_orders'; // column-level select grants: no raw, so no *
          if (graded && asked.split(',').some((c) => c.trim() === '*')) return denied('permission denied for table ' + t);
          const sel = readSelect(t, asked);
          if (sel.bad) return graded && sel.bad === t + '.raw' ? denied('permission denied for table ' + t) : json(400, { code: '42703', details: null, hint: null, message: `column ${sel.bad} does not exist` });
          if (t === 'products' && mock.noAttrs && /\battrs\b/.test(asked)) return json(400, { code: '42703', details: null, hint: null, message: 'column products.attrs does not exist' }); // before 0221 is applied
          // RLS (0007, 0002 status_map, 0010 woo_states): woo_states for any signed-in member, every other table with orders.view
          // 0021: products with orders.view or products.view; woo_brands with products.view or vendors.view
          const visible = t === 'woo_states' || (t === 'products' ? hasPerm(u, 'orders.view') !== 'N' || hasPerm(u, 'products.view') !== 'N'
            : t === 'woo_brands' ? hasPerm(u, 'products.view') !== 'N' || hasPerm(u, 'vendors.view') !== 'N' : t === 'product_commissions' ? hasPerm(u, 'sensitive.commission') === 'F' : hasPerm(u, 'orders.view') !== 'N');
          const rows = t === 'orders_v' ? mock.orders.filter((o) => !o.deleted_at).map((o) => viewRow(u, o)) : t === 'orders' ? mock.orders : t === 'order_items' ? mock.orderItems : t === 'sub_orders' ? mock.subOrders : t === 'products' ? mock.products : t === 'woo_states' ? mock.wooStates : t === 'woo_brands' ? mock.wooBrands : t === 'product_commissions' ? mock.productCommissions : mock.statusMap;
          // HEAD + Prefer: count=exact (0182 — the archive tab's count): how many rows match, no body
          if (method === 'HEAD') { const n = visible ? rows.filter(f.match).length : 0; return route.fulfill({ status: 200, headers: { ...cors, 'content-range': (n ? '0-' + (n - 1) : '*') + '/' + n, 'access-control-expose-headers': 'content-range' } }); }
          return json(200, pageOf(visible ? rows.filter(f.match) : [], url.searchParams).map(sel.pick));
        }
        // PATCH: one row named by id=eq.… (else 400, like Supabase's safeupdate guard for an UPDATE without WHERE); update grants
        // on the guard columns only, no returning row (select is not granted on every column); RLS using orders.view (else 0
        // rows, silently); the guard triggers and `with check` → 42501. One statement: every row or none.
        if (!(url.searchParams.get('id') || '').startsWith('eq.')) return json(400, { code: '21000', details: null, hint: null, message: 'mock: a PATCH on ' + t + ' names its row (id=eq.…): UPDATE requires a WHERE clause' });
        const b = body(); const keys = Object.keys(b); const cols = t === 'orders' ? ORDER_STATUS_COLS.concat(ORDER_EDIT_COLS) : ITEM_COLS;
        if (/return=representation/.test(hd.prefer || '') || url.searchParams.has('select') || keys.some((k) => !cols.includes(k))) return denied('permission denied for table ' + t);
        const rows = hasPerm(u, 'orders.view') === 'N' ? [] : (t === 'orders' ? mock.orders : mock.orderItems).filter(f.match);
        const same = (x, y) => JSON.stringify(x ?? null) === JSON.stringify(y ?? null);
        // 0182: orders_archive_guard / order_archive_member_guard — a member writes nothing of an archived order (or its lines)
        if (rows.some((r) => archivedOrder(t === 'orders' ? r.id : r.order_id))) return denied('archived: take the order out of the archive first');
        for (const r of rows) {
          const changed = keys.filter((k) => !same(r[k], b[k]));
          if ((t === 'order_items' ? changed.length > 0 : changed.some((k) => ORDER_STATUS_COLS.includes(k))) && hasPerm(u, 'orders.status') !== 'F') return denied(t === 'orders' ? 'orders.status = F is required to change an order status or confirmation' : 'orders.status = F is required to change an order line');
          if (t === 'orders' && changed.some((k) => ORDER_EDIT_COLS.includes(k)) && hasPerm(u, 'orders.edit') === 'N') return denied('orders.edit is required to change an order note, address or deposit');
          if (hasPerm(u, 'orders.status') !== 'F' && hasPerm(u, 'orders.edit') === 'N') return denied(`new row violates row-level security policy for table "${t}"`);
        }
        if (t === 'orders' && 'status' in b && !mock.statusMap.some((x) => x.system_status === b.status)) return json(409, { code: '23503', details: null, hint: null, message: 'insert or update on table "orders" violates foreign key constraint "orders_status_fkey"' });
        const added = (((mock.settings || []).find((x) => x.section === 'lists') || {}).data || {}).statusAdded || {}; // 0095: the admin's added confirmation / product statuses
        if (t === 'order_items' && 'status' in b && !ITEM_STATUSES.includes(b.status) && !(added.sub || []).includes(b.status)) return json(400, { code: '23514', details: null, hint: null, message: 'invalid: status' });
        if (t === 'orders' && 'confirm' in b && b.confirm != null && !CONFIRMS.includes(b.confirm) && !(added.confirm || []).includes(b.confirm)) return json(400, { code: '23514', details: null, hint: null, message: 'invalid: confirm' });
        // 0095 orders_status_custom: an added status must count as the order's base; a base change alone clears it
        if (t === 'orders' && ('status_custom' in b || 'status' in b)) for (const r of rows) {
          const nb = 'status' in b ? b.status : r.status; const nc = 'status_custom' in b ? b.status_custom : ('status' in b && b.status !== r.status ? null : r.status_custom);
          if (nc != null && !mock.statusMap.some((x) => x.system_status === nc && x.base === nb)) return json(400, { code: '23514', details: null, hint: null, message: 'invalid: status_custom' });
        }
        const at = new Date().toISOString();
        for (const r of rows) {
          const wasSt = r.status; Object.assign(r, b, { updated_at: at }); mock.patches.push({ table: t, id: r.id, ...b });
          // 0183 (Safwat 30 Nov): the confirmation date no longer fills the lines' notify date (0103 orders_notify_from_confirm dropped)
          if (t === 'orders' && 'status' in b && b.status !== wasSt && !('status_custom' in b)) r.status_custom = null; // 0095: the base moved
          if (t === 'orders' && 'status' in b && b.status !== wasSt) r.status_at = at; // 0007 order_events: the day the order moved to its status (0193 reads it)
          if (t === 'orders' && b.status === 'ملغي' && wasSt !== 'ملغي') cancelLines((i) => i.order_id === r.id); // 0094 orders_cancel_lines
          if (t === 'orders' && 'deposit' in b && r.bosta_delivery) { const due = r.payment_method === 'cod' ? Math.max(0, Number(r.total) - Number(r.deposit || 0)) : 0; if (due !== r.bosta_cod) { r.bosta_cod_due = true; r.bosta_cod_error = null; } } // 0144 orders_z_bosta_cod
        }
        // Prefer: count=exact (the adapter's «لسه زي ما أنا شايفه» writes — 0104 plan decision 3): how many rows were written
        if (/count=exact/.test(hd.prefer || '')) return route.fulfill({ status: 204, headers: { ...cors, 'content-range': '*/' + rows.length, 'access-control-expose-headers': 'content-range' } });
        return empty(204);
      }
      if (method === 'POST' && path === '/rest/v1/rpc/log_activity') {
        if (mock.activityDelayMs) await new Promise((r) => setTimeout(r, mock.activityDelayMs));
        const b = body(); mock.activity.push({ ...b, aal: aal() });
        if (/^hr\.payroll\.edit/.test(String(b.action || ''))) return json(403, { code: '42501', message: 'new row violates row-level security policy for table "activity_log"' }); // 0196: only hr_payroll_edit writes that row
        activityId += 1; mock.activityRows.push({ id: activityId, at: new Date().toISOString(), actor: u.id, action: b.action, entity: b.entity ?? null, entity_id: b.entity_id ?? null, new_value: b.new_value ?? null }); // actor / at / id: the server's (0002 trigger)
        return empty(204).catch(() => {}); // the page may be gone after a long delay
      }
    }
    // Storage, bucket tickets (0045, phase 8): private, images / PDF ≤ 10 MB; upload into the member's own folder with tickets.manage F;
    // a signed URL for the uploader or a member who sees a ticket carrying the file
    const stk = /^\/storage\/v1\/object\/(sign\/)?tickets\/(.+)$/.exec(path);
    if (stk && method === 'POST') {
      const u = tokenUser(); if (!u) return json(401, { statusCode: '401', error: 'Unauthorized', message: 'invalid JWT' });
      const key = decodeURIComponent(stk[2]);
      if (stk[1]) {
        const mine = key.startsWith(u.id + '/'); const has = (a) => (a || []).some((f) => f.path === key);
        const seen = mock.tickets.some((t) => tkSees(u, t) && (has(t.attachments) || mock.ticketEvents.some((e) => e.ticket_id === t.id && has(e.attachments))));
        if (!(mine || seen) || !mock.ticketObjects.has(key)) return json(400, { statusCode: '400', error: 'not_found', message: 'Object not found' });
        n += 1; return json(200, { signedURL: '/object/sign/tickets/' + key + '?token=tk-' + n });
      }
      if (!key.startsWith(u.id + '/') || hasPerm(u, 'tickets.manage') !== 'F') return json(403, { statusCode: '403', error: 'Unauthorized', message: 'new row violates row-level security policy' });
      // supabase-js sends a File / Blob as multipart/form-data: the file's own type and bytes are the part's (as Storage reads them)
      let type = hd['content-type'] || ''; let bytes = req.postDataBuffer() || Buffer.alloc(0);
      if (/^multipart\/form-data/.test(type)) { const raw = bytes.toString('latin1'); const m = /Content-Type:\s*([^\r\n]+)\r\n\r\n/i.exec(raw); type = m ? m[1].trim() : ''; if (m) { const start = m.index + m[0].length; const end = raw.indexOf('\r\n--', start); bytes = bytes.subarray(start, end < 0 ? undefined : end); } }
      type = type.split(';')[0].trim();
      if (!TK_MIME.includes(type) && !TK_AUDIO.includes(type)) return json(415, { statusCode: '415', error: 'invalid_mime_type', message: 'mime type ' + type + ' is not supported' });
      if (bytes.length > 10485760) return json(413, { statusCode: '413', error: 'Payload too large', message: 'The object exceeded the maximum allowed size' });
      if (mock.ticketObjects.has(key)) return json(409, { statusCode: '409', error: 'Duplicate', message: 'The resource already exists' });
      mock.ticketObjects.set(key, { type, size: bytes.length, by: u.id });
      return json(200, { Key: 'tickets/' + key, Id: 'obj-tk-' + mock.ticketObjects.size });
    }
    // Storage, bucket ai-images (0025, phase 5.4): private; a member with products.add or products.edit = F reads (a signed URL, a
    // download) and deletes their own folder (<uid>/…) only; members never write (the server does — the ai-images handler below)
    // Storage, bucket cs-media (0064, phase 13 T3): private; cs.reply = F uploads into their own folder; cs.view reads (a signed URL)
    // Storage, bucket order-files (0245): orders.view + orders.status = F upload <order>/<line>/<file>; orders.view signs
    const sof = /^\/storage\/v1\/object\/(sign\/)?order-files\/(.+)$/.exec(path);
    if (sof && method === 'POST') {
      const u = tokenUser(); if (!u) return json(401, { statusCode: '401', error: 'Unauthorized', message: 'invalid JWT' });
      const key = decodeURIComponent(sof[2]); mock.orderFiles = mock.orderFiles || new Map();
      if (sof[1]) { if (hasPerm(u, 'orders.view') === 'N' || !mock.orderFiles.has(key)) return json(400, { statusCode: '400', error: 'not_found', message: 'Object not found' }); n += 1; return json(200, { signedURL: '/object/sign/order-files/' + key + '?token=of-' + n }); }
      if (!/^[0-9]+\/[0-9]+\/[A-Za-z0-9._-]{1,120}$/.test(key) || hasPerm(u, 'orders.view') === 'N' || hasPerm(u, 'orders.status') !== 'F') return json(403, { statusCode: '403', error: 'Unauthorized', message: 'new row violates row-level security policy' });
      let type = hd['content-type'] || ''; let bytes = req.postDataBuffer() || Buffer.alloc(0);
      if (/^multipart\/form-data/.test(type)) { const raw = bytes.toString('latin1'); const m = /Content-Type:\s*([^\r\n]+)\r\n\r\n/i.exec(raw); type = m ? m[1].trim() : ''; }
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(type)) return json(415, { statusCode: '415', error: 'invalid_mime_type', message: 'mime type ' + type + ' is not supported' });
      mock.orderFiles.set(key, { type, by: u.id });
      return json(200, { Key: 'order-files/' + key, Id: 'obj-of-' + mock.orderFiles.size });
    }
    const stm = /^\/storage\/v1\/object\/(sign\/)?cs-media\/(.+)$/.exec(path);
    if (stm && method === 'POST') {
      const u = tokenUser(); if (!u) return json(401, { statusCode: '401', error: 'Unauthorized', message: 'invalid JWT' });
      const key = decodeURIComponent(stm[2]);
      if (stm[1]) { if (hasPerm(u, 'cs.view') === 'N' || !mock.csMedia.has(key)) return json(400, { statusCode: '400', error: 'not_found', message: 'Object not found' }); n += 1; return json(200, { signedURL: '/object/sign/cs-media/' + key + '?token=cm-' + n }); }
      if (!key.startsWith(u.id + '/') || !(isAdmin(u) || hasPerm(u, 'cs.reply') === 'F')) return json(403, { statusCode: '403', error: 'Unauthorized', message: 'new row violates row-level security policy' });
      let type = hd['content-type'] || ''; let bytes = req.postDataBuffer() || Buffer.alloc(0);
      if (/^multipart\/form-data/.test(type)) { const raw = bytes.toString('latin1'); const m = /Content-Type:\s*([^\r\n]+)\r\n\r\n/i.exec(raw); type = m ? m[1].trim() : ''; if (m) { const start = m.index + m[0].length; const end = raw.indexOf('\r\n--', start); bytes = bytes.subarray(start, end < 0 ? undefined : end); } }
      if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'application/pdf', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'].includes(type)) return json(415, { statusCode: '415', error: 'invalid_mime_type', message: 'mime type ' + type + ' is not supported' });
      if (bytes.length > 10485760) return json(413, { statusCode: '413', error: 'Payload too large', message: 'The object exceeded the maximum allowed size' });
      if (mock.csMedia.has(key)) return json(409, { statusCode: '409', error: 'Duplicate', message: 'The resource already exists' });
      mock.csMedia.set(key, { type, size: bytes.length, by: u.id });
      return json(200, { Key: 'cs-media/' + key, Id: 'obj-cm-' + mock.csMedia.size });
    }
    const sti = /^\/storage\/v1\/object\/(sign\/)?ai-images(?:\/(.+))?$/.exec(path);
    if (sti && (method === 'POST' || method === 'DELETE' || method === 'GET')) {
      const u = tokenUser(); if (!u) return json(401, { statusCode: '401', error: 'Unauthorized', message: 'invalid JWT' });
      const may = isAdmin(u) || hasPerm(u, 'products.add') === 'F' || hasPerm(u, 'products.edit') === 'F';
      const own = (k) => may && typeof k === 'string' && k.startsWith(u.id + '/');
      if (sti[1]) { if (!own(sti[2]) || !mock.imgObjects.has(sti[2])) return json(400, { statusCode: '400', error: 'not_found', message: 'Object not found' }); n += 1; return json(200, { signedURL: '/object/sign/ai-images/' + sti[2] + '?token=ai-' + n }); }
      if (method === 'GET') { return own(sti[2]) && mock.imgObjects.has(sti[2]) ? route.fulfill({ status: 200, headers: { ...cors, 'content-type': ctOf(sti[2]) }, body: PNG_1PX }) : json(400, { statusCode: '400', error: 'not_found', message: 'Object not found' }); }
      if (method === 'DELETE') { const b = body(); (b.prefixes || []).filter(own).forEach((k) => mock.imgObjects.delete(k)); return json(200, []); }
      return json(403, { statusCode: '403', error: 'Unauthorized', message: 'new row violates row-level security policy' });
    }
    // Storage, bucket studio (0023, phase 5.2): private, products.add = F; upload (WebP), a signed URL, remove
    const sst = /^\/storage\/v1\/object\/(sign\/)?studio(?:\/(.+))?$/.exec(path);
    if (sst && (method === 'POST' || method === 'DELETE' || method === 'GET')) {
      const u = tokenUser(); if (!u) return json(401, { statusCode: '401', error: 'Unauthorized', message: 'invalid JWT' });
      const may = isAdmin(u) || hasPerm(u, 'products.add') === 'F';
      if (sst[1]) { if (!may || !mock.studioObjects.has(sst[2])) return json(400, { statusCode: '400', error: 'not_found', message: 'Object not found' }); n += 1; return json(200, { signedURL: '/object/sign/studio/' + sst[2] + '?token=st-' + n }); }
      // a download (the WebP step of decision 7 reads the result back): products.add reads the bucket
      if (method === 'GET') { return may && mock.studioObjects.has(sst[2]) ? route.fulfill({ status: 200, headers: { ...cors, 'content-type': ctOf(sst[2]) }, body: PNG_1PX }) : json(400, { statusCode: '400', error: 'not_found', message: 'Object not found' }); }
      if (method === 'DELETE') { const b = body(); (b.prefixes || []).forEach((k) => mock.studioObjects.delete(k)); return json(200, []); }
      if (!may) return json(403, { statusCode: '403', error: 'Unauthorized', message: 'new row violates row-level security policy' });
      const bytes = req.postDataBuffer() || Buffer.alloc(0); mock.studioObjects.set(sst[2], { type: hd['content-type'] || '', size: bytes.length });
      return json(200, { Key: 'studio/' + sst[2], Id: 'obj-st-' + mock.studioObjects.size });
    }
    // phase 13 decision 51 — Storage, bucket vendor-photos (0075): private, 5 MB, PNG / JPEG / WebP; insert = the admin or vendors.edit F
    // into an existing maker's folder (<vendor uuid>/<name>.png|jpg|webp); a signed URL for vendors.view <> N; GET of the signed URL → a pixel
    const vp = /^\/storage\/v1\/object\/(sign\/)?vendor-photos\/(.+)$/.exec(path);
    if (method === 'POST' && vp) {
      const u = tokenUser(); const key = decodeURIComponent(vp[2]);
      if (!u) return json(401, { statusCode: '401', error: 'Unauthorized', message: 'invalid JWT' });
      if (vp[1]) { if (hasPerm(u, 'vendors.view') === 'N' || !mock.vendorPhotos.has(key)) return json(400, { statusCode: '400', error: 'not_found', message: 'Object not found' }); return json(200, { signedURL: '/object/sign/vendor-photos/' + key + '?token=vp' }); }
      const bytes = req.postDataBuffer() || Buffer.alloc(0); const type = hd['content-type'] || '';
      if (!(isAdmin(u) || hasPerm(u, 'vendors.edit') === 'F')) return json(403, { statusCode: '403', error: 'Unauthorized', message: 'new row violates row-level security policy' });
      const m = /^([0-9a-f-]{36})\/[A-Za-z0-9][A-Za-z0-9._-]{0,120}\.(png|jpe?g|webp)$/.exec(key);
      if (!m || !mock.vendors.some((v) => v.id === m[1])) return json(400, { statusCode: '400', error: 'InvalidKey', message: 'Invalid key: ' + key });
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(type)) return json(415, { statusCode: '415', error: 'invalid_mime_type', message: 'mime' });
      if (bytes.length > 5242880) return json(413, { statusCode: '413', error: 'Payload too large', message: 'too large' });
      mock.vendorPhotos.set(key, { type, bytes }); return json(200, { Key: 'vendor-photos/' + key, Id: 'obj-vp-' + mock.vendorPhotos.size });
    }
    if (method === 'GET' && /^\/storage\/v1\/object\/sign\/vendor-photos\//.test(path)) return route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'image/png' }, body: PNG_1PX });
    // Storage, bucket vendor-contracts (0011): private, 10 MB, PDF / PNG / JPEG; select / insert for sensitive.vendor_bank = F,
    // no delete. The mock also holds the bucket's layout (<vendor uuid>/<unix ms>-<safe name>, a known maker) and answers like
    // the Storage API: 403 without the permission, 400 on a bad key, 415 / 413 on the mime / size, 409 on an existing object.
    const st = /^\/storage\/v1\/object\/(sign\/)?vendor-contracts\/(.+)$/.exec(path);
    if (method === 'POST' && st) {
      const u = tokenUser(); const key = st[2];
      if (!u) return json(401, { statusCode: '401', error: 'Unauthorized', message: 'invalid JWT' });
      const F = hasPerm(u, 'sensitive.vendor_bank') === 'F';
      if (st[1]) { // a signed URL: the select policy hides the object from anyone else
        const b = body(); mock.signs.push({ path: key, expiresIn: b.expiresIn, by: u.email });
        if (!F || !mock.objects.has(key)) return json(400, { statusCode: '400', error: 'not_found', message: 'Object not found' });
        n += 1; const tok = 'sig-' + n; mock.signed.set(tok, { path: key, exp: Date.now() + (Number(b.expiresIn) || 60) * 1000 });
        return json(200, { signedURL: '/object/sign/vendor-contracts/' + key + '?token=' + tok });
      }
      const bytes = req.postDataBuffer() || Buffer.alloc(0);
      const rec = { path: key, type: hd['content-type'] || '', size: bytes.length, upsert: hd['x-upsert'] || '', by: u.email, ok: null }; mock.uploads.push(rec);
      const refuse = (status, error, message) => { rec.ok = error; return json(status, { statusCode: String(status), error, message }); };
      if (!F) return refuse(403, 'Unauthorized', 'new row violates row-level security policy');
      const m = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/(\d{13})-([A-Za-z0-9._-]{1,100})$/.exec(key);
      if (!m || !mock.vendors.some((v) => v.id === m[1])) return refuse(400, 'InvalidKey', 'Invalid key: ' + key);
      if (!['application/pdf', 'image/png', 'image/jpeg'].includes(rec.type)) return refuse(415, 'invalid_mime_type', 'mime type ' + rec.type + ' is not supported');
      if (rec.size > 10485760) return refuse(413, 'Payload too large', 'The object exceeded the maximum allowed size');
      if (mock.objects.has(key) && rec.upsert !== 'true') return refuse(409, 'Duplicate', 'The resource already exists');
      mock.objects.set(key, { type: rec.type, bytes }); rec.ok = 'ok'; n += 1;
      return json(200, { Key: 'vendor-contracts/' + key, Id: 'obj-' + n });
    }
    // woo-sync (supabase/functions/woo-sync, verify_jwt false: it checks the member's JWT itself): push_status needs
    // orders.status = F, every other action admin; push_status is skipped when the status is not the stored one ('stale')
    // or has no outgoing WooCommerce slug ('no_woo_status': a from_woo row like «فشل», or a row without a slug — none today; a from_system row WITH a slug is pushed), else the order's woo_status follows the slug.
    // phase 3.3 push_vendor (the contract of Task A): the admin or vendors.edit = F (+ sensitive.commission = F when the fields name the
    // commission) → else 401; a non-uuid / empty or unknown fields → 400; the row read here (never the body) → 404; no store →
    // skipped/no_store; the gate (mock.pushEnabled) → skipped/push_disabled with the fields in push_pending; a `#` placeholder name alone →
    // skipped/placeholder; WooCommerce down → 502 woo_error with the fields in push_pending; else ok: woo_synced_at = now, push_pending
    // minus the fields, accepted = the fields.
    // phase 5.3: ai-content (supabase/functions/ai-content, verify_jwt false): write needs the admin or products.add / products.edit = F,
    // studio the admin or products.add = F; the body checked by the server's own parseWrite / parseStudio (400 + field); a product from
    // the mirror (404 when unknown), a studio item from its batch (404); mock.aiFail = 'not_configured' (503) / 'busy' (429) / 'ai_cap'
    // (402) / 'ai_error' (502) / 'refused' (200 refused); else Claude's answer is mock.aiAnswer(action, req) or the default below,
    // cleaned by the server's own cleanWrite / cleanStudio; each call → mock.aiCalls ({ action, by, ...body }), each answer an ai_runs row.
    // phase 5.4: ai-images (supabase/functions/ai-images, verify_jwt false): generate needs the admin or products.add = F, edit of a
    // studio path products.add, of a site product products.edit, create either, probe the admin; the body checked by the server's own
    // parseGenerate / parseEdit / parseCreate (400 + field); a batch item from its batch (404) and its reference photos from the bucket
    // (400 reference), a product from the mirror (404; no https photo → 404 for edit, 400 image for create); the credit cap of the
    // settings row «ai» (image_monthly_credits — this Cairo month's image rows) → 402 + a cap row; mock.imgFail = 'not_configured'
    // (503) / 'busy' (429) / 'ai_cap' (402) / 'ai_error' (502) / 'refused' (200 refused); else one WebP per image (a 1×1 PNG body)
    // lands in bucket studio under the batch (generate, a studio edit) or in bucket ai-images under the member (create, a product's
    // edit); each call → mock.imgCalls ({ action, by, ...body without the image data }), each answer an ai_runs row with credits.
    if (method === 'POST' && path === '/functions/v1/ai-images') {
      const u = tokenUser(); const b = body(); const action = typeof b.action === 'string' ? b.action : '';
      if (!u) return json(401, { error: 'unauthorized' });
      const add = isAdmin(u) || hasPerm(u, 'products.add') === 'F'; const edit = isAdmin(u) || hasPerm(u, 'products.edit') === 'F';
      if (!['generate', 'edit', 'create', 'probe', 'webp', 'import', 'share', 'image_tools', 'model_prices', 'image_price', 'image_fetch', 'bridge_status', 'bridge_balance', 'bridge_link', 'bridge_callback', 'bridge_unlink', 'bridge_upload', 'bridge_fetch', 'bridge_prompts_sync', 'bridge_flow', 'bridge_tool', 'bridge_tool_last', 'bridge_tool_fetch'].includes(action)) return json(400, { error: 'unknown_action' });
      if (action.startsWith('bridge_')) {
        // decision 11: the system as the Magnific site's MCP client — the mock keeps the account's state in mock.magnific and answers
        // like the server: status (the tool's members; the admin sees the account), link (the admin → an https sign-in url with a state),
        // callback { code, state } (the admin; the state once), unlink, upload (products.add: each product photo not sent → a sent
        // image_shares row with a creation id; 503 not_linked without an account), fetch (products.add: mock.magnific.results not
        // uploads / sources / imported, matched by lineage → family → name, into the products' empty slots through an image_imports row)
        const M = mock.magnific; mock.bridgeCalls.push({ by: u.email, action, body: { ...b, action: undefined } });
        const PROJECT = 'f3b8e918-1fac-49a7-9196-8d22ca637a8e';
        // video tools ز2 (decision 47): the account's plan and credits as the MCP's account_balance says them (the admin; a read) —
        // mock.magnific.balance = { plan, credits } or 'fail' (502)
        if (action === 'bridge_balance') { if (!isAdmin(u)) return json(401, { error: 'unauthorized' }); if (!M.linked) return json(503, { error: 'not_linked' }); if (M.balance === 'fail') return json(502, { error: 'ai_error' });
          const B = M.balance || { plan: { name: 'Premium+', tier: 'premium_plus', paid: true, unlimited: true }, credits: { available: 12000, total: 20000, spent: 8000 } };
          return json(200, { result: 'ok', at: new Date().toISOString(), plan: B.plan, credits: B.credits }); }
        if (action === 'bridge_status') { if (!(add || edit || hasPerm(u, 'marketing.create') === 'F')) return json(401, { error: 'unauthorized' }); /* the campaign's Magnific bar asks too (comments decision 52) */ return json(200, { result: 'ok', linked: !!M.linked, project: PROJECT, ...(isAdmin(u) ? { account: M.linked ? M.account : null, configured: !!M.configured, redirect: 'https://operation-system.ibtekr.club/magnific-callback.html' } : {}) }); }
        if (action === 'bridge_link') { if (!isAdmin(u)) return json(401, { error: 'unauthorized' }); if (!M.configured) return json(503, { error: 'not_configured', configured: false }); const state = 'st' + Math.random().toString(36).slice(2).padEnd(41, 'x'); mock.oauthStates.push({ state, used: false, at: Date.now() }); return json(200, { result: 'ok', url: 'https://auth.mock/realms/mcp/auth?client_id=client-1&state=' + state + '&code_challenge=c&redirect_uri=' + encodeURIComponent('https://operation-system.ibtekr.club/magnific-callback.html') }); }
        if (action === 'bridge_callback') { if (!isAdmin(u)) return json(401, { error: 'unauthorized' }); const st = mock.oauthStates.find((x) => x.state === b.state); if (!/^[A-Za-z0-9._~-]{8,2048}$/.test(String(b.code || ''))) return json(400, { error: 'bad_request', field: 'code' }); if (!st || st.used) return json(400, { error: 'bad_request', field: 'state' }); st.used = true; if (String(b.code).startsWith('bad')) return json(400, { error: 'refused', status: 400, detail: 'invalid_grant' }); M.linked = true; M.account = M.account || 'owner@ibtekr.club'; return json(200, { result: 'ok', linked: true, account: M.account }); }
        if (action === 'bridge_unlink') { if (!isAdmin(u)) return json(401, { error: 'unauthorized' }); M.linked = false; M.account = null; return json(200, { result: 'ok', linked: false }); }
        // 27 Dec (products-fixes decision 4): the images tool's flow — bridge_tool keeps the member's last flow (M.tool[uid]), bridge_tool_fetch
        // answers M.toolResults (how many new images; none = not run yet) once
        if (action.startsWith('bridge_tool')) {
          if (!add && !edit) return json(401, { error: 'unauthorized' }); M.tool = M.tool || {}; const last = M.tool[u.id] || null;
          if (action === 'bridge_tool_last') return json(200, { result: 'ok', flow: last });
          if (!M.linked) return json(503, { error: 'not_linked' });
          if (action === 'bridge_tool') { const w = b.shots || {}; const n = (w.category ? mock.shotPrompts.filter((x) => x.category === w.category).length : 0) + (w.sizes && w.sizes.length ? 1 : 0) + (w.shape ? 1 : 0) + (w.prompt ? 1 : 0) + (w.edit ? 1 : 0); if (!n) return json(400, { error: 'bad_request', field: 'shots' });
            const p = mock.products.find((x) => x.id === b.product_id); const [sw, sh] = String(b.size || '700x800').split('x').map(Number);
            M.tool[u.id] = { url: 'https://www.magnific.com/app/spaces/tool', label: p ? p.name : 'صورة', product_id: b.product_id || null, size: { w: b.width || sw, h: b.height || sh }, shots: n, made_at: new Date().toISOString() };
            return json(200, { result: 'ok', ...M.tool[u.id], images: n * (b.count || 1) }); }
          if (!last) return json(409, { error: 'no_flow' });
          const paths = Array.from({ length: M.toolResults || 0 }, (_, i) => u.id + '/mgtool-' + (++mock.imgSeq) + '-' + (i + 1) + '.png'); M.toolResults = 0; paths.forEach((k) => mock.imgObjects.set(k, { type: 'image/png', size: PNG_1PX.length, by: 'import' }));
          return json(200, { result: 'ok', bucket: 'ai-images', found: paths.length, paths, failed: 0, left: 0, product_id: last.product_id, label: last.label, size: last.size });
        }
        if (action === 'bridge_prompts_sync') {
          // decision 12: the owner's template read → shot_prompts (the mock adds one category and refreshes the chair's first prompt)
          if (!isAdmin(u)) return json(401, { error: 'unauthorized' }); if (!M.linked) return json(503, { error: 'not_linked', status: null, detail: null });
          const tpl = typeof b.template_space === 'string' && b.template_space ? b.template_space : 'a24c0027-cdcc-461c-bc94-74a2a275c599';
          const put = (category, shot, name, prompt) => { const row = mock.shotPrompts.find((x) => x.category === category && x.shot === shot); if (row) Object.assign(row, { name, prompt, updated_at: new Date().toISOString() }); else mock.shotPrompts.push({ id: mock.shotPrompts.length + 1, category, shot, name, prompt, negative: null, model: 'imagen-nano-banana-2', aspect: '3:4', resolution: '1k', updated_at: new Date().toISOString() }); };
          put('كرسي', 1, 'كرسي 1 — تركيز على المنتج', 'CHAIR FOCUS PROMPT v2'); put('طاولة قهوة', 1, 'طاولة قهوة 1 — تركيز على المنتج', 'TABLE FOCUS'); put('طاولة قهوة', 2, 'طاولة قهوة 2 — المنتج في بيئة محيطة', 'TABLE ENV'); put('طاولة قهوة', 3, 'طاولة قهوة 3 — Closeup للتفاصيل', 'TABLE DETAIL');
          const cats = new Set(mock.shotPrompts.map((x) => x.category));
          return json(200, { result: 'ok', template_space: tpl, categories: cats.size, rows: mock.shotPrompts.length });
        }
        if (!add) return json(401, { error: 'unauthorized' });
        const bid = typeof b.batch_id === 'string' && /^[0-9a-f-]{36}$/i.test(b.batch_id) ? b.batch_id : null; if (!bid) return json(400, { error: 'bad_request', field: 'batch_id' });
        const batch = mock.studioBatches.find((x) => x.id === bid && !x.archived_at); if (!batch) return json(404, { error: 'not_found' });
        if (!isAdmin(u) && batch.created_by && batch.created_by !== u.id) return json(401, { error: 'unauthorized' });
        if (action === 'bridge_upload') {
          if (!M.linked) return json(503, { error: 'not_linked', status: null, detail: null });
          const only = Array.isArray(b.indexes) ? new Set(b.indexes) : null; const sent = new Set(mock.imageShares.filter((x) => x.batch_id === bid && x.status === 'sent').map((x) => x.path));
          let uploaded = 0, skipped = 0;
          (batch.state.items || []).forEach((it, i) => { if (only && !only.has(i)) return; const path = typeof it.main === 'string' && studioPathOk(bid, it.main) ? it.main : null; if (!path || sent.has(path) || !mock.studioObjects.has(path)) { skipped++; return; }
            const id = 'UP' + (mock.imageShares.length + 1); const name = (it.nameEn || it.nameAr || 'product-' + (i + 1)) + '.' + path.split('.').pop();
            mock.imageShares.push({ id: mock.imageShares.length + 1, created_at: new Date().toISOString(), created_by: u.id, batch_id: bid, item_index: i, item_key: it.key || null, name, path, url: 'https://signed.mock/studio/' + path + '?token=up', expires_at: new Date(Date.now() + 600000).toISOString(), status: 'sent', creation_ref: id, error: null, sent_at: new Date().toISOString() });
            M.results.push({ id, name: name.replace(/\.[a-z0-9]+$/i, ''), family: 'fam-' + id, tool: 'upload', url: 'https://pikaso.cdnpk.net/p/' + id + '.jpg' }); uploaded++; });
          return json(200, { result: 'ok', batch_id: bid, uploaded, failed: 0, skipped, stopped: null });
        }
        if (action === 'bridge_flow') {
          // decision 12: the batch's flow on the one Space (made once), a page a category (made once): the sent photos as the list, three generators, three outputs
          if (!M.linked) return json(503, { error: 'not_linked', status: null, detail: null });
          const category = typeof b.category === 'string' ? b.category.trim() : ''; if (!category) return json(400, { error: 'bad_request', field: 'category' });
          const sent = mock.imageShares.filter((x) => x.batch_id === bid && x.status === 'sent' && x.creation_ref); if (!sent.length) return json(409, { error: 'nothing_sent' });
          if (!M.space) M.space = { id: 'a3000000-0000-4000-8000-000000000001', url: 'https://www.magnific.com/app/spaces/a3000000-0000-4000-8000-000000000001', name: 'استوديو ابتكر' };
          if (!M.pages[category]) M.pages[category] = 'page-' + (Object.keys(M.pages).length + 1);
          const order = [...new Set(sent.map((x) => x.item_index))].sort((a, c) => a - c);
          const prompts = mock.shotPrompts.filter((x) => x.category === category);
          const n = M.flows.length + 1;
          // decision 15: a size generator a product with a numeric size (its output → slot 3)
          const sizeGens = order.filter((i) => { const it = (batch.state.items || [])[i]; return it && Array.isArray(it.sizes) && it.sizes.some((s) => /\d/.test(String(s)) && !/[A-Za-z؀-ۿ]/.test(String(s).replace(/cm|سم/gi, ''))); }).map((i) => ({ shot: 4, index: i, id: 'gen-' + n + '-4-' + i, out: 'out-' + n + '-4-' + i }));
          const flow = { space_id: M.space.id, url: M.space.url, page_id: M.pages[category], category, panel: 'panel-' + n, list: 'list-' + n, gens: [1, 2, 3].map((s) => ({ shot: s, id: 'gen-' + n + '-' + s, out: 'out-' + n + '-' + s })).concat(sizeGens), order, made_at: new Date().toISOString(), prompts: prompts.map((p) => p.prompt) };
          M.flows.push({ batch_id: bid, ...flow });
          batch.state = batch.state.flow === 2 ? { ...batch.state, mflow: flow } : { ...batch.state, flow }; batch.updated_at = new Date().toISOString(); // comments decision 49: the three flows keep their marker
          return json(200, { result: 'ok', batch_id: bid, url: M.space.url, space_id: M.space.id, page_id: M.pages[category], photos: order.length, sizes: sizeGens.length, category, prompts: prompts.length });
        }
        // bridge_fetch
        if (!M.linked) return json(503, { error: 'not_linked', status: null, detail: null });
        const place = (row, batch) => {
          // the import of a batch row: the images into the products' slots — a named slot (decision 12) when empty, else the next empty one
          const items = batch.state.items || []; const paths = row.urls.map(() => null); let placed = 0; const stamp = Date.now().toString(36) + (++mock.imgSeq);
          row.items.forEach((q) => { const it = items[q.index]; if (!it) return; it.slots = Array.isArray(it.slots) ? it.slots : []; q.images.forEach((nn, j) => { const k = batch.id + '/gen-' + q.index + '-imp-' + stamp + '-' + (nn + 1) + '.png'; mock.studioObjects.set(k, { type: 'image/png', size: PNG_1PX.length, by: 'import' }); paths[nn] = k; const want = Array.isArray(q.slots) ? q.slots[j] : null; let k2 = Number.isInteger(want) && !it.slots[want] ? want : 0; if (!(Number.isInteger(want) && !it.slots[want])) while (k2 < it.slots.length && it.slots[k2]) k2++; it.slots[k2] = k; placed++; }); });
          batch.updated_at = new Date().toISOString();
          const run = { id: mock.aiRuns.length + 1, created_at: new Date().toISOString(), created_by: u.id, action: 'image', source: 'import', label: row.label, product_id: null, batch_id: batch.id, item_index: null, model: null, credits: 0, cost_usd: 0, status: 'ok', error: null, output: { paths, bucket: 'studio', import_id: row.id, failed: 0, placed } };
          mock.aiRuns.push(run); Object.assign(row, { status: 'ok', paths, run_id: run.id, done_at: new Date().toISOString() });
          return { paths, placed, run };
        };
        const mflow = batch.state.flow && batch.state.flow.space_id ? batch.state.flow : batch.state.mflow && batch.state.mflow.space_id ? batch.state.mflow : null;
        if (mflow) {
          // decision 12: the flow's output lists in order — shot s of photo k → product order[k], slot s−1
          const flow = mflow; const outs = M.flowResults[bid] || {}; const known = new Set(); mock.imageImports.filter((x) => x.batch_id === bid).forEach((x) => (x.refs || []).forEach((r) => known.add(r)));
          const picks = []; [1, 2, 3].forEach((s) => (outs[s] || []).forEach((id, k) => { if (k < flow.order.length && !known.has(id)) picks.push({ id, index: flow.order[k], slot: s - 1 }); }));
          // decision 15: flowResults[bid][4] = { [index]: [ids] } — a product's size drawings → its slot 3
          Object.entries(outs[4] || {}).forEach(([idx, ids]) => (ids || []).forEach((id) => { if (!known.has(id) && (flow.gens || []).some((g) => g.shot === 4 && g.index === Number(idx))) picks.push({ id, index: Number(idx), slot: 3 }); }));
          if (!picks.length) return json(200, { result: 'ok', batch_id: bid, found: 0, placed: 0, unmatched: 0, imported: 0, failed: 0, status: 'ok', flow: true });
          const byIndex = new Map(); picks.forEach((p, nn) => { if (!byIndex.has(p.index)) byIndex.set(p.index, { images: [], slots: [] }); byIndex.get(p.index).images.push(nn); byIndex.get(p.index).slots.push(p.slot); });
          const row = { id: mock.imageImports.length + 1, created_at: new Date().toISOString(), created_by: u.id, source: 'magnific', folder: 'ابتكر', label: 'نتائج Magnific — ' + batch.title, product_id: null, urls: picks.map((p) => 'https://pikaso.cdnpk.net/p/' + p.id + '.png'), refs: picks.map((p) => p.id), status: 'pending', paths: null, error: null, run_id: null, done_at: null, target: 'batch', items: [...byIndex.entries()].map(([index, v]) => ({ index, images: v.images, slots: v.slots })), brand_id: null, vendor_id: null, batch_type: null, batch_id: bid };
          mock.imageImports.push(row);
          const { paths, placed, run } = place(row, batch);
          return json(200, { result: 'ok', target: 'batch', bucket: 'studio', batch_id: batch.id, path: paths[0], paths, credits: 0, model: '', run_id: run.id, imported: paths.length, failed: 0, status: 'ok', placed, found: picks.length, unmatched: 0, offhost: 0, import_id: row.id, flow: true });
        }
        const sources = mock.imageShares.filter((x) => x.batch_id === bid && x.status === 'sent' && x.creation_ref).map((x) => ({ ref: x.creation_ref, index: x.item_index, name: x.name.replace(/\.[a-z0-9]+$/i, '').toLowerCase(), family: (M.results.find((r) => r.id === x.creation_ref) || {}).family || '' }));
        if (!sources.length) return json(200, { result: 'ok', batch_id: bid, found: 0, placed: 0, unmatched: 0, imported: 0, failed: 0, status: 'ok' });
        const known = new Set(sources.map((s) => s.ref)); mock.imageImports.filter((x) => x.batch_id === bid).forEach((x) => (x.refs || []).forEach((r) => known.add(r)));
        const fresh = M.results.filter((r) => !known.has(r.id) && r.tool !== 'upload' && /^https:\/\/pikaso\.cdnpk\.net\//.test(r.url || ''));
        const matched = [], unmatched = [];
        fresh.forEach((r) => { let src = (r.lineage || []).map((id) => sources.find((s) => s.ref === id)).find(Boolean) || (r.family ? sources.find((s) => s.family === r.family) : null) || sources.find((s) => s.name.length >= 3 && (r.name || '').toLowerCase().includes(s.name)) || null; if (src) matched.push({ r, index: src.index }); else unmatched.push(r); });
        if (!matched.length) return json(200, { result: 'ok', batch_id: bid, found: fresh.length, placed: 0, unmatched: unmatched.length, imported: 0, failed: 0, status: 'ok' });
        const urls = matched.map((m) => m.r.url), refs = matched.map((m) => m.r.id); const byIndex = new Map(); matched.forEach((m, k) => { if (!byIndex.has(m.index)) byIndex.set(m.index, []); byIndex.get(m.index).push(k); });
        const row = { id: mock.imageImports.length + 1, created_at: new Date().toISOString(), created_by: u.id, source: 'magnific', folder: 'ابتكر', label: 'نتائج Magnific — ' + batch.title, product_id: null, urls, refs, status: 'pending', paths: null, error: null, run_id: null, done_at: null, target: 'batch', items: [...byIndex.entries()].map(([index, images]) => ({ index, images })), brand_id: null, vendor_id: null, batch_type: null, batch_id: bid };
        mock.imageImports.push(row);
        const { paths, placed, run } = place(row, batch);
        return json(200, { result: 'ok', target: 'batch', bucket: 'studio', batch_id: batch.id, path: paths[0], paths, credits: 0, model: '', run_id: run.id, imported: paths.length, failed: 0, status: 'ok', placed, found: fresh.length, unmatched: unmatched.length, import_id: row.id });
      }
      if (action === 'share') {
        // decision 10 (b): the batch's product photos (main, not shared yet) → image_shares rows (pending, a week's link, the
        // product's name as the file name) for the bridge; products.add and the member's own batch (the admin any)
        if (!add) return json(401, { error: 'unauthorized' });
        const bid = typeof b.batch_id === 'string' && /^[0-9a-f-]{36}$/i.test(b.batch_id) ? b.batch_id : null; if (!bid) return json(400, { error: 'bad_request', field: 'batch_id' });
        const batch = mock.studioBatches.find((x) => x.id === bid && !x.archived_at); if (!batch) return json(404, { error: 'not_found' });
        if (!isAdmin(u) && batch.created_by && batch.created_by !== u.id) return json(401, { error: 'unauthorized' });
        const only = Array.isArray(b.indexes) ? new Set(b.indexes) : null; const had = new Set(mock.imageShares.filter((x) => x.batch_id === bid && x.status !== 'error').map((x) => x.path));
        let shared = 0, skipped = 0;
        (batch.state.items || []).forEach((it, i) => { if (only && !only.has(i)) return; const path = typeof it.main === 'string' && studioPathOk(bid, it.main) ? it.main : null; if (!path || had.has(path) || !mock.studioObjects.has(path)) { skipped++; return; }
          mock.imageShares.push({ id: mock.imageShares.length + 1, created_at: new Date().toISOString(), created_by: u.id, batch_id: bid, item_index: i, item_key: it.key || null, name: (it.nameEn || it.nameAr || 'product-' + (i + 1)) + '.' + path.split('.').pop(), path, url: 'https://signed.mock/studio/' + path + '?token=share', expires_at: new Date(Date.now() + 7 * 86400000).toISOString(), status: 'pending', creation_ref: null, error: null, sent_at: null }); shared++; });
        mock.shareCalls.push({ by: u.email, batch_id: bid, shared, skipped });
        return json(200, { result: 'ok', batch_id: bid, shared, skipped });
      }
      if (action === 'import') {
        // decision 8: a queued Magnific set — the row's owner (or the admin) with the tool permission; https links on
        // pikaso.cdnpk.net land as PNG under the importing member (the browser turns them WebP), any other link fails (null path);
        // one ai_runs row (source import, 0 credits); the row ok / partial / error; ok → 409; each call → mock.importCalls
        if (!(add || edit)) return json(401, { error: 'unauthorized' });
        const id = Number(b.id); if (!Number.isInteger(id) || id <= 0) return json(400, { error: 'bad_request', field: 'id' });
        const row = mock.imageImports.find((x) => x.id === id); if (!row) return json(404, { error: 'not_found' });
        if (!isAdmin(u) && row.created_by !== u.id) return json(401, { error: 'unauthorized' });
        if (row.status === 'ok') return json(409, { error: 'done' });
        mock.importCalls.push({ by: u.email, id, target: row.target === 'studio' || row.target === 'batch' ? row.target : 'tool' });
        const stamp = Date.now().toString(36) + (++mock.imgSeq);
        if (row.target === 'batch') {
          // decision 10 (c): the site's results into the product slots of the batch they were made for (empty slots in order)
          if (!add) return json(401, { error: 'unauthorized' });
          const batch = mock.studioBatches.find((x) => x.id === row.batch_id && !x.archived_at); if (!batch) return json(404, { error: 'not_found' });
          if (!isAdmin(u) && batch.created_by && batch.created_by !== u.id) return json(401, { error: 'unauthorized' });
          const items = batch.state.items || []; const urls = row.urls || []; const paths = Array.isArray(row.paths) ? row.paths.slice() : urls.map(() => null); let placed = 0;
          const okUrl = (link) => { try { const x = new URL(link); return x.protocol === 'https:' && x.hostname === 'pikaso.cdnpk.net'; } catch (e) { return false; } };
          (Array.isArray(row.items) ? row.items : []).forEach((q) => { const it = items[q.index]; if (!it) return; it.slots = Array.isArray(it.slots) ? it.slots : [];
            (Array.isArray(q.images) ? q.images : []).filter((n) => Number.isInteger(n) && n >= 0 && n < urls.length).forEach((n) => {
              if (!paths[n]) { if (!okUrl(urls[n])) return; const k = batch.id + '/gen-' + q.index + '-imp-' + stamp + '-' + (n + 1) + '.png'; mock.studioObjects.set(k, { type: 'image/png', size: PNG_1PX.length, by: 'import' }); paths[n] = k; }
              if (it.slots.includes(paths[n])) return; let k2 = 0; while (k2 < it.slots.length && it.slots[k2]) k2++; it.slots[k2] = paths[n]; placed++; }); });
          batch.updated_at = new Date().toISOString();
          const done = paths.filter(Boolean); const status = done.length === paths.length ? 'ok' : done.length ? 'partial' : 'error';
          const run = { id: mock.aiRuns.length + 1, created_at: new Date().toISOString(), created_by: u.id, action: 'image', source: 'import', label: row.label || 'وارد', product_id: null, batch_id: batch.id, item_index: null, model: null, credits: 0, cost_usd: 0, status: done.length ? 'ok' : 'error', error: done.length ? null : 'import_failed', output: { paths: done, bucket: 'studio', import_id: id, failed: paths.length - done.length, placed } };
          mock.aiRuns.push(run);
          Object.assign(row, { status, paths, error: done.length ? null : 'import_failed', run_id: run.id, done_at: status === 'ok' ? new Date().toISOString() : null });
          if (!done.length) return json(502, { error: 'ai_error' });
          return json(200, { result: 'ok', target: 'batch', bucket: 'studio', batch_id: batch.id, path: done[0], paths: done, credits: 0, model: '', run_id: run.id, imported: done.length, failed: paths.length - done.length, status, placed });
        }
        if (row.target === 'studio') {
          // decision 9: the set becomes a studio batch (products.add): the brand / maker / type as queued, the items from the
          // queued details (colors by code from sku_colors, Variable → colors × sizes), the photos under the batch in bucket studio
          if (!add) return json(401, { error: 'unauthorized' });
          const type = row.batch_type === 'Variable' ? 'Variable' : 'Simple';
          let batch = row.batch_id ? mock.studioBatches.find((x) => x.id === row.batch_id && !x.archived_at) : null;
          const brand = mock.brands.find((x) => x.id === row.brand_id) || null; const vendor = mock.vendors.find((x) => x.id === row.vendor_id) || null;
          // the title's day is the server's own (ai-images: deps.now().slice(0, 10) — UTC's, like the page's own batch titles), not a day of the calendar the rows are counted on
          if (!batch) { mock.studioSeq += 1; batch = { id: '0b6f2f5e-1d2c-4a8b-9e3f-' + String(mock.studioSeq).padStart(12, '0'), title: (row.label || row.folder || (brand && brand.name) || 'Magnific') + ' — ' + type + ' · ' + new Date().toISOString().slice(0, 10), brand_id: brand ? brand.id : null, vendor_id: vendor ? vendor.id : null, type, state: {}, step: 2, status: 'draft', result: null, created_by: u.id, updated_at: new Date().toISOString(), archived_at: null }; mock.studioBatches.unshift(batch); mock.studioWrites.push({ op: 'import', id: batch.id }); }
          const items = Array.isArray(row.items) ? row.items : []; const firstOf = new Set(items.map((it) => (Array.isArray(it.images) ? it.images[0] : null)));
          const paths = (row.urls || []).map((link, i) => { if (Array.isArray(row.paths) && typeof row.paths[i] === 'string') return row.paths[i]; let ok = false; try { const x = new URL(link); ok = x.protocol === 'https:' && x.hostname === 'pikaso.cdnpk.net'; } catch (e) { ok = false; } if (!ok) return null; const k = batch.id + '/row' + (i + 1) + '-' + (firstOf.has(i) ? 'main' : 'ref') + '-' + stamp + '.png'; mock.studioObjects.set(k, { type: 'image/png', size: PNG_1PX.length, by: 'import' }); return k; });
          const old = Array.isArray(batch.state.items) ? batch.state.items : [];
          const byName = (n) => mock.skuColors.find((c) => c.name_en.toLowerCase() === String(n).trim().toLowerCase() || String(c.name_ar).trim() === String(n).trim()) || null;
          const made = items.map((it, i) => { const prev = old[i] || {}; const names = Array.isArray(it.colors) ? it.colors : []; const found = names.map(byName); let colors = found.filter(Boolean).map((c) => c.code); const unknownColors = names.filter((n, k) => !found[k]); let sizes = Array.isArray(it.sizes) ? it.sizes : []; if (type !== 'Variable') { colors = colors.slice(0, 1); sizes = sizes.slice(0, 1); }
            const idx = (Array.isArray(it.images) ? it.images : []).filter((n) => Number.isInteger(n) && n >= 0 && n < paths.length); const vendorPrice = Number(it.vendorPrice) > 0 ? Number(it.vendorPrice) : null; const variations = [];
            if (type === 'Variable') for (const c of colors.length ? colors : [null]) for (const sz of sizes.length ? sizes : [null]) { if (c === null && sz === null) continue; variations.push({ color: c, size: sz, vendorPrice, stock: null, onDemand: false }); }
            return { key: prev.key || 'imp' + i, row: null, nameEn: it.nameEn || '', nameAr: it.nameAr || '', vendorPrice, colors, unknownColors, sizes, material: it.material || '', style: it.style || '', weight: it.weight || '', stock: null, onDemand: false, shortDesc: '', shortDescAr: '', categories: prev.categories || [], main: typeof prev.main === 'string' ? prev.main : (idx.length ? paths[idx[0]] : null), refs: (prev.refs || []).length ? prev.refs : idx.slice(1).map((n) => paths[n]).filter(Boolean), slots: prev.slots || [], colorImages: prev.colorImages || {}, variations: (prev.variations || []).length ? prev.variations : variations, sheetVariations: null }; });
          batch.state = { v: 1, type, vary: ['color'], brandId: brand ? brand.id : null, brandName: brand ? brand.name : '', vendorId: vendor ? vendor.id : null, vendorName: vendor ? vendor.name : '', rate: null, fee: null, sheet: null, imgCount: 4, items: made, imported: { import_id: id, source: 'magnific' } };
          batch.updated_at = new Date().toISOString();
          const done = paths.filter(Boolean); const status = done.length === paths.length ? 'ok' : done.length ? 'partial' : 'error';
          const run = { id: mock.aiRuns.length + 1, created_at: new Date().toISOString(), created_by: u.id, action: 'image', source: 'import', label: row.label || row.folder || 'وارد', product_id: null, batch_id: batch.id, item_index: null, model: null, credits: 0, cost_usd: 0, status: done.length ? 'ok' : 'error', error: done.length ? null : 'import_failed', output: { paths: done, bucket: 'studio', import_id: id, failed: paths.length - done.length, items: items.length } };
          mock.aiRuns.push(run);
          Object.assign(row, { status, paths, batch_id: batch.id, error: done.length ? null : 'import_failed', run_id: run.id, done_at: status === 'ok' ? new Date().toISOString() : null });
          if (!done.length) return json(502, { error: 'ai_error' });
          return json(200, { result: 'ok', target: 'studio', bucket: 'studio', batch_id: batch.id, path: done[0], paths: done, credits: 0, model: '', run_id: run.id, imported: done.length, failed: paths.length - done.length, status, items: items.length });
        }
        const paths = (row.urls || []).map((link, i) => { if (Array.isArray(row.paths) && typeof row.paths[i] === 'string') return row.paths[i]; let ok = false; try { const x = new URL(link); ok = x.protocol === 'https:' && x.hostname === 'pikaso.cdnpk.net'; } catch (e) { ok = false; } if (!ok) return null; const k = u.id + '/imp-' + stamp + '-' + (i + 1) + '.png'; mock.imgObjects.set(k, { type: 'image/png', size: PNG_1PX.length, by: 'import' }); return k; });
        const done = paths.filter(Boolean); const status = done.length === paths.length ? 'ok' : done.length ? 'partial' : 'error';
        const run = { id: mock.aiRuns.length + 1, created_at: new Date().toISOString(), created_by: u.id, action: 'image', source: 'import', label: row.label || row.folder || 'وارد', product_id: row.product_id || null, batch_id: null, item_index: null, model: null, credits: 0, cost_usd: 0, status: done.length ? 'ok' : 'error', error: done.length ? null : 'import_failed', output: { paths: done, bucket: 'ai-images', import_id: id, failed: paths.length - done.length } };
        mock.aiRuns.push(run);
        Object.assign(row, { status, paths, error: done.length ? null : 'import_failed', run_id: run.id, done_at: status === 'ok' ? new Date().toISOString() : null });
        if (!done.length) return json(502, { error: 'ai_error' });
        return json(200, { result: 'ok', target: 'tool', bucket: 'ai-images', path: done[0], paths: done, credits: 0, model: '', run_id: run.id, imported: done.length, failed: paths.length - done.length, status });
      }
      if (action === 'webp') {
        // decision 7: the browser's WebP of a result replaces the original under the same name (.webp) — a studio path with
        // products.add and its batch, a tool path in the member's own folder (the admin any); RIFF/WEBP bytes; the run row renamed;
        // each call → mock.webpCalls ({ by, bucket, path, bytes, run_id }); no credits, no ai_runs row
        const bucket = b.bucket === 'studio' ? 'studio' : b.bucket === 'ai-images' ? 'ai-images' : null;
        if (!bucket) return json(400, { error: 'bad_request', field: 'bucket' });
        const p = typeof b.path === 'string' && /^[A-Za-z0-9_-]{1,64}\/[A-Za-z0-9._-]{1,120}\.(webp|png|jpe?g)$/i.test(b.path) ? b.path : null;
        if (!p) return json(400, { error: 'bad_request', field: 'path' });
        const data = b.image && typeof b.image.data === 'string' ? b.image.data : ''; const bytes = Buffer.from(data, 'base64');
        if (!data || bytes.length < 12 || bytes.toString('latin1', 0, 4) !== 'RIFF' || bytes.toString('latin1', 8, 12) !== 'WEBP') return json(400, { error: 'bad_request', field: 'image' });
        if (bucket === 'studio') {
          if (!add) return json(401, { error: 'unauthorized' });
          const batchId = p.split('/')[0]; if (!studioPathOk(batchId, p)) return json(400, { error: 'bad_request', field: 'path' });
          const row = mock.studioBatches.find((x) => x.id === batchId); if (!row || row.archived_at) return json(404, { error: 'not_found' });
        } else if (!(add || edit) || (!isAdmin(u) && !p.startsWith(u.id + '/'))) return json(401, { error: 'unauthorized' });
        const objs = bucket === 'studio' ? mock.studioObjects : mock.imgObjects;
        if (!objs.has(p)) return json(404, { error: 'not_found' });
        const target = p.replace(/\.[a-z]+$/i, '.webp');
        objs.set(target, { type: 'image/webp', size: bytes.length, by: 'browser' }); if (target !== p) objs.delete(p);
        // decision 14: a studio result renamed → the batch's state points at the new name (the server's renameInState)
        if (bucket === 'studio' && target !== p) { const row = mock.studioBatches.find((x) => x.id === p.split('/')[0]); if (row && row.state) { const r = renameInState(row.state, p, target); if (r.changed) { row.state = r.state; row.updated_at = new Date().toISOString(); } } }
        const run = mock.aiRuns.find((x) => x.id === Number(b.run_id));
        if (run && (isAdmin(u) || run.created_by === u.id) && run.output && Array.isArray(run.output.paths)) run.output.paths = run.output.paths.map((x) => (x === p ? target : x));
        mock.webpCalls.push({ by: u.email, bucket, path: p, bytes: bytes.length, run_id: b.run_id ?? null });
        return json(200, { result: 'ok', bucket, path: target });
      }
      if (action === 'probe') { if (!isAdmin(u)) return json(401, { error: 'unauthorized' }); if (mock.imgFail === 'not_configured') return json(503, { error: 'not_configured', configured: false }); if (mock.imgFail === 'key_refused') return json(503, { error: 'not_configured', configured: true, status: 401 }); return json(200, { result: 'ok', provider: 'magnific', shape: { credits: 'number', plan: { name: 'string' } }, models: MODEL_IDS }); }
      // 2026-12-23-ai-models-live.md as ai-images answers it: the products pages' platforms (image_tools — mock.imgTools = { linked, low,
      // paused, news, pdef, pending, prices, more }), each model's price from its platform (model_prices — mock.priceCalls), this image's
      // price (image_price), a picked platform's image on the catalog's path (create / generate with tool + model) and a late one (image_fetch)
      const ITc = globalThis.IBImageTools; const PT = mock.imgTools || {}; const mktM = isAdmin(u) || hasPerm(u, 'marketing.create') === 'F'; const imE = imagineCanEdit(mock.imagine, u, isAdmin); // (what is linked and what it costs: an editor of «تخيّل» reads it too)
      const pickOf = () => { if (b.tool == null) return null; if (typeof b.tool !== 'string' || !ITc.tool(b.tool) || b.tool === 'space') return { error: json(400, { error: 'bad_request', field: 'tool' }) };
        if (!ITc.modelsOf(b.tool).some((x) => x.id === b.model)) return { error: json(409, { error: 'model_gone', tool: b.tool }) }; return { tool: b.tool, model: b.model }; };
      const priceOne = (tool, id) => (PT.prices && PT.prices[tool] && Object.prototype.hasOwnProperty.call(PT.prices[tool], id) ? PT.prices[tool][id] : tool === 'higgsfield' ? 0.04 : tool === 'magnific' ? 55 : null);
      if (action === 'image_tools') {
        if (!(add || edit || mktM || imE)) return json(401, { error: 'unauthorized' }); mock.imgToolsCalls = (mock.imgToolsCalls || 0) + 1;
        return json(200, { result: 'ok', linked: PT.linked || ['magnific_api'], paused: PT.paused || {}, low: PT.low || [], news: PT.news || {}, live: PT.live || null, pdef: PT.pdef || null, def: { post: null, carousel: null }, caps: { magnific: { cap: null, used: 0 }, higgsfield: { cap: null, used: 0, unit: 'usd' } } });
      }
      if (action === 'model_prices') {
        const kind = b.kind === 'image' || b.kind === 'video' ? b.kind : null; if (!kind) return json(400, { error: 'bad_request', field: 'kind' });
        if (kind === 'video' ? !mktM : !(add || edit || mktM || imE)) return json(401, { error: 'unauthorized' });
        if (b.tool !== 'magnific' && b.tool !== 'higgsfield') return json(400, { error: 'bad_request', field: 'tool' });
        mock.priceCalls = mock.priceCalls || []; mock.priceCalls.push({ by: u.email, kind, tool: b.tool });
        if (mock.priceHold) await mock.priceHold; // a test holds the prices until it lets them go (the picker's menu open meanwhile)
        const VTc = globalThis.IBVideoTools; // a video model's price is a second of its own list (the video catalog), an image's of the image one
        const ids = (kind === 'video' ? ((VTc && VTc.tool(b.tool)) || { models: [] }).models : ITc.modelsOf(b.tool)).map((x) => x.id); const n = mock.priceCalls.filter((x) => x.tool === b.tool && x.kind === kind).length; const upto = PT.more ? Math.min(ids.length, n * 5) : ids.length;
        const prices = {}; const none = []; ids.slice(0, upto).forEach((id) => { const v = priceOne(b.tool, id); if (v == null) none.push(id); else prices[id] = v; });
        return json(200, { result: 'ok', kind, tool: b.tool, unit: b.tool === 'magnific' ? 'credits' : 'usd', per: kind === 'image' ? 'image' : 'second', prices, upto: [], none, more: upto < ids.length });
      }
      if (action === 'image_price') {
        if (!(add || edit || mktM)) return json(401, { error: 'unauthorized' }); const pk = pickOf(); if (!pk) return json(400, { error: 'bad_request', field: 'tool' }); if (pk.error) return pk.error;
        mock.imgPrices = mock.imgPrices || []; mock.imgPrices.push({ by: u.email, ...pk, size: b.size || null, refs: b.refs || 0 });
        const m = ITc.model(pk.tool, pk.model);
        if (pk.tool === 'magnific_api') return json(200, { result: 'ok', tool: pk.tool, model: pk.model, unit: 'credits', amount: m.credits || null, est: true, ...((PT.low || []).includes('magnific_api') ? { low: true } : {}) });
        if (pk.tool === 'openai' || pk.tool === 'gemini') return json(200, { result: 'ok', tool: pk.tool, model: pk.model, unit: 'usd', amount: m.usd ?? null });
        return json(200, { result: 'ok', tool: pk.tool, model: pk.model, unit: pk.tool === 'higgsfield' ? 'usd' : 'credits', amount: priceOne(pk.tool, pk.model), ...(pk.tool === 'magnific' && (PT.low || []).includes('magnific') ? { low: true } : {}) });
      }
      if (action === 'image_fetch') {
        if (!(add || edit)) return json(401, { error: 'unauthorized' });
        const run = mock.aiRuns.find((x) => x.id === Number(b.run_id)); if (!run || run.created_by !== u.id || !run.output || !run.output.bucket) return json(404, { error: 'not_found' });
        if (run.status !== 'pending') return json(409, { error: 'closed', status: run.status, path: Array.isArray(run.output.paths) ? run.output.paths[0] : null });
        if (PT.pending > 0) { PT.pending -= 1; return json(200, { result: 'pending', run_id: run.id, provider: run.output.provider }); }
        const path = run.output.path; (run.output.bucket === 'studio' ? mock.studioObjects : mock.imgObjects).set(path, { type: 'image/png', size: PNG_1PX.length, by: 'ai' });
        Object.assign(run, { status: 'ok', output: { paths: [path], bucket: run.output.bucket, provider: run.output.provider } });
        return json(200, { result: 'ok', bucket: run.output.bucket, path, paths: [path], credits: run.credits, run_id: run.id });
      }
      const may = action === 'generate' ? add : action === 'edit' ? (b.path ? add : edit) : add || edit;
      if (!may) return json(401, { error: 'unauthorized' });
      const picked = action === 'create' || action === 'generate' ? pickOf() : null; if (picked && picked.error) return picked.error;
      const parsed = action === 'generate' ? parseGenerate(picked ? { ...b, model: null } : b) : action === 'edit' ? parseEdit(b) : parseCreate(picked ? { ...b, model: null } : b);
      if (parsed.error) return json(400, parsed);
      const req = parsed.req;
      mock.imgCalls.push({ action, by: u.email, ...b, image: b.image ? { media_type: b.image.media_type, bytes: String(b.image.data || '').length } : undefined });
      let label = null; let batchId = null; let itemIndex = null; let productId = null; let source; let count = 1; let where; let bucket;
      const stamp = Date.now().toString(36) + (++mock.imgSeq);
      const product = (id) => mock.products.find((p) => Number(p.id) === id);
      if (action === 'generate') {
        const row = mock.studioBatches.find((x) => x.id === req.batchId); const it = row && !row.archived_at && row.state && Array.isArray(row.state.items) ? row.state.items[req.index] : null;
        if (!it) return json(404, { error: 'not_found' });
        const own = req.slot && typeof req.slot === 'object' && it.colorRefs ? it.colorRefs[req.slot.color] : null; // the three flows: the color's own reference first
        const refs = [own, it.main, ...(Array.isArray(it.refs) ? it.refs : []), req.slot && typeof req.slot === 'object' && it.colorImages ? it.colorImages[req.slot.color] : null].filter((k) => typeof k === 'string' && studioPathOk(req.batchId, k) && mock.studioObjects.has(k));
        if (!refs.length) return json(400, { error: 'bad_request', field: 'reference' });
        if (it.flow === 2 && !flowShotPrompt(it, req.slot && typeof req.slot === 'object' ? (Number.isInteger(req.slot.shot) ? req.slot.shot : 0) : req.slot, {})) return json(400, { error: 'bad_request', field: 'sizes' });
        source = 'studio'; label = it.nameEn || it.nameAr || '#' + (req.index + 1); batchId = req.batchId; itemIndex = req.index; bucket = 'studio';
        where = () => studioGenPath(req.batchId, req.index, req.slot, stamp, 'png');
      } else if (action === 'edit') {
        source = 'edit';
        if (req.path) {
          const index = Number.isInteger(b.index) && b.index >= 0 ? b.index : 0;
          const row = mock.studioBatches.find((x) => x.id === req.batchId); const it = row && !row.archived_at && row.state && Array.isArray(row.state.items) ? row.state.items[index] : null;
          if (!it || !studioPathOk(req.batchId, req.path)) return json(it ? 400 : 404, it ? { error: 'bad_request', field: 'path' } : { error: 'not_found' });
          if (!mock.studioObjects.has(req.path)) return json(404, { error: 'not_found' });
          label = it.nameEn || it.nameAr || '#' + (index + 1); batchId = req.batchId; itemIndex = index; bucket = 'studio';
          where = () => studioEditPath(req.batchId, index, stamp, 'png');
        } else {
          const p = product(req.productId); if (!p || !/^https:\/\//.test(p.image_url || '')) return json(404, { error: 'not_found' });
          label = p.name || '#' + req.productId; productId = req.productId; bucket = 'ai-images';
          where = (k) => toolPath(u.id, stamp, k, 'png');
        }
      } else {
        source = 'tool'; count = req.count; bucket = 'ai-images'; label = req.prompt || 'صورة';
        if (req.shape === 'bundle') { // B2b: the pieces' own photos, read here — products.add, a model that takes them all, and every photo there
          if (!add) return json(401, { error: 'unauthorized' });
          if (picked && req.bundleIds.length > (ITc.model(picked.tool, picked.model).refs || 0)) return json(400, { error: 'bad_request', field: 'model' });
          const gone = req.bundleIds.filter((id) => { const p = product(id); return !p || !/^https:\/\//.test(p.image_url || ''); });
          if (gone.length) return json(400, { error: 'bad_request', field: 'reference', product_ids: gone });
          label = 'صورة طقم · ' + (req.bundleName || req.bundleIds.map((id) => product(id).name).join(' + '));
        } else if (req.source === 'image' && !req.image) { const p = product(req.productId); if (!p) return json(404, { error: 'not_found' }); if (!/^https:\/\//.test(p.image_url || '')) return json(400, { error: 'bad_request', field: 'image' }); label = p.name || label; productId = req.productId; }
        else if (req.productId) { const p = product(req.productId); if (!p) return json(404, { error: 'not_found' }); label = p.name || label; productId = req.productId; }
        if (req.shape === 'size') label += ' — المقاس'; // decision 15: the size drawing's run, like the server
        if (req.shape === 'category') label = 'صورة قسم · ' + label; // category-ai decision 4: a category's image, like the server
        where = (k) => toolPath(u.id, stamp, k, 'png');
      }
      if (picked && count !== 1) return json(400, { error: 'bad_request', field: 'count' });
      const model = picked ? picked.model : req.model;
      const planned = !picked ? creditsFor(model, count) : picked.tool === 'magnific_api' ? (ITc.model('magnific_api', model).credits || 0) : picked.tool === 'magnific' ? (priceOne('magnific', model) || 0) : 0;
      const base = { id: mock.aiRuns.length + 1, created_at: new Date().toISOString(), created_by: u.id, action: 'image', source, label, product_id: productId, batch_id: batchId, item_index: itemIndex, model, credits: 0, cost_usd: 0, output: null };
      // the cap (0025 ai_image_run_start): this Cairo month's image credits + the planned ones over settings «ai».image_monthly_credits
      const cfg = imageSettings((mock.settings.find((x) => x.section === 'ai') || {}).data, {});
      const month = cairoMonth();
      const spent = mock.aiRuns.filter((x) => x.action === 'image' && cairoDayOf(x.created_at).slice(0, 7) === month).reduce((t, x) => t + (Number(x.credits) || 0), 0);
      if ((cfg.monthlyCredits != null && spent + planned > cfg.monthlyCredits) || mock.imgFail === 'ai_cap') { mock.aiRuns.push({ ...base, status: 'cap', error: 'ai_cap' }); return json(402, { error: 'ai_cap' }); }
      const fail = mock.imgFail;
      // decision 12 of 2026-12-23-ai-models-live.md: the linked account's credits all spent — Magnific refuses, nothing spent, «رصيده خلص»
      if (fail === 'credits_low' && picked && picked.tool === 'magnific') { mock.aiRuns.push({ ...base, tool: 'magnific', status: 'error', error: 'credits_low' }); mock.imgTools = Object.assign({}, PT, { low: [...new Set([...(PT.low || []), 'magnific'])] }); return json(402, { error: 'credits_low', provider: 'magnific' }); }
      if (fail === 'not_configured' || fail === 'busy' || fail === 'ai_error') { mock.aiRuns.push({ ...base, status: 'error', error: fail, credits: fail === 'busy' ? planned : 0, cost_usd: fail === 'busy' ? usdOf(planned) : 0 }); return json(fail === 'not_configured' ? 503 : fail === 'busy' ? 429 : 502, fail === 'not_configured' ? { error: fail, configured: false } : { error: fail }); }
      if (fail === 'key_refused') { mock.aiRuns.push({ ...base, status: 'error', error: 'not_configured', credits: 0, cost_usd: 0, output: { configured: true, status: 401 } }); return json(503, { error: 'not_configured', configured: true, status: 401 }); }
      if (fail === 'refused') { mock.aiRuns.push({ ...base, status: 'refused', error: 'refused' }); return json(200, { result: 'refused', model, credits: 0, run_id: base.id }); }
      const paths = Array.from({ length: count }, (_, k) => where(k + 1));
      // a picked platform that had not finished within the request (mock.imgTools.pending > 0): the run kept pending, image_fetch brings it
      if (picked && picked.tool !== 'magnific_api' && PT.pending > 0) { PT.pending -= 1; const run = { ...base, model, tool: picked.tool, status: 'pending', error: null, credits: planned, cost_usd: 0, output: { provider: picked.tool, ref: 'ref-' + base.id, path: paths[0], bucket } }; mock.aiRuns.push(run); return json(200, { result: 'pending', run_id: run.id, provider: picked.tool }); }
      paths.forEach((k) => (bucket === 'studio' ? mock.studioObjects : mock.imgObjects).set(k, { type: 'image/png', size: PNG_1PX.length, by: 'ai' }));
      // as the server keeps a picked platform's run (decision 12): Higgsfield's cents as its credits, OpenAI / Gemini their dollars, the
      // account its credits, the API key its credits with their dollars
      const cost = !picked ? { credits: planned, cost_usd: usdOf(planned) } : picked.tool === 'higgsfield' ? { credits: Math.ceil((priceOne('higgsfield', model) || 0) * 100), cost_usd: 0 }
        : picked.tool === 'openai' || picked.tool === 'gemini' ? { credits: 0, cost_usd: Number(ITc.model(picked.tool, model).usd) || 0 } : picked.tool === 'magnific' ? { credits: planned, cost_usd: 0 } : { credits: planned, cost_usd: usdOf(planned) };
      const run = { ...base, model, ...(picked ? { tool: picked.tool } : {}), status: 'ok', error: null, ...cost, output: { paths, bucket, ...(picked ? { provider: picked.tool } : {}) } };
      mock.aiRuns.push(run);
      return json(200, { result: 'ok', bucket, path: paths[0], paths, credits: cost.credits, ...(picked ? { cost_usd: cost.cost_usd } : {}), model, run_id: run.id });
    }
    // cs-wa (6.4, decisions 21–22): the admin's wa_status (the states + the QR, from mock.wa — a test moves it along) and wa_logout
    if (method === 'POST' && path === '/functions/v1/cs-wa') {
      const u = tokenUser(); const b = body(); if (!u || !isAdmin(u)) return json(401, { error: 'unauthorized' });
      const W = mock.wa || (mock.wa = { states: { wa1: { status: 'offline' }, wa2: { status: 'offline' } }, calls: [], script: null }); // the bridge's numbers (the orders' wa3 is gone — 0215)
      W.calls.push(b.action);
      const row = mock.settings.find((r) => r.section === 'cs'); const lv = row && row.data && row.data.live ? row.data.live : {};
      if (b.action === 'wa_status') { if (typeof W.script === 'function') W.script(W); return json(200, { result: 'ok', live: { wa: lv.wa === true, campaigns: lv.campaigns === true }, states: Object.entries(W.states).map(([channel, x]) => ({ channel, status: x.status, qr_svg: x.status === 'qr' ? x.qr_svg || null : null, phone: x.phone || null, updated_at: new Date().toISOString(), history: x.history || null })) }); }
      if (b.action === 'wa_logout') { W.logout = b.channel; return json(200, { result: 'ok' }); }
      // 0219: the ask for a QR number's old conversations — 7 / 30 / 90 days, one at a time; the number is told to unlink
      if (b.action === 'wa_history') {
        const x = W.states[b.channel]; const chRow = mock.cs.channels.find((c) => c.id === b.channel);
        if (!chRow) return json(400, { error: 'bad_request', field: 'channel' }); if (chRow.kind !== 'qr') return json(409, { error: 'not_qr' });
        if (![7, 30, 90].includes(Number(b.days))) return json(400, { error: 'bad_request', field: 'days' });
        if (!x) return json(409, { error: 'no_bridge' }); if (x.history && ['asked', 'loading'].includes(x.history.state)) return json(409, { error: 'busy' });
        x.history = { days: Number(b.days), state: 'asked', count: 0, chats: 0 }; W.logout = b.channel; W.history = { channel: b.channel, days: Number(b.days) };
        return json(200, { result: 'ok', days: Number(b.days) });
      }
      return json(400, { error: 'unknown_action' });
    }
    // cs-whatsapp (decision 26): WhatsApp 1 on the Cloud API — status (cs.view; the admin: the configuration, the number, the
    // history's progress), connect_start (the admin → an Embedded Signup url with a «wa_» state), connect_callback (the state once →
    // linked + the syncs asked for), sync, disconnect, send (cs.reply: the queued wa1 row → sent + a wamid; «ارفض» → 502 graph_131047).
    if (method === 'POST' && path === '/functions/v1/cs-whatsapp') {
      const u = tokenUser(); const b = body(); const action = typeof b.action === 'string' ? b.action : '';
      if (!u) return json(401, { error: 'unauthorized' });
      const W = mock.waCloud || (mock.waCloud = { configured: true, configId: true, linked: false, number: null, calls: [] });
      W.calls.push(action);
      const canView = isAdmin(u) || hasPerm(u, 'cs.view') !== 'N'; const canReply = isAdmin(u) || hasPerm(u, 'cs.reply') === 'F';
      const now = new Date().toISOString(); const c1 = mock.cs.channels.find((c) => c.id === 'wa1');
      const chan = () => ({ id: 'wa1', name: c1.name, status: c1.status, number: c1.number, since: c1.since, last_message_at: c1.last_message_at, history: c1.meta && c1.meta.history ? c1.meta.history : null, contacts: null });
      // 0214: any WhatsApp number by `channel` (none = WhatsApp 1, as before) — WhatsApp 1's link stays in W; another number's on its row
      const isWaId = (id) => /^wa[1-9][0-9]?$/.test(String(id || ''));
      const cid = b.channel == null ? 'wa1' : String(b.channel); const cx = mock.cs.channels.find((c) => c.id === cid);
      const shapeOf = (c) => ({ id: c.id, name: c.name, audience: c.audience, kind: c.kind, status: c.status, number: c.number, since: c.since, last_message_at: c.last_message_at, history: c.meta && c.meta.history ? c.meta.history : null, contacts: null });
      const pausedNow = (id) => { const r = mock.settings.find((x) => x.section === 'integrations'); const t = r && r.data && r.data.paused ? Date.parse(r.data.paused[id]) : NaN; return t > Date.now(); }; // 0099: a paused number's key is held back — the server calls it «not linked»
      const linkedOf = (c) => !pausedNow(c.id) && (c.id === 'wa1' ? !!W.linked : c.kind === 'meta' && c.status === 'connected' && !!(c.meta && c.meta.phone_id));
      const numbers = () => mock.cs.channels.filter((c) => isWaId(c.id)).sort((a, z) => Number(a.id.slice(2)) - Number(z.id.slice(2))).map((c) => ({ ...shapeOf(c), linked: linkedOf(c), ...(isAdmin(u) && linkedOf(c) ? { meta_number: { display: c.id === 'wa1' ? W.number : c.number, name: 'Ibtekr', waba_id: '1' } } : {}) }));
      const takenBy = (phoneId, except) => mock.cs.channels.find((c) => c.id !== except && isWaId(c.id) && c.meta && String(c.meta.phone_id || '') === String(phoneId) && (c.id !== 'wa1' || W.linked));
      if (action === 'status') { if (!canView) return json(401, { error: 'unauthorized' }); return json(200, { result: 'ok', linked: W.linked, channel: chan(), numbers: numbers(), ...(isAdmin(u) ? { configured: W.configured, config_id: W.configId, verify_configured: true, webhook_url: 'https://fsynculhaupcktzkfkdd.supabase.co/functions/v1/cs-whatsapp', redirect: 'https://operation-system.ibtekr.club/meta-callback.html', ...(W.linked ? { number: { display: W.number, name: 'Ibtekr', biz_app: true } } : {}) } : {}) }); }
      if (['connect_start', 'connect_callback', 'connect_token', 'sync', 'disconnect'].includes(action) && !isAdmin(u)) return json(401, { error: 'unauthorized' });
      if (['connect_start', 'connect_token', 'sync', 'disconnect'].includes(action) && (!isWaId(cid) || !cx)) return json(400, { error: 'bad_request', field: 'channel' });
      if (['connect_start', 'connect_token'].includes(action) && cx && cx.kind === 'qr' && cx.status === 'connected') return json(409, { error: 'qr_linked' });
      // another number than WhatsApp 1: its link on its own row (WhatsApp 1 keeps the paths below, as before 0214)
      if (cid !== 'wa1' && action === 'connect_token') {
        if (String(b.token || '').length < 40) return json(400, { error: 'bad_request', field: 'token' });
        const nums = W.tokenNumbers || [{ id: '7000000' + cid.slice(2), waba_id: '772702332337903', display: '+20 10 0000000' + cid.slice(2), name: 'Number ' + cid.slice(2), biz_app: true }];
        const taken = new Map(nums.map((x) => [x.id, takenBy(x.id, cid)]).filter((x) => x[1]));
        const free = nums.filter((x) => !taken.has(x.id));
        const picked = b.phone_id ? nums.find((x) => x.id === String(b.phone_id)) : free.length === 1 ? free[0] : null;
        if (!picked) return json(200, { result: 'choose', numbers: nums.map((x) => ({ ...x, taken: taken.has(x.id) ? { channel: taken.get(x.id).id, name: taken.get(x.id).name } : null })) });
        if (taken.has(picked.id)) return json(409, { error: 'number_taken', channel: taken.get(picked.id).id, name: taken.get(picked.id).name });
        Object.assign(cx, { kind: 'meta', status: 'connected', number: picked.display, since: now, meta: { waba_id: picked.waba_id, phone_id: picked.id, manual: true }, updated_at: now });
        W.last = { manual: true, channel: cid, phone_id: picked.id, token_len: String(b.token).length };
        return json(200, { result: 'ok', linked: true, manual: true, channel_id: cid, number: { display: picked.display, name: picked.name, biz_app: picked.biz_app }, sync: picked.biz_app ? { contacts: 'requested', history: 'requested' } : null, channel: shapeOf(cx) });
      }
      if (cid !== 'wa1' && action === 'disconnect') {
        if (cx.kind !== 'meta') return json(409, { error: 'not_meta' });
        Object.assign(cx, { kind: cid === 'wa2' ? 'qr' : 'meta', status: 'disconnected', number: null, since: null, meta: {}, updated_at: now });
        return json(200, { result: 'ok', linked: false, channel_id: cid, channel: shapeOf(cx) });
      }
      if (cid !== 'wa1' && action === 'sync') { if (!linkedOf(cx)) return json(503, { error: 'not_linked' }); return json(200, { result: 'ok', type: b.type, channel: cid }); }
      if (action === 'connect_token') {
        // like cs-whatsapp (2 Dec): the token alone finds the numbers (W.tokenNumbers — default the App Review test number); the ids
        // typed by hand pick one; several → choose; a number on the WhatsApp Business app gets the syncs asked for
        if (String(b.token || '').length < 40) return json(400, { error: 'bad_request', field: 'token' });
        if ((b.waba_id && !/^\d{5,30}$/.test(String(b.waba_id))) || (b.phone_id && !/^\d{5,30}$/.test(String(b.phone_id)))) return json(400, { error: 'bad_request', field: b.waba_id && !/^\d{5,30}$/.test(String(b.waba_id)) ? 'waba_id' : 'phone_id' });
        const nums = W.tokenNumbers || (b.phone_id ? [{ id: String(b.phone_id), waba_id: String(b.waba_id || ''), display: '+1 555 161 0811', name: 'Test Number', biz_app: false }] : []);
        if (!nums.length || (W.noScope && !b.waba_id)) return json(400, { error: 'no_account' });
        const picked = b.phone_id ? nums.find((n) => n.id === String(b.phone_id)) : nums.length === 1 ? nums[0] : nums.filter((n) => n.biz_app).length === 1 ? nums.find((n) => n.biz_app) : null;
        if (!picked && b.phone_id) return json(400, { error: 'no_number' });
        if (!picked) return json(200, { result: 'choose', numbers: nums });
        W.linked = true; W.number = picked.display; W.last = { manual: true, waba_id: picked.waba_id, phone_id: picked.id, token_len: String(b.token).length };
        W.calls = W.calls || []; W.calls.push('connect_token');
        const sync = picked.biz_app ? { contacts: 'requested', history: W.historyRefused || 'requested' } : null;
        Object.assign(c1, { kind: 'meta', status: 'connected', number: W.number, since: now, meta: { waba_id: picked.waba_id, phone_id: picked.id, manual: true, biz_app: picked.biz_app }, updated_at: now });
        return json(200, { result: 'ok', linked: true, manual: true, number: { display: W.number, name: picked.name, biz_app: picked.biz_app }, sync, channel: chan() });
      }
      if (action === 'connect_start') {
        if (!W.configured || !W.configId) return json(503, { error: 'not_configured', configured: W.configured, config_id: W.configId });
        const state = 'wa_' + Math.random().toString(36).slice(2).padEnd(41, 'x'); mock.oauthStates.push({ state, used: false, at: Date.now(), kind: 'wa', channel: cid });
        return json(200, { result: 'ok', state, url: 'https://www.facebook.com/v25.0/dialog/oauth?client_id=1234567890&config_id=5550001112&response_type=code&override_default_response_type=true&state=' + state, sdk: { app_id: '1234567890', config_id: '5550001112', version: 'v25.0', extras: { setup: {}, featureType: 'whatsapp_business_app_onboarding', sessionInfoVersion: '3', version: 'v4' } } });
      }
      if (action === 'connect_callback') {
        W.last = { sdk: b.sdk, code: b.code, waba_id: b.waba_id, phone_id: b.phone_id };
        const st = mock.oauthStates.find((x) => x.state === b.state && x.kind === 'wa'); if (!st || st.used) return json(400, { error: 'bad_request', field: 'state' }); st.used = true;
        if (String(b.code || '').startsWith('bad')) return json(400, { error: 'no_account' });
        if (st.channel && st.channel !== 'wa1') { // 0214: the number the state was made for
          const c = mock.cs.channels.find((x) => x.id === st.channel); if (!c) return json(400, { error: 'bad_request', field: 'state' });
          Object.assign(c, { kind: 'meta', status: 'connected', number: '+20 100 000 000' + st.channel.slice(2), since: now, meta: { waba_id: '1029384756', phone_id: '55667788' + st.channel.slice(2) }, updated_at: now });
          return json(200, { result: 'ok', linked: true, channel_id: c.id, number: { display: c.number, name: 'Ibtekr' }, sync: { contacts: 'requested', history: 'requested' }, channel: shapeOf(c) });
        }
        W.linked = true; W.number = '+20 100 000 0001';
        Object.assign(c1, { kind: 'meta', status: 'connected', number: W.number, since: now, meta: { waba_id: '1029384756', phone_id: '5566778899', history: { requested_at: now } }, updated_at: now });
        return json(200, { result: 'ok', linked: true, number: { display: W.number, name: 'Ibtekr' }, sync: { contacts: 'requested', history: 'requested' }, channel: chan() });
      }
      if (action === 'sync') { if (!W.linked) return json(503, { error: 'not_linked' }); return json(200, { result: 'ok', type: b.type }); }
      if (action === 'disconnect') {
        if (c1.kind !== 'meta') return json(409, { error: 'not_meta' }); // a number by QR is unlinked on the bridge (cs-wa wa_logout) — the server's own answer
        W.linked = false; W.number = null; Object.assign(c1, { status: 'disconnected', number: null, since: null, meta: {}, updated_at: now }); return json(200, { result: 'ok', linked: false, channel: chan() }); }
      // phase 13 T3: a customer's WhatsApp media fetched from Meta once (the mock: signed at once), or our own attachment signed
      if (action === 'media_url') {
        if (!canView) return json(401, { error: 'unauthorized' });
        const m = mock.cs.messages.find((x) => x.id === b.message_id); if (!m) return json(404, { error: 'not_found' });
        const meta = m.meta || {}; if (typeof meta.media_path === 'string' && mock.csMedia.has(meta.media_path)) { n += 1; return json(200, { result: 'ok', url: SUPABASE_URL + '/storage/v1/object/sign/cs-media/' + meta.media_path + '?token=cm-' + n, type: meta.mime || null }); }
        if (meta.media && meta.media.path) { n += 1; return json(200, { result: 'ok', url: SUPABASE_URL + '/storage/v1/object/sign/cs-media/' + meta.media.path + '?token=cm-' + n, type: meta.media.type }); }
        if (!meta.media_id) return json(409, { error: 'no_media' }); if (!W.linked) return json(503, { error: 'not_linked' });
        const key = 'inbound/' + m.id + '.jpg'; mock.csMedia.set(key, { type: 'image/jpeg', size: 1, by: null }); m.meta = { ...meta, media_path: key }; n += 1;
        return json(200, { result: 'ok', url: SUPABASE_URL + '/storage/v1/object/sign/cs-media/' + key + '?token=cm-' + n, type: meta.mime || 'image/jpeg' }); // an absolute link, as the function's own
      }
      if (action === 'send') {
        if (!canReply) return json(401, { error: 'unauthorized' });
        const m = mock.cs.messages.find((x) => x.id === b.message_id); if (!m) return json(404, { error: 'not_found' });
        if (m.kind !== 'out' || m.delivery !== 'queued') return json(409, { error: 'not_queued', delivery: m.delivery });
        const mc = mock.cs.conversations.find((x) => x.id === m.conversation_id); const mch = mc && mc.channel !== 'wa1' ? mock.cs.channels.find((x) => x.id === mc.channel) : null;
        if (mch ? !linkedOf(mch) : !W.linked) return json(503, { error: 'not_linked' });
        if (String(m.text).includes('ارفض')) { m.delivery = 'failed'; m.meta = { ...(m.meta || {}), error: 'graph_131047' }; return json(502, { error: 'graph_131047', status: 400, delivery: 'failed' }); }
        m.delivery = 'sent'; m.external_id = 'wamid.' + Math.random().toString(36).slice(2, 10); return json(200, { result: 'ok', delivery: 'sent', external_id: m.external_id });
      }
      // phase 13 T1: the approved Meta template to one number (cs.manage); the tick by hand (the admin)
      if (action === 'campaign_test') {
        if (!(isAdmin(u) || hasPerm(u, 'cs.manage') === 'F')) return json(401, { error: 'unauthorized' });
        const t = mock.cs.templates.find((x) => x.id === b.template_id && x.wa_template && x.active !== false); if (!t) return json(400, { error: 'bad_request', field: 'template_id' });
        if (String(b.phone || '').replace(/\D/g, '').length < 10) return json(400, { error: 'bad_request', field: 'phone' });
        if (!W.linked) return json(503, { error: 'not_linked' });
        W.last = { test: { template: t.wa_template, phone_len: String(b.phone).replace(/\D/g, '').length, code: b.code || null } };
        return json(200, { result: 'ok', external_id: 'wamid.test', template: t.wa_template });
      }
      if (action === 'campaign_tick') { if (!isAdmin(u)) return json(401, { error: 'unauthorized' }); return json(200, { result: 'ok', skipped: 'off' }); }
      return json(400, { error: 'unknown_action' });
    }
    if (method === 'POST' && path === '/functions/v1/share-mail') {
      // «مشاركة» › «إيميل» from the system: an active member, one plain address, the file of its kind (xlsx = PK / pdf = %PDF)
      const u = tokenUser(); const b = body();
      if (!u) return json(401, { error: 'unauthorized' });
      if (mock.shareMailDown) return json(503, { error: 'not_configured' });
      const to = String(b.to || '').trim().toLowerCase();
      if (!/^[^\s@<>"',;]{1,64}@[^\s@<>"',;]{1,180}\.[a-z]{2,24}$/i.test(to)) return json(400, { error: 'invalid', field: 'to' });
      const f = b.file; let kind = null, size = 0;
      if (f) { const head = Buffer.from(String(f.data || ''), 'base64'); kind = f.kind; size = head.length;
        if (!((kind === 'xlsx' && head[0] === 0x50 && head[1] === 0x4b) || (kind === 'pdf' && head[0] === 0x25 && head[1] === 0x50 && head[2] === 0x44 && head[3] === 0x46))) return json(400, { error: 'invalid', field: 'file' }); }
      mock.shareMails.push({ to, subject: String(b.subject || ''), text: String(b.text || ''), kind, name: f ? String(f.name || '') : null, size, by: u.email });
      return json(200, { ok: true });
    }
    if (method === 'POST' && path === '/functions/v1/cs-auto') {
      // phase 6.5: the engine's member actions — status (cs.view), tick (the admin; dry = a preview, nothing written)
      const u = tokenUser(); const b = body(); const action = typeof b.action === 'string' ? b.action : '';
      if (!u) return json(401, { error: 'unauthorized' });
      if (!['status', 'tick'].includes(action)) return json(400, { error: 'unknown_action' });
      const row = mock.settings.find((x) => x.section === 'cs'); const live = !!(row && row.data && row.data.auto && row.data.auto.live === true);
      if (action === 'status') { if (hasPerm(u, 'cs.view') === 'N') return json(401, { error: 'unauthorized' }); return json(200, { result: 'ok', live, hours: { from: 9, to: 22 }, daily: { wa1: 250, wa2: 150 }, last: null, rules: { total: mock.cs.rules.length, enabled: mock.cs.rules.filter((r) => r.enabled).length }, channels: { wa1: false, page: false } }); }
      if (!isAdmin(u)) return json(401, { error: 'unauthorized' });
      mock.csWrites.push({ table: 'cs-auto', op: b.dry ? 'dry' : 'tick' });
      return json(200, { result: b.dry ? 'dry' : 'ok', at: new Date().toISOString(), live, events: 0, sent: 0, held: 0, skipped: 0, failed: 0, tickets: 0, assigned: 0, tagged: 0, due: 0, silent: 0, by: {}, ...(b.dry ? { preview: [] } : {}) });
    }
    if (method === 'POST' && path === '/functions/v1/cs-channel') {
      // phase 6.2: the Meta channel's member actions like the server answers them (the webhook side is the server's alone — no browser call).
      // status (cs.view; the admin sees the configuration), connect_start (the admin → a facebook.com dialog url with a state), connect_callback
      // { code, state } (the state once; one page → linked, several → choose; a code starting with «bad» → Meta refuses), connect_pick, disconnect,
      // send / comment_private { message_id } (cs.reply: the queued out row → sent + an id; a text with «ارفض» → 502 graph_10:2018278 + failed),
      // comment_hide { conversation_id } (an event row).
      const u = tokenUser(); const b = body(); const action = typeof b.action === 'string' ? b.action : '';
      if (!u) return json(401, { error: 'unauthorized' });
      const ACTS = ['status', 'connect_start', 'connect_callback', 'connect_pick', 'disconnect', 'send', 'comment_private', 'comment_hide', 'comments_delete'];
      if (!ACTS.includes(action)) return json(400, { error: 'unknown_action' });
      const M = mock.meta; const canView = isAdmin(u) || hasPerm(u, 'cs.view') !== 'N'; const canReply = isAdmin(u) || hasPerm(u, 'cs.reply') === 'F';
      mock.metaCalls.push({ by: u.email, action, body: { ...b, action: undefined } });
      const now = new Date().toISOString();
      const chans = () => mock.cs.channels.filter((c) => c.id === 'messenger' || c.id === 'instagram').map((c) => ({ id: c.id, name: c.name, status: c.status, number: c.number, since: c.since, last_message_at: c.last_message_at }));
      const logRow = (act, entityId, value) => { activityId += 1; mock.activityRows.push({ id: activityId, at: now, actor: u.id, action: act, entity: 'cs_channel', entity_id: entityId, new_value: value }); };
      const link = (p) => {
        M.linked = true; M.page = p; M.candidates = [];
        const meta = { page_id: p.id, page_name: p.name, ig_id: p.ig ? p.ig.id : null, ig_username: p.ig ? p.ig.username : null, fields: ['messages', 'messaging_postbacks', 'message_deliveries', 'message_reads', 'message_echoes', 'feed'] };
        Object.assign(mock.cs.channels.find((c) => c.id === 'messenger'), { status: 'connected', number: p.name, since: now, meta, updated_at: now });
        Object.assign(mock.cs.channels.find((c) => c.id === 'instagram'), p.ig ? { status: 'connected', number: '@' + p.ig.username, since: now, meta, updated_at: now } : { status: 'disconnected', number: null, since: null, meta: { ...meta, note: 'no_instagram_account' }, updated_at: now });
        logRow('cs.channel.connect', 'messenger', p.name + (p.ig ? ' + instagram' : ''));
        return json(200, { result: 'ok', linked: true, page: p, instagram: !!p.ig, channels: chans() });
      };
      if (action === 'status') { if (!canView) return json(401, { error: 'unauthorized' }); return json(200, { result: 'ok', linked: M.linked, channels: chans(), ...(isAdmin(u) ? { configured: M.configured, verify_configured: M.verify, redirect: 'https://operation-system.ibtekr.club/meta-callback.html', webhook_url: 'https://fsynculhaupcktzkfkdd.supabase.co/functions/v1/cs-channel', page: M.page, ...(M.linked && M.page && M.page.ig && M.igProbe ? { ig_probe: M.igProbe } : {}) } : {}) }); }
      if (['connect_start', 'connect_callback', 'connect_pick', 'disconnect'].includes(action) && !isAdmin(u)) return json(401, { error: 'unauthorized' });
      if (action === 'connect_start') {
        if (!M.configured) return json(503, { error: 'not_configured', configured: false });
        const state = 'ms' + Math.random().toString(36).slice(2).padEnd(41, 'x'); mock.oauthStates.push({ state, used: false, at: Date.now(), kind: 'meta' });
        return json(200, { result: 'ok', url: 'https://www.facebook.com/v21.0/dialog/oauth?client_id=1234567890&redirect_uri=' + encodeURIComponent('https://operation-system.ibtekr.club/meta-callback.html') + '&state=' + state + '&response_type=code&scope=pages_show_list%2Cpages_messaging', channel: b.channel === 'instagram' ? 'instagram' : 'messenger' });
      }
      if (action === 'connect_callback') {
        if (!M.configured) return json(503, { error: 'not_configured', configured: false });
        if (!/^[A-Za-z0-9._~#-]{8,2048}$/.test(String(b.code || ''))) return json(400, { error: 'bad_request', field: 'code' });
        const st = mock.oauthStates.find((x) => x.state === b.state && x.kind === 'meta'); if (!st || st.used) return json(400, { error: 'bad_request', field: 'state' }); st.used = true;
        if (String(b.code).startsWith('bad')) return json(502, { error: 'graph_100', status: 400 });
        if (!M.pages.length) return json(400, { error: 'no_pages', seen: 0, granted: ['pages_show_list'], declined: [], missing: ['pages_messaging'] });
        if (M.pages.length === 1) return link(M.pages[0]);
        M.candidates = M.pages.slice(); return json(200, { result: 'choose', pages: M.pages.map((p) => ({ id: p.id, name: p.name, ig: p.ig })) });
      }
      if (action === 'connect_pick') { const p = M.candidates.find((x) => x.id === String(b.page_id)); if (!p) return json(404, { error: 'not_found' }); return link(p); }
      if (action === 'disconnect') {
        M.linked = false; M.page = null; mock.cs.channels.filter((c) => c.id === 'messenger' || c.id === 'instagram').forEach((c) => Object.assign(c, { status: 'disconnected', number: null, since: null, meta: {}, updated_at: now }));
        logRow('cs.channel.disconnect', 'messenger', null); return json(200, { result: 'ok', linked: false, channels: chans() });
      }
      // 29 Nov: comments_delete { conversation_ids ≤ 25 } (cs.manage F) — each thread's comments «deleted on Meta» and off the inbox; a
      // thread with a comment saying «ارفض» → Meta refuses (graph_200) and it stays; every call kept in mock.commentDeletes
      if (action === 'comments_delete') {
        if (!(isAdmin(u) || hasPerm(u, 'cs.manage') === 'F')) return json(401, { error: 'unauthorized' });
        const ids = Array.isArray(b.conversation_ids) ? b.conversation_ids.map(String) : [];
        if (!ids.length || ids.length > 25) return json(400, { error: 'bad_request', field: 'conversation_ids' });
        if (!M.linked) return json(503, { error: 'not_linked' });
        (mock.commentDeletes = mock.commentDeletes || []).push(ids.slice());
        const deleted = []; const failed = []; let comments = 0;
        ids.forEach((id) => {
          const v = mock.cs.conversations.find((x) => x.id === id && x.seg === 'comments'); if (!v) { failed.push({ id, error: 'not_found' }); return; }
          const rows = mock.cs.messages.filter((m) => m.conversation_id === id);
          if (rows.some((m) => m.kind === 'in' && /ارفض/.test(m.text))) { failed.push({ id, error: 'graph_200' }); return; }
          comments += rows.filter((m) => (m.kind === 'in' || m.kind === 'out') && m.external_id && !(m.meta && m.meta.private)).length; deleted.push(id);
          for (let i = mock.cs.messages.length - 1; i >= 0; i -= 1) if (mock.cs.messages[i].conversation_id === id) mock.cs.messages.splice(i, 1);
          mock.cs.conversations.splice(mock.cs.conversations.indexOf(v), 1);
        });
        logRow('cs.comment.delete', 'comments', deleted.length + ' · ' + comments);
        return json(deleted.length || !failed.length ? 200 : 502, { result: failed.length ? (deleted.length ? 'partial' : 'failed') : 'ok', deleted, comments, failed });
      }
      if (!canReply) return json(401, { error: 'unauthorized' });
      if (action === 'send' || action === 'comment_private') {
        const m = mock.cs.messages.find((x) => x.id === b.message_id); if (!m) return json(404, { error: 'not_found' });
        if (m.kind !== 'out' || m.delivery !== 'queued') return json(409, { error: 'not_queued', delivery: m.delivery });
        if (!isAdmin(u) && m.author !== u.id) return json(401, { error: 'unauthorized' });
        const v = mock.cs.conversations.find((x) => x.id === m.conversation_id); if (!v || !['messenger', 'instagram'].includes(v.channel)) return json(400, { error: 'bad_request', field: 'channel' });
        if (!M.linked) return json(503, { error: 'not_linked' });
        if (action === 'comment_private' && v.seg !== 'comments') return json(400, { error: 'bad_request', field: 'conversation' });
        if (/ارفض/.test(m.text)) { m.delivery = 'failed'; m.meta = { ...m.meta, error: 'graph_10:2018278' }; logRow('cs.channel.failed', v.id, 'graph_10:2018278'); return json(502, { error: 'graph_10:2018278', status: 400, delivery: 'failed' }); }
        m.delivery = 'sent'; m.external_id = 'm_mock_' + m.id.slice(-4); if (action === 'comment_private') m.meta = { ...m.meta, private: true };
        logRow(action === 'comment_private' ? 'cs.channel.private' : 'cs.channel.send', v.id, v.platform);
        return json(200, { result: 'ok', delivery: 'sent', external_id: m.external_id, private: action === 'comment_private' });
      }
      const v = mock.cs.conversations.find((x) => x.id === b.conversation_id); if (!v) return json(404, { error: 'not_found' });
      if (v.seg !== 'comments') return json(400, { error: 'bad_request', field: 'conversation' });
      if (!M.linked) return json(503, { error: 'not_linked' });
      const last = mock.cs.messages.filter((x) => x.conversation_id === v.id && x.kind === 'in').pop();
      csSeq += 1; mock.cs.messages.push({ id: 'd1000000-0000-4000-8000-' + String(csSeq).padStart(12, '0'), conversation_id: v.id, kind: 'event', text: 'التعليق اتخفى من على البوست', author: u.id, external_id: null, delivery: null, meta: { hidden: last ? last.external_id : null }, created_at: now });
      v.updated_at = now; logRow('cs.channel.hide', v.id, v.platform);
      return json(200, { result: 'ok', hidden: last ? last.external_id : null });
    }
    if (method === 'POST' && path === '/functions/v1/ai-content') {
      const u = tokenUser(); const b = body(); const action = typeof b.action === 'string' ? b.action : '';
      // phase 12 T1: the header's assistant — any active member; the answer is mock.aiAnswer('assistant', req) → { text, actions } (else a
      // stock line with no action); mock.aiFail applies; one ai_runs row (action assistant, source = the mode)
      if (action === 'assistant') {
        if (!u || u.status !== 'active') return json(401, { error: 'unauthorized' });
        const turns = Array.isArray(b.turns) ? b.turns : []; const last = turns[turns.length - 1];
        if (!turns.length || !last || last.role !== 'user' || typeof last.text !== 'string' || !last.text.trim()) return json(400, { error: 'bad_request', field: 'turns' });
        const mode = b.mode === 'filter' ? 'filter' : 'chat';
        const req = { mode, turns, question: last.text.trim(), context: b.context && typeof b.context === 'object' ? b.context : {} };
        mock.aiCalls.push({ action, by: u.email, ...b });
        const base = { id: mock.aiRuns.length + 1, created_at: new Date().toISOString(), created_by: u.id, action: 'assistant', source: mode, label: req.question.slice(0, 200), model: 'claude-opus-5-5', cost_usd: 0, output: null };
        const fail = mock.aiFail;
        if (fail === 'not_configured' || fail === 'busy' || fail === 'ai_error') { mock.aiRuns.push({ ...base, status: 'error', error: fail }); return json(fail === 'not_configured' ? 503 : fail === 'busy' ? 429 : 502, { error: fail }); }
        if (fail === 'ai_cap') { mock.aiRuns.push({ ...base, status: 'cap', error: 'ai_cap' }); return json(402, { error: 'ai_cap' }); }
        const a = typeof mock.aiAnswer === 'function' ? mock.aiAnswer('assistant', req) : null;
        // the owner 22 Nov: a chat's answer that read data kinds the request did not approve (b.share) is not given — the kinds it
        // wants come back as `need`, for the assistant to ask the member; the filter mode reads no rows
        if (mode === 'chat' && Array.isArray(b.share)) { const want = (a && Array.isArray(a.tools) ? a.tools : []).filter((k, i, l) => l.indexOf(k) === i); const miss = want.filter((k) => !b.share.includes(k));
          if (miss.length) { const run0 = { ...base, status: 'ok', error: null, input_tokens: 400, output_tokens: 40, cost_usd: 0.002, output: { text: '', actions: [], tools: [] } }; mock.aiRuns.push(run0);
            return json(200, { result: 'ok', text: '', actions: [], tools: [], report: [], need: miss, shared: [], model: 'claude-opus-5-5', cost_usd: 0.002, run_id: run0.id }); } }
        const out = { text: a && typeof a.text === 'string' ? a.text : (mode === 'filter' ? '' : 'تمام.'), actions: a && Array.isArray(a.actions) ? a.actions : [], tools: a && Array.isArray(a.tools) ? a.tools : [] };
        const report = a && Array.isArray(a.report) ? a.report : []; // decision 23: the reads for «تفاصيل» — never in ai_runs
        const run = { ...base, status: 'ok', error: null, input_tokens: 3000, output_tokens: 400, cost_usd: 0.02, output: out };
        mock.aiRuns.push(run);
        return json(200, { result: 'ok', ...out, report, need: [], shared: Array.isArray(b.share) ? out.tools.filter((k) => b.share.includes(k)) : [], model: 'claude-opus-5-5', cost_usd: 0.02, run_id: run.id });
      }
      // Safwat 3 Dec («حطلي امكانية كتابة نص التنبيه بالذكاء الاصطناعي» — 2026-12-03-alert-ai-text.md): an alert's text — the admin only,
      // the body and the answer by the server's own parseAlertWrite / cleanAlertWrite; the answer is mock.aiAnswer('alert', req) → { text }
      // (else a stock line in the rule's own variables); mock.aiFail applies; one ai_runs row (assistant / template) without the draft
      if (action === 'alert') {
        if (!u || !isAdmin(u)) return json(401, { error: 'unauthorized' });
        // the system's variables the admin added (settings «notif_vars» — 2026-12-05-alert-vars.md), read on the server like ai-content does
        const nv = ((mock.settings || []).find((x) => x.section === 'notif_vars') || {}).data || {};
        const parsed = parseAlertWrite(b, Array.isArray(nv.vars) ? nv.vars : []); if (parsed.error) return json(400, parsed);
        mock.aiCalls.push({ action, by: u.email, target: parsed.req.target, element: parsed.req.rule.element, type: parsed.req.rule.type, state: parsed.req.rule.state, draft: parsed.req.draft, notes: parsed.req.notes, vars: parsed.req.vars, more: parsed.req.more });
        const fail = mock.aiFail;
        if (fail) return json(fail === 'not_configured' ? 503 : fail === 'busy' ? 429 : fail === 'ai_cap' ? 402 : 502, { error: fail });
        const a = typeof mock.aiAnswer === 'function' ? mock.aiAnswer('alert', parsed.req) : null;
        const out = cleanAlertWrite(a && typeof a.text === 'string' ? a : { text: parsed.req.target === 'maker' ? 'أهلاً {المبتكر}\n{الوضع} · {الأوردرات_الفرعية} أوردر فرعي' : parsed.req.target === 'customer' ? 'أهلًا {العميل}\nأوردرك {رقم_الأوردر} بقى «{الحالة}»' : '{الاسم} · {الرقم}\n{الوضع}' }, parsed.req) || { text: '' };
        mock.aiRuns.push({ id: mock.aiRuns.length + 1, created_at: new Date().toISOString(), created_by: u.id, action: 'assistant', source: 'template', label: 'alert · ' + parsed.req.target, model: 'claude-haiku-5-5', status: 'ok', error: null, input_tokens: 800, output_tokens: 60, cost_usd: 0.001, output: null });
        return json(200, { result: 'ok', ...out, model: 'claude-haiku-5-5', cost_usd: 0.001, run_id: mock.aiRuns.length });
      }
      // 0326 (S1-v2 §5b — Safwat 28 Dec): the seller's words translated at save time — who edits «تخيّل» (the admin or the seller's own
      // right), the body and the answer by the server's own parseSellerWords / cleanSellerWords; the answer is mock.aiAnswer('seller_words', req)
      // → { items: [{ id, en }] } (else a stock English that keeps [name] and {amount}); mock.seller.translateFail = the translation is down.
      if (action === 'seller_words') {
        if (!u || !(isAdmin(u) || imagineCanEdit(mock.imagine, u, isAdmin))) return json(401, { error: 'unauthorized' });
        const parsed = parseSellerWords(b); if (parsed.error) return json(400, parsed);
        const req = parsed.req; mock.aiCalls.push({ action, by: u.email, items: req.items.map((x) => x.id) });
        (mock.seller.translate = mock.seller.translate || []).push({ items: req.items });
        if (mock.seller && mock.seller.translateFail) return json(502, { error: 'ai_error' });
        const fail = mock.aiFail;
        if (fail) return json(fail === 'not_configured' ? 503 : fail === 'busy' ? 429 : fail === 'ai_cap' ? 402 : 502, { error: fail });
        const a = typeof mock.aiAnswer === 'function' ? mock.aiAnswer('seller_words', req) : null;
        const stock = { items: req.items.map((x) => ({ id: x.id, en: 'The seller says: ' + String(x.ar || '').replace(/\[([^\]]+)\]/g, '[$1]').replace(/\{([^}]+)\}/g, '{$1}') })) };
        const out = cleanSellerWords(a && Array.isArray(a.items) ? a : stock, req) || stock;
        const run = { id: mock.aiRuns.length + 1, created_at: new Date().toISOString(), created_by: u.id, action: 'studio', source: 'product', label: 'كلمات البائع · ' + req.items.length, model: 'claude-haiku-5-5', status: 'ok', error: null, input_tokens: 400, output_tokens: 80, cost_usd: 0.0008, output: null };
        mock.aiRuns.push(run);
        return json(200, { result: 'ok', ...out, model: 'claude-haiku-5-5', cost_usd: 0.0008, run_id: run.id });
      }
      if (action === 'design_words') { // «اعمل تصميمك» decision 50: design_can of the field's part (the admin here), the server's own checks; mock.aiAnswer('design_words', req) → { text }
        const p = parseDesignWords(b); if (p.error) return json(400, p); if (!u || !(isAdmin(u) || (mock.designCan && mock.designCan(u, DESIGN_FIELDS[p.req.field].can)))) return json(401, { error: 'unauthorized' });
        mock.aiCalls.push({ action, by: u.email, ...p.req }); if (mock.aiFail) return json(mock.aiFail === 'not_configured' ? 503 : 502, { error: mock.aiFail });
        const a = typeof mock.aiAnswer === 'function' ? mock.aiAnswer('design_words', p.req) : null;
        return json(200, { result: 'ok', ...cleanDesignWords(a || { text: p.req.lang === 'en' ? 'Made with love' : 'كلام مقترح ' + (p.req.avoid.length ? 'تاني' : 'أول') }, p.req), model: 'claude-haiku-5-5', cost_usd: 0.0005, run_id: 1 });
      }
      // Safwat 22 Dec (2026-12-22-category-ai.md decision 3): a new category's name in the other language — who makes a category (the admin or
      // products.add = F), the body and the answer by the server's own parseCategoryName / cleanCategoryName; the answer is
      // mock.aiAnswer('category_name', req) → { name } (else a small dictionary, then a stock name in the other language); mock.aiFail applies;
      // one ai_runs row (studio / studio, «قسم · <name>»); mock.aiCalls keeps the name and its direction
      if (action === 'category_name') {
        if (!u || !(isAdmin(u) || hasPerm(u, 'products.add') === 'F')) return json(401, { error: 'unauthorized' });
        const parsed = parseCategoryName(b); if (parsed.error) return json(400, parsed);
        const req = parsed.req; mock.aiCalls.push({ action, by: u.email, name: req.name, from: req.from, parent: req.parent });
        const fail = mock.aiFail;
        if (fail) return json(fail === 'not_configured' ? 503 : fail === 'busy' ? 429 : fail === 'ai_cap' ? 402 : 502, { error: fail });
        const a = typeof mock.aiAnswer === 'function' ? mock.aiAnswer('category_name', req) : null;
        const DICT = { 'Desk Lamps': 'أباجورات مكتب', 'Garden Lights': 'إضاءة حدائق', 'أباجورات مكتب': 'Desk Lamps', 'إضاءة حدائق': 'Garden Lights' };
        const out = cleanCategoryName(a && typeof a.name === 'string' ? a : { name: DICT[req.name] || (req.from === 'en' ? 'قسم ' + req.name : 'Translated Category') }, req.from === 'en' ? 'ar' : 'en');
        const run = { id: mock.aiRuns.length + 1, created_at: new Date().toISOString(), created_by: u.id, action: 'studio', source: 'studio', label: 'قسم · ' + req.name, model: 'claude-haiku-5-5', status: 'ok', error: null, input_tokens: 300, output_tokens: 20, cost_usd: 0.0005, output: out };
        mock.aiRuns.push(run);
        return json(200, { result: 'ok', ...out, model: 'claude-haiku-5-5', cost_usd: 0.0005, run_id: run.id });
      }
      const may = u && (action === 'write' ? isAdmin(u) || hasPerm(u, 'products.add') === 'F' || hasPerm(u, 'products.edit') === 'F' : action === 'studio' || action === 'prompts' || action === 'extract' ? isAdmin(u) || hasPerm(u, 'products.add') === 'F' : isAdmin(u));
      if (!may) return json(401, { error: 'unauthorized' });
      // the studio's three flows (2026-11-14-studio-flows.md decision 11): WhatsApp screenshots → template rows (mock.aiAnswer('extract', req)
      // answers the rows; else two products, the second with two colors); mock.extractCalls keeps the shots' count only
      if (action === 'extract') {
        const parsed = parseExtract(b); if (parsed.error) return json(400, parsed);
        (mock.extractCalls = mock.extractCalls || []).push({ by: u.email, shots: parsed.req.images.length, type: parsed.req.type, photos: parsed.req.photos, kinds: parsed.req.kinds });
        if (mock.aiFail) return json(mock.aiFail === 'not_configured' ? 503 : mock.aiFail === 'busy' ? 429 : 502, { error: mock.aiFail });
        const a = typeof mock.aiAnswer === 'function' ? mock.aiAnswer('extract', parsed.req) : null;
        const cleaned = cleanExtract(a || { rows: [
          { product: 1, nameEn: 'Rattan Wall Basket', nameAr: 'سلة حائط راتان', colorEn: 'Beige', colorAr: 'بيج', size: '30 × 20 cm', sizeAr: '30 × 20 سم', vendorPrice: 520 },
          { product: 2, nameEn: 'Clay Table Vase', nameAr: 'فازة طاولة فخار', colorEn: 'Black', colorAr: 'أسود', vendorPrice: 300 },
          { product: 2, nameEn: 'Clay Table Vase', nameAr: 'فازة طاولة فخار', colorEn: 'Beige', colorAr: 'بيج', vendorPrice: 300 }] });
        const run = { id: mock.aiRuns.length + 1, created_at: new Date().toISOString(), created_by: u.id, action: 'studio', source: 'studio', label: 'واتساب · ' + parsed.req.images.length + ' سكرين', product_id: null, batch_id: null, item_index: null, model: 'claude-opus-5-5', cost_usd: 0.04, status: 'ok', error: null, output: { rows: cleaned.rows.length } };
        mock.aiRuns.push(run);
        return json(200, { result: 'ok', rows: cleaned.rows, model: 'claude-opus-5-5', cost_usd: 0.04, run_id: run.id });
      }
      // B2 (28 Dec): «الطقم» — the bundle's name and description from its pieces. The pieces come by their ids and the server reads them
      // from `products` (the shop's own records), never their names from the page; mock.bundleCalls keeps what was sent
      if (action === 'bundle') {
        if (!u || !(isAdmin(u) || hasPerm(u, 'products.add') === 'F')) return json(401, { error: 'unauthorized' });
        const pb = parseBundle(b); if (pb.error) return json(400, pb);
        const req = pb.req;
        const rows = req.pieces.map((p) => (p.id ? mock.products.find((x) => Number(x.id) === Number(p.id)) : null)).filter(Boolean);
        if (rows.length !== req.pieces.length) return json(404, { error: 'not_found' });
        (mock.bundleCalls = mock.bundleCalls || []).push({ by: u.email, ids: req.pieces.map((p) => p.id), qty: req.pieces.map((p) => p.qty), category: req.category, discountPct: req.discountPct });
        const fail = mock.aiFail;
        if (fail) return json(fail === 'not_configured' ? 503 : fail === 'busy' ? 429 : fail === 'ai_cap' ? 402 : 502, { error: fail });
        const a = typeof mock.aiAnswer === 'function' ? mock.aiAnswer('bundle', req) : null;
        const stock = { nameAr: 'طقم ' + (rows[0].name || ''), nameEn: 'Bundle of ' + (rows[0].name || ''), descAr: 'قطع من المتجر بتتباع مع بعض.', descEn: 'Pieces of the shop sold together.' };
        const out = cleanBundle(a || stock) || stock;
        const run = { id: mock.aiRuns.length + 1, created_at: new Date().toISOString(), created_by: u.id, action: 'studio', source: 'studio', tool: 'bundle', label: 'طقم · ' + (rows[0].name || ''), product_id: null, batch_id: null, item_index: null, model: 'claude-haiku-5-5', status: 'ok', error: null, input_tokens: 400, output_tokens: 90, cost_usd: 0.0009, output: null };
        mock.aiRuns.push(run);
        return json(200, { result: 'ok', ...out, model: 'claude-haiku-5-5', cost_usd: 0.0009, run_id: run.id });
      }
      if (!['write', 'studio', 'prompts'].includes(action)) return json(400, { error: 'unknown_action' });
      const parsed = action === 'write' ? parseWrite(b) : action === 'prompts' ? parsePrompts(b) : parseStudio(b);
      if (parsed.error) return json(400, parsed);
      const req = parsed.req;
      mock.aiCalls.push({ action, by: u.email, ...b });
      let item = null; let row = null;
      if (action === 'write' && req.source === 'product' && !mock.products.some((p) => Number(p.id) === req.productId)) return json(404, { error: 'not_found' });
      if (action === 'studio') { row = mock.studioBatches.find((x) => x.id === req.batchId); item = row && !row.archived_at && row.state && Array.isArray(row.state.items) ? row.state.items[req.index] : null; if (!item) return json(404, { error: 'not_found' }); }
      // decision 13: the template's rows (source_node set) are never written over by the AI
      if (action === 'prompts' && mock.shotPrompts.some((x) => x.category === req.category && x.source_node)) return json(409, { error: 'exists', category: req.category });
      // decision 8: the settings row «ai» picks the model and the cap (the server reads it before every call; no secrets here)
      const cfg = aiSettings((mock.settings.find((s) => s.section === 'ai') || {}).data, {});
      const model = cfg.model; const cost = model === 'claude-sonnet-5-5' ? 0.026 : 0.052;
      const base = { id: mock.aiRuns.length + 1, created_at: new Date().toISOString(), created_by: u.id, action: action === 'prompts' ? 'studio' : action, source: action === 'studio' || action === 'prompts' ? 'studio' : req.source, label: action === 'prompts' ? req.category : action === 'studio' ? (item.nameEn || item.nameAr || '#' + (req.index + 1)) : ((req.source === 'product' ? (mock.products.find((p) => Number(p.id) === req.productId) || {}).name : req.data.name) || null),
        product_id: req.productId || null, batch_id: action === 'studio' ? req.batchId : null, item_index: action === 'studio' ? req.index : null, model, cost_usd: 0, output: null };
      const spent = mock.aiRuns.reduce((t, x) => t + (Number(x.cost_usd) || 0), 0);
      if (cfg.cap != null && spent + 0.5 > cfg.cap) { mock.aiRuns.push({ ...base, status: 'cap', error: 'ai_cap' }); return json(402, { error: 'ai_cap' }); }
      const fail = mock.aiFail;
      if (fail === 'not_configured' || fail === 'busy' || fail === 'ai_error') { mock.aiRuns.push({ ...base, status: 'error', error: fail }); return json(fail === 'not_configured' ? 503 : fail === 'busy' ? 429 : 502, { error: fail }); }
      if (fail === 'ai_cap') { mock.aiRuns.push({ ...base, status: 'cap', error: 'ai_cap' }); return json(402, { error: 'ai_cap' }); }
      if (fail === 'refused') { mock.aiRuns.push({ ...base, status: 'refused', error: 'refused', cost_usd: 0.004 }); return json(200, { result: 'refused', model, cost_usd: 0.004 }); }
      const SAMPLE = { ar: { name: 'مراية بامبو بوهيمي', short: 'مراية من البامبو الطبيعي تضيف للحيطة روح بوهيمية دافية.', long: 'مصنوعة يدويًا من البامبو الطبيعي.\n\nتنفع للمدخل أو ركن التجهيز.', keywords: ['مرايا بامبو', 'ديكور بوهيمي', 'مرايا حائط'], bullets: ['بامبو طبيعي', 'شغل إيد', 'ستايل بوهيمي', 'سهلة التعليق', 'لون بيج'], seo_title: 'مرايا بامبو بوهيمي | Alaa Anas — إبتكر كلوب', seo_description: 'مراية بامبو طبيعي بستايل بوهيمي، شغل إيد من Alaa Anas — تضيف دفا لأي حيطة.' },
        en: { name: 'Boho Bamboo Mirror', short: 'A natural bamboo mirror that brings a warm bohemian note to the wall.', long: 'Handmade from natural bamboo.\n\nMade for an entrance or a dressing corner.', keywords: ['bamboo mirror', 'boho wall decor', 'handmade mirror'], bullets: ['Natural bamboo', 'Handmade', 'Bohemian style', 'Easy to hang', 'Beige'], seo_title: 'Boho Bamboo Mirror | Alaa Anas — Ibtekr Club', seo_description: 'A handmade natural bamboo mirror in a bohemian style by Alaa Anas — warmth for any wall.' } };
      const cats = mock.wooCategories.map((c) => Number(c.id));
      const PROMPTS = { shot1: 'A professional product photograph of the exact ' + req.category + ' from the reference, kept completely identical, centered on a warm cream studio background, soft window light.', shot2: 'A lifestyle photograph of the exact same ' + req.category + ' from the reference, kept completely identical, in its place in a warm modern Egyptian home, afternoon daylight.', shot3: 'A close-up detail photograph of the exact same ' + req.category + ' from the reference, kept completely identical: material, craft and texture, shallow depth of field.', negative: 'text, logos, watermarks, people, hands' };
      const answer = typeof mock.aiAnswer === 'function' ? mock.aiAnswer(action, req, item) : action === 'write' ? SAMPLE : action === 'prompts' ? PROMPTS
        : { nameEn: req.want.includes('rewriteName') ? 'Rewritten Product Name' : req.want.includes('translate') ? 'Translated Product Name' : item.nameEn || 'Bamboo Desk Lamp',
          nameAr: req.want.includes('rewriteName') ? 'اسم منتج متكتب من جديد' : 'أباجورة مكتب بامبو',
          shortDesc: req.want.includes('rewriteDesc') ? 'A rewritten short description.' : req.want.includes('translate') ? 'Translated short description.' : 'A warm bamboo desk lamp.',
          shortDescAr: req.want.includes('rewriteDesc') ? 'وصف قصير متكتب من جديد.' : 'أباجورة مكتب من البامبو بإضاءة دافية.', categories: cats.slice(0, 1), colors: [typeof mock.studioColor === 'function' ? mock.studioColor(item) : 'BE'], sizes: [],
          material: 'Rattan', materialAr: 'راتان', style: 'Boho', styleAr: 'بوهيمي' }; // the owner 15 Nov: attrs (material/style) and translate (Arabic → English)
      const cleaned = action === 'write' ? cleanWrite(answer, req.outputs, req.langs) : action === 'prompts' ? cleanPrompts(answer) : cleanStudio(answer, req.want, { categoryIds: new Set(cats), colorCodes: new Set(mock.skuColors.map((c) => c.code)), styles: req.styles });
      const run = { ...base, status: 'ok', error: null, input_tokens: 3000, output_tokens: 2000, cost_usd: cost, output: cleaned };
      mock.aiRuns.push(run);
      if (action === 'prompts' && cleaned.prompts.length === 3) {
        // the server: upsert on (category, shot) — the AI's rows carry no source_node
        for (const r of shotPromptRows(req.category, cleaned.prompts, u.id, new Date().toISOString())) { const old = mock.shotPrompts.find((x) => x.category === r.category && x.shot === r.shot); if (old) Object.assign(old, r); else mock.shotPrompts.push({ id: mock.shotPrompts.length + 1, ...r }); }
        cleaned.category = req.category; cleaned.rows = 3;
      }
      return json(200, { result: 'ok', ...cleaned, model, cost_usd: cost, run_id: run.id });
    }
    // SF-025: store-catalog — the product actions on the system's own tables. The screen sends the same request and reads the
    // same answer; what changes is where it goes. `mock.catalogWrites` is every call, so a spec can prove the switch happened.
    if (method === 'POST' && path === '/functions/v1/store-catalog') {
      const u = tokenUser(); const b = body(); const action = typeof b.action === 'string' ? b.action : '';
      (mock.catalogWrites = mock.catalogWrites || []).push({ action, by: u && u.email, ...b });
      if (!u) return json(401, { error: 'unauthorized' });
      if (action === 'product_get') {
        const p = mock.products.find((x) => x.id === Number(b.id));
        if (!p) return json(404, { error: 'not_found' });
        const ar = p.translation_ids && p.translation_ids.ar ? mock.products.find((x) => x.id === p.translation_ids.ar) : null;
        const term = (list, ids) => (ids || []).map((id) => ({ id, name: (list.find((x) => x.id === id) || {}).name || '' }));
        const str = (v) => (v == null ? '' : String(v));
        return json(200, { action, product: { id: p.id, name: p.name, sku: p.sku || '', status: p.status, type: p.type, lang: p.lang,
          translations: p.translation_ids || {}, permalink: p.permalink || '', regular_price: str(p.regular_price), sale_price: str(p.sale_price),
          price: str(p.sale_price ?? p.price), manage_stock: !!p.manage_stock, stock_quantity: p.stock_quantity, stock_status: p.stock_status,
          backorders: p.backorders, low_stock_amount: p.low_stock_amount, total_sales: p.total_sales, weight: p.weight || '', featured: !!p.featured,
          categories: term(mock.wooCategories, p.category_ids), brands: term(mock.wooBrands, p.brand_ids),
          images: Array.from({ length: p.image_count || 0 }, (_, i) => ({ id: 100 + i, src: p.image_url || '', name: 'img-' + i })),
          short_description: '', description: '', modified: p.woo_modified_at, store: null, seo_title: str(p.seo_title), seo_description: str(p.seo_description),
          sizes: Array.isArray(p.sizes) ? p.sizes : [] },
          ar: ar ? { id: ar.id, name: ar.name, short_description: '', description: '', seo_title: '', seo_description: '', status: ar.status } : null,
          variations: p.type === 'variable' ? [{ id: 9901, sku: p.sku + '-R', attributes: [{ name: 'Color', option: 'Red' }], regular_price: '900',
            sale_price: '', price: '900', manage_stock: true, stock_quantity: 2, stock_status: 'instock', backorders: 'no', image: '' }] : [] });
      }
      if (action === 'product_save') {
        const vars = Array.isArray(b.variations) ? b.variations : [];
        const p = mock.products.find((x) => x.id === Number(b.id));
        if (p && b.fields && b.fields.regular_price != null) p.regular_price = b.fields.regular_price;
        return json(200, { action, result: 'ok', counts: { saved: 1, variations: vars.length, variations_failed: 0 } });
      }
      // SF-041: نشر الطقم — الطلب بيتسجل زي أي كتابة على الكتالوج، والرد `{ id }`
      if (action === 'bundle_publish') {
        mock.bundlesPublished = (mock.bundlesPublished || []).concat([b]);
        return json(200, { action, result: 'ok', id: 100000401 });
      }
      return json(400, { error: 'bad_request' });
    }
    if (method === 'POST' && path === '/functions/v1/woo-sync') {
      if (mock.functionsDown) return route.abort('failed'); // the function never answers (review I-1): the adapter queues through the RPC
      const u = tokenUser(); const b = body(); const action = typeof b.action === 'string' ? b.action : '';
      const CONTACT_PUSH = ['phone', 'email', 'contact_name', 'address_parts', 'social']; // vendors.edit = P may push these alone (the guard's contact rule)
      const rateAsked = () => Array.isArray(b.fields) && b.fields.some((f) => f === 'rate' || f === 'category_rates');
      // phase 3.5: `bank` needs sensitive.vendor_bank = F; alone it needs no vendors.edit
      const bankAsked = () => Array.isArray(b.fields) && b.fields.includes('bank'); const storeAsked = () => (Array.isArray(b.fields) ? b.fields : []).filter((f) => f !== 'bank');
      const mayPushVendor = () => isAdmin(u) || ((!bankAsked() || hasPerm(u, 'sensitive.vendor_bank') === 'F')
        && (storeAsked().length === 0 ? bankAsked() : (hasPerm(u, 'vendors.edit') === 'F' || (hasPerm(u, 'vendors.edit') === 'P' && storeAsked().every((f) => CONTACT_PUSH.includes(f)))))
        && (!rateAsked() || hasPerm(u, 'sensitive.commission') === 'F'));
      // 0246: «رجّع المنتجات» — the admin, vendors.edit = F or products.edit = F; a paused maker only (409); the row clears
      if (action === 'exec_resume') {
        if (!u || !(isAdmin(u) || hasPerm(u, 'vendors.edit') === 'F' || hasPerm(u, 'products.edit') === 'F')) return json(401, { error: 'unauthorized' });
        const row = (mock.makerExec || []).find((x) => x.vendor_id === b.vendor_id && x.paused_at); if (!row) return json(409, { error: 'not_paused' });
        const n = (row.product_ids || []).length; row.paused_at = null; row.product_ids = []; row.back_at = null; (mock.execResumes = mock.execResumes || []).push(b.vendor_id);
        return json(200, { action, result: 'ok', published: n, skipped: 0, still: false });
      }
      // phase 13 decision 51: vendor_photo — the admin or vendors.edit F; the object in vendor-photos under the maker's folder; recorded on the
      // maker; a store + WOO_PUSH_ENABLED → site ok (the store photo), else skipped with the reason; mock.photoSiteFails → 502 saved
      if (action === 'vendor_photo') {
        if (!u || !(isAdmin(u) || hasPerm(u, 'vendors.edit') === 'F')) return json(401, { error: 'unauthorized' });
        const v = mock.vendors.find((x) => x.id === String(b.vendor_id || '').toLowerCase()); const key = String(b.path || '');
        if (!v || key.split('/')[0] !== v.id) return json(400, { error: 'bad_request', field: 'path' });
        if (!mock.vendorPhotos.has(key)) return json(404, { error: 'not_found', field: 'path' });
        v.photo_path = key; const rec = { vendor_id: v.id, path: key, by: u.email }; mock.photoCalls.push(rec);
        if (!v.woo_vendor_id || !mock.pushEnabled) { rec.site = 'skipped'; return json(200, { action, result: 'ok', site: 'skipped', reason: v.woo_vendor_id ? 'push_disabled' : 'no_store' }); }
        if (mock.photoSiteFails) { rec.site = 'failed'; return json(502, { error: 'woo_error', action, saved: true }); }
        rec.site = 'ok'; return json(200, { action, result: 'ok', site: 'ok', media: 900 + mock.photoCalls.length });
      }
      // the owner, 11 Nov: vendor_store — a maker without a store gets one on the site (Dokan «Add New Vendor»): the admin or vendors.edit F;
      // his portal login (username / e-mail), the typed password (checked, never kept: only its length is recorded), the shop URL, the
      // commission for the admin / sensitive.commission F, the bank for the admin / sensitive.vendor_bank F; the row is linked to the new
      // store id (mock.nextStore, 900+). mock.storeRefuse = 'login_taken' | 'email_taken' | 'shop_url_taken' → 409; wooDown → 502.
      if (action === 'vendor_store') {
        if (!u || !(isAdmin(u) || hasPerm(u, 'vendors.edit') === 'F')) return json(401, { error: 'unauthorized' });
        const v = mock.vendors.find((x) => x.id === String(b.vendor_id || '').toLowerCase()); if (!v) return json(404, { error: 'vendor_not_found' });
        const pw = typeof b.password === 'string' ? b.password : '';
        if (pw.length < 8 || pw.length > 64 || /\s/.test(pw) || !/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) return json(400, { error: 'bad_request', field: 'password' });
        if (b.shop_url !== undefined && !/^[a-z0-9](?:[a-z0-9-]{0,48}[a-z0-9])?$/.test(String(b.shop_url))) return json(400, { error: 'bad_request', field: 'shop_url' });
        if (v.woo_vendor_id != null) return json(409, { error: 'has_store' });
        const login = (mock.vendorLogins || []).find((l) => l.vendor_id === v.id);
        if (!login || !login.username) return json(409, { error: 'no_login' });
        if (!mock.pushEnabled) return json(200, { action, result: 'skipped', reason: 'push_disabled' });
        // 0112: a failed try is on the row (store_error) — «جرّب عمل المتجر تاني» in his file
        if (mock.wooDown) { v.store_error = 'woo_error'; return json(502, { error: 'woo_error', action }); }
        if (mock.storeRefuse) { v.store_error = mock.storeRefuse; return json(409, { error: mock.storeRefuse }); }
        // the owner 16 Nov: the commission saved here goes with the store whoever makes it
        const commission = (mock.vendorRates || []).some((r) => r.vendor_id === v.id); const bank = (isAdmin(u) || hasPerm(u, 'sensitive.vendor_bank') === 'F') && (mock.vendorBank || []).some((x) => x.vendor_id === v.id);
        mock.nextStore = (mock.nextStore || 900) + 1; const store = mock.nextStore;
        const shop = String(b.shop_url || String(login.username).replace(/[._]+/g, '-'));
        (mock.storeCalls = mock.storeCalls || []).push({ vendor_id: v.id, by: u.email, username: login.username, email: login.email || v.email, pwLength: pw.length, shop_url: shop, notify: b.notify !== false, trusted: b.trusted === true, featured: b.featured === true, commission, bank, store });
        v.woo_vendor_id = store; v.woo_synced_at = new Date().toISOString(); v.push_pending = null; v.store_error = null;
        return json(200, { action, result: 'ok', store, adopted: false, commission, bank, photo: 'none', shop_url: 'https://woo.test/store/' + shop + '/' });
      }
      // the owner 16 Nov: vendor_delete — the admin, a reason; the store on the site deleted (mock.storeDeletes, its products to the
      // site's admin), then here deleted, or archived when order lines point at him (mock.orderItems)
      if (action === 'vendor_delete') {
        if (!u || !isAdmin(u)) return json(401, { error: 'unauthorized' });
        const v = mock.vendors.find((x) => x.id === String(b.vendor_id || '').toLowerCase()); if (!v) return json(404, { error: 'vendor_not_found' });
        const why = String(b.reason || '').trim(); if (!why) return json(400, { error: 'bad_request', field: 'reason' });
        if (v.archived_at) return json(409, { error: 'archived' });
        if (v.woo_vendor_id != null) { if (!mock.pushEnabled) return json(409, { error: 'push_disabled' }); if (mock.wooDown) return json(502, { error: 'woo_error', action }); (mock.storeDeletes = mock.storeDeletes || []).push({ store: v.woo_vendor_id, reassign: 1 }); }
        const used = (mock.orderItems || []).some((x) => x.vendor_id === v.id);
        if (used) Object.assign(v, { archived_at: new Date().toISOString(), archive_reason: why.slice(0, 300), status: 'inactive' });
        else { mock.vendors.splice(mock.vendors.indexOf(v), 1); mock.brands = (mock.brands || []).filter((x) => x.origin_vendor_id !== v.id); }
        return json(200, { action, result: 'ok', store: v.woo_vendor_id ?? null, mode: used ? 'archived' : 'deleted' });
      }
      // the owner 16 Nov: brand_site — the maker's brand on the site (WooCommerce Brands + the pa_brand term), the picture optional;
      // the admin or vendors.edit F; mock.brandSiteCalls records { brand_id, image: has a picture, by }
      if (action === 'brand_site') {
        if (!u || !(isAdmin(u) || hasPerm(u, 'vendors.edit') === 'F')) return json(401, { error: 'unauthorized' });
        const br = (mock.brands || []).find((x) => x.id === String(b.brand_id || '')); if (!br) return json(404, { error: 'brand_not_found' });
        if (b.image !== undefined && !(b.image && typeof b.image.data === 'string' && /^[A-Za-z0-9+/]+={0,2}$/.test(b.image.data))) return json(400, { error: 'bad_request', field: 'image' });
        if (!mock.pushEnabled) return json(200, { action, result: 'skipped', reason: 'push_disabled' });
        (mock.brandSiteCalls = mock.brandSiteCalls || []).push({ brand_id: br.id, name: br.name, image: !!b.image, by: u.email });
        return json(200, { action, result: 'ok', brand: 700 + mock.brandSiteCalls.length, made: true, image: b.image ? 'ok' : 'none', attr: 'ok' });
      }
      // stock_push (0273): the server writes the due SKUs on the site — here every SKU named that speaks gets «written» (pushed = its figure)
      if (action === 'stock_push') {
        if (!u || !(isAdmin(u) || hasPerm(u, 'products.edit') === 'F')) return json(401, { error: 'unauthorized' });
        (mock.stockPushes = mock.stockPushes || []).push({ skus: b.skus || null });
        if (!mock.pushEnabled) return json(200, { action, result: 'skipped', reason: 'push_disabled' });
        let pushed = 0;
        for (const r of mock.productStock || []) {
          if (b.skus && !b.skus.includes(r.sku)) continue;
          if (r.site_sync) { r.pushed = { manage_stock: true, stock_quantity: r.maker_ready || 0, backorders: 'yes' }; r.pushed_at = new Date().toISOString(); pushed += 1; }
          else if (r.pushed) { r.pushed = null; r.pushed_at = null; }
        }
        return json(200, { action, result: 'ok', counts: { pushed, restored: 0, waiting: 0, failed: 0 }, failed: [] });
      }
      if (!u || !(action === 'push_status' ? hasPerm(u, 'orders.status') === 'F' : (action === 'order_trash' || action === 'suborder_trash' || action === 'line_trash' || action === 'line_qty' || action === 'line_add' || action === 'suborder_status') ? hasPerm(u, 'orders.status') === 'F' && hasPerm(u, 'orders.view') !== 'N' : (action === 'bosta_send' || action === 'bosta_prep' || action === 'bosta_pickup' || action === 'bosta_pickup_again' || action === 'bosta_locations' || action === 'bosta_location_add' || action === 'bosta_awb' || action === 'bosta_terminate') ? (isAdmin(u) || hasPerm(u, 'orders.status') === 'F') && hasPerm(u, 'orders.view') !== 'N' : action === 'bosta_zones' ? (hasPerm(u, 'orders.view') !== 'N' || isAdmin(u) || ['F', 'P'].includes(hasPerm(u, 'vendors.edit'))) : action.startsWith('vendor_address_') ? (isAdmin(u) || ['F', 'P'].includes(hasPerm(u, 'vendors.edit'))) : action === 'order_address' ? (isAdmin(u) || hasPerm(u, 'orders.edit') !== 'N') && hasPerm(u, 'orders.view') !== 'N' : action === 'bosta_cod' ? (isAdmin(u) || hasPerm(u, 'orders.view') !== 'N') : (action === 'order_create' || action === 'order_pay_link') ? (isAdmin(u) || hasPerm(u, 'orders.status') === 'F') : action === 'push_vendor' ? mayPushVendor() : (action === 'statement' || action === 'withdrawals') ? hasPerm(u, 'accounts.view') !== 'N' : action === 'thumbs' ? (hasPerm(u, 'orders.view') !== 'N' || hasPerm(u, 'products.view') !== 'N') : action === 'withdraw_approve' || action === 'withdraw_reject' || action === 'withdraw_create' ? (isAdmin(u) || hasPerm(u, 'accounts.approve') === 'F')
        : action === 'wp_updates' || action === 'site_speed' ? (isAdmin(u) || hasPerm(u, 'marketing.create') === 'F')
        : action === 'bosta_rate' ? (isAdmin(u) || hasPerm(u, 'cs.view') !== 'N')
        : action === 'product_get' || action === 'styles' || action === 'site_brands' ? hasPerm(u, 'products.view') !== 'N' : action === 'product_save' || action === 'product_images_add' ? (isAdmin(u) || hasPerm(u, 'products.edit') === 'F') : action === 'products_batch' || action === 'products_style' || action === 'products_vendor' ? (isAdmin(u) || hasPerm(u, 'products.bulk') === 'F')
          : action === 'products_trash' || action === 'products_restore' ? hasPerm(u, 'products.trash') === 'F' : action === 'studio_upload' || action === 'studio_media' || action === 'category_create' || action === 'studio_sheet' || action === 'product_duplicate' || action === 'category_get' || action === 'category_update' || action === 'category_delete' || action === 'category_order' || action === 'style_create' || action === 'style_update' || action === 'brand_delete' ? (isAdmin(u) || hasPerm(u, 'products.add') === 'F') : isAdmin(u))) return json(401, { error: 'unauthorized' });
      // 0182 (the orders archive): woo-sync refuses a person's order actions on an archived order (409 archived — ARCHIVE_GUARDED)
      if (['push_status', 'order_trash', 'suborder_trash', 'line_trash', 'line_qty', 'line_add', 'suborder_status', 'bosta_send', 'order_address', 'bosta_pickup'].includes(action)) {
        const typed = b.orders == null ? [] : (Array.isArray(b.orders) ? b.orders.join(' ') : String(b.orders)).replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).match(/\d{3,12}/g) || []; // bosta.js orderIdsOf
        const named = [b.order_id].concat(Array.isArray(b.ids) ? b.ids : []).concat(typed).map(Number).filter((n) => Number.isInteger(n) && n > 0);
        const locked = [...new Set(named)].filter((id) => archivedOrder(id));
        if (locked.length) return json(409, { error: 'archived', ids: locked });
      }
      // phase 5.2: studio_upload — the item read from the batch and checked by the server's own buildStudio; the gate; a product
      // (draft, the mirror row) per item, the result on the batch; mock.studioFail = { [index]: 'product_invalid_sku' } refuses one;
      // mock.studioArFail = { [index]: true } refuses its Arabic translation only (arNote / arError on the result);
      // mock.studioAuthorFail = { [index]: true } answers author 'failed' (the translation's maker did not stick). The maker as the
      // server keeps it (authorOwner = the batch maker's woo_vendor_id): a retry on another maker moves a product with no variation
      // made (its mirror row's vendor_id), and refuses one with them (maker_changed, the record kept). The SKU as the server keeps it:
      // a retry whose item builds another SKU than the product's is refused (brand_changed / sku_changed, the record kept). The
      // product carries the site's WooCommerce brand named like the batch's (matchWooBrand over mock.wooBrands; none = wooBrand null).
      // category_create — a new woo_categories row (id 9500+). studio_sheet (decision 13) — the server's own sheetCsvUrl check
      // (400 bad_link), then mock.sheetLinks[url] = { csv } | { reason } (else not_published); mock.sheetReads lists the links.
      // styles (comments decision 51): the site's «Product Style» terms — mock.siteStyles ([{ id, en, ar }]; by default a shop with
      // the usual styles — SITE_STYLES; null = the site has no style attribute: since the owner 18 Nov the page then has no style to
      // pick, never a list of its own); mock.styleReads counts the reads
      // comments decision 71: the site's WordPress / plugin updates (mock.wpStatus = the list the «site» answers, mock.wpFail = the
      // site's refusal code); kept as the one row site_checks('wp_updates') unless the migration is not applied (mkt.noSections)
      if (action === 'wp_updates') {
        (mock.wpChecks = mock.wpChecks || []).push({ by: u.email });
        if (mock.wpFail) return json(200, { action, result: 'error', reason: mock.wpFail });
        const data = mock.wpStatus || WP_STATUS; const at = new Date().toISOString(); const H = mock.mkt; const stored = !!H && !H.noSections;
        if (stored) { H.siteChecks = H.siteChecks.filter((r) => r.kind !== 'wp_updates'); H.siteChecks.push({ kind: 'wp_updates', data, checked_at: at, checked_by: u.id }); }
        return json(200, { action, result: 'ok', data, checked_at: at, stored });
      }
      // ش45 decision 1: the site's speed (Google PageSpeed) — mock.speedReport = the report the «server» keeps (SPEED_REPORT by default),
      // mock.speedFail = its error code; kept as the one row site_checks('pagespeed')
      if (action === 'site_speed') {
        (mock.speedChecks = mock.speedChecks || []).push({ by: u.email });
        if (mock.speedFail) return json(200, { action, result: 'error', reason: mock.speedFail });
        const data = mock.speedReport || SPEED_REPORT; const at = new Date().toISOString(); const H = mock.mkt; const stored = !!H && !H.noSections;
        if (stored) { H.siteChecks = H.siteChecks.filter((r) => r.kind !== 'pagespeed'); H.siteChecks.push({ kind: 'pagespeed', data, checked_at: at, checked_by: u.id }); }
        return json(200, { action, result: 'ok', data, checked_at: at, stored });
      }
      // Safwat 21 Dec: the site's brands with their counts (woo-sync site_brands — a read) and a brand deleted for good (brand_delete:
      // refused 409 while products carry it, as the server's mirror + site counts; the switch off = skipped)
      // 0284: one customer's ask (the customer-service panel) — Bosta's answer is `mock.bostaRateAnswer` ({ rate } or { new: true }), or
      // `mock.bostaRateFail` (502); stored on the customer like the server does, `mock.bostaRateCalls` counts the asks that reached Bosta (`mock.bostaRateAsked` — whose)
      if (action === 'bosta_rate') {
        const cu = mock.cs.customers.find((c) => c.id === b.customer_id);
        if (!cu) return json(404, { error: 'not_found' });
        if (cu.bosta_rate_at) return json(200, { action, result: 'ok', asked: false, id: cu.id, rate: cu.bosta_rate ?? null, state: cu.bosta_rate_state, trend: cu.bosta_rate_trend ?? null, at: cu.bosta_rate_at });
        mock.bostaRateCalls = (mock.bostaRateCalls || 0) + 1; (mock.bostaRateAsked = mock.bostaRateAsked || []).push(cu.id);
        if (mock.bostaRateHold) await mock.bostaRateHold; // a test holds Bosta's answer until it lets it go (decision 7: no redraw under the member)
        if (mock.bostaRateBusy > 0) { mock.bostaRateBusy -= 1; return json(503, { error: 'busy' }); } // decision 8: Bosta's «too many» — the server answers «busy» this many times
        if (mock.bostaRateFail) return json(502, { error: 'bosta', reason: 'status' });
        const a = mock.bostaRateAnswer || { new: true };
        Object.assign(cu, { bosta_rate: a.new ? null : a.rate, bosta_rate_state: a.new ? 'new' : 'rated', bosta_rate_trend: null, bosta_rate_at: new Date().toISOString() });
        return json(200, { action, result: 'ok', asked: true, id: cu.id, rate: cu.bosta_rate, state: cu.bosta_rate_state, trend: null, at: cu.bosta_rate_at });
      }
      if (action === 'site_brands') { mock.brandReads = (mock.brandReads || 0) + 1; const list = (mock.siteBrands || []).map((x) => ({ id: x.id, name: x.name, count: x.count || 0, parent: x.parent || 0 })); return json(200, { action, result: 'ok', plugin: true, brands: list }); }
      if (action === 'brand_delete') {
        const id = Number(b.id); const x = (mock.siteBrands || []).find((y) => y.id === id);
        (mock.brandDeletes = mock.brandDeletes || []).push(id);
        if (!x) return json(404, { error: 'missing' });
        if ((x.count || 0) > 0) return json(409, { error: 'has_products', count: x.count });
        if (mock.wooPushOff) return json(200, { action, result: 'skipped', reason: 'push_disabled' });
        mock.siteBrands = mock.siteBrands.filter((y) => y.id !== id);
        return json(200, { action, result: 'ok', id, gone: false, attr: 'ok', ar: 'none' });
      }
      // ST33: the styles of a sheet — mock.siteStyleOf (id → its styles now), styleCalls (each write's ids), styleLeft (ids the site leaves once)
      if (action === 'products_style') {
        const has = (mock.siteStyleOf = mock.siteStyleOf || {}); const list = b.updates || [];
        const state = (u) => { const p = mock.products.find((x) => Number(x.id) === Number(u.id)); return !p ? 'missing' : (p.sku || '') !== u.sku ? 'sku' : !(has[u.id] || []).length ? 'add' : has[u.id].join() === u.styles.join() ? 'same' : 'replace'; };
        const rows = list.map((u) => ({ id: u.id, state: state(u), now: has[u.id] || [] })); const count = (k) => rows.filter((r) => r.state === k).length;
        if (!b.commit) return json(200, { action, result: 'ok', dry: true, counts: { add: count('add'), replace: count('replace'), same: count('same'), missing: count('missing'), sku: count('sku'), not_en: 0 }, rows: rows.filter((r) => r.state !== 'add') });
        (mock.styleCalls = mock.styleCalls || []).push({ ids: list.map((u) => u.id), restore: !!b.restore });
        if (mock.styleWait) await mock.styleWait();
        const left = list.map((u) => u.id).filter((i) => (mock.styleLeft || []).includes(i)); mock.styleLeft = (mock.styleLeft || []).filter((i) => !left.includes(i));
        const go = list.filter((u) => ['add', 'replace'].includes(state(u)) && !left.includes(u.id)); for (const u of go) has[u.id] = u.styles;
        return json(200, { action, result: left.length ? 'partial' : 'ok', counts: { written: go.length, same: count('same'), failed: left.length, ar_written: go.length, ar_failed: 0, no_ar: 0 }, failed_ids: left, ar_failed_ids: [], changed_other: [], before: rows.filter((r) => ['add', 'replace', 'same'].includes(r.state)).map((r) => ({ id: r.id, styles: r.now })) });
      }
      if (action === 'styles') { mock.styleReads = (mock.styleReads || 0) + 1; const list = mock.siteStyles === undefined ? SITE_STYLES : Array.isArray(mock.siteStyles) ? mock.siteStyles : []; return json(200, { action, result: 'ok', attribute: mock.siteStyles !== null, styles: list }); }
      // the owner 18 Nov: a style added / renamed from the settings — the site's list grows (mock.siteStyles becomes its own copy);
      // styleWrites keeps each call ({ action, id?, en?, ar? }); a name the list has = 409 exists; WOO_PUSH_ENABLED = mock.pushEnabled
      if (action === 'style_create' || action === 'style_update') {
        mock.styleWrites = mock.styleWrites || []; mock.styleWrites.push({ action, ...(b.id != null ? { id: Number(b.id) } : {}), ...(b.en ? { en: b.en } : {}), ...(b.ar ? { ar: b.ar } : {}) });
        if (!mock.pushEnabled) return json(200, { action, result: 'skipped', reason: 'push_disabled' });
        if (!Array.isArray(mock.siteStyles)) mock.siteStyles = SITE_STYLES.map((x) => ({ ...x }));
        const key = (v) => String(v || '').trim().toLowerCase().replace(/[ىی]/g, 'ي');
        const cur = action === 'style_update' ? mock.siteStyles.find((x) => x.id === Number(b.id)) : null;
        if (action === 'style_update' && !cur) return json(404, { error: 'not_found' });
        if (mock.siteStyles.some((x) => x !== cur && ((b.en && key(x.en) === key(b.en)) || (b.ar && key(x.ar) === key(b.ar))))) return json(409, { error: 'exists', field: 'en' });
        if (cur) { if (b.en) cur.en = String(b.en).trim(); if (b.ar) cur.ar = String(b.ar).trim(); return json(200, { action, result: 'ok', id: cur.id, arId: cur.id + 1000, ar: 'ok' }); }
        const id = 900 + mock.siteStyles.length; mock.siteStyles.push({ id, en: String(b.en).trim(), ar: String(b.ar).trim(), count: 0 });
        return json(200, { action, result: 'ok', id, arId: id + 1000, ar: 'ok' });
      }
      if (action === 'studio_sheet') {
        if (!sheetCsvUrl(b.url)) return json(400, { error: 'bad_link', field: 'url' });
        mock.sheetReads.push(b.url);
        const hit = (mock.sheetLinks || {})[b.url];
        return json(200, hit && typeof hit.csv === 'string' ? { action, result: 'ok', csv: hit.csv } : { action, result: 'error', reason: (hit && hit.reason) || 'not_published' });
      }
      // the three flows (2026-11-14-studio-flows.md decision 10): studio_media — one batch photo under its sheet name (the server's checks);
      // once per path (result.media / result.urls); mock.studioMedia lists the uploads; mock.mediaFail = 'woo_error' answers 502
      if (action === 'studio_media') {
        const id0 = typeof b.batch_id === 'string' ? b.batch_id : ''; const row = mock.studioBatches.find((x) => x.id === id0);
        const okPath = typeof b.path === 'string' && b.path.startsWith(id0 + '/') && /\.(webp|png|jpe?g)$/i.test(b.path); const okName = typeof b.name === 'string' && /^[A-Za-z0-9][A-Za-z0-9-]{0,150}\.(webp|png|jpe?g)$/.test(b.name);
        if (!id0 || !okPath || !okName) return json(400, { error: 'bad_request', field: !id0 ? 'batch_id' : !okPath ? 'path' : 'name' });
        if (b.path.split('.').pop().toLowerCase().replace('jpeg', 'jpg') !== b.name.split('.').pop().toLowerCase().replace('jpeg', 'jpg')) return json(400, { error: 'bad_request', field: 'name' });
        if (!row || row.archived_at) return json(404, { error: 'no_batch' });
        const had = row.result && row.result.media ? row.result.media[b.path] : null;
        if (had) return json(200, { action, result: 'ok', id: had, url: (row.result.urls || {})[b.path] || null });
        if (!mock.pushEnabled) return json(200, { action, result: 'skipped', reason: 'push_disabled' });
        if (mock.mediaFail) return json(502, { error: mock.mediaFail });
        (mock.studioMedia = mock.studioMedia || []).push({ by: u.email, path: b.path, name: b.name });
        const id = 6600 + mock.studioMedia.length; const url = 'https://woo.test/wp-content/uploads/2026/11/' + b.name;
        row.result = { ...(row.result || {}), media: { ...((row.result || {}).media || {}), [b.path]: id }, urls: { ...((row.result || {}).urls || {}), [b.path]: url } };
        return json(200, { action, result: 'ok', id, url });
      }
      if (action === 'studio_upload') {
        const row = mock.studioBatches.find((x) => x.id === b.batch_id); const it = row && row.state && Array.isArray(row.state.items) ? row.state.items[b.index] : null;
        if (!row || !it) return json(404, { error: 'no_item' });
        const brand = mock.brands.find((x) => x.id === row.brand_id);
        // the server's rule: the site's WooCommerce brand named like ours; none → made on the site under the brand's own name (the brand in
        // both places — comments plan decision 81; mock.wooBrandRefuse = the site refuses it), more than one alike → unset
        let wooBrand = matchWooBrand(brand, mock.wooBrands); let brandMade = false;
        if (wooBrand === null && brand && mock.pushEnabled && !mock.wooBrandRefuse && wooBrandIds(brand, mock.wooBrands).length === 0) {
          wooBrand = Math.max(0, ...mock.wooBrands.map((x) => Number(x.id))) + 1; brandMade = true;
          mock.wooBrands.push({ id: wooBrand, name: brand.name, slug: String(brand.name).toLowerCase().replace(/[^a-z0-9]+/g, '-'), parent_id: null, updated_at: T0 });
        }
        const built = buildStudio(it, { batchId: row.id, type: row.type, brand: brand ? brand.name : '', wooBrand, colors: Object.fromEntries(mock.skuColors.map((c) => [c.code, c.name_en])), attrs: { color: 12, size: 3, material: 15, style: 14, brand: 13 } });
        if (built.error) return json(400, built);
        if (!mock.pushEnabled) return json(200, { action, result: 'skipped', reason: 'push_disabled' });
        const items = row.result && Array.isArray(row.result.items) ? row.result.items.slice() : [];
        const fail = (mock.studioFail || {})[b.index];
        const prev = items[b.index];
        // the SKU is fixed with the product (decision 2): a retry whose item builds another is refused, the record kept
        const changed = prev && prev.productId && typeof prev.sku === 'string' && prev.sku !== built.sku ? (prev.sku.slice(3, 5) === built.sku.slice(3, 5) ? 'sku_changed' : 'brand_changed') : null;
        let res;
        const shared = (row.result && row.result.media) || {};
        const flowPaths = it.flow === 2 ? [...new Set([...built.images, ...built.variations.flatMap((v) => [v.image, ...(v.gallery || [])]).filter(Boolean)])] : [];
        if (fail) res = { sku: built.sku, error: fail, media: {} };
        else if (changed) res = { ...prev, error: changed };
        else if (flowPaths.some((k) => !shared[k])) res = { sku: built.sku, error: 'images_first', media: {} }; // the flows: «ارفع الصور الأول»
        else { const id = prev && prev.productId ? prev.productId : 7700 + mock.studioUploads.length;
          const mv = mock.vendors.find((x) => x.id === row.vendor_id); const owner = mv && mv.woo_vendor_id != null ? mv.woo_vendor_id : null;
          const was = prev && prev.productId && prev.authorOwner !== undefined ? prev.authorOwner : owner; const kept = was !== owner && !!(prev && prev.variations);
          if (prev && prev.productId && was !== owner && !kept) { const p = mock.products.find((x) => x.id === id); if (p) p.vendor_id = row.vendor_id; }
          if (!prev || !prev.productId) mock.products.push({ id, sku: built.sku, name: it.nameEn, image_url: null, permalink: SITE + '/product/studio-' + id + '/', vendor_id: row.vendor_id, price: null, status: 'draft', raw: { id }, updated_at: T0, lang: 'en', translation_ids: { en: id }, type: row.type === 'Variable' ? 'variable' : 'simple', regular_price: built.product.regular_price ? Number(built.product.regular_price) : null, sale_price: built.product.sale_price ? Number(built.product.sale_price) : null, stock_quantity: null, stock_status: 'instock', manage_stock: false, backorders: 'no', low_stock_amount: null, total_sales: 0, category_ids: it.categories, brand_ids: wooBrand ? [wooBrand] : [], image_count: built.images.length, weight: it.weight || null, featured: false, desc_filled: false, short_desc_filled: !!it.shortDesc, woo_modified_at: T0, trashed_at: null });
          const arFail = !!(mock.studioArFail || {})[b.index]; // the site refusing the translation (the live 422): the product stays, the translation waits for a retry
          res = { sku: built.sku, productId: id, arId: it.nameAr && !arFail ? id + 1 : null, ...(it.nameAr && !arFail ? { arAttrs: 'ok' } : {}), ...(arFail ? { arNote: 'wcml_invalid_language', arError: 'Language ar is not active.' } : {}), author: kept || (mock.studioAuthorFail || {})[b.index] ? 'failed' : 'ok', authorOwner: kept ? was : owner, wooBrand: prev && prev.productId && prev.wooBrand != null ? prev.wooBrand : wooBrand, ...(brandMade || (prev && prev.wooBrandNew) ? { wooBrandNew: true } : {}),
            variations: kept ? prev.variations : built.variations.length ? { done: built.variations.length, failed: 0 } : undefined, media: Object.fromEntries(built.images.map((p, k) => [p, 8800 + k])), error: kept ? 'maker_changed' : null }; }
        if (it.flow === 2 && !res.error) res.media = Object.fromEntries(flowPaths.map((k) => [k, shared[k]])); // the flows: the uploaded photos, never a second copy
        mock.studioUploads.push({ index: b.index, by: u.email, maker: row.vendor_id, sku: built.sku, product: built.product, variations: built.variations.map((v) => ({ ...v.payload, gallery: (v.gallery || []).map((k) => shared[k] || null) })), images: built.images, ar: built.ar, arAttributes: built.arAttributes, result: res.error || 'ok' });
        while (items.length < b.index) items.push(null); items[b.index] = res;
        row.result = { ...(row.result || {}), items }; row.status = row.state.items.every((_, i) => items[i] && items[i].productId && !items[i].error) ? 'done' : 'uploading';
        return json(200, { action, result: res.error ? 'error' : 'ok', item: res });
      }
      // B4: an image comes as { data: base64 } and the server checks its bytes (PNG / JPEG / WebP); categoriesCreated records image: true
      // (never the bytes); mock.catSite[id] = { ar, image, count } is what the site answers for a category (category_get / _update /
      // _delete — the Arabic name defaults to «<name> AR»); categoryWrites records each update / delete as the server would send them
      const catImage = (v) => { if (v === undefined || v === null) return null; if (!v || typeof v.data !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(v.data)) return false;
        let bin = ''; try { bin = atob(v.data); } catch (e) { return false; } const c = (i) => bin.charCodeAt(i);
        return (c(0) === 0x89 && c(1) === 0x50) || (c(0) === 0xff && c(1) === 0xd8) || (bin.slice(0, 4) === 'RIFF' && bin.slice(8, 12) === 'WEBP') ? true : false; };
      if (action === 'category_create') {
        const img = catImage(b.image); if (img === false) return json(400, { error: 'bad_request', field: 'image' });
        if (!mock.pushEnabled) return json(200, { action, result: 'skipped', reason: 'push_disabled' });
        const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/; if (b.slug != null && b.slug !== '' && !SLUG.test(b.slug)) return json(400, { error: 'bad_request', field: 'slug' }); // owner batch 14 Nov decision 9
        if (typeof mock.catCreateFail === 'function' && mock.catCreateFail(b)) return json(502, { error: 'woo_error' }); // a spec's «the site refused this one» (the assistant's category plan)
        const id = 9500 + mock.wooCategories.length; const slug = b.slug || 'c-' + id; mock.wooCategories.push({ id, name: b.name_en, slug, parent_id: b.parent || null, image_url: img ? 'https://woo.test/cat-' + id + '.webp' : null, updated_at: T0 });
        const rec = { ...b, by: u.email }; delete rec.image; if (img) rec.image = true; mock.categoriesCreated.push(rec);
        // category-ai decision 1: the Arabic translation takes the English slug (mock.arSlugKept = the site kept another one for it)
        (mock.catSite = mock.catSite || {})[id] = { ar: b.name_ar || null, arSlug: b.name_ar ? (mock.arSlugKept ? 'ar-' + id : slug) : null, image: img ? 'https://woo.test/cat-' + id + '.webp' : null, count: 0 };
        return json(200, { action, result: 'ok', id, ar_id: b.name_ar ? id + 1 : null, ar_slug: b.name_ar ? (mock.arSlugKept ? 'different' : 'same') : null, slug, image: img ? 'https://woo.test/cat-' + id + '.webp' : null });
      }
      // comments decision 56: category_order — one parent's children in the dragged order (the list must be exactly its children:
      // 409 stale otherwise); the gate; the mirror's menu_order 1, 2, 3 …; mock.categoryWrites records it; mock.catOrderFail = a code
      if (action === 'category_order') {
        const parent = Number(b.parent) || 0; const ids = Array.isArray(b.ids) ? b.ids.map(Number) : [];
        if (ids.length < 2 || ids.length > 100 || ids.some((x) => !Number.isInteger(x) || x <= 0) || new Set(ids).size !== ids.length) return json(400, { error: 'bad_request', field: 'ids' });
        const kids = mock.wooCategories.filter((x) => (x.parent_id || 0) === parent).map((x) => x.id);
        if (kids.length !== ids.length || !kids.every((k) => ids.includes(k))) return json(409, { error: 'stale' });
        if (!mock.pushEnabled) return json(200, { action, result: 'skipped', reason: 'push_disabled' });
        mock.categoryWrites = mock.categoryWrites || [];
        if (mock.catOrderFail) return json(200, { action, result: 'error', reason: mock.catOrderFail });
        let moved = 0; ids.forEach((id, i) => { const c = mock.wooCategories.find((x) => x.id === id); if ((c.menu_order || 0) !== i + 1) { c.menu_order = i + 1; moved += 1; } });
        mock.categoryWrites.push({ action, parent, ids, by: u.email });
        return json(200, { action, result: 'ok', parent, count: ids.length, moved, ar: 'ok', stored: !mock.noCatOrder });
      }
      if (action === 'category_get' || action === 'category_update' || action === 'category_delete') {
        const cat = mock.wooCategories.find((x) => x.id === Number(b.id)); if (!cat) return json(404, { error: 'not_found' });
        const site = Object.assign({ ar: cat.name + ' AR', image: null, count: 0 }, (mock.catSite || {})[cat.id] || {});
        mock.categoryWrites = mock.categoryWrites || [];
        if (action === 'category_get') return json(200, { action, result: 'ok', category: { id: cat.id, name: cat.name, parent: cat.parent_id || 0, count: site.count, image: site.image }, ar: site.ar ? { id: cat.id + 1, name: site.ar, parent: 0, count: site.count, image: site.image } : null });
        if (action === 'category_update') {
          const img = catImage(b.image); const bad = (v) => v != null && v !== '' && (typeof v !== 'string' || !v.trim() || v.length > 80 || /[<>%]/.test(v));
          // owner batch 14 Nov decision 9: a slug and a new parent (never itself or one under it)
          const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/; if (b.slug != null && b.slug !== '' && !SLUG.test(b.slug)) return json(400, { error: 'bad_request', field: 'slug' });
          const np = b.parent == null ? null : Number(b.parent) || 0;
          if (np) { let x = np; const seen = new Set(); while (x && !seen.has(x)) { if (x === cat.id) return json(400, { error: 'bad_request', field: 'parent' }); seen.add(x); x = (mock.wooCategories.find((c) => c.id === x) || {}).parent_id || 0; } }
          if (img === false || bad(b.name_en) || bad(b.name_ar) || (!b.name_en && !b.name_ar && !img && !b.slug && np === null)) return json(400, { error: 'bad_request' });
          if (!mock.pushEnabled) return json(200, { action, result: 'skipped', reason: 'push_disabled' });
          if (b.name_en) cat.name = b.name_en; const had = !!site.ar; if (b.name_ar) site.ar = b.name_ar; if (img) { site.image = 'https://woo.test/cat-' + cat.id + '-v2.webp'; cat.image_url = site.image; }
          if (b.slug) cat.slug = b.slug; if (np !== null) cat.parent_id = np || null;
          (mock.catSite = mock.catSite || {})[cat.id] = site;
          mock.categoryWrites.push({ action, id: cat.id, name_en: b.name_en || null, name_ar: b.name_ar || null, image: !!img, ...(b.slug ? { slug: b.slug } : {}), ...(np !== null ? { parent: np } : {}), by: u.email });
          // category-ai decision 1: a changed slug goes to the Arabic translation too
          const arSlug = b.slug && had ? (mock.arSlugKept ? 'different' : 'same') : null; if (arSlug === 'same') site.arSlug = b.slug;
          return json(200, { action, result: 'ok', id: cat.id, ar: b.name_ar || img ? (had ? 'ok' : 'made') : 'none', ar_slug: arSlug, image: site.image });
        }
        const uses = mock.products.filter((p) => (p.category_ids || []).includes(cat.id)).length; const kids = mock.wooCategories.filter((x) => x.parent_id === cat.id).length;
        const makers = mock.vendors.filter((v) => (v.main_categories || []).includes(cat.id)).length;
        if (uses) return json(409, { error: 'has_products', count: uses });
        if (kids) return json(409, { error: 'has_children', count: kids });
        if (makers) return json(409, { error: 'has_makers', count: makers });
        if (!mock.pushEnabled) return json(200, { action, result: 'skipped', reason: 'push_disabled' });
        // Safwat 22 Dec (category-delete plan decision 2): the site's own products answered by name; the Arabic leftovers go with the delete
        if (site.count) return json(409, { error: 'has_products', count: site.count, ...(site.products ? { where: site.where || 'site', products: site.products } : {}) });
        mock.wooCategories.splice(mock.wooCategories.indexOf(cat), 1); mock.categoryWrites.push({ action, id: cat.id, by: u.email });
        return json(200, { action, result: 'ok', id: cat.id, ar: site.ar ? 'ok' : 'none', ar_left: site.arLeft || 0 });
      }
      // phase 5: the product actions — productWrites records each write call ({ action, by, ...body }); mock.pushEnabled gates them;
      // the mirror rows follow what was written (prices as numbers, the trash / draft status)
      if (action === 'product_get') {
        const p = mock.products.find((x) => x.id === Number(b.id));
        if (!p) return json(502, { error: 'woo_error' });
        if (mock.wooDown) return json(502, { error: 'woo_error' });
        const ar = p.translation_ids && p.translation_ids.ar ? mock.products.find((x) => x.id === p.translation_ids.ar) : null;
        const term = (list, ids) => (ids || []).map((id) => ({ id, name: (list.find((x) => x.id === id) || {}).name || '' }));
        const str = (v) => (v == null ? '' : String(v));
        return json(200, { action, product: { id: p.id, name: p.name, sku: p.sku || '', status: p.status, type: p.type, lang: p.lang, translations: p.translation_ids || {}, permalink: p.permalink || '',
          regular_price: str(p.regular_price), sale_price: str(p.sale_price), price: str(p.sale_price ?? p.price), manage_stock: !!p.manage_stock, stock_quantity: p.stock_quantity, stock_status: p.stock_status, backorders: p.backorders,
          low_stock_amount: p.low_stock_amount, total_sales: p.total_sales, weight: p.weight || '', featured: !!p.featured, categories: term(mock.wooCategories, p.category_ids), brands: term(mock.wooBrands, p.brand_ids),
          images: Array.from({ length: p.image_count || 0 }, (_, i) => ({ id: 100 + i, src: p.image_url || '', name: 'img-' + i })), short_description: p.short_desc_filled ? 'وصف قصير' : '', description: p.desc_filled ? '<p>وصف</p>' : '', modified: p.woo_modified_at, store: { id: 44, shop_name: 'Store' },
          seo_title: str(p.seo_title), seo_description: str(p.seo_description), sizes: Array.isArray(p.sizes) ? p.sizes : [] },
          ar: ar ? { id: ar.id, name: ar.name, short_description: '', description: '', seo_title: str(ar.seo_title), seo_description: str(ar.seo_description), status: ar.status } : null,
          variations: p.type === 'variable' ? [{ id: 9901, sku: p.sku + '-R', attributes: [{ name: 'Color', option: 'Red' }], regular_price: '900', sale_price: '', price: '900', manage_stock: true, stock_quantity: 2, stock_status: 'instock', backorders: 'no', image: '' }] : [] });
      }
      // phase 5.4 (T8): product_images_add — the member's own ai-images objects (the admin any) onto the product: the gate, each
      // object must exist (404), the mirror's image_count grows (first = ahead); mock.productWrites records it; media ids 9000+
      if (action === 'product_images_add') {
        mock.productWrites = mock.productWrites || []; mock.productWrites.push({ action, by: u.email, ...b });
        const p = mock.products.find((x) => x.id === Number(b.id)); const paths = Array.isArray(b.paths) ? b.paths : [];
        // comments decision 55: pictures from the member's device as { data: base64 } (PNG / JPEG / WebP by their bytes, four a request);
        // productWrites keeps their count and kinds, not the bytes
        const ups = b.images == null ? [] : b.images; const kindOf = (x) => { try { const t = atob(String(x && x.data || '').slice(0, 24)); return t.startsWith('\x89PNG') ? 'png' : t.startsWith('\xff\xd8\xff') ? 'jpg' : t.startsWith('RIFF') && t.slice(8, 12) === 'WEBP' ? 'webp' : null; } catch (e) { return null; } };
        if (Array.isArray(ups) && ups.length) { const w = mock.productWrites.at(-1); w.images = ups.map(kindOf); w.bytes = ups.map((x) => Math.floor(String(x && x.data || '').length * 3 / 4)); }
        if (!p || !Number.isInteger(Number(b.id))) return json(400, { error: 'bad_request', field: 'id' });
        if (!Array.isArray(ups) || ups.length > 4 || ups.some((x) => !kindOf(x))) return json(400, { error: 'bad_request', field: 'images' });
        if ((!paths.length && !ups.length) || paths.length > 10 || !paths.every((k) => typeof k === 'string' && /^[0-9a-f-]{36}\/[A-Za-z0-9._-]+\.(webp|png|jpe?g)$/i.test(k))) return json(400, { error: 'bad_request', field: 'paths' });
        if (paths.length && !isAdmin(u) && !paths.every((k) => k.startsWith(u.id + '/'))) return json(401, { error: 'unauthorized' });
        if (!mock.pushEnabled) return json(200, { action, result: 'skipped', reason: 'push_disabled' });
        if (!paths.every((k) => mock.imgObjects.has(k))) return json(404, { error: 'not_found', field: 'paths' });
        if (mock.wooDown) return json(502, { error: 'woo_error' });
        const media = paths.concat(ups).map((_, i) => 9000 + (mock.productWrites.length * 10) + i);
        p.image_count = (p.image_count || 0) + media.length; if ((b.first === true || ups.length) && !p.image_url) p.image_url = 'https://ibtekr.stage.test/wp-content/uploads/ai.webp';
        return json(200, { action, result: 'ok', media, count: media.length, images: p.image_count });
      }
      // phase 12 T2: product_duplicate — a draft copy row (and its Arabic row) in the mirror under a new SKU from the serial; the gate
      if (action === 'product_duplicate') {
        mock.productWrites = mock.productWrites || []; mock.productWrites.push({ action, by: u.email, id: b.id });
        if (!mock.pushEnabled) return json(200, { action, result: 'skipped', reason: 'push_disabled' });
        const src = mock.products.find((x) => x.id === Number(b.id)); if (!src || mock.wooDown) return json(502, { error: 'woo_error' });
        const serial = mock.skuSerial; mock.skuSerial += 1; mock.serialTakes.push(1);
        const m = /^IBT([A-Z]{2})([A-Z]{2})?(\d{4,})(-\d+)?$/.exec(src.sku || ''); const sku = m ? 'IBT' + m[1] + (m[2] || '') + String(serial).padStart(4, '0') + (m[4] || '') : (src.sku ? src.sku + '-' + String(serial).padStart(4, '0') : null);
        const nid = Math.max(...mock.products.map((x) => Number(x.id))) + 1;
        const arSrc = src.translation_ids && src.translation_ids.ar ? mock.products.find((x) => x.id === src.translation_ids.ar) : null;
        const arId = arSrc ? nid + 1 : null;
        const copy = { ...src, id: nid, sku, name: src.name + ' (نسخة)', status: 'draft', permalink: null, total_sales: 0, translation_ids: arId ? { en: nid, ar: arId } : { en: nid }, raw: { id: nid }, updated_at: new Date().toISOString() };
        mock.products.push(copy);
        if (arSrc) mock.products.push({ ...arSrc, id: arId, sku, name: arSrc.name + ' (نسخة)', status: 'draft', permalink: null, total_sales: 0, translation_ids: { en: nid, ar: arId }, raw: { id: arId } });
        return json(200, { action, result: 'ok', id: nid, sku, variations: src.type === 'variable' ? { done: 2, failed: 0 } : null, ar: arId, ar_code: null, author: 'ok' });
      }
      if (action === 'product_save' || action === 'products_batch' || action === 'products_vendor' || action === 'products_trash' || action === 'products_restore') {
        mock.productWrites = mock.productWrites || [];
        mock.productWrites.push({ action, by: u.email, ...b });
        if (!mock.pushEnabled) return json(200, { action, result: 'skipped', reason: 'push_disabled' });
        if (mock.wooDown) return json(502, { error: 'woo_error' });
        if (action === 'products_vendor') {
          // the owner (1 Nov): the maker on the site (Dokan's post_author) — the product and its translation follow in the mirror
          const v = mock.vendors.find((x) => x.id === b.vendor_id); if (!v) return json(404, { error: 'not_found' }); if (!v.woo_vendor_id) return json(409, { error: 'no_store' });
          for (const id of b.ids || []) { const p = mock.products.find((x) => x.id === Number(id)); const ar = p && p.translation_ids && p.translation_ids.ar ? mock.products.find((x) => x.id === p.translation_ids.ar) : null; for (const x of [p, ar].filter(Boolean)) x.vendor_id = v.id; }
          return json(200, { action, result: 'ok', counts: { moved: (b.ids || []).length, failed: 0 }, failed_ids: [] });
        }
        const NUMS = ['regular_price', 'sale_price']; const apply = (p, f) => { for (const [k, v] of Object.entries(f || {})) { if (k === 'categories') p.category_ids = v.map(Number); else if (k === 'brands') p.brand_ids = v.map(Number); else if (k === 'images') p.image_count = v.length; else if (NUMS.includes(k)) p[k] = v === '' ? null : Number(v); else p[k] = v; } };
        const withAr = (id) => { const p = mock.products.find((x) => x.id === Number(id)); const ar = p && p.translation_ids && p.translation_ids.ar ? mock.products.find((x) => x.id === p.translation_ids.ar) : null; return [p, ar]; };
        if (action === 'product_save') {
          const [p, ar] = withAr(b.id); if (!p) return json(502, { error: 'woo_error' });
          if (b.ar && Object.keys(b.ar).length && !ar) return json(409, { error: 'no_translation' });
          // the shared fields (status, prices, stock — SHARED_FIELDS in woo-products.js) go to the translation too, with its own fields
          const SHARED = ['status', 'regular_price', 'sale_price', 'manage_stock', 'stock_quantity', 'stock_status', 'backorders', 'low_stock_amount'];
          apply(p, b.fields); if (ar) apply(ar, Object.assign(Object.fromEntries(Object.entries(b.fields || {}).filter(([k]) => SHARED.includes(k))), b.ar || {}));
          // the brand in both places (comments plan decision 81): a save that set the brand says how the «Product Brand» attribute followed
          return json(200, { action, result: 'ok', counts: { saved: ar ? 2 : 1, variations: (b.variations || []).length, variations_failed: 0 }, ...('brands' in (b.fields || {}) ? { brand_attr: mock.brandAttr || 'ok' } : {}) });
        }
        if (action === 'products_batch') {
          // 27 Dec: the shared fields go to the Arabic copy too; mock.batchLeft / mock.arLeft = the ids the site leaves (the English / the
          // Arabic copy) — once, then a second try takes them
          const ids = (b.update || []).map((x) => Number(x.id)); const take = (k) => { const hit = ids.filter((i) => (mock[k] || []).includes(i)); mock[k] = (mock[k] || []).filter((i) => !hit.includes(i)); return hit; };
          const left = take('batchLeft'); const arLeft = take('arLeft'); const SH = ['status', 'regular_price', 'sale_price', 'manage_stock', 'stock_quantity', 'stock_status', 'backorders', 'low_stock_amount'];
          for (const it of b.update || []) { if (left.includes(Number(it.id))) continue; const [p, ar] = withAr(it.id); if (p) { const { id: _i, ...rest } = it; apply(p, rest); if (ar && !arLeft.includes(Number(it.id))) apply(ar, Object.fromEntries(Object.entries(rest).filter(([k]) => SH.includes(k)))); } }
          return json(200, { action, result: 'ok', counts: { updated: ids.length - left.length, failed: left.length, translations: 0 }, failed_ids: left, ar_failed_ids: arLeft, ...((b.update || []).some((x) => 'brands' in x) ? { brand_attr: mock.brandAttr || 'ok' } : {}) });
        }
        for (const id of b.ids || []) { const [p, ar] = withAr(id); for (const x of [p, ar].filter(Boolean)) { x.status = action === 'products_trash' ? 'trash' : 'draft'; x.trashed_at = action === 'products_trash' ? new Date().toISOString() : null; } }
        return json(200, { action, result: 'ok', counts: { done: (b.ids || []).length, failed: 0 }, failed_ids: [] });
      }
      // phase 4.1 decision 12: «تحديث من Dokan» — mock.dokanNewRequests (a spec may seed them) join the mirror now
      if (action === 'withdrawals') {
        mock.refreshes = (mock.refreshes || 0) + 1;
        if (mock.wooDown) return json(502, { error: 'sync_failed', action });
        for (const w of mock.dokanNewRequests || []) if (!mock.acc.dokan_withdrawals.some((x) => x.id === w.id)) mock.acc.dokan_withdrawals.push({ ...w });
        return json(200, { action, result: 'ok', counts: { withdrawals: mock.acc.dokan_withdrawals.length, skipped: 0, failed_rows: 0, pages: 1, done: true, balances: mock.acc.dokan_balances.length, missing: 0, failed: 0 } });
      }
      // phase 4.1: approve a pending Dokan request — the mirror row follows; WOO_PUSH_ENABLED (mock.pushEnabled) gates it
      if (action === 'withdraw_approve') {
        const id = Number(b.id); const w = mock.acc.dokan_withdrawals.find((x) => Number(x.id) === id);
        const done = (result, reason) => { mock.approvals.push({ id, by: u.email, result, ...(reason ? { reason } : {}) }); return json(200, { action, result, ...(reason ? { reason } : {}), status: w ? w.status : null }); };
        if (!Number.isInteger(id) || id <= 0) return json(400, { error: 'bad_request' });
        if (!w) return json(404, { error: 'withdraw_not_found' });
        if (w.status !== 'pending') return done('skipped', 'not_pending');
        if (!mock.pushEnabled) return done('skipped', 'push_disabled');
        if (mock.wooDown) return json(502, { error: 'woo_error' });
        w.status = 'approved'; w.synced_at = new Date().toISOString();
        // Dokan lowers the maker's balance; 0078: the maker's open moves settle against the request (acc_settle_withdrawal's rule)
        const balRow = mock.acc.dokan_balances.find((x) => x.vendor_id === w.vendor_id); if (balRow && balRow.balance != null) balRow.balance = Math.round((Number(balRow.balance) - Number(w.amount)) * 100) / 100;
        const day = cairoDay();
        const open = mock.acc.acc_vendor_moves.filter((m) => m.vendor_id === w.vendor_id && !m.voided_at && m.settled_by == null && String(m.on_date) <= day);
        const net = open.reduce((x, m) => x + (m.direction === 'withdraw' ? Number(m.amount) : -Number(m.amount)), 0);
        const last = mock.acc.acc_vendor_settlements.filter((x) => x.vendor_id === w.vendor_id).sort((a, c) => a.id - c.id).pop(); const cin = last ? Number(last.carry_out) : 0;
        const op = Math.round((net + cin) * 100) / 100; const cons = op > 0 ? Math.min(Number(w.amount), op) : op;
        open.forEach((m) => { m.settled_by = id; m.settled_at = new Date().toISOString(); });
        const st = { id: mock.acc.acc_vendor_settlements.length + 1, withdraw_id: id, vendor_id: w.vendor_id, amount: Number(w.amount), moves_net: Math.round(net * 100) / 100, carry_in: cin, consumed: cons,
          carry_out: Math.round((op - cons) * 100) / 100, cash: Math.round((Number(w.amount) - cons) * 100) / 100, moves: open.length, source: 'system', approved_by: u.id, settled_on: day, created_at: new Date().toISOString() };
        mock.acc.acc_vendor_settlements.push(st);
        mock.approvals.push({ id, by: u.email, result: 'ok', account: b.account || null });
        // 0143: the cash after the settlement leaves the account the approver named — one account move, the maker its beneficiary
        let transfer = null;
        if (ACC_NAMES.includes(b.account)) {
          if (st.cash > 0) { accSeq += 1; const name = (mock.vendors.find((v) => v.id === w.vendor_id) || {}).name || 'مبتكر';
            mock.acc.acc_account_moves.push({ id: accSeq, account: b.account, on_date: day, direction: 'withdraw', amount: st.cash, note: 'تحويل طلب السحب #' + id + ' — ' + name, beneficiary_kind: 'vendor', beneficiary: name, vendor_id: w.vendor_id, member_id: null, expense_id: null, vendor_move_id: null, pair_id: null, withdraw_id: id, created_by: u.id, created_at: new Date().toISOString(), voided_at: null });
            transfer = { result: 'ok', amount: st.cash, id: accSeq, account: b.account }; } else transfer = { result: 'nothing', amount: 0 };
        }
        return json(200, { action, result: 'ok', status: 'approved', settlement: { amount: st.amount, consumed: st.consumed, cash: st.cash, carry_out: st.carry_out, moves: st.moves }, transfer });
      }
      // the owner 18 Nov: reject a pending Dokan request — cancelled with the reason as its note; the amount back to his balance
      if (action === 'withdraw_reject') {
        const id = Number(b.id); const w = mock.acc.dokan_withdrawals.find((x) => Number(x.id) === id); const note = String(b.note || '').trim();
        const done = (result, reason) => { mock.rejects.push({ id, by: u.email, note, result, ...(reason ? { reason } : {}) }); return json(200, { action, result, ...(reason ? { reason } : {}), status: w ? w.status : null }); };
        if (!Number.isInteger(id) || id <= 0 || note.length < 2) return json(400, { error: 'bad_request' });
        if (!w) return json(404, { error: 'withdraw_not_found' });
        if (w.status !== 'pending') return done('skipped', 'not_pending');
        if (!mock.pushEnabled) return done('skipped', 'push_disabled');
        if (mock.wooDown) return json(502, { error: 'woo_error' });
        w.status = 'cancelled'; w.synced_at = new Date().toISOString();
        return done('ok');
      }
      // 0078: «اعمل طلب السحب على Dokan» — the maker's whole Dokan balance, pending; never with a pending one; WOO_PUSH_ENABLED
      if (action === 'withdraw_create') {
        const vid = String(b.vendor_id || '').toLowerCase(); const v = mock.vendors.find((x) => x.id === vid);
        const rec = { vendor_id: vid, by: u.email };
        const done = (status, payload) => { Object.assign(rec, payload); mock.withdrawCreates.push(rec); return json(status, { action, ...payload }); };
        if (!v) return json(404, { error: 'vendor_not_found' });
        if (!v.woo_vendor_id) return done(409, { result: 'refused', reason: 'no_store', error: 'no_store' });
        const open = mock.acc.dokan_withdrawals.find((x) => Number(x.woo_vendor_id) === Number(v.woo_vendor_id) && x.status === 'pending');
        if (open) return done(200, { result: 'skipped', reason: 'pending_exists', id: open.id });
        if (!mock.pushEnabled) return done(200, { result: 'skipped', reason: 'push_disabled' });
        if (mock.wooDown) return json(502, { error: 'woo_error' });
        if (mock.withdrawRefuse) return done(409, { result: 'refused', reason: mock.withdrawRefuse, ...(mock.withdrawHint ? { hint: mock.withdrawHint } : {}) });
        if (mock.withdrawNoBank) return done(200, { result: 'skipped', reason: 'no_bank' }); // the store has no bank account on Dokan (the owner 16 Nov)
        const balRow = mock.acc.dokan_balances.find((x) => x.vendor_id === vid); const bal = balRow && Number(balRow.balance) > 0 ? Math.floor(Number(balRow.balance) * 100) / 100 : 0;
        if (!(bal > 0)) return done(200, { result: 'skipped', reason: 'no_balance', balance: balRow ? balRow.balance : null });
        // the owner 22 Nov: the amount typed, up to the Dokan balance (over it: skipped/over_balance with the balance); none = the whole balance
        const typed = b.amount == null ? null : Number(b.amount);
        if (typed !== null && !(typed > 0)) return json(400, { error: 'bad_amount' });
        if (typed !== null && typed > bal) return done(200, { result: 'skipped', reason: 'over_balance', balance: bal });
        const amount = typed ?? bal; rec.typed = typed;
        const nid = Math.max(700, ...mock.acc.dokan_withdrawals.map((x) => Number(x.id))) + 1;
        mock.acc.dokan_withdrawals.push({ id: nid, woo_vendor_id: Number(v.woo_vendor_id), vendor_id: vid, amount, charge: 0, receivable: amount, status: 'pending', method: 'bank', requested_at: new Date().toISOString().replace('T', ' ').slice(0, 19), synced_at: new Date().toISOString() });
        return done(200, { result: 'ok', id: nid, amount, status: 'pending' });
      }
      // the owner 19 Nov: bosta_send { ids } — each order to Bosta (mock.bostaKey: the key in the settings; mock.bostaRefuse: ids Bosta
      // refuses); an order with a tracking number is left out; mock.bostaCalls records { ids, by }
      if (action === 'bosta_send') {
        const ids = Array.isArray(b.ids) ? [...new Set(b.ids.map(Number).filter((n) => Number.isInteger(n) && n > 0))] : [];
        if (!ids.length || ids.length > 50) return json(400, { error: 'bad_request', field: 'ids' });
        if (!mock.bostaKey) return json(409, { error: 'no_key' });
        // the shipping plan's decision 25: return_to = a Bosta location id → its address on each delivery made (mock.bostaReturns:
        // delivery/order → location; mock.bostaRetIgnore: order ids Bosta does not keep it on; a location without a street / an
        // area → 409 no_return_address)
        const retLoc = b.return_to != null ? (mock.bostaLocations || BOSTA_LOCS).find((l) => l.id === b.return_to) : null;
        if (b.return_to != null && !retLoc) return json(400, { error: 'bad_request', field: 'return_to' });
        if (retLoc && !(retLoc.firstLine && retLoc.firstLine.length > 5 && retLoc.districtId)) return json(409, { error: 'no_return_address' });
        // Safwat 21 Dec: open (allow to open the parcel — an order whose products have no photo: mock.bostaPics[id] === 0 → no_images)
        // and flex (the amount per order: flex_amounts, else mock.bostaShip[id] — 0 → flex_zero)
        (mock.bostaCalls = mock.bostaCalls || []).push({ ids, by: u.email, returnTo: b.return_to || null, open: b.open === true, flex: b.flex === true, flexAmounts: b.flex_amounts || null });
        const results = []; const counts = { sent: 0, already: 0, failed: 0 };
        for (const id of ids) {
          const o = mock.orders.find((x) => Number(x.id) === id);
          if (!o) { results.push({ id, result: 'missing' }); counts.failed++; continue; }
          if (o.bosta_tracking) { results.push({ id, result: 'already', tracking: o.bosta_tracking }); counts.already++; continue; }
          if ((mock.bostaRefuse || []).includes(id)) { results.push({ id, result: 'error', reason: 'no_city' }); counts.failed++; continue; }
          if (b.open === true && (mock.bostaPics || {})[id] === 0) { results.push({ id, result: 'error', reason: 'no_images' }); counts.failed++; continue; }
          const fx = b.flex === true ? Number((b.flex_amounts || {})[String(id)] ?? (mock.bostaShip || {})[id] ?? 0) : null;
          if (fx !== null && !(fx > 0)) { results.push({ id, result: 'error', reason: 'flex_zero' }); counts.failed++; continue; }
          o.bosta_tracking = String(7050000 + mock.bostaCalls.length * 100 + results.length); o.bosta_state = 'Pickup requested'; o.bosta_delivery = o.bosta_delivery || 'dlv' + id;
          const cod = o.payment_method === 'cod' ? Math.max(0, Number(o.total) - Number(o.deposit || 0)) : 0;
          const ret = retLoc ? ((mock.bostaRetIgnore || []).includes(id) ? 'ignored' : 'set') : null;
          if (ret === 'set') (mock.bostaReturns = mock.bostaReturns || {})[id] = retLoc.id;
          results.push({ id, result: 'ok', tracking: o.bosta_tracking, state: o.bosta_state, cod, ...(ret ? { ret } : {}) }); counts.sent++;
        }
        return json(200, { action, result: 'ok', counts, results });
      }
      if (action === 'bosta_prep') { // Safwat 21 Dec: the shipping (mock.bostaShip) and the photos (mock.bostaPics, 1 by default) per order
        const ids = Array.isArray(b.ids) ? [...new Set(b.ids.map(Number).filter((n) => Number.isInteger(n) && n > 0))] : [];
        if (!ids.length || ids.length > 50) return json(400, { error: 'bad_request', field: 'ids' });
        (mock.prepCalls = mock.prepCalls || []).push(ids);
        return json(200, { action, result: 'ok', orders: ids.filter((id) => mock.orders.some((x) => Number(x.id) === id)).map((id) => ({ id, ship: Number((mock.bostaShip || {})[id] ?? 0), pics: (mock.bostaPics || {})[id] ?? 1 })) });
      }
      // 0144: the cash due on Bosta (mock.bostaCodRefuse: ids Bosta refuses), the waybills (mock.awbCalls), the pickup locations
      // (mock.bostaLocations) and a maker pickup (mock.bostaPickups — the rows; mock.pickupCalls)
      if (action === 'bosta_cod') {
        if (!mock.bostaKey) return json(409, { error: 'no_key' });
        const only = Array.isArray(b.ids) ? b.ids.map(Number) : null; const results = []; const counts = { updated: 0, refused: 0, kept: 0 };
        for (const o of mock.orders.filter((x) => x.bosta_cod_due && !x.deleted_at && (!only || only.includes(Number(x.id))))) {
          const cod = o.payment_method === 'cod' ? Math.max(0, Number(o.total) - Number(o.deposit || 0)) : 0;
          if ((mock.bostaCodRefuse || []).includes(Number(o.id))) { o.bosta_cod_due = false; o.bosta_cod_error = 'Delivery can not be updated'; results.push({ id: Number(o.id), result: 'error', reason: 'refused', message: o.bosta_cod_error }); counts.refused++; continue; }
          o.bosta_cod = cod; o.bosta_cod_due = false; o.bosta_cod_error = null; results.push({ id: Number(o.id), result: 'ok', cod }); counts.updated++;
        }
        (mock.codCalls = mock.codCalls || []).push({ ids: only, by: u.email });
        return json(200, { action, result: 'ok', counts, results });
      }
      // the shipping plan's decision 29: stop a Bosta shipment the courier has not taken (mock.ship.track; mock.stopCalls)
      if (action === 'bosta_terminate') {
        if (!mock.bostaKey) return json(409, { error: 'no_key' });
        const ids = (Array.isArray(b.ids) ? b.ids : []).map(Number); const results = []; (mock.stopCalls = mock.stopCalls || []).push(ids);
        for (const id of ids) {
          const r = ((mock.ship && mock.ship.track) || []).find((x) => Number(x.order_id) === id && x.company === 'bosta' && !x.finished_at);
          if (!r) { results.push({ id, result: 'missing' }); continue; }
          if (!['label', 'waiting'].includes(r.stage) || !r.tracking) { results.push({ id, result: 'picked' }); continue; }
          Object.assign(r, { stage: 'cancelled', carrier_state: 'Terminated', stage_at: new Date().toISOString(), finished_at: new Date().toISOString() });
          results.push({ id, result: 'stopped' });
        }
        return json(200, { action, result: 'ok', counts: { stopped: results.filter((x) => x.result === 'stopped').length }, results });
      }
      if (action === 'bosta_awb') {
        if (!mock.bostaKey) return json(409, { error: 'no_key' });
        const ids = (Array.isArray(b.ids) ? b.ids : []).map(Number); const pk = (Array.isArray(b.pickups) ? b.pickups : []).map(Number);
        const dl = []; const missing = [];
        for (const id of ids) { const o = mock.orders.find((x) => Number(x.id) === id); if (o && o.bosta_delivery) dl.push(o.bosta_delivery); else missing.push(id); }
        for (const id of pk) { const r = (mock.bostaPickups || []).find((x) => x.id === id); if (r) (r.deliveries || []).forEach((d) => { if (d.delivery) dl.push(d.delivery); }); }
        if (!dl.length) { (mock.awbCalls = mock.awbCalls || []).push({ deliveries: dl, by: u.email }); return json(409, { error: 'no_delivery', missing }); }
        (mock.awbCalls = mock.awbCalls || []).push({ deliveries: dl, by: u.email }); // decision 25: the print never writes on Bosta
        return json(200, { action, result: 'ok', pdf: 'JVBERi0xLjQKJcfsj6IKMSAwIG9iago8PD4+CmVuZG9iagp0cmFpbGVyCjw8Pj4KJSVFT0YK', count: dl.length, missing });
      }
      if (action === 'bosta_zones' || action === 'order_address') { // 0146: Bosta's governorates and areas; the address here + site + Bosta
        const zones = mock.bostaZones || [{ code: 'EG-01', name: 'القاهرة', en: 'Cairo', areas: [{ id: 'dNasr', name: 'شرق - مدينة نصر' }, { id: 'dMaadi', name: 'جنوب - المعادي' }] }, { code: 'EG-21', name: 'الجيزة', en: 'Giza', areas: [{ id: 'dFaisal', name: 'فيصل' }, { id: 'dDokki', name: 'الدقي' }] }];
        if (action === 'bosta_zones') return json(200, { action, result: 'ok', zones });
        const o = mock.orders.find((x) => Number(x.id) === Number(b.order_id));
        if (!o) return json(404, { error: 'order_not_found' });
        const address = String(b.address || '').trim(); const z = zones.find((x) => x.code === b.state); const a = z && z.areas.find((x) => x.id === b.district);
        if (address.length < 10 || /[<>]/.test(address)) return json(400, { error: 'bad_request', field: 'address' });
        if (!z) return json(400, { error: 'bad_request', field: 'state' });
        if (!a) return json(400, { error: 'bad_request', field: 'district' });
        Object.assign(o, { customer_address: address, customer_state: z.code, customer_city: a.name, bosta_district: a.id, address_set_at: new Date().toISOString() });
        const multi = (mock.sub_orders || mock.subOrders || []).some((x) => Number(x.order_id) === Number(o.id));
        const site = multi ? 'multi' : 'ok'; const bosta = o.bosta_delivery ? (mock.bostaAddressRefuse ? 'refused' : 'ok') : 'none';
        (mock.addressCalls = mock.addressCalls || []).push({ ...b, by: u.email, site, bosta });
        return json(200, { action, result: 'ok', site, bosta, message: bosta === 'refused' ? mock.bostaAddressRefuse : null, state: z.code, city: a.name, district: a.id });
      }
      if (action.startsWith('vendor_address_')) { // 0280: the maker's addresses on Bosta (mock.addrCalls)
        if (!mock.bostaKey) return json(409, { error: 'no_key' });
        mock.vendorAddresses = mock.vendorAddresses || []; mock.bostaLocations = (mock.bostaLocations || BOSTA_LOCS).slice();
        (mock.addrCalls = mock.addrCalls || []).push({ ...b, by: u.email });
        const zones = mock.bostaZones || [{ code: 'EG-01', name: 'القاهرة', en: 'Cairo', areas: [{ id: 'dNasr', name: 'شرق - مدينة نصر' }, { id: 'dMaadi', name: 'جنوب - المعادي' }] }];
        const row = mock.vendorAddresses.find((r) => r.id === b.id);
        if (action === 'vendor_address_bosta') {
          if (!row) return json(404, { error: 'not_found' }); if (row.bosta_id) return json(409, { error: 'already' });
          const id = 'VLOC' + mock.addrCalls.length; row.bosta_id = id; row.bosta_at = new Date().toISOString();
          mock.bostaLocations.push({ id, name: row.name, city: 'القاهرة', cityEn: 'Cairo', district: row.district_name || '', districtId: row.district, firstLine: row.first_line, secondLine: row.second_line || '', building: row.building || '', floor: row.floor || '', apartment: row.apartment || '', contact: row.first_name + ' ' + row.last_name, phone: row.phone });
          return json(200, { action, result: 'ok', id: row.id, bosta_id: id });
        }
        if (action === 'vendor_address_update') {
          if (!row) return json(404, { error: 'not_found' }); if (!row.bosta_id) return json(409, { error: 'not_on_bosta' });
          if (!/^01[0125][0-9]{8}$/.test(String(b.phone || ''))) return json(409, { error: 'missing', field: 'phone' });
          Object.assign(row, { name: b.name, first_name: b.first, last_name: b.last, phone: b.phone, first_line: b.address, state: b.state, district: b.district, second_line: b.landmark || null, building: b.building || null, floor: b.floor || null, apartment: b.apartment || null });
          const l = mock.bostaLocations.find((x) => x.id === row.bosta_id); if (l) Object.assign(l, { name: b.name, firstLine: b.address, contact: b.first + ' ' + b.last, phone: b.phone });
          return json(200, { action, result: 'ok', id: row.id, row });
        }
        if (action === 'vendor_address_delete') {
          if (!row) return json(404, { error: 'not_found' });
          mock.vendorAddresses = mock.vendorAddresses.filter((r) => r !== row); if (row.bosta_id) mock.bostaLocations = mock.bostaLocations.filter((x) => x.id !== row.bosta_id);
          return json(200, { action, result: 'ok', id: row.id });
        }
        if (action === 'vendor_address_locations') return json(200, { action, result: 'ok', locations: mock.bostaLocations.filter((l) => !l.isDefault) });
        if (action === 'vendor_address_link') {
          if (mock.vendorAddresses.some((r) => r.bosta_id === b.bosta_id)) return json(409, { error: 'linked' });
          const l = mock.bostaLocations.find((x) => x.id === b.bosta_id); if (!l) return json(404, { error: 'not_on_bosta' }); if (l.isDefault) return json(409, { error: 'warehouse' });
          const nm = String(l.contact || l.name).split(/\s+/);
          const nr = { id: 'va-l' + mock.addrCalls.length, vendor_id: b.vendor_id, name: l.name, first_name: nm[0], last_name: nm.slice(1).join(' ') || nm[0], phone: String(l.phone || '01000000000').replace(/^\+?20/, '0'), state: 'EG-01', state_name: 'القاهرة', district: l.districtId || 'dNasr', district_name: l.district || '', first_line: l.firstLine || 'عنوان بوسطة', second_line: null, building: null, floor: null, apartment: null, is_store: false, bosta_id: l.id, bosta_at: new Date().toISOString(), created_at: new Date().toISOString() };
          mock.vendorAddresses.push(nr); void zones;
          return json(200, { action, result: 'ok', row: nr });
        }
      }
      if (action === 'bosta_location_add') { // ship-money-pickup ج3: the maker's location added on Bosta (mock.locationCalls); the list read again
        if (!mock.bostaKey) return json(409, { error: 'no_key' });
        for (const k of ['name', 'first', 'last', 'phone', 'address', 'state', 'district']) if (!String(b[k] || '').trim()) return json(409, { error: 'missing', field: k });
        (mock.locationCalls = mock.locationCalls || []).push({ ...b, by: u.email });
        mock.bostaLocations = (mock.bostaLocations || BOSTA_LOCS).slice();
        const loc = { id: 'NEWLOC' + mock.locationCalls.length, name: b.name, city: 'القاهرة', district: '', districtId: b.district, firstLine: b.address, contact: b.first + ' ' + b.last, phone: b.phone };
        mock.bostaLocations.push(loc);
        return json(200, { action, result: 'ok', id: loc.id, location: loc, locations: mock.bostaLocations });
      }
      if (action === 'bosta_locations') {
        if (!mock.bostaKey) return json(409, { error: 'no_key' });
        const locs = mock.bostaLocations || BOSTA_LOCS;
        const cfg = ((mock.settings || []).find((x) => x.section === 'bosta') || {}).data || {};
        const wh = locs.find((l) => l.id === cfg.warehouse) || locs.find((l) => l.isDefault) || null;
        return json(200, { action, result: 'ok', locations: locs, warehouse: wh ? wh.id : '', receiver: cfg.receiver || (wh ? wh.contact : ''), phone: cfg.phone || (wh ? wh.phone : '') });
      }
      // decision 15 (live pickup 15): a maker's pickup from a location another maker has (vendor_addresses) and he has not → that maker's
      // name; woo-sync refuses it (409 other_maker) unless the person said the pieces are there (other_ok)
      const otherMaker = (loc, vid) => { if (!vid || !loc) return null; const at = (mock.vendorAddresses || []).filter((r) => r.bosta_id === loc); if (!at.length || at.some((r) => r.vendor_id === vid)) return null; const v = (mock.vendors || []).find((x) => x.id === at[0].vendor_id); return (v && v.name) || 'مبتكر تاني'; };
      if (action === 'bosta_pickup') { // 0145: warehouse rows + orders typed, one courier visit
        if (!mock.bostaKey) return json(409, { error: 'no_key' });
        if (!b.location) return json(400, { error: 'bad_request', field: 'location' });
        if (b.from !== 'warehouse' && b.other_ok !== true) { const other = otherMaker(b.location, b.vendor_id); if (other) { (mock.otherRefusals = mock.otherRefusals || []).push({ action, location: b.location }); return json(409, { error: 'other_maker', owner: other, field: 'location' }); } }
        (mock.pickupCalls = mock.pickupCalls || []).push({ ...b, by: u.email });
        mock.bostaPickups = mock.bostaPickups || []; const id = mock.bostaPickups.length + 1; let n = 0;
        const deliveries = [];
        for (const r of (Array.isArray(b.warehouse) ? b.warehouse : [])) { if (mock.pickupWaybillRefuse) { deliveries.push({ kind: 'warehouse', order_id: null, note: r.note || null, parcels: r.parcels || 1, delivery: null, tracking: null, cod: 0, error: 'refused', message: mock.pickupWaybillRefuse }); continue; } n += 1; deliveries.push({ kind: 'warehouse', order_id: null, note: r.note || null, parcels: r.parcels || 1, delivery: 'dP' + id + '-' + n, tracking: String(7060000 + id * 10 + n), cod: 0, error: null }); }
        for (const oid of [...new Set((String(b.orders || '').match(/\d{3,12}/g) || []).map(Number))]) {
          const o = mock.orders.find((x) => Number(x.id) === oid);
          if (!o) { deliveries.push({ kind: 'order', order_id: oid, delivery: null, tracking: null, cod: null, error: 'missing' }); continue; }
          if (o.bosta_tracking || o.bosta_delivery) { deliveries.push(o.bosta_delivery ? { kind: 'order', order_id: oid, delivery: o.bosta_delivery, tracking: o.bosta_tracking, cod: null, error: null, existing: true } : { kind: 'order', order_id: oid, delivery: null, tracking: o.bosta_tracking, cod: null, error: 'already' }); continue; } // already on Bosta: its own waybill prints with the rest
          n += 1; const cod = o.payment_method === 'cod' ? Math.max(0, Number(o.total) - Number(o.deposit || 0)) : 0;
          o.bosta_delivery = 'dP' + id + '-' + n; o.bosta_tracking = String(7060000 + id * 10 + n); o.bosta_cod = cod;
          deliveries.push({ kind: 'order', order_id: oid, delivery: o.bosta_delivery, tracking: o.bosta_tracking, cod, error: null, ...(b.return_to ? { ret: 'set' } : {}) });
        }
        const ok = deliveries.filter((d) => d.delivery);
        const courierNo = ok.length && mock.pickupRefuse ? String(mock.pickupRefuse) : '';
        mock.bostaPickups.push({ id, vendor_id: b.vendor_id || null, location_id: b.location, location_name: b.location, scheduled_date: b.date, slot: b.slot, receiver_name: b.receiver || null, delivery_id: ok[0] ? ok[0].delivery : null, tracking: ok[0] ? ok[0].tracking : null, pickup_id: ok.length && !courierNo ? 'PK' + id : null, state: ok.length && !courierNo ? 'sent' : 'failed', error: courierNo ? 'pickup: ' + courierNo : ok.length ? null : 'no_waybill', deliveries, source: b.from === 'warehouse' ? 'warehouse' : 'maker', created_at: new Date().toISOString() });
        if (!ok.length) return json(200, { action, id, result: 'failed', error: 'no_waybill', deliveries });
        if (courierNo) return json(200, { action, id, result: 'partial', error: 'refused', message: courierNo, step: 'pickup', deliveries });
        return json(200, { action, id, result: 'ok', pickup: 'PK' + id, delivery: ok[0].delivery, tracking: ok[0].tracking, deliveries });
      }
      if (action === 'bosta_pickup_again') { // 23 Dec: the courier for the waybills already made, another day — never a waybill
        if (!mock.bostaKey) return json(409, { error: 'no_key' });
        const row = (mock.bostaPickups || []).find((r) => Number(r.id) === Number(b.id));
        if (!row) return json(404, { error: 'not_found' });
        if (row.pickup_id || row.state === 'sent') return json(409, { error: 'already' });
        if (!(row.deliveries || []).some((d) => d && d.delivery) && !row.delivery_id) return json(409, { error: 'no_waybill' });
        if (!/^\d{4}-\d{2}-\d{2}$/.test(String(b.date || ''))) return json(400, { error: 'bad_request', field: 'date' });
        if (b.other_ok !== true) { const other = otherMaker(row.location_id, row.vendor_id); if (other) { (mock.otherRefusals = mock.otherRefusals || []).push({ action, id: row.id }); return json(409, { error: 'other_maker', owner: other }); } }
        (mock.againCalls = mock.againCalls || []).push({ ...b, by: u.email });
        if (mock.againRefuse) { row.error = 'pickup: ' + mock.againRefuse; return json(200, { action, id: row.id, result: 'failed', error: 'refused', message: String(mock.againRefuse), step: 'pickup' }); }
        Object.assign(row, { state: 'sent', pickup_id: 'PKA' + row.id, scheduled_date: b.date, slot: b.slot, error: null });
        return json(200, { action, id: row.id, result: 'ok', pickup: row.pickup_id, date: b.date, slot: b.slot, made: (row.deliveries || []).filter((d) => d && d.delivery).length });
      }
      // comments decision 10: the site's own product photos for a report that goes out as a file — a tiny PNG for each upload of
      // the site (mock.thumbs: each call's urls; mock.thumbsDown: none can be read)
      if (action === 'thumbs') {
        const urls = Array.isArray(b.urls) ? b.urls : null;
        if (!urls || !urls.length || urls.length > 12 || urls.some((x) => typeof x !== 'string' || !x)) return json(400, { error: 'bad_request', field: 'urls' });
        mock.thumbs.push({ urls, by: u.email });
        const ok = (x) => !mock.thumbsDown && x.startsWith(SITE + '/wp-content/uploads/') && /\.(webp|jpe?g|png)$/i.test(x.split('?')[0]);
        return json(200, { action, result: 'ok', images: [...new Set(urls)].map((x) => (ok(x) ? { url: x, type: 'image/png', data: THUMB_PNG } : { url: x, type: null, data: null })) });
      }
      // phase 4: the maker's Dokan statement (read-only, not stored) — mock.statementRows for any range
      if (action === 'statement') {
        mock.statements.push({ vendor_id: b.vendor_id, from: b.from, to: b.to, by: u.email });
        const v = mock.vendors.find((x) => x.id === String(b.vendor_id || '').toLowerCase());
        if (!v) return json(404, { error: 'vendor_not_found' });
        if (v.woo_vendor_id == null) return json(200, { action, result: 'no_store', rows: [] });
        if (mock.wooDown || (mock.statementFail && mock.statementFail.has(v.id))) return json(502, { error: 'woo_error' });
        // phase 5.5 decision 13: the rows per maker ({ [vendor id]: rows }) or the same rows for every maker
        const rows = Array.isArray(mock.statementRows) ? mock.statementRows : (mock.statementRows[v.id] || []);
        return json(200, { action, result: 'ok', store: v.woo_vendor_id, from: b.from, to: b.to, rows, done: true });
      }
      if (action === 'push_vendor') {
        const fields = Array.isArray(b.fields) ? [...new Set(b.fields.filter((f) => typeof f === 'string'))] : [];
        if (typeof b.vendor_id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(b.vendor_id) || !fields.length || fields.some((f) => !SYNC_FIELDS.includes(f))) return json(400, { error: 'bad_request' });
        const v = mock.vendors.find((x) => x.id === b.vendor_id.toLowerCase());
        if (!v) return json(404, { error: 'vendor_not_found' });
        const rec = { vendor_id: v.id, fields, by: u.email, result: 'ok' }; mock.vendorPushes.push(rec);
        const pend = () => { v.push_pending = [...new Set((Array.isArray(v.push_pending) ? v.push_pending : []).concat(fields))]; };
        const skip = (reason) => { rec.result = 'skipped'; rec.reason = reason; return json(200, { action, result: 'skipped', reason, fields, counts: { pushed: 0 } }); };
        if (v.woo_vendor_id == null) return skip('no_store');
        if (!mock.pushEnabled) { pend(); return skip('push_disabled'); }
        if (mock.wooDown) { pend(); rec.result = 'error'; return json(502, { error: 'woo_error', action, fields, pending: true }); }
        if (mock.wooRefuses) { rec.result = 'refused'; return json(502, { error: 'woo_error', action, fields, pending: false }); } // the site's final answer (review I-3): nothing waits
        const sent = fields.filter((f) => !(f === 'name' && /^#/.test(String(v.name || '').trim())));
        if (!sent.length) return skip('placeholder');
        const now = new Date().toISOString(); v.woo_synced_at = now; v.updated_at = now;
        const left = (Array.isArray(v.push_pending) ? v.push_pending : []).filter((f) => !fields.includes(f)); v.push_pending = left.length ? left : null;
        v.woo_snapshot = { ...(v.woo_snapshot || {}), ...Object.fromEntries(sent.filter((f) => !['rate', 'category_rates', 'bank'].includes(f)).map((f) => [f, v[f] ?? null])) };
        return json(200, { action, result: 'ok', fields: sent, accepted: sent, refused: [], dropped: fields.filter((f) => !sent.includes(f)), counts: { pushed: 1 } });
      }
      if (mock.wooDown) return json(502, { error: 'woo_error' });
      // 0033 / phase 5.5 decision 10: order_trash — the cancelled order and its Dokan sub-orders to the site's trash (no force); not
      // «ملغي» → skipped/not_cancelled; pushEnabled off → skipped/push_disabled; wooDown → 502. Recorded in trashes.
      // phase 13 T3 (decision 7): an order from the chat (pending, unpaid) and the pay link of a pending order of that customer
      if (action === 'order_create') {
        const cu = mock.cs.customers.find((x) => x.id === b.customer_id && !x.merged_into); if (!cu) return json(404, { error: 'customer_not_found' });
        if (!Array.isArray(b.items) || !b.items.length) return json(400, { error: 'bad_request', field: 'items' });
        for (const it of b.items) { const p = mock.products.find((x) => x.id === Number(it.product_id) && !x.trashed_at); if (!p) return json(400, { error: 'bad_request', field: 'product', product_id: it.product_id }); }
        if (!mock.pushEnabled) return json(200, { action, result: 'skipped', reason: 'push_disabled' });
        const id = 190000 + mock.orderCreates.length + 1; const total = b.items.reduce((a, it) => { const p = mock.products.find((x) => x.id === Number(it.product_id)); return a + (p.sale_price != null ? p.sale_price : p.price || 0) * (Number(it.qty) || 1); }, 0);
        const now = new Date().toISOString(); // the same shape as ordersSeed's order() — pending and unpaid, the customer's row as the address
        const row = { id, number: String(id), customer_name: cu.name, customer_phone: cu.phone, customer_state: null, customer_city: cu.city || null, customer_address: cu.address || null, status: 'قيد الانتظار', woo_status: 'pending', payment_method: 'cod', payment_title: 'الدفع عند الاستلام', confirm: 'غير مؤكد', confirm_at: null, confirm_note: null, deposit: 0, currency: 'EGP', total, note: null, customer_note: b.note || null, cancel: null, ret: null, raw: { id }, placed_at: now, woo_updated_at: now, synced_at: now, created_at: now, updated_at: now };
        mock.orders.push(row); mock.orderCreates.push({ id, customer_id: cu.id, items: b.items, note: b.note || null, conversation_id: b.conversation_id || null, by: u.email });
        return json(200, { action, result: 'ok', id, number: String(id), payment_url: SITE + '/checkout/order-pay/' + id + '/?pay_for_order=true&key=wc_order_mock' + id });
      }
      if (action === 'order_pay_link') {
        const o = mock.orders.find((x) => x.id === Number(b.order_id) && !x.deleted_at); if (!o) return json(404, { error: 'order_not_found' });
        if (b.customer_id) { const cu = mock.cs.customers.find((x) => x.id === b.customer_id); if (!cu || normPhone(cu.phone) !== normPhone(o.customer_phone)) return json(404, { error: 'order_not_found' }); }
        if (!['قيد الانتظار', 'فشل', 'معلّق'].includes(o.status)) return json(409, { error: 'not_payable', status: o.status });
        return json(200, { action, result: 'ok', id: o.id, number: String(o.number || o.id), url: SITE + '/checkout/order-pay/' + o.id + '/?pay_for_order=true&key=wc_order_mock' + o.id });
      }
      // phase 13 decision 54: suborder_trash — the server's own checks (closed / only_sub / push off), the sub-order trashed, its
      // lines flagged removed; the parent on the site is never written (the owner 11 Nov — its total stays, the answer's total null).
      // Recorded in subTrashes.
      if (action === 'suborder_trash') {
        const o = mock.orders.find((x) => x.id === Number(b.order_id) && !x.deleted_at); if (!o) return json(404, { error: 'order_not_found' });
        const reason = typeof b.reason === 'string' ? b.reason.trim() : ''; if (!reason || reason.length > 120) return json(400, { error: 'bad_request' });
        if (['مكتمل', 'استرجاع'].includes(o.status)) return json(409, { error: 'closed', status: o.status });
        const so = mock.subOrders.find((x) => x.order_id === o.id && x.woo_order_id === Number(b.sub_id)); if (!so) return json(404, { error: 'sub_not_found' });
        const lines = mock.orderItems.filter((i) => i.order_id === o.id && !i.removed); const mine = lines.filter((i) => i.sub_order_id === so.id);
        if (!mine.length) return json(404, { error: 'sub_not_found' }); if (mine.length === lines.length) return json(409, { error: 'only_sub' });
        if (!mock.pushEnabled) return json(200, { action, result: 'skipped', reason: 'push_disabled' });
        if (mock.wooDown) return json(502, { error: 'woo_error', step: 'trash' });
        so.woo_status = 'trash'; mine.forEach((i) => { i.removed = true; i.dropped_at = mock.now || new Date().toISOString(); i.pulled = false; });
        (mock.subTrashes = mock.subTrashes || []).push({ order_id: o.id, sub_id: so.woo_order_id, lines: mine.map((i) => i.id), reason, by: u.email });
        return json(200, { action, result: 'ok', lines: mine.length, already: false, released: 0, total: null });
      }
      // the owner 11 Nov: line_trash — one product off the order (its sub-order's last → only_in_sub, the order's last → only_line), the
      // line flagged removed (recorded in lineTrashes): off the sub-order only for an order with sub-orders (the parent untouched, total
      // null), off the order itself for an order of one maker (the total less it); suborder_status — a status_map slug on the sub-order
      if (action === 'line_trash') {
        const o = mock.orders.find((x) => x.id === Number(b.order_id) && !x.deleted_at); if (!o) return json(404, { error: 'order_not_found' });
        const reason = typeof b.reason === 'string' ? b.reason.trim() : ''; if (!reason || reason.length > 120) return json(400, { error: 'bad_request' });
        if (['مكتمل', 'استرجاع'].includes(o.status)) return json(409, { error: 'closed', status: o.status });
        const lines = mock.orderItems.filter((i) => i.order_id === o.id && !i.removed); const it = lines.find((i) => i.id === Number(b.item_id));
        if (!it) return json(404, { error: 'line_not_found' }); if (lines.length === 1) return json(409, { error: 'only_line' });
        const so = mock.subOrders.find((x) => x.id === it.sub_order_id); const multi = !!so && so.woo_order_id !== o.id;
        if (multi && lines.filter((i) => i.sub_order_id === so.id).length === 1) return json(409, { error: 'only_in_sub', sub: so.woo_order_id });
        if (!multi && mock.subOrders.some((x) => x.order_id === o.id && x.woo_order_id !== o.id && x.woo_status !== 'trash')) return json(409, { error: 'sub_line', matches: 0 });
        if (!mock.pushEnabled) return json(200, { action, result: 'skipped', reason: 'push_disabled' });
        if (mock.wooDown) return json(502, { error: 'woo_error', step: 'lines' });
        it.removed = true; it.pulled = false;
        if (multi) it.dropped_at = mock.now || new Date().toISOString(); else o.total = Number(o.total) - Number(it.total || 0);
        (mock.lineTrashes = mock.lineTrashes || []).push({ order_id: o.id, item_id: it.id, reason, by: u.email });
        return json(200, { action, result: 'ok', sub: multi ? so.woo_order_id : null, released: 0, total: multi ? null : o.total.toFixed(2) });
      }
      // the owner 14 Nov: line_qty — a product's quantity on its maker's sub-order (the parent untouched, total null; recorded in
      // lineQtys) or, for an order of one maker, on the order itself (the total by the piece price); the hub's lines → in_hub
      if (action === 'line_qty') {
        const o = mock.orders.find((x) => x.id === Number(b.order_id) && !x.deleted_at); if (!o) return json(404, { error: 'order_not_found' });
        const q = b.qty; if (typeof q !== 'number' || !Number.isInteger(q) || q < 1 || q > 99) return json(400, { error: 'bad_request' });
        if (['مكتمل', 'استرجاع'].includes(o.status)) return json(409, { error: 'closed', status: o.status });
        const it = mock.orderItems.find((i) => i.order_id === o.id && !i.removed && i.id === Number(b.item_id)); if (!it) return json(404, { error: 'line_not_found' });
        const was = Number(it.qty) || 0; if (q === was) return json(409, { error: 'same', qty: was });
        if (it.pulled) return json(409, { error: 'in_hub' });
        const so = mock.subOrders.find((x) => x.id === it.sub_order_id); const multi = !!so && so.woo_order_id !== o.id;
        if (!mock.pushEnabled) return json(200, { action, result: 'skipped', reason: 'push_disabled' });
        if (mock.wooDown) return json(502, { error: 'woo_error', step: 'qty' });
        const unit = was ? Number(it.total || 0) / was : 0; const lineTotal = Math.round(unit * q * 100) / 100;
        if (!multi) o.total = Number(o.total) - Number(it.total || 0) + lineTotal;
        it.qty = q; it.total = lineTotal;
        (mock.lineQtys = mock.lineQtys || []).push({ order_id: o.id, item_id: it.id, qty: q, by: u.email });
        return json(200, { action, result: 'ok', sub: multi ? so.woo_order_id : null, qty: q, line_total: lineTotal, total: multi ? null : Number(o.total).toFixed(2) });
      }
      // the owner 14 Nov: line_add — a product of the sub-order's maker on that sub-order only (the parent untouched, total null) or on
      // an order of one maker itself; a variable product without its variation → 409 need_variation with mock variations
      if (action === 'line_add') {
        const o = mock.orders.find((x) => x.id === Number(b.order_id) && !x.deleted_at); if (!o) return json(404, { error: 'order_not_found' });
        const q = b.qty, pr = b.price; if (!Number.isInteger(q) || q < 1 || q > 99 || typeof pr !== 'number' || pr < 0) return json(400, { error: 'bad_request' });
        if (['مكتمل', 'استرجاع', 'ملغي', 'فشل'].includes(o.status)) return json(409, { error: 'closed', status: o.status });
        const subs = mock.subOrders.filter((x) => x.order_id === o.id && x.woo_order_id !== o.id && x.woo_status !== 'trash');
        let so = null; if (subs.length) { so = subs.find((x) => x.woo_order_id === Number(b.sub_id)); if (!so) return json(b.sub_id == null ? 400 : 404, { error: b.sub_id == null ? 'bad_request' : 'sub_missing' }); if (['cancelled', 'refunded', 'completed'].includes(so.woo_status)) return json(409, { error: 'closed' }); }
        const maker = so ? so.vendor_id : (mock.orderItems.find((i) => i.order_id === o.id && !i.removed) || {}).vendor_id;
        const p = mock.products.find((x) => Number(x.id) === Number(b.product_id)); if (!p || p.trashed_at) return json(400, { error: 'bad_request', field: 'product' });
        if (!maker || p.vendor_id !== maker) return json(409, { error: 'other_maker' });
        if (!mock.pushEnabled) return json(200, { action, result: 'skipped', reason: 'push_disabled' });
        if (p.type === 'variable' && !b.variation_id) return json(409, { error: 'need_variation', variations: [{ id: Number(p.id) * 10 + 1, label: '40 سم', price: 300, sku: (p.sku || '') + '-40' }, { id: Number(p.id) * 10 + 2, label: '60 سم', price: 350, sku: (p.sku || '') + '-60' }] });
        if (mock.wooDown) return json(502, { error: 'woo_error', step: 'add' });
        const id = 990000 + (mock.lineAdds = mock.lineAdds || []).length; const total = Math.round(pr * q * 100) / 100;
        mock.orderItems.push({ id, order_id: o.id, sub_order_id: so ? so.id : (mock.orderItems.find((i) => i.order_id === o.id) || {}).sub_order_id ?? null, product_id: Number(p.id), sku: p.sku || null, name: p.name + (b.variation_id ? ' - ' + b.variation_id : ''), qty: q, total, vendor_id: maker, status: '', expected_at: null, comment: null, ready_at: null, waybill: null, pulled: false, ret: null, store: null, removed: false, updated_at: new Date().toISOString() });
        if (!so) o.total = Number(o.total) + total;
        mock.lineAdds.push({ order_id: o.id, sub_id: so ? so.woo_order_id : null, product_id: Number(p.id), variation_id: b.variation_id || null, qty: q, price: pr, by: u.email });
        return json(200, { action, result: 'ok', sub: so ? so.woo_order_id : null, line: { id, name: p.name, sku: p.sku || null, qty: q, total }, total: so ? null : Number(o.total).toFixed(2) });
      }
      if (action === 'suborder_status') {
        const o = mock.orders.find((x) => x.id === Number(b.order_id) && !x.deleted_at); if (!o) return json(404, { error: 'order_not_found' });
        if (Number(b.sub_id) === o.id) return json(400, { error: 'bad_request' });
        const so = mock.subOrders.find((x) => x.order_id === o.id && x.woo_order_id === Number(b.sub_id)); if (!so) return json(404, { error: 'sub_not_found' });
        if (!mock.statusMap.some((r) => r.woo_status && r.woo_status === b.status)) return json(400, { error: 'bad_status' });
        if (!mock.pushEnabled) return json(200, { action, result: 'skipped', reason: 'push_disabled' });
        if (mock.wooDown) return json(502, { error: 'woo_error' });
        const wasSo = so.woo_status; so.woo_status = b.status; (mock.subStatuses = mock.subStatuses || []).push({ order_id: o.id, sub_id: so.woo_order_id, status: b.status, by: u.email });
        if (b.status === 'cancelled' && wasSo !== 'cancelled') cancelLines((i) => i.sub_order_id === so.id); // 0094 sub_orders_cancel_lines
        return json(200, { action, result: 'ok', sub: so.woo_order_id, status: b.status });
      }
      if (action === 'order_trash') {
        const o = mock.orders.find((x) => x.id === Number(b.order_id) && !x.deleted_at);
        if (!o) return json(404, { error: 'order_not_found' });
        if (o.status !== 'ملغي') return json(200, { action, result: 'skipped', reason: 'not_cancelled', counts: { trashed: 0, already: 0 } });
        if (!mock.pushEnabled) return json(200, { action, result: 'skipped', reason: 'push_disabled', counts: { trashed: 0, already: 0 } });
        if (mock.wooDown) return json(502, { error: 'woo_error' });
        const subs = mock.subOrders.filter((x) => x.order_id === o.id).map((x) => x.woo_order_id);
        o.woo_status = 'trash'; mock.subOrders.forEach((x) => { if (x.order_id === o.id) x.woo_status = 'trash'; });
        mock.trashes.push({ order_id: o.id, sub_orders: subs, by: u.email });
        return json(200, { action, result: 'ok', counts: { trashed: 1 + subs.length, already: 0 } });
      }
      if (action === 'push_status') {
        const o = mock.orders.find((x) => x.id === Number(b.order_id));
        if (!o) return json(404, { error: 'order_not_found' });
        // outgoingWooStatus (woo-core): a both / from_system row with a slug; a from_woo row («فشل») is never pushed
        // 0095: an added status without a slug of its own goes out as its base's; the stored one = status_custom, else status
        const row0 = mock.statusMap.find((x) => x.system_status === b.status) || {};
        const row = row0.base && !row0.woo_status ? (mock.statusMap.find((x) => x.system_status === row0.base) || {}) : row0;
        const slug = row.woo_status && ['both', 'from_system'].includes(row.direction || 'both') ? row.woo_status : null;
        const reason = b.status !== (o.status_custom || o.status) ? 'stale' : !slug ? 'no_woo_status' : null;
        // the owner 11 Nov («زي الـ automation»): an order with Dokan sub-orders gets the status on each current one (the ones its live
        // lines point to), never the parent — recorded with subs
        const subs = reason ? [] : mock.subOrders.filter((x) => x.order_id === o.id && x.woo_order_id !== o.id && x.woo_status !== 'trash'
          && mock.orderItems.some((i) => i.order_id === o.id && !i.removed && i.sub_order_id === x.id));
        if (subs.length) {
          subs.forEach((x) => { x.woo_status = slug; }); const ids = subs.map((x) => x.woo_order_id);
          mock.pushes.push({ action, order_id: o.id, status: b.status, result: 'ok', subs: ids });
          return json(200, { action, result: 'ok', conflict: false, subs: ids, woo_status: slug, counts: { pushed: ids.length } });
        }
        if (!reason) o.woo_status = slug;
        mock.pushes.push({ action, order_id: o.id, status: b.status, result: reason ? 'skipped' : 'ok', ...(reason ? { reason } : {}) });
        return json(200, reason ? { action, result: 'skipped', reason, counts: { pushed: 0 } } : { action, result: 'ok', conflict: false, counts: { pushed: 1 } });
      }
      const hook = SUPABASE_URL + '/functions/v1/woo-webhook';
      // 'all' answers like woo-sync's pull(): each part's counts as its cursorPull / pullVendors return them (woo-write.js writeOrderPage)
      if (action === 'all') { mock.syncs.push({ action }); return json(200, { action, result: 'ok', counts: { vendors: { vendors: mock.vendors.length, pages: 1, done: true }, products: { products: mock.products.length, pages: 1, done: true }, orders: { orders: mock.orders.length, sub_orders: mock.subOrders.length, skipped: 0, conflicts: 0, pages: 1, done: true } } }); }
      // 'vendors' (plan 3.4 decision 10, «مزامنة دلوقتي»): mock.onVendorsSync(mock) plays the site's change and returns from_site
      if (action === 'vendors') {
        mock.syncs.push({ action });
        if (mock.wooDown) return json(502, { error: 'sync_failed', action, failed: ['vendors'], counts: {} });
        const fromSite = typeof mock.onVendorsSync === 'function' ? Number(mock.onVendorsSync(mock)) || 0 : 0;
        return json(200, { action, result: 'ok', counts: { vendors: { vendors: mock.vendors.length, from_site: fromSite, conflicts: 0, pushed: 0, push_failed: 0, push_refused: 0, push_held: 0, removed: 0, back: 0, pages: 1, done: true } } });
      }
      if (action === 'register_webhooks') {
        if (b.delivery_url !== undefined && b.delivery_url !== hook) return json(400, { error: 'delivery_url_mismatch' });
        mock.syncs.push({ action });
        const webhooks = ['order.created', 'order.updated', 'product.created', 'product.updated'].map((topic, i) => ({ id: 101 + i, name: 'ibtekr-ops:' + topic, topic, status: 'active', delivery_url: hook }));
        return json(200, { action, result: 'ok', counts: { created: 4, updated: 0, unchanged: 0 }, webhooks });
      }
      return json(400, { error: 'unknown_action' });
    }
    mock.unhandled.push(method + ' ' + path);
    return json(404, { message: 'not mocked: ' + method + ' ' + path });
  });
  };
  mock.attach = attach;
  await attach(page);
  return mock;
}
