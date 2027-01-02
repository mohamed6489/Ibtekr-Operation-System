// woo-sync: the backup sync, the status / store pushes and the webhook registration (deployed with verify_jwt false;
// it authenticates here). Auth: an X-Sync-Secret header (pg_cron, Task 7) must satisfy rpc('sync_secret_matches',
// { candidate }) → system mode; else a member's Authorization: Bearer <jwt> → a client with that token:
// push_status needs has_perm('orders.status') = 'F'; push_vendor needs is_admin() or has_perm('vendors.edit') = 'F' — or 'P' for the
// contact fields alone (phone, email, contact_name, address_parts, social: the columns the guard lets 'P' edit), the rate fields add sensitive.commission = 'F',
// the bank (phase 3.5) needs sensitive.vendor_bank = 'F' (alone it needs no vendors.edit)
// (and has_perm('sensitive.commission') = 'F' when `fields` name the commission); every other action is_admin();
// anything else → 401. Writes always go through the service client (deps.db). Body { action, ...args }:
//   'states'   wc/v3/data/countries/EG (one request) → its states[] { code, name } → woo_states on code: the site's
//              own governorate list (EG-01 …, not WooCommerce's EGALX …), shown by name for orders.customer_state.
//   'categories'  wc/v3/products/categories, page by page → woo_categories on id (the names behind the per-category
//              commission of phase 3.3).
//   'orders'   wc/v3/orders?after=2026-08-14T00:00:00&dates_are_gmt=true&modified_after={cursor}&orderby=id&order=asc&
//              status=any, page by page (100; at most 50 pages per run): parents + Dokan sub-orders; sync_state['orders'] =
//              { cursor, last_run, count, pages, done }, and its place while the window is not read to its end (cursorPull).
//   'vendors'  dokan/v1/stores → vendors on woo_vendor_id: a new store whole, an existing one through the snapshot
//              comparison of phase 3.3 (woo-write's store sync: the site's changes are written here, the pending
//              changes of the team are pushed in the same run when WOO_PUSH_ENABLED is 1, a change on both sides is
//              the site's with a conflict row). Counts: { vendors, from_site, conflicts, pushed, push_failed, pages, done }.
//   'products' wc/v3/products?modified_after={cursor} → products: the default language, then lang=ar, then status=trash, each with its
//              own cursor; once an hour a stretch of the numbers' check after them (hourlyCheck).
//   'all'      states, categories, vendors, orders, products (a failed part does not stop the next ones; states and
//              categories are cheap; orders come before the ~40 product pages so a first run that hits the gateway's
//              time limit has the orders already).
//   'push_status' { order_id, status }  refused as skipped/stale unless `status` is the order's stored status (the
//              adapter writes the row first, so a mismatch is a stale page); then skipped/push_disabled unless the
//              secret WOO_PUSH_ENABLED is exactly 1 (staging is a full copy of the shop: real customers' e-mails and
//              the Bosta integration fire on a status change), before any Woo call; the system status → its Woo
//              slug (outgoingWooStatus; none → skipped) → PUT
//              wc/v3/orders/{id}; "system wins": when Woo changed the status since our last sync, the push still goes
//              and a 'conflict' row is logged; orders.woo_status / woo_updated_at follow Woo's answer.
//              An order with Dokan sub-orders (several makers) — the owner 11 Nov, «زي الـ automation»: its parent is never written,
//              since Dokan deletes and recreates the sub-orders of a multi-vendor parent on any REST update of it (getdokan/dokan PR
//              #3454 — the numbers changed at every status change): PUT wc/v3/orders/{sub} { status } on each current sub-order
//              (currentSubOrders — the ones the order's live lines point to; trashed ones never), like the owner's n8n automation;
//              sub_orders.woo_status from each answer; a sub-order gone from the site is no failure (orderGone: 404 / 410, or
//              WooCommerce's 400 woocommerce_rest_shop_order_invalid_id to an update of an order it cannot load — what a sub-order
//              Dokan deleted in a re-split answers); any other failure → 502 after the rest; orders.woo_status stays the site's
//              parent. The same answer on a sub-order a member acts on alone (suborder_status, line_trash, line_qty, line_add) →
//              404 sub_gone, nothing written, logged skipped.
//   'order_trash' { order_id }  (phase 5.5 decision 10, the owner 2 Nov: «لما أحذفه يتحذف من الموقع») the cancelled order and its
//              Dokan sub-orders go to the site's trash: DELETE wc/v3/orders/{id} with no `force` (never deleted for good), the
//              sub-orders (sub_orders.woo_order_id) first, then the parent; 404 / 410 (already trashed) count as done. The order
//              must be «ملغي» in our database (else skipped/not_cancelled, no Woo call); WOO_PUSH_ENABLED gates it
//              (skipped/push_disabled). A member with has_perm('orders.status') = 'F' only — never the sync secret. The adapter
//              marks the order deleted (RPC order_delete) after this answers ok / skipped.
//   'suborder_trash' { order_id, sub_id, reason }  (phase 13 decision 54, the owner 10 Nov: «مسح الأوردر الفرعي … يتحذف من
//              الموقع ويتشال من الأوردر الأصلي») one Dokan sub-order (sub_orders.woo_order_id) of an order that is not «مكتمل» /
//              «استرجاع» goes to the site's trash (DELETE wc/v3/orders/{sub}, never `force`; 404 / 410 = done; sub_orders.woo_status
//              'trash'), and its lines leave the order here (removed + dropped_at — 0079 keeps them removed whatever the sync brings
//              back), the hub's reservations of those lines released (releaseLines). The parent on the site is never written (the owner
//              11 Nov, «زي الـ automation»: Dokan recreates the sub-orders of a parent updated through the API — PR #3454): it keeps
//              those lines and its total; the answer's total is null. The order's only sub-order → 409 only_sub (the page deletes the order instead). The same
//              two permissions as order_trash; never the sync secret; WOO_PUSH_ENABLED gates it (skipped/push_disabled — nothing
//              changes here either: the lines would come back with the next sync).
//   'line_trash' { order_id, item_id, reason }  (the owner 11 Nov — «امسح منتج بعينه من الاوردر») one product off an order that is not
//              «مكتمل» / «استرجاع»: its line off the maker's Dokan sub-order (GET, the one line of the same product — else 409 sub_line,
//              nothing written; product_id null — WooCommerce recalculates the sub-order), flagged here (removed + dropped_at, 0079), the
//              hub's hold of that line released; the parent on the site is never written (the owner 11 Nov, «زي الـ automation» — PR
//              #3454) and the answer's total is null. An order of one maker (no sub-order): the line off the order itself (PUT, mirrored,
//              its total — no sub-order for Dokan to recreate); a line of an order with sub-orders that points to none → 409 sub_line.
//              Its sub-order's last line → 409 only_in_sub; the order's last line → 409 only_line. Same
//              permissions as suborder_trash; never the sync secret; WOO_PUSH_ENABLED.
//   'suborder_status' { order_id, sub_id, status }  (the owner 11 Nov, option «أ» — this lifts «never writes a sub-order's status»
//              for this action only) a Dokan sub-order's own status on the site: a WooCommerce slug status_map knows, PUT
//              wc/v3/orders/{sub} { status }, the answer's status kept in sub_orders.woo_status (another answer → 502). The team's
//              own line status (order_items.status) is untouched. Same permissions; never the sync secret; WOO_PUSH_ENABLED.
//   'line_qty' { order_id, item_id, qty }  (the owner 14 Nov — «تعديل كمية في الصب اوردر الفرعي», up or down; a new WooCommerce write by
//              his decision) one product's quantity on an order that is not «مكتمل» / «استرجاع»: on the maker's Dokan sub-order (GET, the
//              line found like line_trash — else 409 sub_line; PUT { line_items: [{ id, quantity, subtotal, total }] }, the value = the
//              line's piece price × the new quantity, the answer checked — else 502 woo_kept_qty); the parent is never written (PR #3454),
//              the line stamped here (qty_set / total_set, 0091 — the sync keeps them) and sub_orders.total from the answer; the answer's
//              total is null. An order of one maker: the same on the order itself, mirrored from its answer (its total). qty an integer
//              1–99 (else 400); the same quantity → 409 same; a line pulled from the hub or with an open lot there → 409 in_hub. Same
//              permissions as line_trash; never the sync secret; WOO_PUSH_ENABLED.
//   'line_add' { order_id, sub_id?, product_id, variation_id?, qty, price }  (the owner 14 Nov — «زر اضافة منتج ف ال sub order», the price
//              typed by hand; a new WooCommerce write by his decision) a product of the sub-order's maker (the mirror, not trashed, not
//              the Arabic copy — else 400 field product; another maker → 409 other_maker) on an order not «مكتمل» / «استرجاع» /
//              «ملغي» / «فشل» (409 closed): an order with sub-orders → sub_id (one of its current sub-orders, not cancelled / refunded
//              / completed on the site) and PUT { line_items: [{ product_id, variation_id?, quantity, subtotal, total }] } on that
//              sub-order only (the parent never — PR #3454), the new line inserted here with added_at (0094) and sub_orders.total from
//              the answer; one maker → the order itself, mirrored from its answer. A variable product without variation_id → 409
//              need_variation with its variations (GET, read only). qty 1–99, price 0–1,000,000 per piece. Same permissions as
//              line_trash; never the sync secret; WOO_PUSH_ENABLED.
//   'vendor_store' { vendor_id, password, shop_url?, notify?, trusted?, featured? }  (the owner 11 Nov — «إضافة مبتكر» on the site)
//              a maker of ours without a store gets Dokan's «Add New Vendor»: POST dokan/v1/stores with his portal login, the
//              password the member typed (never stored nor logged), the shop URL, the row's store fields, the commission (admin
//              / sensitive.commission = F) and the bank (admin / sensitive.vendor_bank = F); then the row is linked to the new
//              store (woo_vendor_id, snapshot, mirrors) and his automatic brand tied to it. A taken login / e-mail links the
//              store with that e-mail when no maker of ours has it — after an earlier failed try for this maker, or by the admin
//              (else 409 store_unlinked). The admin or vendors.edit = F; never the sync secret; WOO_PUSH_ENABLED.
//   'push_vendor' { vendor_id, fields[] }  (phase 3.3, decision 4 b) fields ⊆ SYNC_FIELDS of woo-core (name, phone,
//              email, contact_name, address_parts, social, status, rate, category_rates, bank; anything else → 400). The
//              row is read from the database (never the body); a maker without woo_vendor_id → skipped/no_store; the
//              WOO_PUSH_ENABLED gate → skipped/push_disabled with the fields added to push_pending, before any Woo
//              call; a `#…` placeholder name is never sent (only that → skipped/placeholder); then one PUT
//              dokan/v1/stores/{id} with those fields only (toDokanStore). Success → woo_snapshot takes the site's
//              answer for the sent fields, woo_synced_at, push_pending minus them; the answer lists `accepted` and
//              `refused` (a field Dokan took vs one it silently kept — the acceptance check of decision 4 e). A
//              retryable failure (network, 5xx, 401 / 403 / 408 / 429) → the fields join push_pending, an out/vendor
//              error row, 502 { pending: true }; any other 4xx is the site's final answer → nothing pending, a
//              `refused` row + activity vendor.sync.refused, 502 { pending: false } (review I-3). A rate field whose
//              newest row is still future-dated is held pending (`held`; alone → skipped/future) until that day's
//              run (review I-2).
//   'accounts' (phase 4, decision 5)  read-only mirrors of the makers' Dokan accounts: dokan/v1/withdraw?status=all page by
//              page → dokan_withdrawals (id, store, amount, charge, receivable, status, method, created — never `details`
//              (the bank account), `ip` or `note`), then dokan/v1/stores/{id}/stats for the next ACCOUNTS_BATCH makers with a
//              store (sync_state['accounts'].offset goes round) → dokan_balances. Nothing is ever written to Dokan.
//   'thumbs' { urls: [1–12] }  (2026-11-15-comments.md decision 10) the site's own product photos as small base64 images,
//              for a report that goes out as a PDF / Excel — the browser cannot read them into a file (the site sends no CORS
//              header). A member with orders.view <> N or products.view <> N, never the sync secret. Only the site's uploads
//              (_shared/site-image.js), never a redirect; a photo that cannot be read is null. Reads only; nothing is logged.
//              whole: true (0290 — the search by a photo): 1–24 of them, each photo's copy at its own shape (never one cut square).
//   'product_photos' {}  (0290, 2026-12-23-product-photo-search.md) the addresses of the products' photos into the mirror for the rows no
//              pull read yet, 300 a call (GET only) → { read, down }. The admin or products.edit = F, never the sync secret.
//   'statement' { vendor_id, from, to }  (decision 6) the maker's Dokan statement for the range (at most 400 days),
//              read-only and not stored: rows { date, type, title, debit, credit, balance, ref } rebuilt from his own Dokan
//              rows (admin/report-logs + reports/withdraws — Safwat 20 Dec: vendor/reports/statement takes no vendor; see
//              statementRows), ref = the maker's order for dokan_orders; the balance read back from his Dokan balance now. A member
//              needs accounts.view <> N.
//   'withdraw_approve' { id }  (phase 4.1, the owner's one write from the accounts page) approves a Dokan withdraw request
//              that is pending in dokan_withdrawals and still pending on Dokan (GET, then PUT dokan/v1/withdraw/{id}
//              { status: 'approved' }; else skipped/stale and the mirror corrected); the maker's balance is read again.
//              WOO_PUSH_ENABLED gates it (skipped/push_disabled). The admin or has_perm('accounts.approve') = 'F' only —
//              never the sync secret. No amount, nothing of the bank details logged or stored (a reject is 'withdraw_reject').
//   'withdrawals' (phase 4.1, decision 12: «تحديث من Dokan»)  the withdraw-request half of 'accounts' on demand: dokan/v1/withdraw
//              ?status=all → dokan_withdrawals (the same allow-list), then every maker's balance (stores/{id}/stats, four at a
//              time — the owner 18 Nov), read-only on Dokan. A member needs accounts.view <> N (like 'statement').
//   'withdraw_reject' { id, note }  (the owner 18 Nov) rejects a pending Dokan withdraw request — PUT dokan/v1/withdraw/{id}
//              { status: 'cancelled', note } after the same GET as an approve; the same people and gates; the note (2–200, no <>)
//              goes to Dokan only, never to a log; the maker's balance is read again; nothing settles.
//   'carts'  (phase 12 T7, decisions 7 / 13)  the visitor's abandoned carts from the site's snippet (tools/wp-snippets/ibtekr-carts.php
//              over CartFlows' table) — GET ibtekr/v1/carts?hours=48 with the WC keys → cs_carts on cart_id (the phone and e-mail
//              the visitor typed, the total, the item count, the plugin's status and recovery link; never the contents). The snippet
//              not installed (404, or 401 invalid_username — the route unknown to WordPress) = ok with installed: false, no error
//              row. The cron woo-sync-carts (0062) ran it every 10 minutes — off since 0085 (the owner keeps the snippet off); by hand the admin.
//   'products' { full: true, dry?, page?, after? }  (24 Dec) the numbers of the site's products against the mirror's, both languages: what is
//              missing here or at another version comes in, what the site trashed or deleted leaves the register (checkProducts); dry
//              only counts. → counts { listed, missing by language and status, no_language (left out), changed, absent, pulled, trashed,
//              gone, failed, done, next }.
//   'product_get' { id }  (phase 5, decision 5) the product live + its Arabic translation's name / descriptions + its
//              variations, allow-listed (woo-products.js editView); products.view <> N.
//   'product_save' { id, fields, ar?, variations? } (products.edit = F) / 'products_batch' { update: [{ id, …fields }] } (≤ 100,
//              products.bulk = F): the allowed fields only (woo-products.js), PUT / batch `update` (never `delete`);
//              the Arabic translation gets its own fields + status / price / stock. WOO_PUSH_ENABLED gates them. Phase 5.1:
//              seo_title / seo_description (both languages) go as Rank Math's meta (toWoo) — the only meta written.
//   'products_trash' / 'products_restore' { ids } (≤ 100)  products.trash = F: DELETE with no query (the trash —
//              never `force`) / PUT status draft, on the product and its translation. WOO_PUSH_ENABLED gates them.
//              The product actions are a person's, never the sync secret's; the mirror follows WooCommerce's answers.
//   'studio_media' { batch_id, path, name }  products.add = F (the studio's three flows, 14 Nov): one batch photo to wp/v2/media under
//     the name the sheet's link carries; result.media / result.urls keep the site's id and link (studio_upload then uses them)
//   'studio_upload' { batch_id, index }  products.add = F (phase 5.2): one studio batch item, read from studio_batches
//              and allow-listed (woo-studio.js) → images to wp/v2/media, a draft product + variations, the Arabic translation
//              (WPML), the maker as author (PUT dokan/v1/products/{id} post_author); the result on the batch. 'category_create' { name_en, name_ar?,
//              parent? } products.add = F: a new category + its translation. WOO_PUSH_ENABLED gates both. 'studio_sheet' { url }
//              products.add = F (decision 13): the CSV of a Google Sheets link (published, or shared with anyone), read here —
//              Google answers it with no CORS after its redirect — from the URL built from the link's id (woo-studio.js
//              fetchSheetCsv); nothing is written or logged.
//   'product_images_add' { id, paths, first? }  products.edit = F (phase 5.4 T8): the images tool's results (bucket ai-images,
//              the member's own folder — the admin any) onto a site product: each downloaded and sent to wp/v2/media, then one
//              PUT with the product's current images + the new ones (first: ahead of them). WOO_PUSH_ENABLED gates it.
//     comments decision 55 (the owner 15 Nov — «اضافة صورة من الجهاز»): or images: [{ data: base64 }] (1–4, a PNG / JPEG / WebP of 3 MB
//     at most each, checked by its own bytes) — the member's own pictures from the product page, sent the same way.
//   'register_webhooks' { delivery_url? }  ensures one active `ibtekr-ops:<topic>` webhook per topic pointing at
//              {SUPABASE_URL}/functions/v1/woo-webhook; any other webhook on the site (n8n's) is never touched.
// Answer: 200 { action, result, counts, … } or 4xx / 5xx { error }. CORS for the browser's functions.invoke.
import { createClient } from 'npm:@supabase/supabase-js@2.118.0';
import { COUPON_PREFIX, couponPlan, isOurCoupon } from '../_shared/imagine.js';
import { START_DATE, SYNC_FIELDS, bankDigest, mapStore, newestChange, nextCursor, orNull, outgoingWooStatus, siteGmt, storeSnapshot, toDokanStore } from '../_shared/woo-core.js';
import { getState, logSync, logSyncMany, setState, upsertRows } from '../_shared/db.js';
import { BALANCE_STATUSES, makersOfOrder, readBalances as readDokanBalances } from '../_shared/dokan-balances.js';
import { dokanWithdraw, mapWithdrawal } from '../_shared/dokan-withdraw.js';
import { PAY_STATUSES, orderCreateInput, orderPayable, payUrl, wooOrderBody } from '../_shared/woo-order-create.js';
import { secretOf, vaultEnv } from '../_shared/secrets.js';
import { infoRun, moneyRun, trackRun } from '../_shared/bosta-track.ts';
import { pickupRun } from '../_shared/bosta-pickup.ts';
import { locationInputOf, locationBodyOf, BOSTA_API, BOSTA_MAX, bostaDone, BOSTA_V0, bostaKey, deliveryOf, createdOf, foundOf, trackingOf, updateOf, zonesOf, addressInputOf, siteAddressOf, BOSTA_EGYPT, editedOf, awbPath, awbOf, AWB_MAX, locationsOf, pickupInputOf, pickupAgainOf, pickupMadeWaybills, pickupDeliveryOf, pickupBodyOf, pickupMadeOf, orderIdsOf, shapeOf as bostaShape, factsOf as bostaFacts, hookUrlOf, LOC_ID, makerAddressOf, zoneNamesOf, makerLocationBodyOf, madeLocationIdOf, rowFromLocation, returnCreateOf, returnPlainOf, returnState, returnOf, returnIs, sendOptsOf, sendExtrasOf, shipTotalOf, openImagesOf, terminable, shipPlan, terminatePlan, SHIP_ON, stopWordOf, bostaCodeOf, wentOut, stopDue, stopRemember, stopPrune } from '../_shared/bosta.js';
import { isSingle, readStore, SINGLE_OFF_ACTIONS, STORE_FREE_ACTIONS, wooActive } from '../_shared/store/index.js';
import { actOf } from '../_shared/store/acts.js';
import { LIVE_FROM, isLegacy } from '../_shared/legacy.js';
import { RATE_BUSY, RATE_PATH, RATE_RUN, RATE_TRIES, askRow, phoneKey, rateBatches, rateBody, rateBusy, rateEntries, rateOf, ratePhone, ratePlan, ratesOf } from '../_shared/bosta-rate.js';
import { draftable, execRules, execStep, limitsOf, restorable, standing } from '../_shared/maker-exec.js';
import { ConfigError, WooError, errorText, makeScrubber, wooApi } from '../_shared/woo-api.js';
import { cleanHtml } from '../_shared/woo-products.js';
import { readStatement, statementRows } from '../_shared/dokan-statement.js';
import { makerMoneyActs } from '../_shared/maker-money.js';
import { AR_FIELDS, BATCH_FIELDS, EDIT_FIELDS, VARIATION_FIELDS, attrOptions, brandNamesOf, cleanFields, editView, imageSrcs, sameAttributes, sameOtherAttrs, sharedOf, styleUpdates, toWoo, variationView, withBrandAttr, withTermAttr } from '../_shared/woo-products.js';
import { STUDIO_ATTRS, VARIATION_GALLERY_KEY, buildStudio, fetchSheetCsv, matchWooBrand, siteStylesOnly, styleKey, styleTerms, wooBrandIds } from '../_shared/woo-studio.js';
import { duplicateAr, duplicatePayload, duplicateSku, duplicateVariation, variationSku } from '../_shared/woo-duplicate.js';
import { OWNED, siteQuantities, skuList } from '../_shared/woo-inventory.js';
import { STOCK_PUSH_MAX, stockPushPlan } from '../_shared/product-stock.js';
import { CART_HOURS, CART_PATH, cartRows } from '../_shared/woo-carts.js';
import { imageHosts, imageKind, siteImage, THUMBS_MAX, thumbCandidates, thumbUrls, WHOLE_MAX, wholeCandidates } from '../_shared/site-image.js';
import { CORE_CHECK, SYSTEM_FIELDS, coreLatest, wpStatus } from '../_shared/wp-updates.js';
import { STRATEGIES, psiUrl, speedPages, speedReport } from '../_shared/site-speed.js';
import { VENDOR_SYNC_COLUMNS, autoPullNewOrders, autoReleaseClosed, lettersOf, sizesOf, applyPushResult, mirrorGone, mirrorPayloads, mirrorVariationsOfProduct, effectiveRates, gmtIso, loadBanks, loadTree, logActivity, markPushPending, movedProducts, pushStoreFields, retryablePush, sameVersion, saveVendors, wooId, writeBrands, writeCategories, releaseLines, writeContext, writeOrderPage, writeOrders, writeProducts, writeStates } from '../_shared/woo-write.js';

// deno-lint-ignore no-explicit-any
type Db = any;
// deno-lint-ignore no-explicit-any
type Json = Record<string, any>;
export type Deps = { env: Record<string, string | undefined>; fetch: typeof fetch; db: Db; now: () => string; userDb?: (jwt: string) => Db; userId?: (jwt: string) => Promise<string | null> };
type Ctx = Awaited<ReturnType<typeof writeContext>>;
type Run = { db: Db; env: Deps['env']; woo: () => ReturnType<typeof wooApi>; ctx: () => Promise<Ctx>; kind: 'cron' | 'manual'; now: () => string; single?: boolean };

const ACTIONS = ['imagine_coupons', 'exec_tick', 'exec_resume', 'states', 'categories', 'orders', 'vendors', 'products', 'all', 'push_status', 'push_vendor', 'register_webhooks', 'probe_store', 'probe_dokan', 'accounts', 'statement', 'withdraw_approve', 'withdraw_reject', 'withdraw_create', 'withdrawals', 'style_create', 'style_update', 'order_trash', 'suborder_trash', 'line_trash', 'line_qty', 'line_add', 'suborder_status', 'order_create', 'order_pay_link',
  'vendor_photo', 'vendor_store', 'product_get', 'product_save', 'products_batch', 'products_style', 'products_vendor', 'products_trash', 'products_restore', 'studio_upload', 'studio_media', 'category_create', 'studio_sheet', 'product_images_add', 'inventory_push', 'product_duplicate', 'carts',
  'category_get', 'category_update', 'category_delete', 'category_order', 'thumbs', 'product_photos', 'styles', 'site_brands', 'brand_delete', 'wp_updates', 'site_speed', 'brand_site', 'vendor_delete', 'bosta_send', 'bosta_prep', 'bosta_cod', 'bosta_awb', 'bosta_locations', 'bosta_location_add', 'bosta_pickup', 'bosta_pickup_again', 'bosta_zones', 'order_address', 'vendor_address_bosta', 'vendor_address_update', 'vendor_address_delete', 'vendor_address_link', 'vendor_address_locations', 'legacy_report', 'legacy_import', 'bosta_probe', 'bosta_track', 'bosta_terminate', 'stock_push', 'collect', 'bosta_rates', 'bosta_rate', 'bosta_rate_probe', 'store_hub'];
// phase 5: the product actions a person runs (never the sync secret); phase 5.2: the studio's upload, a new category, a sheet link;
// phase 5.4: the images tool's results onto a product; B4 (11 Nov): the categories tab's read, edit and delete
const PRODUCT_ACTIONS = ['product_get', 'product_save', 'products_batch', 'products_style', 'products_vendor', 'products_trash', 'products_restore', 'studio_upload', 'studio_media', 'category_create', 'studio_sheet', 'style_create', 'style_update', 'product_images_add', 'inventory_push', 'product_duplicate',
  'category_get', 'category_update', 'category_delete', 'category_order', 'thumbs', 'product_photos', 'styles', 'site_brands', 'brand_delete'];
const PRODUCT_BATCH_MAX = 100;
// stats requests per run (one per maker, one after the other; the hourly cron goes round the list). 29 Dec: 50 of the 54 makers fell in
// one run and 4 in the next — the long one took 145 of the 150 seconds a run has on a slow hour of the site, or was cut with nothing kept
const ACCOUNTS_BATCH = 30;
const STATEMENT_MAX_DAYS = 400;
// SF-042: the actions that read and move the maker's money from our own book on `system`
const MAKER_MONEY_ACTIONS = ['accounts', 'withdrawals', 'statement', 'withdraw_create', 'withdraw_approve', 'withdraw_reject', 'collect'];
const STATEMENT_MAX_PAGES = 10;
const STATES_PATH = 'wc/v3/data/countries/EG'; // a wc/ path: the WC keys authenticate it
const CATEGORIES_PATH = 'wc/v3/products/categories';
const RATE_FIELDS = ['rate', 'category_rates'];
const CONTACT_PUSH_FIELDS = ['phone', 'email', 'contact_name', 'address_parts', 'social']; // what vendors.edit = 'P' may push (the guard's contact rule)
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const pushEnabled = (env: Deps['env']) => env.WOO_PUSH_ENABLED?.trim() === '1';
const TOPICS = ['order.created', 'order.updated', 'order.deleted', 'order.restored', 'product.created', 'product.updated']; // order.deleted / restored: 20 Nov — an order deleted on the site goes from the system too
const PREFIX = 'ibtekr-ops:';
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const isObj = (v: unknown): v is Json => v !== null && typeof v === 'object' && !Array.isArray(v);
const ms = (v: unknown) => { const t = Date.parse(gmtIso(v) ?? ''); return Number.isFinite(t) ? t : null; };
const ourUrl = (env: Deps['env']) => `${(env.SUPABASE_URL ?? '').trim().replace(/\/+$/, '')}/functions/v1/woo-webhook`;

// ---------------------------------------------------------------- auth

async function authorize(req: Request, deps: Deps, action: string, args: Json): Promise<'system' | 'member' | null> {
  const secret = req.headers.get('x-sync-secret');
  if (secret) {
    if (action === 'withdraw_approve' || action === 'withdraw_reject' || action === 'withdraw_create') return null; // a person approves / rejects / asks, never the cron / sync secret (phase 4.1; 0078)
    if (action === 'order_trash' || action === 'suborder_trash' || action === 'line_trash' || action === 'line_qty' || action === 'line_add' || action === 'suborder_status') return null; // a person deletes an order / a sub-order, never the cron / sync secret (phase 5.5 decision 10, phase 13 decision 54)
    if (action === 'order_create' || action === 'order_pay_link') return null; // a person makes an order from the chat (phase 13 T3)
    if (action === 'vendor_photo' || action === 'vendor_store' || action === 'brand_site' || action === 'vendor_delete') return null; // a person sets a maker's photo / makes his store / his brand on the site (phase 13 decision 51; 11 Nov; 16 Nov)
    if (PRODUCT_ACTIONS.includes(action)) return null; // a person edits products, never the cron / sync secret (phase 5)
    if (action === 'exec_resume') return null; // a person brings a maker's products back (0246); the cron only puts them to draft (exec_tick)
    if (action === 'wp_updates') return null; // a person checks the site's updates (comments decision 71)
    if (action === 'imagine_coupons') return null; // «تخيّل»: an editor's save puts the whole-look coupons on the site (decision 16)
    if (action === 'bosta_rate') return null; // 0284: a customer's one ask is a person's (the customer-service panel) — the poke / the pull run bosta_rates
    if (action === 'store_hub') return null; // SF-035: the hub's queue is the cron's and the trigger's, never a person's
    if (action === 'bosta_send' || action === 'bosta_prep' || action === 'bosta_awb' || action === 'bosta_locations' || action === 'bosta_location_add' || action === 'bosta_pickup' || action === 'bosta_pickup_again' || action === 'bosta_zones' || action === 'order_address' || action === 'bosta_terminate' || action.startsWith('vendor_address_')) return null; // a person sends orders to Bosta, prints, asks a pickup (the owner 19 Nov; 0144) — the cron only pushes the cash that is due (bosta_cod)
    const { data, error } = await deps.db.rpc('sync_secret_matches', { candidate: secret });
    return !error && data === true ? 'system' : null;
  }
  const jwt = /^Bearer\s+(\S+)$/i.exec(req.headers.get('authorization') ?? '')?.[1];
  if (!jwt || !deps.userDb) return null;
  const member = deps.userDb(jwt);
  const perm = async (key: string) => { const { data, error } = await member.rpc('has_perm', { key }); return !error && data === 'F'; };
  const admin = async () => { const { data, error } = await member.rpc('is_admin'); return !error && data === true; };
  if (action === 'push_status') return (await perm('orders.status')) ? 'member' : null;
  // phase 5.5 decision 10: the site trash needs the same two permissions RPC order_delete checks — orders.status = F and orders.view <> N
  if (action === 'order_trash' || action === 'suborder_trash' || action === 'line_trash' || action === 'line_qty' || action === 'line_add' || action === 'suborder_status') { if (!(await perm('orders.status'))) return null; const { data, error } = await member.rpc('has_perm', { key: 'orders.view' }); return !error && (data === 'F' || data === 'P') ? 'member' : null; }
  // the owner 19 Nov («ابعت لبوسطة» in the bulk bar): the same people who change an order's status — orders.status = F and orders.view <> N
  // the order's address (the owner 19 Nov): the areas list for whoever sees orders; the write for whoever edits orders (orders.edit F)
  if (action === 'bosta_probe' || action === 'bosta_track') return (await admin()) ? 'member' : null; // read only, shapes only (shipping plan task 1) — the admin or the sync secret
  // 0284 (Safwat 22 Dec): the customers' Bosta rates — the run and the check against the plugin (read only, no phone) are the admin's or the
  // sync secret's (the poke, the pull, a check through pg_net);
  // one customer's ask is for whoever sees «خدمة العملاء» (cs.view F / P), the panel that shows it
  if (action === 'bosta_rates' || action === 'bosta_rate_probe') return (await admin()) ? 'member' : null;
  if (action === 'bosta_rate') { if (await admin()) return 'member'; const { data, error } = await member.rpc('has_perm', { key: 'cs.view' }); return !error && (data === 'F' || data === 'P') ? 'member' : null; }
  // «عناوين المبتكر» (0281): the maker's addresses on Bosta — the admin or vendors.edit F / P (the contact rule), and seeing the makers
  const addrPerm = async () => { if (await admin()) return true; const { data, error } = await member.rpc('has_perm', { key: 'vendors.edit' }); return !error && (data === 'F' || data === 'P'); };
  if (action.startsWith('vendor_address_')) return (await addrPerm()) ? 'member' : null;
  if (action === 'bosta_zones') { if (await addrPerm()) return 'member'; const { data, error } = await member.rpc('has_perm', { key: 'orders.view' }); return !error && (data === 'F' || data === 'P') ? 'member' : null; }
  if (action === 'order_address') { const has = async (key: string) => { const { data, error } = await member.rpc('has_perm', { key }); return !error && (data === 'F' || data === 'P'); }; if (!(await admin()) && !(await has('orders.edit'))) return null; return (await has('orders.view')) ? 'member' : null; } // the address rule of the orders guard (0007): orders.edit ≠ N
  if (action === 'bosta_send' || action === 'bosta_prep' || action === 'bosta_pickup' || action === 'bosta_pickup_again' || action === 'bosta_locations' || action === 'bosta_location_add' || action === 'bosta_awb' || action === 'bosta_terminate') { if (!(await admin()) && !(await perm('orders.status'))) return null; const { data, error } = await member.rpc('has_perm', { key: 'orders.view' }); return !error && (data === 'F' || data === 'P') ? 'member' : null; }
  // 0144: the waybill carries the customer's whole phone, so it prints for those who ship (above, with bosta_send); the cash due goes
  // to Bosta for anyone who sees the orders (the server pushes only what its trigger marked — never an amount from the page)
  if (action === 'bosta_cod') { if (await admin()) return 'member'; const { data, error } = await member.rpc('has_perm', { key: 'orders.view' }); return !error && (data === 'F' || data === 'P') ? 'member' : null; }
  // phase 13 T3 (decision 7): an order from the customer-service chat and its pay link — the admin or orders.status = F
  if (action === 'order_create' || action === 'order_pay_link') return (await admin()) || (await perm('orders.status')) ? 'member' : null;
  if (action === 'statement' || action === 'withdrawals') { const { data, error } = await member.rpc('has_perm', { key: 'accounts.view' }); return !error && (data === 'F' || data === 'P') ? 'member' : null; }
  // comments decision 71: the site's WordPress / plugin updates for the developer's section — the admin or marketing.create = F
  if (action === 'wp_updates') return (await admin()) || (await perm('marketing.create')) ? 'member' : null;
  if (action === 'imagine_coupons') { if (await admin()) return 'member'; const { data, error } = await member.rpc('imagine_can_edit'); return !error && data === true ? 'member' : null; }
  // ش45 decision 1: the site's speed for the developer (Google PageSpeed, read only) — the same people; the daily cron by the sync secret
  if (action === 'site_speed') return (await admin()) || (await perm('marketing.create')) ? 'member' : null;
  // comments decision 10: the photos of a report's products — whoever sees the orders or the products
  if (action === 'thumbs') { for (const key of ['orders.view', 'products.view']) { const { data, error } = await member.rpc('has_perm', { key }); if (!error && (data === 'F' || data === 'P')) return 'member'; } return null; }
  // 0290: the products' photo addresses into the mirror (GET only) — the admin or products.edit = F, from the settings' «جهّز صور المنتجات»
  if (action === 'product_photos') return (await admin()) || (await perm('products.edit')) ? 'member' : null;
  // phase 4.1 (decision 1): approving a Dokan withdraw request — the admin or accounts.approve = F (has_perm carries aal2)
  if (action === 'withdraw_approve') return (await admin()) || (await perm('accounts.approve')) ? 'member' : null;
  // the owner 18 Nov: rejecting one — the same people
  if (action === 'withdraw_reject') return (await admin()) || (await perm('accounts.approve')) ? 'member' : null;
  // 0078 (the owner, 11 Nov — «تسوية دلوقتي»): a request for the maker's whole Dokan balance — the same people who approve one
  if (action === 'withdraw_create') return (await admin()) || (await perm('accounts.approve')) ? 'member' : null;
  // 0275: the collections of completed orders now (what the cron does every 5 minutes) — the same people; the server takes only what is due
  if (action === 'collect') return (await admin()) || (await perm('accounts.approve')) ? 'member' : null;
  // phase 5 (decision 5): reading a product live needs products.view <> N; editing products.edit = F; the trash products.trash = F
  if (action === 'product_get' || action === 'styles' || action === 'site_brands') { const { data, error } = await member.rpc('has_perm', { key: 'products.view' }); return !error && (data === 'F' || data === 'P') ? 'member' : null; }
  if (action === 'product_save' || action === 'product_images_add') return (await admin()) || (await perm('products.edit')) ? 'member' : null;
  if (action === 'products_batch' || action === 'products_vendor') return (await admin()) || (await perm('products.bulk')) ? 'member' : null; // the owner, 28 Oct: bulk edit is its own permission
  // ST33 (Safwat 30 Dec — the styles on 1,154 products; Claude's answer of 2 Jan 2027): writing a product's style is a bulk edit of the
  // catalogue, so the same key — a person, never the sync secret
  if (action === 'products_style') return (await admin()) || (await perm('products.bulk')) ? 'member' : null;
  if (action === 'products_trash' || action === 'products_restore') return (await admin()) || (await perm('products.trash')) ? 'member' : null;
  // phase 5.2 (decisions 7 / 8 / 13): the studio's upload, a new category and reading a sheet link need products.add = F
  if (action === 'studio_upload' || action === 'studio_media' || action === 'category_create' || action === 'studio_sheet') return (await admin()) || (await perm('products.add')) ? 'member' : null;
  // the owner 18 Nov: a style of the site added or renamed from the settings — the same people as the categories
  if (action === 'style_create' || action === 'style_update') return (await admin()) || (await perm('products.add')) ? 'member' : null;
  // B4 (the owner, 11 Nov): the categories tab — reading one for «تعديل», editing and deleting it — the same people who add one
  if (action === 'category_get' || action === 'category_update' || action === 'category_delete' || action === 'category_order') return (await admin()) || (await perm('products.add')) ? 'member' : null;
  // Safwat 21 Dec: a site brand deleted from «القوائم والحالات › براندات الموقع» — the same people as the categories (it goes for good)
  if (action === 'brand_delete') return (await admin()) || (await perm('products.add')) ? 'member' : null;
  // phase 12 T2 (decision 9): a copy of a product is a new product — products.add = F, like the studio
  if (action === 'product_duplicate') return (await admin()) || (await perm('products.add')) ? 'member' : null;
  // phase 7 (decision 1 c): the site quantity from the hub — the admin, or inventory.edit = F AND products.edit = F (a person, never the
  // sync secret): a lot's mode and SKU are the member's own input, so pushing needs the right that already sets a product's stock
  if (action === 'inventory_push') return (await admin()) || ((await perm('inventory.edit')) && (await perm('products.edit'))) ? 'member' : null;
  // Safwat 19 Dec (product stock stage 2, 0273): the real stock on the site — the person who switched it (the admin or products.edit = F)
  // writes now; the cron (the sync secret) every 5 minutes when something is due. The figure is the server's (product_stock_due), never the page's.
  if (action === 'stock_push') return (await admin()) || (await perm('products.edit')) ? 'member' : null;
  // phase 13 decision 51: the maker's photo (recorded, then set as the Dokan store's photo) — the admin or vendors.edit = F
  if (action === 'vendor_photo') return (await admin()) || (await perm('vendors.edit')) ? 'member' : null;
  if (action === 'brand_site') return (await admin()) || (await perm('vendors.edit')) ? 'member' : null; // the owner 16 Nov: the maker's brand on the site
  if (action === 'vendor_delete') return (await admin()) ? 'member' : null; // the owner 16 Nov: «حذف المبتكر» — the admin only
  // 0246 (Safwat 13 Dec): «رجّع المنتجات» after the execution limit — the people who edit a maker (or his products)
  if (action === 'exec_resume') return (await admin()) || (await perm('vendors.edit')) || (await perm('products.edit')) ? 'member' : null;
  // the owner, 11 Nov: a maker's store on the site — the people who add a maker (the commission and the bank follow their own rules inside)
  if (action === 'vendor_store') return (await admin()) || (await perm('vendors.edit')) ? 'member' : null;
  if (action === 'push_vendor') {
    if (await admin()) return 'member';
    const fields = Array.isArray(args.fields) ? args.fields : [];
    // phase 3.5 (decision 5): `bank` needs sensitive.vendor_bank = F (the rule that writes vendor_bank), whatever vendors.edit says
    if (fields.includes('bank') && !(await perm('sensitive.vendor_bank'))) return null;
    const store = fields.filter((f) => f !== 'bank');
    if (store.length) {
      const { data: edit, error: editErr } = await member.rpc('has_perm', { key: 'vendors.edit' });
      const level = editErr ? null : edit;
      const contactOnly = store.every((f) => CONTACT_PUSH_FIELDS.includes(f));
      if (level !== 'F' && !(level === 'P' && contactOnly)) return null;
    } else if (!fields.length) return null;
    return !fields.some((f) => RATE_FIELDS.includes(f)) || (await perm('sensitive.commission')) ? 'member' : null;
  }
  return (await admin()) ? 'member' : null;
}

// SF-035: the hub's queue — the store orders that asked for a pull or a release, taken once. The trigger on
// `shop_orders.hub_next` and the five-minute job both call it; the row is emptied after the run, so a second call does nothing.
async function storeHub(run: Run) {
  const { data: rows } = await run.db.from('shop_orders').select('order_id, hub_next')
    .in('hub_next', ['pull', 'release']).limit(20);
  const want = (rows ?? []) as Json[];
  if (!want.length) return json(200, { action: 'store_hub', result: 'ok', pulled: 0, released: 0 });
  const ids = want.map((r) => Number(r.order_id));
  const { data: orders } = await run.db.from('orders').select('id, number, status').in('id', ids);
  const { data: lines } = await run.db.from('order_items').select('id, order_id, sku').in('order_id', ids).eq('removed', false);
  const mapped = (order: Json) => ({
    order,
    items: ((lines ?? []) as Json[]).filter((i) => Number(i.order_id) === Number(order.id))
      .map((i) => ({ id: Number(i.id), sku: i.sku })),
  });
  const of = (kind: string) => ((orders ?? []) as Json[])
    .filter((o) => want.some((r) => Number(r.order_id) === Number(o.id) && r.hub_next === kind)).map(mapped);
  const ctx = await run.ctx();
  const pull = of('pull'), release = of('release');
  const pulled = pull.length ? await autoPullNewOrders(ctx, pull) : 0;
  const released = release.length ? await autoReleaseClosed(ctx, release) : 0;
  await run.db.from('shop_orders').update({ hub_next: null }).in('order_id', ids);
  return json(200, { action: 'store_hub', result: 'ok', pulled, released });
}

// ---------------------------------------------------------------- pulls

// What changed on `path` since sync_state[key].cursor, as one window: every page asks for the same modified_after, in the order of the ids —
// an order no two items share and no change moves (24 Dec, docs/superpowers/plans/2026-12-24-products-sync.md: sorted by the change itself,
// an item changed again while the pages were read pushed the ones after it back a place, over the edge of a page already read). The
// window's place { page, newest, from } is kept after a page that another follows, so a run that is cut (the 150 seconds, the site not
// answering) or stopped at 50 pages goes on in the next one — from a page back: what left the list meanwhile (trashed, a sub-order Dokan
// split again) moved the rest up. The cursor moves once the whole window was read (nextCursor). A quiet run writes nothing (usage plan
// decision 22: the four cursors wrote eight rows every 15 minutes for nothing; nothing reads their last_run / count / pages — the run's own
// counts go to woo_sync_log).
async function cursorPull(run: Run, key: string, path: string, query: Json, write: (page: Json[]) => Promise<Json>) {
  const ctx = await run.ctx();
  const prev = await getState(run.db, key);
  const cursor: string | null = prev.cursor ?? null;
  const open: Json | null = isObj(prev.window) && Number.isInteger(prev.window.page) && prev.window.page > 1 ? prev.window : null;
  const from: string = open?.from ?? run.now();
  let newest: string | null = open?.newest ?? null;
  let kept = open !== null;
  const totals: Json = {};
  let count = 0;
  const save = (value: Json) => setState(run.db, key, { last_run: run.now(), count, ...value }, run.now());
  const res = await ctx.woo.eachPage(path, { ...query, dates_are_gmt: 'true', orderby: 'id', order: 'asc', modified_after: siteGmt(cursor) ?? undefined }, async (page: Json[], n: number, more: boolean) => {
    for (const [k, v] of Object.entries(await write(page))) totals[k] = (totals[k] ?? 0) + v;
    count += page.length;
    newest = newestChange(newest, page);
    if (more) { await save({ cursor, pages: n, done: false, window: { page: n + 1, newest, from } }); kept = true; }
  }, { startPage: open ? open.page - 1 : 1 });
  if (res.done) {
    const next = nextCursor(cursor, newest, from);
    if (kept || next !== cursor || prev.done !== true) await save({ cursor: next, pages: res.pages, done: true });
  }
  return { ...totals, pages: res.pages, done: res.done };
}

const pullOrders = (run: Run) => run.ctx().then(async (ctx) => {
  const r = await cursorPull(run, 'orders', 'wc/v3/orders',
    { after: `${START_DATE}T00:00:00`, status: 'any' },
    (page) => writeOrderPage(ctx, page));
  let healed: number | string = 0;
  try { healed = await healOrders(run, ctx); } catch (e) { // the heal never fails the pull
    healed = 'error';
    await logSync(run.db, { kind: run.kind, direction: 'in', entity: 'orders', action: 'heal', result: 'error', detail: { error: errorText(e, ctx.woo.scrub) } }).catch(() => {});
  }
  let repushed: number | string = 0;
  try { repushed = await repushStatuses(run, ctx); } catch (e) { // nor does the repush
    repushed = 'error';
    await logSync(run.db, { kind: run.kind, direction: 'out', entity: 'orders', action: 'repush', result: 'error', detail: { error: errorText(e, ctx.woo.scrub) } }).catch(() => {});
  }
  return { ...r, healed, repushed };
});

// Safwat 15 Dec («بعت حالة السيستم للموقع» — 14 orders were one status here and another on the site): a member's status change whose
// push never went through stayed so for days — the site answered 522, or the API itself was down (13:06–13:10 Cairo that day) and the
// page's call never arrived — while the page told the member «المزامنة هتحاول تاني» and nothing did. Every orders pull now sends it again:
// the order's newest status change (order_events) is a member's (source 'user'), 10 minutes old at least and inside the last 7 days,
// with no push that went through since (woo_sync_log push ok / conflict); the order is not deleted nor archived, from LIVE_FROM; its
// status has a slug and the site (the order, or a current sub-order) still differs from it; and it was not tried in the last hour (a
// site that keeps refusing is asked once an hour, REPUSH_TRIES times at most). REPUSH_MAX orders a pull, the oldest change first,
// through pushStatus itself (its stale check, slug and sub-orders). A change the sync, the Airtable pull or a migration wrote is never
// pushed from here: the sub-orders of an order of several makers may differ on the site on purpose (one maker's part cancelled).
export const REPUSH_AFTER_MIN = 10, REPUSH_DAYS = 7, REPUSH_GAP_MIN = 60, REPUSH_TRIES = 6, REPUSH_MAX = 5;
async function repushStatuses(run: Run, ctx: Awaited<ReturnType<Run['ctx']>>): Promise<number> {
  if (!pushEnabled(run.env)) return 0;
  const now = Date.parse(run.now());
  const since = new Date(now - REPUSH_DAYS * 86400000).toISOString();
  const { data: evs, error: evErr } = await run.db.from('order_events').select('order_id, at, source').eq('kind', 'status').gte('at', since)
    .order('at', { ascending: false }).limit(3000);
  if (evErr) throw new Error(`order_events: ${evErr.message}`);
  const newest = new Map<number, { at: number; source: string }>();
  for (const e of (Array.isArray(evs) ? evs : []) as Json[]) {
    const id = wooId(e.order_id); const at = Date.parse(String(e.at ?? ''));
    if (id !== null && Number.isFinite(at) && !newest.has(id)) newest.set(id, { at, source: String(e.source ?? '') });
  }
  const due = [...newest].filter(([, e]) => e.source === 'user' && e.at <= now - REPUSH_AFTER_MIN * 60000).sort((a, b) => a[1].at - b[1].at);
  if (!due.length) return 0;
  const ids = due.map(([id]) => id);
  const { data: rows, error: oErr } = await run.db.from('orders').select('id, status, status_custom, woo_status, placed_at, archived_at, deleted_at').in('id', ids);
  if (oErr) throw new Error(`orders: ${oErr.message}`);
  const byId = new Map(((rows ?? []) as Json[]).map((o) => [Number(o.id), o]));
  const { data: logs, error: lErr } = await run.db.from('woo_sync_log').select('entity_id, action, result, at').eq('kind', 'push').eq('entity', 'order')
    .in('entity_id', ids.map(String)).gte('at', since);
  if (lErr) throw new Error(`woo_sync_log: ${lErr.message}`);
  const picks: { id: number; status: string }[] = [];
  for (const [id, e] of due) {
    const o = byId.get(id);
    if (!o || o.deleted_at || o.archived_at || isLegacy(o.placed_at)) continue;
    const status = String(o.status_custom || o.status || '');
    const slug = status ? outgoingWooStatus(status, ctx.statusMap) : null;
    if (!slug) continue;
    const tries = ((logs ?? []) as Json[]).filter((l) => String(l.entity_id) === String(id) && (l.action === 'status' || l.action === 'push_status') && Date.parse(String(l.at ?? '')) >= e.at);
    if (tries.some((l) => l.action === 'status' && (l.result === 'ok' || l.result === 'conflict'))) continue; // it went through
    if (tries.length >= REPUSH_TRIES || tries.some((l) => Date.parse(String(l.at ?? '')) > now - REPUSH_GAP_MIN * 60000)) continue;
    const subs = await currentSubOrders(run.db, id);
    if (!(subs.length ? subs.some((s) => s.status !== slug) : o.woo_status !== slug)) continue; // the site has it already
    picks.push({ id, status });
    if (picks.length >= REPUSH_MAX) break;
  }
  if (!picks.length) return 0;
  let pushed = 0; const failed: number[] = [];
  for (const p of picks) {
    try {
      const res = await pushStatus(run, { order_id: p.id, status: p.status });
      const body = await res.json().catch(() => ({}));
      if (res.ok && body?.result === 'ok') pushed += 1; else failed.push(p.id);
    } catch (e) { // logged as the page's push_status would be: one more try of this order
      failed.push(p.id);
      await logSync(run.db, { kind: 'push', direction: 'out', entity: 'order', entity_id: String(p.id), action: 'push_status', result: 'error', detail: { error: errorText(e, ctx.woo.scrub), repush: true } });
    }
  }
  await logSync(run.db, { kind: run.kind, direction: 'out', entity: 'orders', action: 'repush', result: failed.length ? 'error' : 'ok', detail: { asked: picks.map((p) => p.id), pushed, ...(failed.length ? { failed } : {}) } });
  return pushed;
}

// Safwat 14 Dec («فيه اوردر جه من غير اوردرات فرعية» — IB-184273): the site sent the new order twice in 3 s, both deliveries died
// mid-write («in progress» for good) after the order row and before its lines, and the cursor pull never read it again. Every orders
// pull now re-reads (GET only — nothing is written on the site) the orders of a delivery that stayed «in progress» past 10 minutes and
// the recent orders with no line at all, then writes them like a delivery would (lines, then the site's sub-orders of each).
export const HEAL_AFTER_MIN = 10, HEAL_DAYS = 3, HEAL_MAX = 20;
async function healOrders(run: Run, ctx: Awaited<ReturnType<Run['ctx']>>) {
  const now = Date.parse(run.now()); const older = new Date(now - HEAL_AFTER_MIN * 60000).toISOString(); const since = new Date(now - HEAL_DAYS * 86400000).toISOString();
  const { data: stuck } = await run.db.from('woo_webhook_events').select('id, resource_id').eq('status', 'error').like('error', 'in progress%')
    .in('topic', ['order.created', 'order.updated']).lte('received_at', older).gte('received_at', since).limit(HEAL_MAX);
  const { data: recent } = await run.db.from('orders').select('id').is('deleted_at', null).gte('placed_at', since).lte('placed_at', older).limit(500);
  const recentIds = (Array.isArray(recent) ? recent : []).map((o: Json) => Number(o.id));
  const withLines = new Set<number>();
  for (let i = 0; i < recentIds.length; i += 100) {
    const { data } = await run.db.from('order_items').select('order_id').in('order_id', recentIds.slice(i, i + 100));
    for (const x of Array.isArray(data) ? data : []) withLines.add(Number(x.order_id));
  }
  const ids = [...new Set([...(Array.isArray(stuck) ? stuck : []).map((e: Json) => Number(e.resource_id)), ...recentIds.filter((id) => !withLines.has(id))])]
    .filter((id) => Number.isInteger(id) && id > 0).slice(0, HEAL_MAX);
  if (!ids.length) return 0;
  const { data } = await ctx.woo.get('wc/v3/orders', { include: ids.join(','), per_page: HEAL_MAX, status: 'any' });
  const list = (Array.isArray(data) ? data : []).filter(isObj);
  await writeOrderPage(ctx, list);
  for (const o of list.filter((x) => !(Number(x.parent_id) > 0))) {
    const subs = (await ctx.woo.get('wc/v3/orders', { parent: wooId(o.id), per_page: 100, status: 'any' })).data;
    if (Array.isArray(subs) && subs.length) await writeOrderPage(ctx, subs);
  }
  const done = (Array.isArray(stuck) ? stuck : []).filter((e: Json) => list.some((o) => wooId(o.id) === Number(e.resource_id))).map((e: Json) => e.id);
  if (done.length) await run.db.from('woo_webhook_events').update({ status: 'ok', error: 'healed by the orders pull' }).in('id', done);
  await logSync(run.db, { kind: run.kind, direction: 'in', entity: 'orders', action: 'heal', result: 'ok', detail: { asked: ids.length, read: list.length, events: done.length } });
  return list.length;
}

// Products (phase 5, decision 4): the default language (en), then the Arabic translations (lang=ar) and the trash
// (status=trash, every language), each with its own cursor; only what the mirror does not hold at that version is written (movedProducts).
// The counts of the two extra pulls come back under ar / trash. Once an hour a stretch of the numbers' check comes after them.
async function pullProducts(run: Run) {
  const ctx = await run.ctx();
  // ميزانية واحدة لشغل المرآة كله في السحبة (60 ثانية): التعبئة — بما فيها طلبات تركيبات الـVariable — بعدها التركيبات اليومية، بعدها الكلمات
  const sfDeadline = (ms(run.now()) ?? 0) + SF_BUDGET_MS;
  (ctx as unknown as { sfDeadline?: number }).sfDeadline = sfDeadline;
  const write = async (page: Json[]) => { const r = await writeProducts(ctx, await movedProducts(ctx, page)); return { products: r.written.length, failed: r.failed }; };
  const en: Json = await cursorPull(run, 'products', 'wc/v3/products', {}, write);
  const ar: Json = await cursorPull(run, 'products_ar', 'wc/v3/products', { lang: 'ar' }, write);
  const trash: Json = await cursorPull(run, 'products_trash', 'wc/v3/products', { status: 'trash', lang: 'all' }, write);
  const { read: attrs } = await detailsBackfill(run);
  const sf = await mirrorBackfill(run, sfDeadline);
  const sfVars = await mirrorVariationsDaily(run, sfDeadline);
  const sfTerms = await mirrorTermsDaily(run, sfDeadline);
  const sfReviews = await mirrorReviewsDaily(run, sfDeadline);
  const check = en.done && ar.done && checkDue(run.now()) ? await hourlyCheck(run) : null;
  // مرآة الموقع بتظهر في الرد بس لما يكون فيها حاجة: تشغيلة مالهاش شغل في المرآة زي ما هي بالحرف
  const mirrorOut = { ...(sf.due || sf.read || sf.down ? { sf } : {}), ...(sfVars.skipped ? {} : { sf_vars: sfVars }), ...(sfTerms.skipped ? {} : { sf_terms: sfTerms }), ...(sfReviews.skipped ? {} : { sf_reviews: sfReviews }) };
  return { ...en, ar: ar.products ?? 0, ar_done: ar.done, trash: trash.products ?? 0, attrs, ...mirrorOut, failed: (en.failed ?? 0) + (ar.failed ?? 0) + (trash.failed ?? 0), ...(check ? { check } : {}) };
}

// SF-005: مرآة الموقع الجديد مرتين في اليوم — تركيبات كل منتج Variable (193 طلب، بالـcursor على التشغيلات: 60 منتج في التشغيلة
// واللي بعده من اللي وقف عنده)، وكلمات الموقع (12 تصنيف × لغتين، ≈45 طلب) مرة في اليوم. الحالتين بيتخطّوا لو الميجريشن لسه
// ما اتطبّقش، وما بيوقّفوش السحب.
const SF_VAR_KEY = 'sf_variations_daily';
const SF_TERMS_KEY = 'sf_terms_daily';
const SF_REVIEWS_KEY = 'sf_reviews_daily';
const SF_BUDGET_MS = 60_000; // ميزانية شغل المرآة كله في السحبة الواحدة (حد الـgateway 150 ثانية)
const sfStr = (v: unknown): string => (typeof v === 'string' ? v : '');
/** هل جداول المرآة موجودة؟ قراية واحدة في التشغيلة: قبل الميجريشن كل حاجة زي النهارده، من غير طلبات زيادة ولا سطور خطأ. */
async function mirrorReady(run: Run): Promise<boolean> {
  const held = run as unknown as { sfReady?: boolean };
  if (held.sfReady !== undefined) return held.sfReady;
  try { const { error } = await run.db.from('sf_products').select('product_id').limit(1); held.sfReady = !error; } catch { held.sfReady = false; }
  return held.sfReady;
}
const SF_VAR_BATCH = 60;
const DAY_MS = 24 * 60 * 60 * 1000;

async function mirrorVariationsDaily(run: Run, deadline: number): Promise<Json> {
  try {
    if (!(await mirrorReady(run))) return { skipped: true }; // قبل الميجريشن: ولا طلب زيادة ولا سطر خطأ
    const kept = await getState(run.db, SF_VAR_KEY);
    const began = ms(run.now()) ?? 0;
    if (kept.done && began - (ms(kept.done_at) ?? 0) < DAY_MS) return { skipped: true };
    const from = kept.done ? 0 : Number(kept.after ?? 0);
    const { data, error } = await run.db.from('products').select('id, type, lang').eq('type', 'variable').is('trashed_at', null).gt('id', from).order('id').limit(SF_VAR_BATCH);
    if (error || !Array.isArray(data)) return { skipped: true };
    const ctx = await run.ctx();
    let n = 0; let last = from; let cut = false;
    for (const r of data as Json[]) {
      const id = wooId(r.id); if (id === null) continue;
      if ((ms(run.now()) ?? 0) >= deadline) { cut = true; break; } // الوقت خلص: اللي ماتقراش لسه مطلوب، وبيرجع التشغيلة الجاية
      try { n += await mirrorVariationsOfProduct(ctx, id, r.lang); } catch (e) { // منتج واحد بيرجع غلط مايوقفش الباقي
        await logSync(run.db, { kind: run.kind, direction: 'in', entity: 'sf_variations', entity_id: String(id), action: 'daily', result: 'error', detail: { error: errorText(e, makeScrubber(run.env)) } });
      }
      last = id;
    }
    // خلصت = آخر دفعة اتقرت لآخر رقم فيها، مش «الدفعة أقصر من الحد» (الوقت ممكن يقطعها في نصها)
    const done = !cut && (data as Json[]).length < SF_VAR_BATCH;
    await setState(run.db, SF_VAR_KEY, done ? { done: true, done_at: run.now(), after: 0 } : { done: false, after: last }, run.now());
    if (n) await logSync(run.db, { kind: run.kind, direction: 'in', entity: 'sf_variations', action: 'daily', result: 'ok', detail: { rows: n, after: last, done } });
    return { rows: n, done };
  } catch (e) {
    await logSync(run.db, { kind: run.kind, direction: 'in', entity: 'sf_variations', action: 'daily', result: 'error', detail: { error: errorText(e, makeScrubber(run.env)) } });
    return { error: true };
  }
}

// كلمات الموقع: القسم والبراند والتاج وخصايصه، باللغتين — كل كلمة سطر في sf_terms بلغتها وبـslug ونظيرها في اللغة التانية. تُقرا مرة
// في اليوم: اللي اتغيّر بس بيتكتب، والكلمة اللي خرجت من لغتها بتتمسح من لغتها.
// SF-014 §3: تقييمات المنتجات، المقبولة بس — الاسم الأول من غير اسم العيلة، والكلام من غير تاجات، ومفيش إيميل خالص.
// اللي اتغيّر بس بيتكتب، والتقييم اللي مابقاش مقبول بيتمسح، ومابيتلمسش المخفي من اللوحة.
async function mirrorReviewsDaily(run: Run, deadline: number): Promise<Json> {
  try {
    if (!(await mirrorReady(run))) return { skipped: true }; // قبل الميجريشن: زي النهارده بالحرف
    const kept = await getState(run.db, SF_REVIEWS_KEY);
    if (kept.last_run && (ms(run.now()) ?? 0) - (ms(kept.last_run) ?? 0) < DAY_MS) return { skipped: true };
    const ctx = await run.ctx();
    const now = run.now();
    let rows = 0; let gone = 0; let failed = 0;
    const got = new Map<string, Json>();
    const read = ctx.woo.eachPage('wc/v3/products/reviews', { per_page: 100, status: 'approved' }, async (page: Json[]) => {
      for (const r of page.filter(isObj)) {
        const id = wooId(r.id); const pid = wooId(r.product_id); const rating = Number(r.rating);
        if (id === null || pid === null || !Number.isInteger(rating) || rating < 1 || rating > 5) continue;
        const who = lettersOf(sfStr(r.reviewer)).trim().split(/\s+/)[0] ?? '';
        got.set(String(id), {
          id, product_id: pid, rating,
          words: orNull(cleanHtml(sfStr(r.review)).slice(0, 2000)),
          name: orNull(who.slice(0, 40)),
          day: /^\d{4}-\d{2}-\d{2}/.test(sfStr(r.date_created)) ? sfStr(r.date_created).slice(0, 10) : null,
          updated_at: now,
        });
      }
    });
    try { if (!(await read).done) failed += 1; } catch (e) { if (!(e instanceof WooError)) throw e; failed += 1; }
    if ((ms(run.now()) ?? 0) >= deadline) return { cut: true, read: got.size }; // الوقت خلص: مفيش كتابة نصّها، والتشغيلة الجاية بتقرا من الأول
    const stored = new Map<string, Json>();
    for (let i = 0, more = true; more; i += 1000) {
      const { data: held, error } = await ctx.db.from('sf_reviews').select('id, rating, words, name, day').order('id').range(i, i + 999);
      if (error) { failed += 1; break; }
      for (const r of (held ?? []) as Json[]) stored.set(String(r.id), r);
      more = (held ?? []).length === 1000;
    }
    const changed = [...got.values()].filter((r) => {
      const h = stored.get(String(r.id));
      return !h || h.rating !== r.rating || (h.words ?? null) !== (r.words ?? null)
        || (h.name ?? null) !== (r.name ?? null) || (h.day ?? null) !== (r.day ?? null);
    });
    if (changed.length) {
      const { error } = await ctx.db.from('sf_reviews').upsert(changed, { onConflict: 'id' });
      if (error) failed += 1; else rows = changed.length;
    }
    const here = new Set(got.keys());
    const left = [...stored.keys()].filter((k) => !here.has(k)).map(Number);
    if (left.length) {
      const { error } = await ctx.db.from('sf_reviews').delete().in('id', left);
      if (error) failed += 1; else gone = left.length;
    }
    await setState(run.db, SF_REVIEWS_KEY, { last_run: now, rows, gone, failed }, now);
    await logSync(run.db, { kind: run.kind, direction: 'in', entity: 'sf_reviews', action: 'daily', result: failed ? 'error' : 'ok', detail: { read: got.size, rows, gone, failed } });
    return { read: got.size, rows, gone, failed };
  } catch (e) {
    await logSync(run.db, { kind: run.kind, direction: 'in', entity: 'sf_reviews', action: 'daily', result: 'error', detail: { error: errorText(e, makeScrubber(run.env)) } });
    return { error: true };
  }
}

async function mirrorTermsDaily(run: Run, deadline: number): Promise<Json> {
  try {
    if (!(await mirrorReady(run))) return { skipped: true }; // قبل الميجريشن: ولا طلب زيادة ولا سطر خطأ
    const kept = await getState(run.db, SF_TERMS_KEY);
    if (kept.last_run && (ms(run.now()) ?? 0) - (ms(kept.last_run) ?? 0) < DAY_MS) return { skipped: true };
    const ctx = await run.ctx();
    const paths: [string, string][] = [['product_cat', 'wc/v3/products/categories'], ['product_brand', 'wc/v3/products/brands'], ['product_tag', 'wc/v3/products/tags']];
    const attrs = (await ctx.woo.get('wc/v3/products/attributes', { per_page: 100 })).data;
    for (const a of (Array.isArray(attrs) ? attrs : []).filter(isObj)) {
      const slug = sfStr(a.slug); const id = wooId(a.id);
      if (slug && id !== null) paths.push([slug, `wc/v3/products/attributes/${id}/terms`]);
    }
    const now = run.now();
    let rows = 0; let gone = 0; let failed = 0;
    // منين نكمّل: (تصنيف، لغة) محفوظين، فوقف التشغيلة مايخليش الكلام يتقرا من الأول كل مرة
    const from = Number(kept.at ?? 0); const fromLang = kept.lang === 'ar' ? 1 : 0;
    let at = from; let langAt = fromLang;
    for (; at < paths.length; at += 1) {
      const [taxonomy, path] = paths[at];
      for (; langAt < 2; langAt += 1) {
        if ((ms(run.now()) ?? 0) >= deadline) { // الوقت خلص: المكان بيتحفظ، والباقي التشغيلة الجاية
          await setState(run.db, SF_TERMS_KEY, { last_run: null, at, lang: langAt === 1 ? 'ar' : 'en', rows, gone, failed }, now);
          await logSync(run.db, { kind: run.kind, direction: 'in', entity: 'sf_terms', action: 'daily', result: 'ok', detail: { at, lang: langAt, rows, gone, failed, cut: true } });
          return { at, rows, gone, failed, cut: true };
        }
        const lang = langAt === 0 ? 'en' as const : 'ar' as const;
        const got: Json[] = [];
        const read = ctx.woo.eachPage(path, { per_page: 100, lang }, async (page: Json[]) => {
          for (const t of page.filter(isObj)) {
            const id = wooId(t.id); const name = lettersOf(t.name).trim(); const slug = sfStr(t.slug);
            if (id === null || !name || !slug) continue;
            got.push({ taxonomy, term_id: id, lang, name, slug, parent_id: wooId(t.parent),
              twin_id: wooId(isObj(t.translations) ? t.translations[lang === 'ar' ? 'en' : 'ar'] : null),
              image: isObj(t.image) ? orNull(t.image.src) : null, image_set: isObj(t.image) ? sizesOf(t.image) : null,
              updated_at: now });
          }
        });
        // قايمة الموقع رفضها (الـclient بيرمي WooError) أو ماخلصتش: مابيتكتبش ولا بيتمسح منها حاجة النهارده، والباقي بيكمّل
        try { if (!(await read).done) { failed += 1; continue; } } catch (e) { if (!(e instanceof WooError)) throw e; failed += 1; continue; }
        // اللي اتغيّر بس: اللي عندنا في نفس التصنيف واللغة، ألف في القراية (الـAPI مابيرجّعش أكتر، والتاجات قربت منها)
        const stored = new Map<string, Json>(); let unread = false;
        for (let i = 0, more = true; more; i += 1000) {
          const { data: held, error: readErr } = await ctx.db.from('sf_terms').select('term_id, name, slug, parent_id, twin_id, image, image_set').eq('taxonomy', taxonomy).eq('lang', lang).order('term_id').range(i, i + 999);
          if (readErr) { unread = true; break; }
          for (const r of (held ?? []) as Json[]) stored.set(String(r.term_id), r);
          more = (held ?? []).length === 1000;
        }
        if (unread) { failed += 1; continue; }
        const changed = got.filter((r) => { const h = stored.get(String(r.term_id)); return !h || h.name !== r.name || h.slug !== r.slug || (h.parent_id ?? null) !== (r.parent_id ?? null) || (h.twin_id ?? null) !== (r.twin_id ?? null) || (h.image ?? null) !== (r.image ?? null) || (h.image_set ?? null) !== (r.image_set ?? null); });
        if (changed.length) {
          const { error } = await ctx.db.from('sf_terms').upsert(changed, { onConflict: 'taxonomy,term_id,lang' });
          if (error) { failed += 1; continue; }
          rows += changed.length;
        }
        // والكلمة اللي خرجت من لغتها: بأرقامها هي، من اللي قريته — مفيش «not in» بقايمة كل الأرقام، ومفيش طلب لو مفيش حاجة راحت
        const here = new Set(got.map((r) => String(r.term_id)));
        const left = [...stored.keys()].filter((k) => !here.has(k)).map(Number);
        if (left.length) {
          const { error: delErr } = await ctx.db.from('sf_terms').delete().eq('taxonomy', taxonomy).eq('lang', lang).in('term_id', left);
          if (delErr) { failed += 1; continue; }
          gone += left.length;
        }
      }
      langAt = 0; // التصنيف اللي بعده من الأول: إنجليزي، وبعده عربي
    }
    await setState(run.db, SF_TERMS_KEY, { last_run: now, rows, gone, failed }, now);
    await logSync(run.db, { kind: run.kind, direction: 'in', entity: 'sf_terms', action: 'daily', result: failed ? 'error' : 'ok', detail: { taxonomies: paths.length, rows, gone, failed } });
    return { taxonomies: paths.length, rows, gone, failed };
  } catch (e) {
    await logSync(run.db, { kind: run.kind, direction: 'in', entity: 'sf_terms', action: 'daily', result: 'error', detail: { error: errorText(e, makeScrubber(run.env)) } });
    return { error: true };
  }
}

// SF-005: الناقص في مرآة الموقع الجديد — sf_mirror_due(300) بتقول اللي مالوش صف أو إصداره على الموقع مختلف، وبيتقرا من الموقع
// بـinclude (100 في الطلب)، وبيتكتب في الجداول الجديدة بس: من غير ولا كتابة على `products`، فمافيش إشارة 0104 للصفحات المفتوحة.
// الميجريشن لسه ما اتطبّقش → الـrpc بيرجّع خطأ وبيتخطّى في سكوت (الكود ينشر قبل الميجريشن)، والموقع مش بيرد → down واللي بعده بكرة.
const SF_BACKFILL = 300;
async function mirrorBackfill(run: Run, deadline: number): Promise<{ due: number; read: number; down: boolean; gone?: number }> {
  if (!(await mirrorReady(run))) return { due: 0, read: 0, down: false };
  let due: Json[] = [];
  try {
    const { data, error } = await run.db.rpc('sf_mirror_due', { p_limit: SF_BACKFILL });
    if (error || !Array.isArray(data)) return { due: 0, read: 0, down: false };
    due = data as Json[];
  } catch { return { due: 0, read: 0, down: false }; }
  const ids = due.map((r: Json) => wooId(isObj(r) ? Object.values(r)[0] : r)).filter((x): x is number => x !== null);
  if (!ids.length) return { due: 0, read: 0, down: false };
  const ctx = await run.ctx();
  let n = 0; const gone: number[] = [];
  for (let i = 0; i < ids.length; i += 100) {
    if ((ms(run.now()) ?? 0) >= deadline) break; // الوقت خلص: الباقي في التشغيلة الجاية
    let r: Json;
    try { r = await ctx.woo.get('wc/v3/products', { include: ids.slice(i, i + 100).join(','), per_page: 100, status: 'any', lang: 'all' }); }
    catch (e) { if (e instanceof WooError) return { due: ids.length, read: n, down: true }; throw e; }
    if (!Array.isArray(r.data)) return { due: ids.length, read: n, down: true };
    const page: Json[] = r.data.filter(isObj);
    if (page.length) n += await mirrorPayloads(ctx, page);
    // رقم الموقع مابقاش يعرفه: صف برقمه وإصداره بس، عشان مايتسألش عنه تاني
    const got = new Set(page.map((p) => wooId(p.id)));
    gone.push(...ids.slice(i, i + 100).filter((id) => !got.has(id)));
  }
  if (gone.length) await mirrorGone(ctx, gone);
  return { due: ids.length, read: n, down: false, gone: gone.length };
}

// What the mirror gained after its rows were written — «التفاصيل» of the products (attrs: 0221, Safwat 5 Dec) and their photos (photos:
// 0290, Safwat 22 Dec): the rows no pull wrote since (the column null) read again by their ids, DETAILS_BACKFILL a run (both languages,
// any status but the trash — GET only), so they come in by themselves over the next runs; one read brings both. An id the site no longer
// returns is marked read (none) so it is not asked again. Before a column is there it asks nothing for it; the site not answering stops it
// there (nothing marked, the pull not failed — the next run asks again). → how many rows it read, and whether the site stopped answering.
const DETAILS_BACKFILL = 300;
const READ_NONE: Json = { photos: [], attrs: {} };
async function detailsBackfill(run: Run): Promise<{ read: number; down: boolean }> {
  let n = 0;
  for (const col of ['photos', 'attrs']) {
    if (n >= DETAILS_BACKFILL) break;
    const { data, error } = await run.db.from('products').select('id').is(col, null).is('trashed_at', null).order('id', { ascending: true }).limit(DETAILS_BACKFILL - n);
    if (error || !Array.isArray(data) || !data.length) continue;
    const ctx = await run.ctx();
    for (let i = 0; i < data.length; i += 100) {
      const ids = data.slice(i, i + 100).map((r: Json) => wooId(r.id)).filter((x: number | null): x is number => x !== null);
      if (!ids.length) continue;
      let r: Json;
      try { r = await ctx.woo.get('wc/v3/products', { include: ids.join(','), per_page: 100, status: 'any', lang: 'all' }); } catch (e) { if (e instanceof WooError) return { read: n, down: true }; throw e; }
      if (!Array.isArray(r.data)) return { read: n, down: true };
      const page: Json[] = r.data.filter(isObj);
      if (page.length) n += (await writeProducts(ctx, page)).written.length;
      const got = new Set(page.map((p) => wooId(p.id)));
      const gone = ids.filter((id) => !got.has(id));
      if (gone.length) for (const c of Object.keys(READ_NONE)) await run.db.from('products').update({ [c]: READ_NONE[c] }).in('id', gone).is(c, null);
    }
  }
  return { read: n, down: false };
}

// product_photos {} (0290): the same read now, a run of it a call — «جهّز صور المنتجات» in the settings asks till none is left (it counts
// them itself: product_photos_state), instead of waiting for the pulls. → { read, down (the site stopped answering) }
async function productPhotos(run: Run): Promise<Response> {
  return json(200, { action: 'product_photos', result: 'ok', ...(await detailsBackfill(run)) });
}

// The numbers' check: the site's products against the mirror's, whatever made one fall — a webhook that never came, a change no cursor saw,
// a trash or a deletion nobody told (24 Dec, Safwat's 396 products that sold on the site and were not here: 2026-12-24-products-sync.md).
// A stretch = CHECK_PAGES pages of the site's list from `at`: the ids alone (_fields; both languages, any status but the trash, in the
// order of the ids), and the mirror's rows of the same ids in one read. Only a product the mirror lacks, or holds at another version, is
// read whole and written. One the mirror holds and the list does not is asked for by its own number (ABSENT_MAX a stretch, the rest in the
// next round): in the trash, or changed since → as the site says; the site knows no such product → `trash` here too, so it leaves the
// register — never on a list's word alone. A variation is no product of the list. `dry` counts and writes nothing.
// A product WPML gave no language (24 Dec: 39 published and 47 drafts, old Arabic copies) is «published» in WooCommerce's own admin, in no
// list of the shop, and «page not found» to a customer who opens it: one the mirror lacks is counted (no_language) and stays out — the
// customers' auto-reply, «تخيّل» and the maker portal hand out the link of any published product they find here. It comes in the day it has
// a language. A shop with no languages names none for any product: there they all come in.
const CHECK_KEY = 'products_full'; // sync_state: { page, after: the last id checked, last_run } — where the next stretch starts
const CHECK_PAGES = 4;
const ABSENT_MAX = 20;
type Spot = { page: number; after: number };
type Check = { listed: number; missing: Record<string, number>; no_language: number; changed: number; absent: number; pulled: number; trashed: number; gone: number[]; failed: number };
const checkOf = (listed = 0): Check => ({ listed, missing: {}, no_language: 0, changed: 0, absent: 0, pulled: 0, trashed: 0, gone: [], failed: 0 });
const spotOf = (v: Json): Spot => (Number.isInteger(v?.page) && v.page > 1 && Number.isInteger(v?.after) && v.after > 0 ? { page: v.page, after: v.after } : { page: 1, after: 0 });

async function checkProducts(run: Run, at: Spot, dry: boolean): Promise<{ counts: Check; next: Spot; done: boolean }> {
  const ctx = await run.ctx();
  const listed = new Map<number, Json>();
  const res = await ctx.woo.eachPage('wc/v3/products', { status: 'any', lang: 'all', orderby: 'id', order: 'asc', _fields: 'id,status,lang,date_modified_gmt' }, (page: Json[]) => {
    for (const p of page.filter(isObj)) { const id = wooId(p.id); if (id !== null && id > at.after) listed.set(id, p); }
  }, { startPage: at.page, maxPages: CHECK_PAGES });
  const last = Math.max(at.after, ...listed.keys());

  const held = new Map<number, Json>();
  for (let from = 0, more = true; more; from += 1000) {
    let q = run.db.from('products').select('id, status, type, woo_modified_at, trashed_at').gt('id', at.after);
    if (!res.done) q = q.lte('id', last); // the list's last stretch: every row above it too
    const { data, error } = await q.order('id', { ascending: true }).range(from, from + 999);
    if (error) throw new Error(`products: ${error.message}`);
    for (const r of (data ?? []) as Json[]) held.set(Number(r.id), r);
    more = (data ?? []).length === 1000;
  }

  const counts = checkOf(listed.size);
  const languages = [...listed.values()].some((p) => p.lang) || (await run.db.from('products').select('id').not('lang', 'is', null).limit(1)).data?.length > 0;
  const moved: number[] = [];
  for (const [id, p] of listed) {
    if (sameVersion(held.get(id), p)) continue;
    if (held.has(id)) counts.changed += 1;
    else if (languages && !p.lang) { counts.no_language += 1; continue; }
    else { const kind = [p.lang, p.status].filter(Boolean).join(' '); counts.missing[kind] = (counts.missing[kind] ?? 0) + 1; } // 'en publish', 'ar draft' …
    moved.push(id);
  }
  const whole: Json[] = []; // the products to write
  for (let i = 0; !dry && i < moved.length; i += 100) {
    const { data } = await ctx.woo.get('wc/v3/products', { include: moved.slice(i, i + 100).join(','), per_page: 100, status: 'any', lang: 'all' });
    if (!Array.isArray(data)) throw new WooError(200, 'GET wc/v3/products', 'expected a JSON array');
    whole.push(...data.filter(isObj));
  }
  const absent = [...held].filter(([id, r]) => !listed.has(id) && !r.trashed_at && r.type !== 'variation');
  counts.absent = absent.length;
  for (const [id, row] of absent.slice(0, ABSENT_MAX)) {
    let p: Json;
    try { p = (await ctx.woo.get(`wc/v3/products/${id}`)).data; } catch (e) {
      if (wooCode(e) !== 'woocommerce_rest_product_invalid_id') throw e; // the site did not answer the question
      counts.gone.push(id);
      continue;
    }
    if (!isObj(p) || wooId(p.id) !== id || sameVersion(row, p)) continue; // it is there: it only moved to another page meanwhile
    if (p.status === 'trash') counts.trashed += 1;
    whole.push(p);
  }

  if (!dry) { // written in one go: every statement on the table makes the open pages read their products again
    const r = await writeProducts(ctx, whole);
    counts.pulled = r.written.length; counts.failed = r.failed;
    if (counts.gone.length) {
      const { error } = await run.db.from('products').update({ status: 'trash', trashed_at: run.now() }).in('id', counts.gone);
      if (error) throw new Error(`products: ${error.message}`);
    }
  }
  return { counts, next: res.done ? { page: 1, after: 0 } : { page: res.pages + 1, after: last }, done: res.done };
}

// 'products' { full: true, dry?, page?, after? } — the check by hand: stretch after stretch from the first (or from { page, after }) until
// the list ends or FULL_BUDGET_MS is passed (the gateway gives up at 150 s) — then `next` is where to call it again from. dry: true only
// counts: what is missing by language and status, before anything comes in.
const FULL_BUDGET_MS = 60_000;
async function fullProducts(run: Run, args: Json) {
  const dry = args.dry === true, began = ms(run.now()) ?? 0;
  const sum = checkOf();
  let at = spotOf(args), done = false;
  do {
    const r = await checkProducts(run, at, dry);
    for (const k of ['listed', 'no_language', 'changed', 'absent', 'pulled', 'trashed', 'failed'] as const) sum[k] += r.counts[k];
    for (const [k, n] of Object.entries(r.counts.missing)) sum.missing[k] = (sum.missing[k] ?? 0) + n;
    sum.gone.push(...r.counts.gone);
    ({ next: at, done } = r);
    if (!dry) await setState(run.db, CHECK_KEY, { ...at, last_run: run.now() }, run.now());
  } while (!done && (ms(run.now()) ?? 0) - began < FULL_BUDGET_MS);
  const detail = { ...sum, done, ...(done ? {} : { next: at }) };
  if (!dry) await logSync(run.db, { kind: run.kind, direction: 'in', entity: 'products', action: 'full', result: 'ok', detail });
  return json(200, { action: 'products', result: 'ok', full: true, ...(dry ? { dry } : {}), counts: detail });
}

// The same check by itself: a stretch an hour, after the pulls of the hour's second quarter (the other crons crowd the first) — ≈ 80 pages
// of ids, so every product is looked at about once a day for four small requests an hour. It begins once a person ran the check
// (fullProducts keeps its place): the owner hears the number before anything comes in, and a deploy alone brings nothing. It never fails
// the pull, and has a row of its own in the log only when it brought or marked something.
const checkDue = (now: string) => Math.floor(new Date(now).getUTCMinutes() / 15) === 1;
async function hourlyCheck(run: Run): Promise<Json | 'error' | null> {
  const entry = { kind: run.kind, direction: 'in', entity: 'products', action: 'check' };
  try {
    const kept = await getState(run.db, CHECK_KEY);
    if (!kept.page) return null;
    const { counts, next } = await checkProducts(run, spotOf(kept), false);
    await setState(run.db, CHECK_KEY, { ...next, last_run: run.now() }, run.now());
    if (counts.pulled || counts.failed || counts.gone.length) await logSync(run.db, { ...entry, result: 'ok', detail: counts });
    return { listed: counts.listed, pulled: counts.pulled, gone: counts.gone.length };
  } catch (e) {
    await logSync(run.db, { ...entry, result: 'error', detail: { error: errorText(e, makeScrubber(run.env)) } });
    return 'error';
  }
}

async function pullVendors(run: Run) {
  const ctx = await run.ctx();
  let vendors = 0;
  const res = await ctx.woo.eachPage('dokan/v1/stores', {}, async (stores: Json[]) => { vendors += await saveVendors(ctx, stores.filter(isObj).map(mapStore)); });
  // the owner (2 Nov): a store gone from the site → its maker is marked here (site_removed_at, the status inactive) — never
  // deleted: orders, the accounts and the brands' history point at it; the admin removes it from the drawer. Back on the site →
  // the mark lifts. Only after a complete run that saw at least one store (a bad answer must not mark everyone).
  const removed: string[] = []; const back: string[] = [];
  if (res.done && ctx.vendors.size) {
    for (let from = 0; ; from += 1000) {
      const { data, error } = await run.db.from('vendors').select('id, woo_vendor_id, site_removed_at').order('id').range(from, from + 999);
      if (error) throw new Error(`vendors: ${error.message}`);
      const rows = (data ?? []) as Json[];
      for (const v of rows) {
        const w = wooId(v.woo_vendor_id); if (w === null) continue;
        if (!ctx.vendors.has(w) && !v.site_removed_at) removed.push(String(v.id));
        else if (ctx.vendors.has(w) && v.site_removed_at) back.push(String(v.id));
      }
      if (rows.length < 1000) break;
    }
    if (removed.length) await run.db.from('vendors').update({ site_removed_at: run.now(), status: 'inactive' }).in('id', removed);
    if (back.length) await run.db.from('vendors').update({ site_removed_at: null }).in('id', back);
  }
  return { vendors, ...ctx.vendorSync, removed: removed.length, back: back.length, pages: res.pages, done: res.done };
}

// The site's product categories, page by page (wc/: the WC keys), upserted on id; nothing is deleted.
async function pullCategories(run: Run) {
  const ctx = await run.ctx();
  const totals = { categories: 0, skipped: 0, failed: 0 };
  const res = await ctx.woo.eachPage(CATEGORIES_PATH, {}, async (page: Json[]) => {
    const r = await writeCategories(ctx, page, true); // usage plan decision 19: only the categories the site changed are written
    totals.categories += r.written.length; totals.skipped += r.skipped; totals.failed += r.failed;
  });
  // phase 5 (decision 6): the site's WooCommerce Brands the same way (a site without the Brands plugin answers 404: none)
  let brands = 0;
  try {
    await ctx.woo.eachPage('wc/v3/products/brands', {}, async (page: Json[]) => { const r = await writeBrands(ctx, page, true); brands += r.written.length; totals.failed += r.failed; });
  } catch (e) { if (!(e instanceof WooError && e.status === 404)) throw e; }
  return { ...totals, brands, pages: res.pages, done: res.done };
}

// The site's governorates: one GET; an answer without a states array is an upstream error (nothing written).
async function pullStates(run: Run) {
  const ctx = await run.ctx();
  const { data } = await ctx.woo.get(STATES_PATH);
  if (!isObj(data) || !Array.isArray(data.states)) throw new WooError(200, `GET ${STATES_PATH}`, 'expected an object with a states array');
  const r = await writeStates(ctx, data.states);
  return { states: r.written.length, skipped: r.skipped, failed: r.failed };
}

// 'all' runs them in this order: the governorate names (one request), the category names (a few pages), the makers
// (lines and products link to them), then orders, then products.
const PULLS: Record<string, (run: Run) => Promise<Json>> = { states: pullStates, categories: pullCategories, vendors: pullVendors, orders: pullOrders, products: pullProducts };

// One pull or 'all'; every part has its own woo_sync_log row (ok with the counts, or error with scrubbed text). The rows go in one
// insert at the end (usage plan decision 22 — 'all' wrote five every 15 minutes), each `at` its part's own end, a millisecond apart at
// least, so «the last three 'in' rows» (notify, settings-admin, the auto-reply) still read them in the parts' order.
async function pull(run: Run, action: string) {
  const counts: Json = {};
  const failed: string[] = [];
  const rows: Json[] = [];
  let last = 0;
  const note = (row: Json) => {
    let t = Date.parse(run.now());
    if (!Number.isFinite(t) || t <= last) t = last + 1;
    last = t;
    rows.push({ kind: run.kind, direction: 'in', action: 'sync', ...row, at: new Date(t).toISOString() });
  };
  let upstream = false;
  try {
    for (const part of action === 'all' ? Object.keys(PULLS) : [action]) {
      if (run.single && part === 'vendors') { counts[part] = { skipped: 'single_mode' }; continue; } // single-seller mode: no Dokan stores
      try {
        counts[part] = await PULLS[part](run);
        note({ entity: part, result: 'ok', detail: counts[part] });
      } catch (e) {
        failed.push(part);
        upstream ||= e instanceof WooError;
        note({ entity: part, result: 'error', detail: { error: errorText(e, makeScrubber(run.env)) } });
        if (e instanceof ConfigError) return json(500, { error: 'not_configured' });
      }
    }
  } finally {
    await logSyncMany(run.db, rows);
  }
  if (failed.length) return json(upstream ? 502 : 500, { error: 'sync_failed', action, failed, counts });
  return json(200, { action, result: 'ok', counts });
}

// ---------------------------------------------------------------- push_status

async function pushStatus(run: Run, args: Json) {
  const id = wooId(args.order_id);
  const status = typeof args.status === 'string' ? args.status.trim() : '';
  if (id === null || !status) return json(400, { error: 'bad_request' });
  const { data: order, error } = await run.db.from('orders').select('id, status, status_custom, woo_status, woo_updated_at').eq('id', id).maybeSingle();
  if (error) throw new Error(`orders: ${error.message}`);
  if (!order) return json(404, { error: 'order_not_found' });
  const entry = { kind: 'push', direction: 'out', entity: 'order', entity_id: String(id), action: 'status' };
  const skip = async (reason: string, extra: Json = {}) => {
    await logSync(run.db, { ...entry, result: 'skipped', detail: { status, reason, ...extra } });
    return json(200, { action: 'push_status', result: 'skipped', reason, counts: { pushed: 0 } });
  };
  const current = order.status_custom || order.status; // 0095: an added status is pushed by its own row
  if (status !== current) return await skip('stale', { current });
  // The guard sits after the stale check and before the status_map read and any Woo client or call.
  if (!pushEnabled(run.env)) return await skip('push_disabled');
  const ctx = await run.ctx();
  const slug = outgoingWooStatus(status, ctx.statusMap);
  if (!slug) return await skip('no_woo_status');
  // An order with Dokan sub-orders: the status goes to each sub-order, never the parent (the owner 11 Nov — Dokan PR #3454).
  const subs = await currentSubOrders(run.db, id);
  if (subs.length) return await pushSubStatuses(run, ctx.woo, entry, status, slug, subs);
  // Conflict: WooCommerce changed the status after the version we last stored (neither ours nor the one pushed).
  const before = (await ctx.woo.get(`wc/v3/orders/${id}`)).data ?? {};
  const newer = (ms(before.date_modified_gmt) ?? 0) > (ms(order.woo_updated_at) ?? Infinity);
  const conflict = newer && before.status !== order.woo_status && before.status !== slug;
  const after = (await ctx.woo.put(`wc/v3/orders/${id}`, { status: slug })).data ?? {};
  const patch = { woo_status: typeof after.status === 'string' ? after.status : slug, woo_updated_at: gmtIso(after.date_modified_gmt) ?? order.woo_updated_at };
  const upd = await run.db.from('orders').update(patch).eq('id', id);
  if (upd.error) throw new Error(`orders: ${upd.error.message}`);
  await logSync(run.db, { ...entry, result: conflict ? 'conflict' : 'ok', detail: { status, woo_status: patch.woo_status, ...(conflict ? { woo_before: before.status ?? null } : {}) } });
  if (movesBalance(typeof before.status === 'string' ? before.status : order.woo_status, patch.woo_status)) await balancesAfterPush(run, [id]);
  return json(200, { action: 'push_status', result: 'ok', conflict, counts: { pushed: 1 } });
}

// Safwat 29 Dec («الرصيد بتاع المبتكر في صفحة الحسابات مش مطابق لرصيد بوابة المبتكر» — vendor test, IB-184421 made «مكتمل» from
// the system): Dokan moves a maker's balance the moment his order (or his sub-order) lands on — or leaves — a status it counts
// (BALANCE_STATUSES). The portal reads that balance live; the accounts page reads dokan_balances, kept by the hourly round (30 makers
// an hour) — and the site seldom sends order.updated back for a change we pushed ourselves. So a push that moves the balance reads the
// makers of what it moved right after it. Best effort: a failure is logged (readBalances) and never fails the push.
export const movesBalance = (from: unknown, to: unknown) =>
  String(from ?? '') !== String(to ?? '') && (BALANCE_STATUSES.includes(String(to ?? '')) || BALANCE_STATUSES.includes(String(from ?? '')));
async function balancesAfterPush(run: Run, wooIds: number[]) {
  if (!wooIds.length) return;
  try {
    const makers: Json[] = []; const seen = new Set<string>();
    for (const w of wooIds) for (const v of await makersOfOrder(run.db, w)) if (!seen.has(String(v.id))) { seen.add(String(v.id)); makers.push(v); }
    if (makers.length) await readBalances(run, makers, run.now(), 4);
  } catch (e) {
    await logSync(run.db, { kind: run.kind, direction: 'in', entity: 'dokan_balances', entity_id: wooIds.join(','), action: 'stats', result: 'error', detail: { error: errorText(e, makeScrubber(run.env)), after: 'push' } }).catch(() => {});
  }
}

// The owner 11 Nov («زي الـ automation»): Dokan deletes and recreates the sub-orders of a multi-vendor parent whenever that parent is
// updated through the REST API (getdokan/dokan PR #3454), so the system never writes the parent of an order that has sub-orders.
// currentSubOrders: the order's Dokan sub-orders on the site now — the ones its live lines point to (a re-split by Dokan leaves older
// rows behind), else every sub-order row of the order; a trashed one never. [] = an order of one maker (no sub-order).
type SubRef = { id: number; woo: number; status: string | null };
// An order that is not on the site any more: 404 / 410, or WooCommerce's own answer to an update of an order it cannot load —
// 400 woocommerce_rest_shop_order_invalid_id («ID is invalid.»). Seen live 14–15 Nov: the status of an order whose older sub-orders
// Dokan had deleted in a re-split answered 502 to the member every time, because only 404 / 410 counted as gone.
const orderGone = (e: unknown) => e instanceof WooError && (e.status === 404 || e.status === 410 || (e.status === 400 && wooCode(e) === 'woocommerce_rest_shop_order_invalid_id'));
// a sub-order the member acted on that the site no longer has: nothing written, 404 sub_gone (the page: «مش موجود»), logged skipped
async function subGone(run: Run, entry: Json, sid: number, extra: Json = {}) {
  await logSync(run.db, { ...entry, result: 'skipped', detail: { reason: 'sub_gone', sub: sid, ...extra } });
  return json(404, { error: 'sub_gone', sub: sid });
}
async function currentSubOrders(db: Db, id: number): Promise<SubRef[]> {
  const { data: rows, error } = await db.from('sub_orders').select('id, woo_order_id, woo_status, shop_no').eq('order_id', id);
  if (error) throw new Error(`sub_orders: ${error.message}`);
  const all: SubRef[] = [];
  for (const r of (rows ?? []) as Json[]) {
    // SF-035: an order of the new shop has no WooCommerce id — its sub-order's number is `shop_no`
    const woo = wooId(r.woo_order_id) ?? wooId(r.shop_no), status = typeof r.woo_status === 'string' ? r.woo_status : null;
    if (woo !== null && woo !== id && status !== 'trash') all.push({ id: Number(r.id), woo, status });
  }
  if (!all.length) return [];
  const { data: lines, error: lineErr } = await db.from('order_items').select('sub_order_id').eq('order_id', id).eq('removed', false);
  if (lineErr) throw new Error(`order_items: ${lineErr.message}`);
  const linked = new Set(((lines ?? []) as Json[]).map((l) => Number(l.sub_order_id)).filter((n) => Number.isInteger(n) && n > 0));
  const live = all.filter((s) => linked.has(s.id));
  return live.length ? live : all;
}
// push_status on an order with sub-orders: PUT wc/v3/orders/{sub} { status } on each, like the owner's n8n automation; the answer's
// status kept in sub_orders.woo_status; gone from the site (orderGone: 404 / 410 / 400 invalid id) is not a failure; any other refusal
// is counted and answered 502 after the rest.
async function pushSubStatuses(run: Run, woo: ReturnType<typeof wooApi>, entry: Json, status: string, slug: string, subs: SubRef[]) {
  const done: number[] = [], failed: number[] = [], moved: number[] = []; let gone = 0, first: string | null = null;
  for (const s of subs) {
    let after: Json;
    try { after = (await woo.put(`wc/v3/orders/${s.woo}`, { status: slug })).data ?? {}; } catch (e) {
      if (orderGone(e)) { gone += 1; continue; }
      if (!(e instanceof WooError)) throw e;
      failed.push(s.woo); first ??= errorText(e, woo.scrub); continue;
    }
    const now = isObj(after) && typeof after.status === 'string' ? after.status : null;
    if (now !== slug) { failed.push(s.woo); first ??= `kept ${now ?? '—'}`; continue; }
    const { error } = await run.db.from('sub_orders').update({ woo_status: now }).eq('id', s.id);
    if (error) throw new Error(`sub_orders: ${error.message}`);
    done.push(s.woo);
    if (movesBalance(s.status, now)) moved.push(s.woo);
  }
  const detail = { status, woo_status: slug, subs: done, ...(gone ? { gone } : {}), ...(failed.length ? { failed, error: first } : {}) };
  await logSync(run.db, { ...entry, result: failed.length ? 'error' : 'ok', detail });
  await balancesAfterPush(run, moved); // the sub-orders that did move — before a refusal of another one answers 502
  if (failed.length) return json(502, { error: 'woo_error', subs: done, failed });
  return json(200, { action: 'push_status', result: 'ok', conflict: false, subs: done, woo_status: slug, counts: { pushed: done.length } });
}

// ---------------------------------------------------------------- order_trash (phase 5.5 decision 10)

// ---------------------------------------------------------------- an order from the chat (phase 13 T3, decision 7)
// POST wc/v3/orders: pending and unpaid, the customer's name / phone / address from our row (the browser sends the customer id only),
// the lines by product id from the mirror (a trashed or unknown product is refused), then the order mirrored at once; the answer is the
// pay link (WooCommerce's payment_url, else built from the order key). Nothing is paid or shipped here.
async function orderCreate(run: Run, args: Json) {
  const inp = orderCreateInput(args);
  if ('error' in inp) return json(400, inp);
  if (!pushEnabled(run.env)) { await logSync(run.db, { kind: 'push', direction: 'out', entity: 'order', entity_id: '', action: 'create', result: 'skipped', detail: { reason: 'push_disabled' } }); return json(200, { action: 'order_create', result: 'skipped', reason: 'push_disabled' }); }
  const { data: cu } = await run.db.from('cs_customers').select('id, name, phone, city, province, address, address2, merged_into, blocked_at').eq('id', inp.customer_id).maybeSingle();
  if (!isObj(cu) || cu.merged_into) return json(404, { error: 'customer_not_found' });
  if (!cu.phone) return json(409, { error: 'no_phone' });
  const ids = [...new Set(inp.items.flatMap((it) => [it.product_id, it.variation_id]).filter((x): x is number => x !== null))];
  const { data: prods } = await run.db.from('products').select('id, trashed_at').in('id', ids);
  const known = new Map((Array.isArray(prods) ? prods : []).map((p: Json) => [Number(p.id), p]));
  for (const id of ids) { const p = known.get(id); if (!p || p.trashed_at) return json(400, { error: 'bad_request', field: 'product', product_id: id }); }
  const ctx = await run.ctx();
  let order: Json;
  try { order = (await ctx.woo.post('wc/v3/orders', wooOrderBody({ customer: cu, items: inp.items, note: inp.note, conversationId: inp.conversation_id }))).data as Json; }
  catch (e) {
    await logSync(run.db, { kind: 'push', direction: 'out', entity: 'order', entity_id: '', action: 'create', result: 'error', detail: { error: errorText(e, ctx.woo.scrub) } });
    if (e instanceof WooError) return json(502, { error: 'woo_error', status: e.status });
    throw e;
  }
  const id = wooId(order?.id); if (id === null) return json(502, { error: 'woo_error' });
  const w = await writeOrders(ctx, [order]); // mirrored now (the webhook will say the same again)
  const url = payUrl(run.env.WOO_URL ?? '', order);
  await logSync(run.db, { kind: 'push', direction: 'out', entity: 'order', entity_id: String(id), action: 'create', result: 'ok', detail: { lines: inp.items.length, mirrored: w.written.includes(id), conversation: inp.conversation_id } });
  return json(200, { action: 'order_create', result: 'ok', id, number: typeof order.number === 'string' || typeof order.number === 'number' ? String(order.number) : String(id), payment_url: url });
}
// the pay link of an order of this customer that still waits for its payment — read live from WooCommerce (the order key never sits
// in our mirror: phase 2's privacy rule on raw), so the link is as fresh as the shop's
async function orderPayLink(run: Run, args: Json) {
  const id = wooId(args.order_id); if (id === null) return json(400, { error: 'bad_request', field: 'order_id' });
  const customerId = typeof args.customer_id === 'string' && UUID.test(args.customer_id) ? args.customer_id : null;
  const { data: o } = await run.db.from('orders').select('id, number, status, customer_phone, deleted_at').eq('id', id).maybeSingle();
  if (!isObj(o) || o.deleted_at) return json(404, { error: 'order_not_found' });
  if (customerId) { // the order must be this customer's (the same normalised phone)
    const { data: cu } = await run.db.from('cs_customers').select('phone').eq('id', customerId).maybeSingle();
    const norm = (v: unknown) => String(v ?? '').replace(/\D/g, '').replace(/^0020/, '').replace(/^20(?=\d{10}$)/, '0');
    if (!isObj(cu) || !cu.phone || norm(cu.phone) !== norm(o.customer_phone)) return json(404, { error: 'order_not_found' });
  }
  if (!orderPayable(o.status)) return json(409, { error: 'not_payable', status: o.status, payable: PAY_STATUSES });
  let live: Json;
  try { live = (await run.woo().get(`wc/v3/orders/${id}`)).data as Json; } catch (e) { if (e instanceof WooError) return json(502, { error: 'woo_error', status: e.status }); throw e; }
  const url = payUrl(run.env.WOO_URL ?? '', { id, order_key: isObj(live) ? live.order_key : null, payment_url: isObj(live) ? live.payment_url : null });
  if (!url) return json(409, { error: 'no_key' });
  return json(200, { action: 'order_pay_link', result: 'ok', id, number: String(o.number ?? id), url });
}

async function orderTrash(run: Run, args: Json) {
  const id = wooId(args.order_id);
  if (id === null) return json(400, { error: 'bad_request' });
  const { data: order, error } = await run.db.from('orders').select('id, status').eq('id', id).is('deleted_at', null).maybeSingle(); // an order already marked deleted is gone for members too
  if (error) throw new Error(`orders: ${error.message}`);
  if (!order) return json(404, { error: 'order_not_found' });
  const entry = { kind: 'push', direction: 'out', entity: 'order', entity_id: String(id), action: 'trash' };
  const skip = async (reason: string, extra: Json = {}) => {
    await logSync(run.db, { ...entry, result: 'skipped', detail: { reason, ...extra } });
    return json(200, { action: 'order_trash', result: 'skipped', reason, counts: { trashed: 0, already: 0 } });
  };
  if (order.status !== 'ملغي') return await skip('not_cancelled', { current: order.status });
  if (!pushEnabled(run.env)) return await skip('push_disabled');
  const { data: subs, error: subErr } = await run.db.from('sub_orders').select('woo_order_id').eq('order_id', id);
  if (subErr) throw new Error(`sub_orders: ${subErr.message}`);
  const subIds: number[] = []; for (const r of (subs ?? []) as Json[]) { const n = wooId(r.woo_order_id); if (n !== null && n !== id) subIds.push(n); }
  const woo = run.woo();
  let trashed = 0, already = 0;
  for (const oid of [...subIds, id]) { // the sub-orders first: Dokan trashes them with the parent, a second DELETE is then 410
    try { await woo.del(`wc/v3/orders/${oid}`); trashed += 1; } catch (e) {
      if (orderGone(e)) { already += 1; continue; }
      throw e;
    }
  }
  await logSync(run.db, { ...entry, result: 'ok', detail: { trashed, already, sub_orders: subIds.length } });
  return json(200, { action: 'order_trash', result: 'ok', counts: { trashed, already } });
}

// ---------------------------------------------------------------- suborder_trash (phase 13 decision 54)
const CLOSED_ORDER = ['مكتمل', 'استرجاع'];
async function suborderTrash(run: Run, args: Json) {
  const id = wooId(args.order_id), sid = wooId(args.sub_id);
  const reason = typeof args.reason === 'string' ? args.reason.trim() : '';
  if (id === null || sid === null || sid === id || !reason || reason.length > 120) return json(400, { error: 'bad_request' });
  const { data: order, error } = await run.db.from('orders').select('id, number, status').eq('id', id).is('deleted_at', null).maybeSingle();
  if (error) throw new Error(`orders: ${error.message}`);
  if (!order) return json(404, { error: 'order_not_found' });
  const entry = { kind: 'push', direction: 'out', entity: 'order', entity_id: String(id), action: 'suborder_trash' };
  if (CLOSED_ORDER.includes(String(order.status))) return json(409, { error: 'closed', status: order.status });
  const { data: sub } = await run.db.from('sub_orders').select('id, woo_order_id').eq('order_id', id).eq('woo_order_id', sid).maybeSingle();
  if (!isObj(sub)) return json(404, { error: 'sub_not_found' });
  const { data: lines, error: lineErr } = await run.db.from('order_items').select('id, sub_order_id').eq('order_id', id).eq('removed', false);
  if (lineErr) throw new Error(`order_items: ${lineErr.message}`);
  const all = (lines ?? []) as Json[];
  const mine = all.filter((l) => Number(l.sub_order_id) === Number(sub.id)).map((l) => Number(l.id));
  if (!mine.length) return json(404, { error: 'sub_not_found' });
  if (mine.length === all.length) return json(409, { error: 'only_sub' });
  if (!pushEnabled(run.env)) { await logSync(run.db, { ...entry, result: 'skipped', detail: { reason: 'push_disabled', sub: sid } }); return json(200, { action: 'suborder_trash', result: 'skipped', reason: 'push_disabled' }); }
  const woo = run.woo();
  let already = false;
  try { await woo.del(`wc/v3/orders/${sid}`); } catch (e) {
    if (orderGone(e)) already = true;
    else { await logSync(run.db, { ...entry, result: 'error', detail: { step: 'trash', sub: sid, error: errorText(e, woo.scrub) } }); if (e instanceof WooError) return json(502, { error: 'woo_error', step: 'trash' }); throw e; }
  }
  // the owner 11 Nov («زي الـ automation»): the parent on the site is never written (Dokan would recreate its sub-orders — PR #3454);
  // the sub-order's lines leave the order here (removed + dropped_at: 0079 keeps them removed whatever the sync brings back)
  await dropLines(run.db, mine, run.now());
  const { error: subErr } = await run.db.from('sub_orders').update({ woo_status: 'trash' }).eq('id', sub.id);
  if (subErr) throw new Error(`sub_orders: ${subErr.message}`);
  const ctx = await run.ctx();
  let released = 0;
  try { released = await releaseLines(ctx, { ref: 'IB-' + (order.number ?? id), itemIds: mine, sid }); } catch (e) { await logSync(run.db, { ...entry, result: 'error', detail: { step: 'release', error: errorText(e, woo.scrub) } }); }
  await logSync(run.db, { ...entry, result: 'ok', detail: { sub: sid, lines: mine.length, already, released } });
  return json(200, { action: 'suborder_trash', result: 'ok', lines: mine.length, already, released, total: null });
}
// lines the system took off an order with sub-orders: removed + dropped_at (0079), the parent on the site untouched
async function dropLines(db: Db, ids: number[], at: string) {
  if (!ids.length) return;
  const { error } = await db.from('order_items').update({ removed: true, dropped_at: at }).in('id', ids);
  if (error) throw new Error(`order_items: ${error.message}`);
}

// ---------------------------------------------------------------- line_trash (the owner 11 Nov — «لو عايز امسح منتج بعينه من الاوردر»)
// One product off an order: its line off the maker's Dokan sub-order (found by product + quantity + total — refused when it is not one
// line; product_id null, WooCommerce recalculates the sub-order) and flagged here (dropped_at, 0079) — the parent on the site is never
// written for an order with sub-orders (the owner 11 Nov, PR #3454); an order of one maker: off the order itself (PUT, mirrored). The
// hub's hold released. The last line of a sub-order → 409 only_in_sub (the page deletes the sub-order); the last line of the order →
// 409 only_line (the order).
async function lineTrash(run: Run, args: Json) {
  const id = wooId(args.order_id), item = wooId(args.item_id);
  const reason = typeof args.reason === 'string' ? args.reason.trim() : '';
  if (id === null || item === null || !reason || reason.length > 120) return json(400, { error: 'bad_request' });
  const { data: order, error } = await run.db.from('orders').select('id, number, status').eq('id', id).is('deleted_at', null).maybeSingle();
  if (error) throw new Error(`orders: ${error.message}`);
  if (!order) return json(404, { error: 'order_not_found' });
  if (CLOSED_ORDER.includes(String(order.status))) return json(409, { error: 'closed', status: order.status });
  const { data: lines, error: lineErr } = await run.db.from('order_items').select('id, sub_order_id, product_id, qty, total').eq('order_id', id).eq('removed', false);
  if (lineErr) throw new Error(`order_items: ${lineErr.message}`);
  const all = (lines ?? []) as Json[]; const line = all.find((l) => Number(l.id) === item);
  if (!line) return json(404, { error: 'line_not_found' });
  if (all.length === 1) return json(409, { error: 'only_line' });
  let sid: number | null = null;
  if (line.sub_order_id != null) {
    const { data: sub } = await run.db.from('sub_orders').select('id, woo_order_id').eq('id', line.sub_order_id).maybeSingle();
    const w = isObj(sub) ? wooId(sub.woo_order_id) : null; if (w !== null && w !== id) sid = w;
    if (sid !== null && all.filter((l) => Number(l.sub_order_id) === Number(line.sub_order_id)).length === 1) return json(409, { error: 'only_in_sub', sub: sid });
  }
  // an order with sub-orders whose line points to none: its maker's sub-order is unknown, and the parent is never written (PR #3454)
  if (sid === null && (await currentSubOrders(run.db, id)).length) return json(409, { error: 'sub_line', matches: 0 });
  const entry = { kind: 'push', direction: 'out', entity: 'order', entity_id: String(id), action: 'line_trash' };
  if (!pushEnabled(run.env)) { await logSync(run.db, { ...entry, result: 'skipped', detail: { reason: 'push_disabled', line: item } }); return json(200, { action: 'line_trash', result: 'skipped', reason: 'push_disabled' }); }
  const woo = run.woo();
  const fail = async (step: string, e: unknown, extra: Json = {}) => {
    await logSync(run.db, { ...entry, result: 'error', detail: { step, line: item, ...extra, error: e ? errorText(e, woo.scrub) : undefined } });
    if (!e || e instanceof WooError) return json(502, { error: 'woo_error', step }); throw e;
  };
  if (sid !== null) { // the maker's sub-order first: a refusal there leaves the parent as it was
    let subOrder: Json;
    try { subOrder = (await woo.get(`wc/v3/orders/${sid}`)).data as Json; } catch (e) { return orderGone(e) ? await subGone(run, entry, sid, { line: item }) : await fail('sub_read', e); }
    const pid = wooId(line.product_id); const qty = Number(line.qty) || 0; const tot = Number(line.total) || 0;
    const items = isObj(subOrder) && Array.isArray(subOrder.line_items) ? subOrder.line_items.filter(isObj) : [];
    let hits = items.filter((li: Json) => pid !== null && (wooId(li.product_id) === pid || wooId(li.variation_id) === pid));
    if (hits.length > 1) hits = hits.filter((li: Json) => Number(li.quantity) === qty && Math.abs(Number(li.total) - tot) < 0.01);
    if (hits.length !== 1) { await logSync(run.db, { ...entry, result: 'skipped', detail: { reason: 'sub_line', line: item, sub: sid, matches: hits.length } }); return json(409, { error: 'sub_line', matches: hits.length }); }
    const subLine = wooId(hits[0].id);
    let after: Json;
    try { after = (await woo.put(`wc/v3/orders/${sid}`, { line_items: [{ id: subLine, product_id: null }] })).data as Json; } catch (e) { return orderGone(e) ? await subGone(run, entry, sid, { line: item }) : await fail('sub_line', e, { sub: sid }); }
    if (isObj(after) && Array.isArray(after.line_items) && after.line_items.some((li: Json) => wooId(li?.id) === subLine)) return await fail('sub_line', null, { sub: sid, kept: 1 });
    // the owner 11 Nov («زي الـ automation»): the parent on the site is never written (Dokan would recreate its sub-orders — PR
    // #3454); the line leaves the order here (removed + dropped_at, 0079) and the parent keeps it and its total
    await dropLines(run.db, [item], run.now());
    const ctx = await run.ctx();
    let released = 0;
    try { released = await releaseLines(ctx, { ref: 'IB-' + (order.number ?? id), itemIds: [item], sid: null }); } catch (e) { await logSync(run.db, { ...entry, result: 'error', detail: { step: 'release', error: errorText(e, woo.scrub) } }); }
    await logSync(run.db, { ...entry, result: 'ok', detail: { line: item, sub: sid, released } });
    return json(200, { action: 'line_trash', result: 'ok', sub: sid, released, total: null });
  }
  // an order of one maker (no sub-order): the line off the order itself — no sub-order for Dokan to recreate
  let parent: Json;
  try { parent = (await woo.put(`wc/v3/orders/${id}`, { line_items: [{ id: item, product_id: null }] })).data as Json; } catch (e) { return await fail('lines', e); }
  if (isObj(parent) && Array.isArray(parent.line_items) && parent.line_items.some((li: Json) => wooId(li?.id) === item)) { await logSync(run.db, { ...entry, result: 'error', detail: { step: 'lines', line: item, kept: 1 } }); return json(502, { error: 'woo_kept_lines' }); }
  const ctx = await run.ctx();
  await writeOrders(ctx, [parent]); // the line flagged removed, the total from WooCommerce
  let released = 0;
  try { released = await releaseLines(ctx, { ref: 'IB-' + (order.number ?? id), itemIds: [item], sid: null }); } catch (e) { await logSync(run.db, { ...entry, result: 'error', detail: { step: 'release', error: errorText(e, woo.scrub) } }); }
  await logSync(run.db, { ...entry, result: 'ok', detail: { line: item, sub: sid, released } });
  return json(200, { action: 'line_trash', result: 'ok', sub: sid, released, total: isObj(parent) ? parent.total ?? null : null });
}

// ---------------------------------------------------------------- line_qty (the owner 14 Nov — «تعديل كمية في الصب اوردر الفرعي»)
// One product's quantity, up or down: the maker's Dokan sub-order's line (found like line_trash) gets the new quantity and its value
// at the line's own piece price; the parent of an order with sub-orders is never written (PR #3454) — the new quantity and value are
// stamped here (qty_set / total_set, 0091) so the sync, which still reads the parent's old line, keeps them. An order of one maker:
// the order itself, mirrored from its answer. The hub's lines (pulled, or an open lot for the line) are refused: their pieces count.
const QTY_MAX = 99;
const money = (v: number) => (Math.round(v * 100) / 100).toFixed(2);
// the line's new subtotal / total at its own piece price (a missing subtotal follows the total)
function qtyLine(li: Json, qty: number) {
  const q = Number(li.quantity) || 0; const tot = Number(li.total); const sub = li.subtotal == null || li.subtotal === '' ? tot : Number(li.subtotal);
  if (!(q > 0) || !Number.isFinite(tot) || !Number.isFinite(sub)) return null;
  return { id: wooId(li.id), quantity: qty, subtotal: money((sub / q) * qty), total: money((tot / q) * qty) };
}
async function lineQty(run: Run, args: Json) {
  const id = wooId(args.order_id), item = wooId(args.item_id); const qty = typeof args.qty === 'number' ? args.qty : NaN;
  if (id === null || item === null || !Number.isInteger(qty) || qty < 1 || qty > QTY_MAX) return json(400, { error: 'bad_request' });
  const { data: order, error } = await run.db.from('orders').select('id, number, status').eq('id', id).is('deleted_at', null).maybeSingle();
  if (error) throw new Error(`orders: ${error.message}`);
  if (!order) return json(404, { error: 'order_not_found' });
  if (CLOSED_ORDER.includes(String(order.status))) return json(409, { error: 'closed', status: order.status });
  const { data: line, error: lineErr } = await run.db.from('order_items').select('id, sub_order_id, product_id, qty, total, pulled').eq('order_id', id).eq('id', item).eq('removed', false).maybeSingle();
  if (lineErr) throw new Error(`order_items: ${lineErr.message}`);
  if (!isObj(line)) return json(404, { error: 'line_not_found' });
  const was = Number(line.qty) || 0;
  if (qty === was) return json(409, { error: 'same', qty: was });
  const { data: lots, error: lotErr } = await run.db.from('inv_lots').select('id').eq('item_id', item).is('closed_at', null);
  if (lotErr) throw new Error(`inv_lots: ${lotErr.message}`);
  if (line.pulled === true || (lots ?? []).length) return json(409, { error: 'in_hub' });
  let sid: number | null = null; let subRow: number | null = null;
  if (line.sub_order_id != null) {
    const { data: sub } = await run.db.from('sub_orders').select('id, woo_order_id').eq('id', line.sub_order_id).maybeSingle();
    const w = isObj(sub) ? wooId(sub.woo_order_id) : null; if (w !== null && w !== id) { sid = w; subRow = Number(sub!.id); }
  }
  if (sid === null && (await currentSubOrders(run.db, id)).length) return json(409, { error: 'sub_line', matches: 0 });
  const entry = { kind: 'push', direction: 'out', entity: 'order', entity_id: String(id), action: 'line_qty' };
  if (!pushEnabled(run.env)) { await logSync(run.db, { ...entry, result: 'skipped', detail: { reason: 'push_disabled', line: item } }); return json(200, { action: 'line_qty', result: 'skipped', reason: 'push_disabled' }); }
  const woo = run.woo();
  const fail = async (step: string, e: unknown, extra: Json = {}) => {
    await logSync(run.db, { ...entry, result: 'error', detail: { step, line: item, ...extra, error: e ? errorText(e, woo.scrub) : undefined } });
    if (!e || e instanceof WooError) return json(502, { error: e ? 'woo_error' : 'woo_kept_qty', step }); throw e;
  };
  const target = sid ?? id;
  let live: Json;
  try { live = (await woo.get(`wc/v3/orders/${target}`)).data as Json; } catch (e) { return sid !== null && orderGone(e) ? await subGone(run, entry, sid, { line: item }) : await fail(sid !== null ? 'sub_read' : 'read', e, sid !== null ? { sub: sid } : {}); }
  const items = isObj(live) && Array.isArray(live.line_items) ? live.line_items.filter(isObj) : [];
  let hit: Json | undefined;
  if (sid !== null) { // the maker's sub-order: the line of the same product (else the same quantity and value) — like line_trash
    const pid = wooId(line.product_id); const tot = Number(line.total) || 0;
    let hits = items.filter((li: Json) => pid !== null && (wooId(li.product_id) === pid || wooId(li.variation_id) === pid));
    if (hits.length > 1) hits = hits.filter((li: Json) => Number(li.quantity) === was && Math.abs(Number(li.total) - tot) < 0.01);
    if (hits.length !== 1) { await logSync(run.db, { ...entry, result: 'skipped', detail: { reason: 'sub_line', line: item, sub: sid, matches: hits.length } }); return json(409, { error: 'sub_line', matches: hits.length }); }
    hit = hits[0];
  } else hit = items.find((li: Json) => wooId(li.id) === item);
  const put = hit ? qtyLine(hit, qty) : null;
  if (!put || put.id === null) return await fail('line', null, sid !== null ? { sub: sid } : {});
  let after: Json;
  try { after = (await woo.put(`wc/v3/orders/${target}`, { line_items: [put] })).data as Json; } catch (e) { return sid !== null && orderGone(e) ? await subGone(run, entry, sid, { line: item }) : await fail('qty', e, sid !== null ? { sub: sid } : {}); }
  const got = isObj(after) && Array.isArray(after.line_items) ? after.line_items.filter(isObj).find((li: Json) => wooId(li.id) === put.id) : undefined;
  if (!got || Number(got.quantity) !== qty) return await fail('qty', null, sid !== null ? { sub: sid, kept: 1 } : { kept: 1 });
  const lineTotal = Number.isFinite(Number(got.total)) ? Number(money(Number(got.total))) : Number(put.total);
  if (sid !== null) { // the parent on the site keeps its old line (never written): the new quantity and value stamped here (0091)
    const { error: upErr } = await run.db.from('order_items').update({ qty, total: lineTotal, qty_set: qty, total_set: lineTotal }).eq('id', item);
    if (upErr) throw new Error(`order_items: ${upErr.message}`);
    if (subRow !== null && isObj(after) && Number.isFinite(Number(after.total))) {
      const { error: subErr } = await run.db.from('sub_orders').update({ total: Number(after.total) }).eq('id', subRow);
      if (subErr) throw new Error(`sub_orders: ${subErr.message}`);
    }
    await logSync(run.db, { ...entry, result: 'ok', detail: { line: item, sub: sid, from: was, to: qty } });
    return json(200, { action: 'line_qty', result: 'ok', sub: sid, qty, line_total: lineTotal, total: null });
  }
  // an order of one maker: the order itself — mirrored from WooCommerce's answer (the line and the order's new total)
  const ctx = await run.ctx();
  await writeOrders(ctx, [after]);
  await logSync(run.db, { ...entry, result: 'ok', detail: { line: item, sub: null, from: was, to: qty } });
  return json(200, { action: 'line_qty', result: 'ok', sub: null, qty, line_total: lineTotal, total: isObj(after) ? after.total ?? null : null });
}

// ---------------------------------------------------------------- line_add (the owner 14 Nov — «زر اضافة منتج ف ال sub order»)
// A product of the sub-order's maker added on the site at the piece price the member typed (the site's price by default): an order with
// sub-orders → the maker's Dokan sub-order only (the parent is never written — PR #3454) and the new line kept here (order_items row with
// the site's line id, added_at — 0094: the sync, which reads the parent's lines, never flags it removed); an order of one maker → the
// order itself, mirrored from its answer. A variable product without its variation → 409 need_variation with the product's variations
// read live, so the page asks which one and sends again. The order «مكتمل» / «استرجاع» / «ملغي» / «فشل», or a sub-order cancelled /
// refunded / completed on the site → 409 closed; a product of another maker → 409 other_maker.
const PRICE_MAX = 1_000_000;
const ADD_CLOSED = ['مكتمل', 'استرجاع', 'ملغي', 'فشل'];
const SUB_CLOSED = ['cancelled', 'refunded', 'completed', 'failed', 'trash'];
const varLabel = (v: Json) => (Array.isArray(v.attributes) ? v.attributes.filter(isObj).map((a: Json) => String(a.option ?? '')).filter(Boolean).join(' · ') : '') || ('#' + v.id);
async function lineAdd(run: Run, args: Json) {
  const id = wooId(args.order_id), pid = wooId(args.product_id);
  const hasVar = args.variation_id != null && args.variation_id !== 0; const vid = hasVar ? wooId(args.variation_id) : null;
  const subArg = args.sub_id == null ? null : wooId(args.sub_id);
  const qty = typeof args.qty === 'number' ? args.qty : NaN; const price = typeof args.price === 'number' ? args.price : NaN;
  if (id === null || pid === null || (hasVar && vid === null) || (args.sub_id != null && subArg === null) || !Number.isInteger(qty) || qty < 1 || qty > QTY_MAX
      || !Number.isFinite(price) || price < 0 || price > PRICE_MAX) return json(400, { error: 'bad_request' });
  const { data: order, error } = await run.db.from('orders').select('id, number, status').eq('id', id).is('deleted_at', null).maybeSingle();
  if (error) throw new Error(`orders: ${error.message}`);
  if (!order) return json(404, { error: 'order_not_found' });
  if (ADD_CLOSED.includes(String(order.status))) return json(409, { error: 'closed', status: order.status });
  // the target: the maker's sub-order (an order with sub-orders) or the order itself (one maker)
  const subs = await currentSubOrders(run.db, id);
  let sid: number | null = null; let subRow: number | null = null; let maker: string | null = null;
  if (subs.length) {
    const s = subs.find((x) => x.woo === subArg);
    if (!s) return json(subArg === null ? 400 : 404, { error: subArg === null ? 'bad_request' : 'sub_missing', ...(subArg === null ? { field: 'sub_id' } : {}) });
    if (s.status && SUB_CLOSED.includes(s.status)) return json(409, { error: 'closed', sub: s.woo, status: s.status });
    sid = s.woo; subRow = s.id;
    const { data: row } = await run.db.from('sub_orders').select('vendor_id').eq('id', s.id).maybeSingle();
    maker = isObj(row) && typeof row.vendor_id === 'string' ? row.vendor_id : null;
  } else {
    if (subArg !== null && subArg !== id) return json(404, { error: 'sub_missing' });
    const { data: lines, error: lineErr } = await run.db.from('order_items').select('vendor_id').eq('order_id', id).eq('removed', false);
    if (lineErr) throw new Error(`order_items: ${lineErr.message}`);
    maker = ((lines ?? []) as Json[]).map((l) => l.vendor_id).find((v) => typeof v === 'string') ?? null;
  }
  const { data: prod, error: prodErr } = await run.db.from('products').select('id, name, sku, vendor_id, type, lang, trashed_at').eq('id', pid).maybeSingle();
  if (prodErr) throw new Error(`products: ${prodErr.message}`);
  if (!isObj(prod) || prod.trashed_at || prod.lang === 'ar') return json(400, { error: 'bad_request', field: 'product' });
  if (!maker || prod.vendor_id !== maker) return json(409, { error: 'other_maker' });
  const entry = { kind: 'push', direction: 'out', entity: 'order', entity_id: String(id), action: 'line_add' };
  if (!pushEnabled(run.env)) { await logSync(run.db, { ...entry, result: 'skipped', detail: { reason: 'push_disabled', product: pid } }); return json(200, { action: 'line_add', result: 'skipped', reason: 'push_disabled' }); }
  const woo = run.woo();
  const fail = async (step: string, e: unknown, extra: Json = {}) => {
    await logSync(run.db, { ...entry, result: 'error', detail: { step, product: pid, ...extra, error: e ? errorText(e, woo.scrub) : undefined } });
    if (!e || e instanceof WooError) return json(502, { error: e ? 'woo_error' : 'woo_kept_line', step }); throw e;
  };
  // a variable product: its variation (asked of the page when missing, checked when sent)
  if (prod.type === 'variable') {
    if (vid === null) {
      let vars: Json[];
      try { const r = (await woo.get(`wc/v3/products/${pid}/variations`, { per_page: 100 })).data; vars = Array.isArray(r) ? r.filter(isObj) : []; } catch (e) { return await fail('variations', e); }
      return json(409, { error: 'need_variation', variations: vars.map((v) => ({ id: wooId(v.id), label: varLabel(v), price: Number.isFinite(Number(v.price)) ? Number(v.price) : null, sku: typeof v.sku === 'string' ? v.sku : null })).filter((v) => v.id !== null) });
    }
    let v: Json;
    try { v = (await woo.get(`wc/v3/products/${pid}/variations/${vid}`)).data as Json; } catch (e) { return await fail('variation', e); }
    if (!isObj(v) || (v.parent_id != null && wooId(v.parent_id) !== pid)) return json(400, { error: 'bad_request', field: 'variation' });
  } else if (vid !== null) return json(400, { error: 'bad_request', field: 'variation' });
  const target = sid ?? id;
  let live: Json;
  try { live = (await woo.get(`wc/v3/orders/${target}`)).data as Json; } catch (e) { return sid !== null && orderGone(e) ? await subGone(run, entry, sid, { product: pid }) : await fail(sid !== null ? 'sub_read' : 'read', e, sid !== null ? { sub: sid } : {}); }
  const before = new Set((isObj(live) && Array.isArray(live.line_items) ? live.line_items.filter(isObj) : []).map((li: Json) => wooId(li.id)));
  const value = money(price * qty);
  const put = { product_id: pid, ...(vid !== null ? { variation_id: vid } : {}), quantity: qty, subtotal: value, total: value };
  let after: Json;
  try { after = (await woo.put(`wc/v3/orders/${target}`, { line_items: [put] })).data as Json; } catch (e) { return sid !== null && orderGone(e) ? await subGone(run, entry, sid, { product: pid }) : await fail('add', e, sid !== null ? { sub: sid } : {}); }
  const got = (isObj(after) && Array.isArray(after.line_items) ? after.line_items.filter(isObj) : []).find((li: Json) => !before.has(wooId(li.id))
    && (wooId(li.product_id) === pid || wooId(li.variation_id) === pid) && (vid === null || wooId(li.variation_id) === vid));
  const lineId = got ? wooId(got.id) : null;
  if (!got || lineId === null || Number(got.quantity) !== qty) return await fail('add', null, sid !== null ? { sub: sid, kept: 1 } : { kept: 1 });
  const lineTotal = Number.isFinite(Number(got.total)) ? Number(money(Number(got.total))) : Number(value);
  if (sid !== null) { // the parent on the site never lists it (never written): the line kept here (added_at, 0094)
    const row = { id: lineId, order_id: id, sub_order_id: subRow, vendor_id: maker, product_id: pid, sku: typeof got.sku === 'string' && got.sku ? got.sku : (prod.sku ?? null),
      name: typeof got.name === 'string' && got.name ? got.name : String(prod.name ?? ''), qty, total: lineTotal, removed: false, added_at: run.now() };
    const { error: insErr } = await run.db.from('order_items').insert(row);
    if (insErr) throw new Error(`order_items: ${insErr.message}`);
    if (subRow !== null && isObj(after) && Number.isFinite(Number(after.total))) {
      const { error: subErr } = await run.db.from('sub_orders').update({ total: Number(after.total) }).eq('id', subRow);
      if (subErr) throw new Error(`sub_orders: ${subErr.message}`);
    }
    await logSync(run.db, { ...entry, result: 'ok', detail: { line: lineId, sub: sid, product: pid, qty } });
    return json(200, { action: 'line_add', result: 'ok', sub: sid, line: { id: lineId, name: row.name, sku: row.sku, qty, total: lineTotal }, total: null });
  }
  // an order of one maker: the order itself — mirrored from WooCommerce's answer (the new line and the order's new total)
  const ctx = await run.ctx();
  await writeOrders(ctx, [after]);
  await logSync(run.db, { ...entry, result: 'ok', detail: { line: lineId, sub: null, product: pid, qty } });
  return json(200, { action: 'line_add', result: 'ok', sub: null, line: { id: lineId, name: typeof got.name === 'string' ? got.name : String(prod.name ?? ''), sku: typeof got.sku === 'string' ? got.sku : (prod.sku ?? null), qty, total: lineTotal }, total: isObj(after) ? after.total ?? null : null });
}

// ---------------------------------------------------------------- suborder_status (the owner 11 Nov, option «أ»)
// A Dokan sub-order's own status on the site — one of the statuses status_map knows on WooCommerce; the sub-order's own number only
// (an order of one maker has no sub-order — its status is the order's); WooCommerce's answer is what is kept (sub_orders.woo_status).
async function suborderStatus(run: Run, args: Json) {
  const id = wooId(args.order_id), sid = wooId(args.sub_id); const status = typeof args.status === 'string' ? args.status.trim() : '';
  if (id === null || sid === null || sid === id || !/^[a-z0-9-]{2,30}$/.test(status)) return json(400, { error: 'bad_request' });
  const { data: order, error } = await run.db.from('orders').select('id, status').eq('id', id).is('deleted_at', null).maybeSingle();
  if (error) throw new Error(`orders: ${error.message}`);
  if (!order) return json(404, { error: 'order_not_found' });
  const { data: sub } = await run.db.from('sub_orders').select('id, woo_order_id, woo_status').eq('order_id', id).eq('woo_order_id', sid).maybeSingle();
  if (!isObj(sub)) return json(404, { error: 'sub_not_found' });
  const { data: map, error: mapErr } = await run.db.from('status_map').select('woo_status');
  if (mapErr) throw new Error(`status_map: ${mapErr.message}`);
  const known = new Set(((map ?? []) as Json[]).map((r) => r.woo_status).filter((x) => typeof x === 'string' && x));
  if (!known.has(status)) return json(400, { error: 'bad_status' });
  const entry = { kind: 'push', direction: 'out', entity: 'order', entity_id: String(id), action: 'suborder_status' };
  if (!pushEnabled(run.env)) { await logSync(run.db, { ...entry, result: 'skipped', detail: { reason: 'push_disabled', sub: sid } }); return json(200, { action: 'suborder_status', result: 'skipped', reason: 'push_disabled' }); }
  const woo = run.woo();
  let after: Json;
  try { after = (await woo.put(`wc/v3/orders/${sid}`, { status })).data as Json; } catch (e) {
    if (orderGone(e)) return await subGone(run, entry, sid, { status }); // Dokan deleted it (a re-split): nothing to move
    await logSync(run.db, { ...entry, result: 'error', detail: { sub: sid, status, error: errorText(e, woo.scrub) } });
    if (e instanceof WooError) return json(502, { error: 'woo_error' }); throw e;
  }
  const now = isObj(after) && typeof after.status === 'string' ? after.status : null;
  if (now !== status) { await logSync(run.db, { ...entry, result: 'error', detail: { sub: sid, status, got: now } }); return json(502, { error: 'woo_kept_status', status: now }); }
  const { error: upErr } = await run.db.from('sub_orders').update({ woo_status: now }).eq('id', sub.id);
  if (upErr) throw new Error(`sub_orders: ${upErr.message}`);
  await logSync(run.db, { ...entry, result: 'ok', detail: { sub: sid, from: sub.woo_status ?? null, to: now } });
  if (movesBalance(sub.woo_status, now)) await balancesAfterPush(run, [sid]);
  return json(200, { action: 'suborder_status', result: 'ok', sub: sid, status: now });
}

// ---------------------------------------------------------------- push_vendor (phase 3.3)

async function pushVendor(run: Run, args: Json) {
  const vendorId = typeof args.vendor_id === 'string' && UUID.test(args.vendor_id) ? args.vendor_id.toLowerCase() : null;
  const fields: string[] = Array.isArray(args.fields) ? [...new Set(args.fields.filter((f: unknown): f is string => typeof f === 'string'))] : [];
  if (vendorId === null || !fields.length || fields.some((f) => !SYNC_FIELDS.includes(f))) return json(400, { error: 'bad_request' });
  // The values come from the row, never from the body (decision 8): the body names the fields only.
  const { data: row, error } = await run.db.from('vendors').select(VENDOR_SYNC_COLUMNS).eq('id', vendorId).maybeSingle();
  if (error) throw new Error(`vendors: ${error.message}`);
  if (!row) return json(404, { error: 'vendor_not_found' });
  const storeId = wooId(row.woo_vendor_id);
  const entry = { kind: 'push', direction: 'out', entity: 'vendor', entity_id: storeId === null ? vendorId : String(storeId), action: 'vendor' };
  const skip = async (reason: string, pend: boolean) => {
    const ctx = pend ? await run.ctx() : null;
    if (ctx) await markPushPending(ctx, row, fields);
    await logSync(run.db, { ...entry, result: 'skipped', detail: { vendor_id: vendorId, fields, reason } });
    return json(200, { action: 'push_vendor', result: 'skipped', reason, fields, counts: { pushed: 0 } });
  };
  if (storeId === null) return await skip('no_store', false);
  // The gate sits before the Woo client is built and before any Woo call; the fields wait in push_pending.
  if (!pushEnabled(run.env)) return await skip('push_disabled', true);
  const ctx = await run.ctx();
  const rates = (await effectiveRates(ctx, [vendorId], run.now())).get(vendorId);
  const bank = fields.includes('bank') ? (await loadBanks(ctx, [vendorId])).get(vendorId) ?? null : null;
  let r;
  try {
    r = await pushStoreFields(ctx, row, fields, rates, bank);
  } catch (e) {
    if (!(e instanceof WooError)) throw e;
    // a retryable failure (network, 5xx, 401 / 403 / 408 / 429) waits in push_pending for the next run; any other 4xx is the
    // site's final answer to these values (review I-3): nothing pending, one refused row, one activity row (names only)
    const pending = retryablePush(e);
    if (pending) await markPushPending(ctx, row, fields);
    else await logActivity(ctx, 'vendor.sync.refused', vendorId, fields);
    await logSync(run.db, { ...entry, result: pending ? 'error' : 'skipped', detail: { vendor_id: vendorId, fields, ...(pending ? {} : { reason: 'refused' }), error: errorText(e, ctx.woo.scrub) } });
    return json(502, { error: 'woo_error', action: 'push_vendor', fields, pending });
  }
  // a rate field whose newest row is future-dated is held pending until that day's run (review I-2)
  if (r.held.length && !r.sent.length) { await markPushPending(ctx, row, r.held); return await skip('future', false); }
  if (!r.sent.length) return await skip('placeholder', false);
  await applyPushResult(ctx, row, r, run.now());
  await logSync(run.db, { ...entry, result: 'ok', detail: { vendor_id: vendorId, fields: r.sent, accepted: r.accepted, refused: r.refused, dropped: r.dropped } });
  return json(200, { action: 'push_vendor', result: 'ok', fields: r.sent, accepted: r.accepted, refused: r.refused, dropped: r.dropped, held: r.held, counts: { pushed: 1 } });
}

// ---------------------------------------------------------------- vendor_photo (phase 13 decision 51)

// vendor_photo { vendor_id, path }: the photo the member uploaded into vendor-photos/<vendor id>/… (the bucket's policy checked the
// right) is recorded on the maker (vendors.photo_path — the server's column); when the maker has a store on the site and
// WOO_PUSH_ENABLED = 1 it goes to wp/v2/media and becomes the store's photo (Dokan `gravatar_id`), the mirror logo_url follows the
// media's URL. Without a store / with the switch off the photo stays in the system (result ok, site skipped). The log holds ids only.
const PHOTO_BUCKET = 'vendor-photos';
// PNG (89 50 4E 47), JPEG (FF D8 FF), WebP (RIFF....WEBP)
function isPhotoBytes(b: Uint8Array): boolean {
  if (b.length < 12) return false;
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return true;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return true;
  return b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50;
}
const PHOTO_PATH = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/[A-Za-z0-9][A-Za-z0-9._-]{0,120}\.(png|jpe?g|webp)$/i;
async function vendorPhoto(run: Run, args: Json) {
  const vendorId = typeof args.vendor_id === 'string' && UUID.test(args.vendor_id) ? args.vendor_id.toLowerCase() : null;
  const path = typeof args.path === 'string' ? args.path : '';
  const m = PHOTO_PATH.exec(path);
  if (vendorId === null || !m || m[1].toLowerCase() !== vendorId) return json(400, { error: 'bad_request', field: 'path' });
  const { data: row, error } = await run.db.from('vendors').select('id, woo_vendor_id').eq('id', vendorId).maybeSingle();
  if (error) throw new Error(`vendors: ${error.message}`);
  if (!row) return json(404, { error: 'vendor_not_found' });
  const { data: blob, error: dlErr } = await run.db.storage.from(PHOTO_BUCKET).download(path);
  if (dlErr || !blob) return json(404, { error: 'not_found', field: 'path' });
  // the bucket trusts the uploader's content-type: the bytes themselves must be a PNG / JPEG / WebP before anything is kept or sent
  const bytes = new Uint8Array(await blob.arrayBuffer());
  if (!isPhotoBytes(bytes) || bytes.length > 5 * 1048576) return json(400, { error: 'bad_type', field: 'path' });
  const { error: upErr } = await run.db.from('vendors').update({ photo_path: path }).eq('id', vendorId);
  if (upErr) throw new Error(`vendors photo: ${upErr.message}`);
  const storeId = wooId(row.woo_vendor_id);
  const entry = { kind: 'push', direction: 'out', entity: 'vendor', entity_id: storeId === null ? vendorId : String(storeId), action: 'vendor_photo' };
  if (storeId === null || !pushEnabled(run.env)) {
    const reason = storeId === null ? 'no_store' : 'push_disabled';
    await logSync(run.db, { ...entry, result: 'skipped', detail: { vendor_id: vendorId, reason } });
    return json(200, { action: 'vendor_photo', result: 'ok', site: 'skipped', reason });
  }
  const ext = m[2].toLowerCase() === 'jpeg' ? 'jpg' : m[2].toLowerCase();
  const ctx = await run.ctx();
  try {
    const mid = await storePhoto(run, ctx, vendorId, storeId, bytes, ext);
    if (mid === null) { await logSync(run.db, { ...entry, result: 'error', detail: { vendor_id: vendorId, error: 'media_refused' } }); return json(502, { error: 'media_refused' }); }
    await logSync(run.db, { ...entry, result: 'ok', detail: { vendor_id: vendorId, media: mid } });
    return json(200, { action: 'vendor_photo', result: 'ok', site: 'ok', media: mid });
  } catch (e) {
    if (!(e instanceof WooError)) throw e;
    await logSync(run.db, { ...entry, result: 'error', detail: { vendor_id: vendorId, error: errorText(e, ctx.woo.scrub) } });
    return json(502, { error: 'woo_error', action: 'vendor_photo', saved: true });
  }
}
// The photo's bytes → wp/v2/media → the store's photo (Dokan gravatar_id); the mirror logo_url follows. → the media id, or null when
// the site did not take the file. WooError passes to the caller.
async function storePhoto(run: Run, ctx: Ctx, vendorId: string, storeId: number, bytes: Uint8Array, ext: string): Promise<number | null> {
  const media = (await ctx.woo.upload('wp/v2/media', bytes, `maker-${storeId}-${run.now().replace(/[^0-9]/g, '').slice(2, 12)}.${ext}`, MIME[ext] ?? 'image/png')).data;
  const mid = wooId(isObj(media) ? media.id : null);
  if (mid === null) return null;
  const store = (await ctx.woo.put(`dokan/v1/stores/${storeId}`, { gravatar_id: mid })).data;
  const url = isObj(store) && typeof store.gravatar === 'string' && /^https:\/\//.test(store.gravatar) ? store.gravatar
    : isObj(media) && typeof media.source_url === 'string' && /^https:\/\//.test(media.source_url) ? media.source_url : null;
  if (url) await run.db.from('vendors').update({ logo_url: url }).eq('id', vendorId);
  return mid;
}

// ---------------------------------------------------------------- vendor_store (the owner, 11 Nov — «إضافة مبتكر» on the site)

// vendor_store { vendor_id, password, shop_url?, notify?, trusted?, featured? }: a maker of ours without a store gets one on the site,
// Dokan's «Add New Vendor» in one call — POST dokan/v1/stores = a WordPress user with Dokan's seller role + the store:
// - the login is the maker's portal login (vendor_logins username, its e-mail — else the maker's), the password the one the member
//   typed (the portal's temporary one, the owner's choice): sent to Dokan once, never stored, logged nor returned here;
// - user_nicename = the shop URL given, else the username's (a-z 0-9 -); Dokan refuses one another store has (shop-url-error);
// - the store's fields come from the row (toDokanStore: name, phone, owner's name, address, social, enabled = not inactive), the
//   commission saved here whoever makes the store (the owner 16 Nov — «النسبة علي حسب القسم مش بتسمع في الويب سايت»: a member without
//   sensitive.commission made store 2480 and it went without; the figures were set by someone allowed to and none comes back to the
//   caller), the bank only for the admin or sensitive.vendor_bank = F; trusted («نشر المنتجات مباشرة») / featured («مبتكر مميز») off unless asked; notify_vendor =
//   Dokan's «Send an email to vendor about account» (on unless asked off).
// Then our row takes the store (only while it still has none): woo_vendor_id, the snapshot of the site's answer, the mirrors, no
// push pending; the maker's own brand (the automatic one) is tied to the store as a synced store's is; a photo kept before the store
// existed becomes the store's photo. The site's login or e-mail already taken → the Dokan store with that e-mail is linked when no
// maker of ours has it and it is ours to link: an earlier try for this maker and this account that failed on the way (maybe made),
// the store registered around it, or the admin's call (a store made by hand on the site) — anyone else → 409 store_unlinked; a
// maker of ours has it → 409 exists_store. A maker
// with a store, without a login, or with no name → 409. Gated by WOO_PUSH_ENABLED; a person only (never the sync secret).
const SHOP_URL = /^[a-z0-9](?:[a-z0-9-]{0,48}[a-z0-9])?$/;
const shopOf = (s: string) => s.toLowerCase().replace(/[._]+/g, '-').replace(/[^a-z0-9-]/g, '').replace(/-{2,}/g, '-').replace(/^-+|-+$/g, '').slice(0, 50);
const STORE_TOGGLES = ['notify', 'trusted', 'featured'];
// 0112 (the owner 16 Nov — «جرّب تاني» in the maker's file only when his store failed): the outcome on the row — store_error = the
// refusal's code (or woo_error), store_try_at = now; cleared when the store is made or linked. A bad request (the page's own check),
// a maker not found or one with a store leave the row as it is. Never blocks the answer (before 0112 the columns are not there).
// 0112: a maker archived by «حذف المبتكر» (before 0112 the column is not there: never archived)
async function isArchived(run: Run, vendorId: string): Promise<boolean> {
  const { data, error } = await run.db.from('vendors').select('archived_at').eq('id', vendorId).maybeSingle();
  return !error && isObj(data) && data.archived_at != null;
}
async function vendorStore(run: Run, args: Json, member: ReturnType<NonNullable<Deps['userDb']>> | null) {
  const res = await vendorStoreRun(run, args, member);
  const vendorId = typeof args.vendor_id === 'string' && UUID.test(args.vendor_id) ? args.vendor_id.toLowerCase() : null;
  if (vendorId) {
    let b: Json = {}; try { b = await res.clone().json(); } catch { b = {}; }
    const code = res.status === 200 && b.result === 'ok' ? null : res.status === 400 || res.status === 404 || b.error === 'has_store' || b.error === 'archived' ? undefined
      : typeof b.error === 'string' ? b.error.slice(0, 60) : typeof b.reason === 'string' ? b.reason.slice(0, 60) : 'failed';
    if (code !== undefined) {
      try { await run.db.from('vendors').update({ store_error: code, store_try_at: run.now() }).eq('id', vendorId); } catch { /* before 0112 */ }
    }
  }
  return res;
}
async function vendorStoreRun(run: Run, args: Json, member: ReturnType<NonNullable<Deps['userDb']>> | null) {
  const vendorId = typeof args.vendor_id === 'string' && UUID.test(args.vendor_id) ? args.vendor_id.toLowerCase() : null;
  const password = typeof args.password === 'string' ? args.password : '';
  if (vendorId === null) return json(400, { error: 'bad_request', field: 'vendor_id' });
  // the portal's rule (8–64, no spaces / control characters, a letter and a digit)
  if (password.length < 8 || password.length > 64 || /[\s\u0000-\u001f\u007f]/.test(password) || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) return json(400, { error: 'bad_request', field: 'password' });
  if (STORE_TOGGLES.some((k) => args[k] !== undefined && typeof args[k] !== 'boolean')) return json(400, { error: 'bad_request', field: 'toggles' });
  const asked = typeof args.shop_url === 'string' ? args.shop_url.trim().toLowerCase() : '';
  if (asked && !SHOP_URL.test(asked)) return json(400, { error: 'bad_request', field: 'shop_url' });
  const { data: row, error } = await run.db.from('vendors').select(VENDOR_SYNC_COLUMNS + ', photo_path').eq('id', vendorId).maybeSingle();
  if (error) throw new Error(`vendors: ${error.message}`);
  if (!row) return json(404, { error: 'vendor_not_found' });
  if (await isArchived(run, vendorId)) return json(409, { error: 'archived' }); // 0112 (security review): an archived maker gets no store
  if (wooId(row.woo_vendor_id) !== null) return json(409, { error: 'has_store' });
  const { data: login, error: lErr } = await run.db.from('vendor_logins').select('username, email').eq('vendor_id', vendorId).maybeSingle();
  if (lErr) throw new Error(`vendor_logins: ${lErr.message}`);
  const username = isObj(login) && typeof login.username === 'string' ? login.username.trim() : '';
  const email = (isObj(login) && typeof login.email === 'string' && login.email.trim() ? login.email : typeof row.email === 'string' ? row.email : '').trim().toLowerCase();
  if (!username || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json(409, { error: 'no_login' });
  if (!String(row.name ?? '').trim() || String(row.name).startsWith('#')) return json(409, { error: 'no_name' });
  const shop = asked || shopOf(username);
  if (!SHOP_URL.test(shop)) return json(400, { error: 'bad_request', field: 'shop_url' });
  const entry = { kind: 'push', direction: 'out', entity: 'vendor', entity_id: vendorId, action: 'vendor_store' };
  if (!pushEnabled(run.env)) {
    await logSync(run.db, { ...entry, result: 'skipped', detail: { vendor_id: vendorId, reason: 'push_disabled' } });
    return json(200, { action: 'vendor_store', result: 'skipped', reason: 'push_disabled' });
  }
  // the account this call asks for, as a digest (no e-mail in the log): a failed try is bound to it — see the linking below
  const attempt = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${email}\n${username}\n${shop}`)))).map((b) => b.toString(16).padStart(2, '0')).join('');
  // what the member may send: the commission and the bank follow their own rules (as push_vendor's)
  const isAdmin = member ? (await member.rpc('is_admin')).data === true : false;
  const may = async (key: string) => { if (!member) return false; if (isAdmin) return true; const { data, error: e } = await member.rpc('has_perm', { key }); return !e && data === 'F'; };
  const withRates = true; // the saved commission always (see above)
  const withBank = await may('sensitive.vendor_bank');
  const ctx = await run.ctx();
  const rates = withRates ? (await effectiveRates(ctx, [vendorId], run.now())).get(vendorId) : undefined;
  const bank = withBank ? (await loadBanks(ctx, [vendorId])).get(vendorId) ?? null : null;
  const tree = withRates ? await loadTree(ctx) : null;
  const fields = ['name', 'phone', 'contact_name', 'address_parts', 'social', 'status', ...(withRates ? ['rate', 'category_rates'] : []), ...(bank ? ['bank'] : [])];
  const toStore = toDokanStore as unknown as (r: Json, f: string[], rt: Json | null, b: Json | null) => { body: Json | null; sent: string[] }; // a .js export: its defaults type the arguments as null
  const { body, sent } = toStore(row, fields, rates ? { type: rates.rate?.type ?? 'fixed', rate: rates.rate?.rate ?? null, flat: rates.rate?.flat ?? null, categoryRates: rates.category_rates ?? [], tree } : null, bank);
  const post = { ...(body ?? {}), user_login: username, email, user_pass: password, user_nicename: shop,
    notify_vendor: args.notify !== false, trusted: args.trusted === true, featured: args.featured === true };
  let store: Json | null = null; let adopted = false;
  try {
    const { data } = await ctx.woo.post('dokan/v1/stores', post);
    if (isObj(data) && wooId(data.id) !== null) store = data;
  } catch (e) {
    if (!(e instanceof WooError)) throw e;
    const code = /"code":"([a-z0-9_-]{1,60})"/.exec(e.message)?.[1] ?? wooCode(e); // Dokan's own codes carry hyphens (shop-url-error)
    if (e.status === 400 && (code === 'existing_user_login' || code === 'existing_user_email')) {
      // a former try that timed out after Dokan made the store, or a store made by hand on the site: the store with this e-mail
      const found = await storeByEmail(ctx, email);
      if (found) {
        const { data: other } = await run.db.from('vendors').select('id, name').eq('woo_vendor_id', wooId(found.id)).maybeSingle();
        if (other) { await logSync(run.db, { ...entry, result: 'skipped', detail: { vendor_id: vendorId, reason: 'exists_store', store: wooId(found.id) } }); return json(409, { error: 'exists_store', name: String(other.name ?? '') }); }
        // (security review) a store is linked by its e-mail only when it is ours — an earlier vendor_store call for this very maker and
        // this very account (e-mail, username, shop URL: the digest) that failed on the way (a 5xx, a timeout, an answer without the
        // store: maybe made), the store registered on the site around that try (WordPress keeps user_registered in GMT; ±15 min) — or
        // by the admin (a store made by hand on the site). Anyone else cannot claim a store of the site by typing its e-mail, nor by
        // changing the login's e-mail after a failed try.
        const regRaw = typeof found.registered === 'string' ? found.registered.trim() : '';
        const reg = regRaw ? Date.parse(regRaw.replace(' ', 'T') + (/(?:[zZ]|[+-]\d\d:?\d\d)$/.test(regRaw) ? '' : 'Z')) : NaN;
        const { data: tries } = await run.db.from('woo_sync_log').select('at, detail').eq('entity', 'vendor').eq('entity_id', vendorId).eq('action', 'vendor_store').eq('result', 'error').order('at', { ascending: false }).limit(20);
        const ours = Number.isFinite(reg) && (Array.isArray(tries) ? tries : []).some((t: Json) => isObj(t) && isObj(t.detail) && t.detail.attempt === attempt && Math.abs(Date.parse(String(t.at)) - reg) <= 15 * 60000);
        if (!isAdmin && !ours) {
          await logSync(run.db, { ...entry, result: 'skipped', detail: { vendor_id: vendorId, reason: 'store_unlinked', store: wooId(found.id) } });
          return json(409, { error: 'store_unlinked' });
        }
        store = found; adopted = true;
      } else {
        await logSync(run.db, { ...entry, result: 'skipped', detail: { vendor_id: vendorId, reason: code } });
        return json(409, { error: code === 'existing_user_login' ? 'login_taken' : 'email_taken' });
      }
    } else if (e.status === 400 && code === 'shop-url-error') {
      await logSync(run.db, { ...entry, result: 'skipped', detail: { vendor_id: vendorId, reason: 'shop_url' } });
      return json(409, { error: 'shop_url_taken' });
    } else {
      // another refusal (4xx: the site's answer, nothing made) or a failure on the way (5xx / timeout: maybe made — a retry links it)
      const final = e.status >= 400 && e.status < 500 && ![401, 403, 408, 429].includes(e.status);
      const scrub = (s: string) => ctx.woo.scrub(s).split(password).join('***'); // an answer that echoes the request never logs the password
      await logSync(run.db, { ...entry, ...(final ? {} : { at: run.now() }), result: final ? 'skipped' : 'error', detail: { vendor_id: vendorId, ...(final ? { reason: 'refused' } : { attempt }), error: errorText(e, scrub) } });
      return json(final ? 409 : 502, final ? { error: 'refused', code } : { error: 'woo_error', action: 'vendor_store' });
    }
  }
  if (store === null) { await logSync(run.db, { ...entry, at: run.now(), result: 'error', detail: { vendor_id: vendorId, attempt, error: 'no_store_in_answer' } }); return json(502, { error: 'woo_error', action: 'vendor_store' }); }
  const storeId = wooId(store.id) as number;
  const mapped = mapStore(store) as Json; mapped.bank_digest = await bankDigest(mapped.bank);
  const now = run.now();
  const patch = { woo_vendor_id: storeId, woo_snapshot: storeSnapshot(mapped), woo_synced_at: now, push_pending: null, raw: mapped.raw, logo_url: mapped.logo_url, banner_url: mapped.banner_url, woo_payment_methods: mapped.woo_payment_methods };
  const { data: linked, error: upErr } = await run.db.from('vendors').update(patch).eq('id', vendorId).is('woo_vendor_id', null).select('id');
  if (upErr) {
    // the store sync took the new store first (unique woo_vendor_id): it is a maker of its own now — said, not merged
    await logSync(run.db, { ...entry, entity_id: String(storeId), result: 'error', detail: { vendor_id: vendorId, store: storeId, error: String(upErr.code ?? 'db') } });
    return json(409, { error: 'linked_elsewhere', store: storeId });
  }
  if (!Array.isArray(linked) || !linked.length) return json(409, { error: 'has_store' }); // another call linked one meanwhile
  // the maker's automatic brand (made with the row) becomes the store's brand, as a synced store's is (0013)
  const { data: brand } = await run.db.from('brands').select('id').eq('origin_vendor_id', vendorId).eq('created_by', 'system').is('store_vendor_id', null).limit(1).maybeSingle();
  if (isObj(brand) && brand.id) await run.db.from('brands').update({ store_vendor_id: vendorId }).eq('id', brand.id);
  // owner batch 14 Nov («الفيندور الجديد بيتعمل بس مبيتسجلش الحساب البنكي و رقم الموبايل على الويب سايت»): Dokan's «create» keeps the
  // user and the store but drops fields it takes on an update — the phone and the bank on the live site (store 2479). The same fields
  // go again at once as one PUT (push_vendor's path: the snapshot takes the site's answer); a failure on the way leaves them pending
  // for the next sync run, a refusal is said in `followup`.
  let followup = 'none';
  if (!adopted && sent.length) {
    const linkedRow = { ...row, woo_vendor_id: storeId, woo_snapshot: patch.woo_snapshot, push_pending: null, woo_synced_at: now };
    try {
      const again = await pushStoreFields(ctx, linkedRow, sent, rates, bank);
      await applyPushResult(ctx, linkedRow, again, now);
      followup = again.refused.length ? 'refused' : 'ok';
    } catch (e) {
      if (!(e instanceof WooError)) throw e;
      await markPushPending(ctx, linkedRow, sent);
      followup = 'pending';
    }
  }
  // a photo kept before the store existed becomes the store's photo (best effort: the store stands either way)
  let photo = 'none';
  const pm = typeof row.photo_path === 'string' ? PHOTO_PATH.exec(row.photo_path) : null;
  if (pm && pm[1].toLowerCase() === vendorId && !adopted) {
    try {
      const { data: blob } = await run.db.storage.from(PHOTO_BUCKET).download(row.photo_path);
      const bytes = blob ? new Uint8Array(await blob.arrayBuffer()) : null;
      photo = bytes && isPhotoBytes(bytes) && bytes.length <= 5 * 1048576 && (await storePhoto(run, ctx, vendorId, storeId, bytes, pm[2].toLowerCase() === 'jpeg' ? 'jpg' : pm[2].toLowerCase())) !== null ? 'ok' : 'failed';
    } catch (e) { if (!(e instanceof WooError)) throw e; photo = 'failed'; }
  }
  await logSync(run.db, { ...entry, entity_id: String(storeId), result: 'ok', detail: { vendor_id: vendorId, store: storeId, adopted, fields: adopted ? [] : sent, followup, photo } });
  await logActivity(ctx, adopted ? 'vendor.store.link' : 'vendor.store.create', vendorId, ['#' + storeId]);
  return json(200, { action: 'vendor_store', result: 'ok', store: storeId, adopted, commission: !adopted && sent.includes('rate'), bank: !adopted && sent.includes('bank'), followup, photo, shop_url: typeof store.shop_url === 'string' && /^https:\/\//.test(store.shop_url) ? store.shop_url : null });
}
// The Dokan store whose WordPress e-mail is exactly `email` (the store search covers user_email), or null.
async function storeByEmail(ctx: Ctx, email: string): Promise<Json | null> {
  const { data } = await ctx.woo.get('dokan/v1/stores', { search: email, per_page: 10, page: 1 });
  const hits = (Array.isArray(data) ? data : []).filter((s: unknown): s is Json => isObj(s) && wooId(s.id) !== null && typeof s.email === 'string' && s.email.trim().toLowerCase() === email);
  return hits.length === 1 ? hits[0] : null;
}

// ---------------------------------------------------------------- register_webhooks

async function registerWebhooks(run: Run, args: Json) {
  const url = ourUrl(run.env);
  const asked = typeof args.delivery_url === 'string' ? args.delivery_url.trim().replace(/\/+$/, '') : null;
  if (asked !== null && asked !== url) return json(400, { error: 'delivery_url_mismatch' });
  const secret = run.env.WOO_WEBHOOK_SECRET?.trim();
  if (!secret || !/^https:\/\//.test(url)) return json(500, { error: 'not_configured' });
  const woo = run.woo();
  const all: Json[] = [];
  await woo.eachPage('wc/v3/webhooks', {}, (page: Json[]) => { all.push(...page.filter(isObj)); });
  const ours = all.filter((h) => wooId(h.id) !== null && typeof h.name === 'string' && h.name.startsWith(PREFIX) && h.delivery_url === url);
  const counts = { created: 0, updated: 0, unchanged: 0 };
  const result: Json[] = [];
  for (const topic of TOPICS) {
    const hook = ours.find((h) => h.topic === topic);
    if (!hook) {
      result.push((await woo.post('wc/v3/webhooks', { name: `${PREFIX}${topic}`, topic, delivery_url: url, secret, status: 'active' })).data);
      counts.created++;
    } else if (hook.status !== 'active') {
      result.push((await woo.put(`wc/v3/webhooks/${wooId(hook.id)}`, { status: 'active', secret })).data);
      counts.updated++;
    } else {
      result.push(hook);
      counts.unchanged++;
    }
  }
  const webhooks = result.filter(isObj).map((h) => ({ id: h.id ?? null, name: h.name ?? null, topic: h.topic ?? null, status: h.status ?? null, delivery_url: h.delivery_url ?? null }));
  await logSync(run.db, { kind: run.kind, direction: 'out', entity: 'webhooks', action: 'register', result: 'ok', detail: counts });
  return json(200, { action: 'register_webhooks', result: 'ok', counts, webhooks: webhooks.sort((a, b) => Number(a.id) - Number(b.id)) });
}

// ---------------------------------------------------------------- legacy_import (the meeting of 23 Nov phase 9 — the import, Safwat's go 24 Nov)

// The old orders (phase 9.1 — «كل أوردرات WooCommerce من أول ما الموقع بدأ، بحالاتها الحالية»): the site's orders placed BEFORE START_DATE,
// id by id (100 a page, `pages` a run, 10 by default, 30 at most — sync_state['legacy_import'] keeps the next page, so the next run goes
// on; `restart` → page 1), written by the sync's own writers (orders, their lines, Dokan's sub-orders, a maker unknown here read from
// Dokan) with ctx.legacy: mapOrder takes the old side of START_DATE only (an order the sync owns is skipped — the import never writes over
// what the team entered), the stock is never reserved (no autopull / autorelease), and the engines read the orders from LIVE_FROM on only
// (_shared/legacy.js) — no alert, no automatic message, no money (rule 6). Upsert on the order's id: a run again rewrites the same rows.
// `dry` → the same pages read and counted, nothing written (not even the state). The admin or the sync secret. Counts only in the answer
// and the log (statuses, months, numbers) — never a customer's name, phone, address or an amount.
const LEGACY_KEY = 'legacy_import';
const LEGACY_OPEN = ['pending', 'processing', 'on-hold', 'in-shipping', 'ready-shipping'];
async function legacyImport(run: Run, args: Json) {
  const dry = args.dry === true;
  const maxPages = Math.min(Math.max(Math.trunc(Number(args.pages)) || 10, 1), 30);
  const state = args.restart === true ? {} : await getState(run.db, LEGACY_KEY);
  const startPage = Number.isInteger(Number(args.page)) && Number(args.page) > 0 ? Number(args.page) : Number.isInteger(state.page) && state.page > 0 ? state.page : 1;
  const ctx = { ...(await run.ctx()), legacy: true };
  const add = (bag: Json, k: string, n = 1) => { bag[k] = (bag[k] ?? 0) + n; };
  const prev = isObj(state.totals) && !dry && args.restart !== true ? state.totals : {};
  const t: Json = { parents: 0, sub_orders: 0, open: 0, exists: 0, written: 0, subs_written: 0, skipped: 0, failed: 0, by_status: {}, by_month: {} };
  const res = await ctx.woo.eachPage('wc/v3/orders', { before: `${START_DATE}T00:00:00`, dates_are_gmt: 'true', orderby: 'id', order: 'asc', status: 'any' },
    async (page: Json[], n: number) => {
      const list = page.filter(isObj);
      const parents = list.filter((o) => !(Number(o.parent_id) > 0));
      t.parents += parents.length; t.sub_orders += list.length - parents.length;
      for (const o of parents) {
        const slug = String(o.status ?? '').replace(/^wc-/, '');
        add(t.by_status, slug); add(t.by_month, String(o.date_created ?? o.date_created_gmt ?? '').slice(0, 7));
        if (LEGACY_OPEN.includes(slug)) t.open += 1;
      }
      const ids = parents.map((o) => Number(o.id)).filter((x) => Number.isInteger(x) && x > 0);
      if (ids.length) { const { data } = await run.db.from('orders').select('id').in('id', ids); t.exists += Array.isArray(data) ? data.length : 0; }
      if (dry) return;
      const r = await writeOrderPage(ctx, list);
      t.written += r.orders; t.subs_written += r.sub_orders; t.skipped += r.skipped; t.failed += r.failed;
      await setState(run.db, LEGACY_KEY, { page: n + 1, last_run: run.now(), done: false, totals: sumTotals(prev, t) }, run.now());
    }, { maxPages, startPage });
  const totals = sumTotals(prev, t);
  if (!dry) {
    await setState(run.db, LEGACY_KEY, { page: res.done ? res.pages : res.pages + 1, last_run: run.now(), done: res.done, ...(res.done ? { done_at: run.now() } : {}), totals }, run.now());
    await logSync(run.db, { kind: run.kind, direction: 'in', entity: 'orders', action: 'legacy_import', result: t.failed ? 'error' : 'ok',
      detail: { pages: res.pages, done: res.done, written: t.written, sub_orders: t.subs_written, skipped: t.skipped, failed: t.failed } });
  }
  return json(200, { action: 'legacy_import', result: 'ok', dry, before: START_DATE, from_page: startPage, pages: res.pages, done: res.done, run: t, totals: dry ? null : totals });
}
// the run's counts on top of the earlier runs' (numbers and the two tallies)
function sumTotals(a: Json, b: Json): Json {
  const out: Json = {};
  for (const k of new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})])) {
    const x = a?.[k], y = b?.[k];
    if (isObj(x) || isObj(y)) { const bag: Json = { ...(isObj(x) ? x : {}) }; for (const [kk, v] of Object.entries(isObj(y) ? y : {})) bag[kk] = (bag[kk] ?? 0) + Number(v); out[k] = bag; }
    else out[k] = (Number(x) || 0) + (Number(y) || 0);
  }
  return out;
}

// ---------------------------------------------------------------- legacy_report (the meeting of 23 Nov phase 9 — the dry run)

// The old data's dry run (docs/superpowers/plans/2026-11-23-meeting.md phase 9 — «قراية بس … Dry-run الأول»): READ ONLY, nothing written
// anywhere (no row, no log): the site's orders by status (reports/orders/totals) and by month (X-WP-Total), the statuses the status_map
// has no row for, the system's orders and which of them differ from the site now, November's orders (their number and status — for
// Airtable's statuses), and Dokan's withdraw requests / stores beside ours. Numbers, order ids and statuses only — never a customer's
// name, phone, address or an amount. The admin or the sync secret (a query from the database while the report is prepared).
async function legacyReport(run: Run, args: Json) {
  const woo = run.woo(); const errors: string[] = [];
  const safe = async <T>(what: string, f: () => Promise<T>): Promise<T | null> => { try { return await f(); } catch (e) { errors.push(what + ':' + (e instanceof WooError ? e.status : 'error')); return null; } };
  const slugOf = (s: unknown) => String(s ?? '').replace(/^wc-/, '');
  const totalsRes = await safe('totals', () => woo.get('wc/v3/reports/orders/totals'));
  const totals = (Array.isArray(totalsRes?.data) ? totalsRes!.data : []).filter(isObj).map((t: Json) => ({ slug: slugOf(t.slug), name: String(t.name ?? '').slice(0, 60), total: Number(t.total) || 0 }));
  const firstRes = await safe('first', () => woo.get('wc/v3/orders', { per_page: 1, orderby: 'date', order: 'asc', status: 'any' }));
  const firstDay = Array.isArray(firstRes?.data) && isObj(firstRes!.data[0]) ? String(firstRes!.data[0].date_created ?? '').slice(0, 10) : null;
  const allTotal = firstRes?.total ?? null;
  // by month, from the first order to this month (60 at most)
  const months: Json[] = [];
  if (firstDay && args.months !== false) {
    const now = run.now().slice(0, 7); let m = firstDay.slice(0, 7);
    for (let i = 0; i < 60 && m <= now; i++) {
      const [y, mo] = m.split('-').map(Number); const next = mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, '0')}`;
      const r = await safe('month', () => woo.get('wc/v3/orders', { per_page: 1, status: 'any', after: `${m}-01T00:00:00`, before: `${next}-01T00:00:00`, _fields: 'id' }));
      months.push({ month: m, orders: r?.total ?? null }); m = next;
    }
  }
  // the status map: the site's statuses it has no row for
  const { data: map } = await run.db.from('status_map').select('system_status, woo_status, direction, base');
  const mapRows = Array.isArray(map) ? map : [];
  const known = new Set(mapRows.map((r: Json) => slugOf(r.woo_status)));
  const toSystem = (slug: string) => { const r = mapRows.find((x: Json) => slugOf(x.woo_status) === slug && (x.direction === 'both' || x.direction === 'in' || !x.direction) && !x.base) ?? mapRows.find((x: Json) => slugOf(x.woo_status) === slug); return r ? r.system_status : null; };
  const unmapped = totals.filter((t) => t.total > 0 && !known.has(t.slug));
  // the system's orders and the site's status of each now (100 a call by include)
  const { data: oursRaw } = await run.db.from('orders').select('id, status, woo_status, deleted_at, confirm_at').order('id').range(0, 9999);
  const ours = Array.isArray(oursRaw) ? oursRaw : [];
  const site = new Map<number, string>();
  for (let i = 0; i < ours.length; i += 100) {
    const ids = ours.slice(i, i + 100).map((o: Json) => o.id);
    const r = await safe('include', () => woo.get('wc/v3/orders', { include: ids.join(','), per_page: 100, status: 'any', _fields: 'id,status' }));
    for (const x of Array.isArray(r?.data) ? r!.data : []) if (isObj(x)) site.set(Number(x.id), slugOf(x.status));
  }
  const differences = ours.filter((o: Json) => !o.deleted_at && site.has(Number(o.id)) && toSystem(site.get(Number(o.id))!) !== o.status)
    .map((o: Json) => ({ id: Number(o.id), system: o.status, site: site.get(Number(o.id)), site_as: toSystem(site.get(Number(o.id))!) }));
  const missingOnSite = ours.filter((o: Json) => !o.deleted_at && !site.has(Number(o.id))).map((o: Json) => Number(o.id));
  // November 2026's orders on the site (their number and status — Airtable's statuses are compared by the number)
  const nov: Json[] = [];
  const novFrom = String(args.nov_from ?? '2026-11-01'); const novTo = String(args.nov_to ?? '2026-12-01');
  await safe('november', () => woo.eachPage('wc/v3/orders', { status: 'any', after: `${novFrom}T00:00:00`, before: `${novTo}T00:00:00`, orderby: 'id', order: 'asc', _fields: 'id,number,status,date_created,parent_id' },
    async (rows: unknown[]) => { for (const x of rows) if (isObj(x) && !Number(x.parent_id)) nov.push({ id: Number(x.id), number: String(x.number ?? x.id), status: slugOf(x.status), day: String(x.date_created ?? '').slice(0, 10) }); }, { maxPages: 40 }));
  // Dokan beside ours: the withdraw requests and the stores (the totals only)
  const wd = await safe('withdraw', () => woo.get('dokan/v1/withdraw', { per_page: 1, status: 'all' }));
  const stores = await safe('stores', () => woo.get('dokan/v1/stores', { per_page: 1 }));
  const { data: wdRows } = await run.db.from('dokan_withdrawals').select('id').range(0, 49999);
  const { data: storeRows } = await run.db.from('vendors').select('id').not('woo_vendor_id', 'is', null).range(0, 9999);
  const oursWd = Array.isArray(wdRows) ? wdRows.length : null; const oursStores = Array.isArray(storeRows) ? storeRows.length : null;
  return json(200, {
    action: 'legacy_report', read_only: true, site: (() => { try { return new URL(String(run.env.WOO_URL ?? '')).host; } catch { return null; } })(),
    site_orders: allTotal, first_day: firstDay, totals, months, unmapped,
    system: { orders: ours.length, deleted: ours.filter((o: Json) => o.deleted_at).length, confirmed: ours.filter((o: Json) => o.confirm_at).length, first_id: ours[0]?.id ?? null },
    differences, missing_on_site: missingOnSite.slice(0, 100), missing_on_site_count: missingOnSite.length,
    november: nov, november_count: nov.length,
    dokan: { withdraw_site: wd?.total ?? null, withdraw_ours: oursWd ?? null, stores_site: stores?.total ?? null, stores_ours: oursStores ?? null },
    errors: [...new Set(errors)].slice(0, 10),
  });
}

// ---------------------------------------------------------------- probe_store (phase 3.3 preparation)

// What Dokan answers for one store with the credentials in place: the field names only (never a value) — top-level
// keys, the address keys, whether phone / email / address carry something, show_email, and whether the request was
// authenticated (WOO_WP_USER / WOO_WP_APP_PASSWORD). { store_id } picks the store; without it, the first of the list.
async function probeStore(run: Run, args: Json) {
  const woo = run.woo();
  let storeId = wooId(args.store_id);
  let store: Json | null = null;
  if (storeId == null) {
    const { data } = await woo.get('dokan/v1/stores', { per_page: 1, page: 1 });
    store = Array.isArray(data) && isObj(data[0]) ? data[0] : null;
    storeId = store ? wooId(store.id) : null;
  } else {
    const { data } = await woo.get(`dokan/v1/stores/${storeId}`);
    store = isObj(data) ? data : null;
  }
  if (!store) return json(502, { error: 'woo_error', action: 'probe_store' });
  const filled = (v: unknown) => v != null && String(v).trim() !== '';
  const address = isObj(store.address) ? store.address : null;
  // The shape of a value, never its content: objects → their keys with the shape of each value (3 levels), arrays →
  // their length and the first item's shape, scalars → their type ('string' adds 'filled' / 'empty'; a number its
  // value only when it is a commission figure the caller asked for — never here). No string value ever comes back.
  const shape = (v: unknown, depth = 0): unknown => {
    if (Array.isArray(v)) return { array: v.length, item: v.length && depth < 3 ? shape(v[0], depth + 1) : undefined };
    if (isObj(v)) return depth < 3 ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, shape(v[k], depth + 1)])) : 'object';
    if (typeof v === 'string') return v.trim() ? 'string:filled' : 'string:empty';
    return v === null ? 'null' : typeof v;
  };
  const SHAPED = ['address', 'social', 'payment', 'admin_category_commission', 'withdraw_options', 'active_payment_methods', 'location', 'store_toc'];
  return json(200, {
    action: 'probe_store', store_id: storeId, auth: woo.hasDokanAuth, keys: Object.keys(store).sort(),
    address_keys: address ? Object.keys(address).sort() : null,
    has: { phone: filled(store.phone), email: filled(store.email), address: !!address && Object.values(address).some(filled), banner: filled(store.banner), social: isObj(store.social), payment: isObj(store.payment) },
    show_email: store.show_email ?? null, enabled: store.enabled ?? null,
    commission: { type: typeof store.admin_commission_type === 'string' ? store.admin_commission_type : shape(store.admin_commission_type), admin_commission: shape(store.admin_commission), admin_additional_fee: shape(store.admin_additional_fee) },
    shapes: Object.fromEntries(SHAPED.filter((k) => k in store).map((k) => [k, shape(store[k])])),
  });
}

// ---------------------------------------------------------------- probe_dokan (phase 4 preparation)

// What Dokan exposes about the makers' accounts (balances, withdrawals, earnings, reports), read-only and as shapes: the
// admin names up to 10 GET paths under dokan/ (no query string, no dot segments); each answers { status, shape } — a route
// index ({ routes }) answers its route names only. No value ever leaves (strings → filled / empty, numbers → 'number').
// `query` may add a few filters to every path (PROBE_QUERY: a store id, a date range, a status word); a failed path also
// answers Dokan's error excerpt (scrubbed by the client: which parameter is missing).
const DOKAN_PATH = /^dokan\/v[0-9]+(\/[A-Za-z0-9_-]+)*$/;
const PROBE_QUERY: Record<string, RegExp> = { vendor_id: /^[1-9][0-9]{0,9}$/, start_date: /^\d{4}-\d{2}-\d{2}$/, end_date: /^\d{4}-\d{2}-\d{2}$/, status: /^[a-z_]{1,20}$/ };
const probeQuery = (q: unknown) => Object.fromEntries(Object.entries(isObj(q) ? q : {}).filter(([k, v]) => k in PROBE_QUERY && typeof v === 'string' && PROBE_QUERY[k].test(v)));
const shapeOf = (v: unknown, depth = 0): unknown => {
  if (Array.isArray(v)) return { array: v.length, item: v.length && depth < 4 ? shapeOf(v[0], depth + 1) : undefined };
  if (isObj(v)) return depth < 4 ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, shapeOf(v[k], depth + 1)])) : 'object';
  if (typeof v === 'string') return v.trim() ? 'string:filled' : 'string:empty';
  return v === null ? 'null' : typeof v;
};
async function probeDokan(run: Run, args: Json) {
  // phase 5 (the owner, 28 Oct: "the site has a fixed place that gives my commission and the maker's"): `earning:
  // { product_id, amount }` asks Dokan's own commission endpoint (the product page's "You earn") for that product at that
  // price — seller = the maker's earning, admin = ours; numbers only (anything else → its shape).
  if (isObj(args.earning)) {
    const id = wooId(args.earning.product_id);
    const raw = args.earning.amount;
    const amount = typeof raw === 'number' || (typeof raw === 'string' && raw.trim() !== '') ? Number(raw) : NaN;
    if (id === null || !Number.isFinite(amount) || amount < 0 || amount > 1e9) return json(400, { error: 'bad_request' });
    const woo = run.woo();
    const out: Json = {};
    for (const context of ['seller', 'admin']) {
      try {
        const { data } = await woo.get('dokan/v1/commission', { product_id: id, amount, context });
        out[context] = typeof data === 'number' || (typeof data === 'string' && data.trim() !== '' && Number.isFinite(Number(data))) ? Number(data) : { shape: shapeOf(data) };
      } catch (e) {
        out[context] = e instanceof WooError ? { status: e.status, error: e.message.slice(0, 300) } : { status: 0 };
      }
    }
    return json(200, { action: 'probe_dokan', auth: woo.hasDokanAuth, earning: { product_id: id, amount, ...out } });
  }
  const paths = Array.isArray(args.paths) ? args.paths.filter((p: unknown): p is string => typeof p === 'string' && DOKAN_PATH.test(p)).slice(0, 10) : [];
  if (!paths.length) return json(400, { error: 'bad_request' });
  const woo = run.woo();
  const out: Json = {};
  for (const path of paths) {
    try {
      // phase 5 (decision 6): `options: true` asks each route's schema instead — property names, types, readonly; no values
      if (args.options === true) {
        const { data } = await woo.options(path);
        const props = isObj(data) && isObj(data.schema) && isObj(data.schema.properties) ? data.schema.properties : {};
        const methods = isObj(data) && Array.isArray(data.endpoints) ? [...new Set(data.endpoints.filter(isObj).flatMap((e: Json) => (Array.isArray(e.methods) ? e.methods : [])))].sort() : [];
        out[path] = { status: 200, methods, schema: Object.fromEntries(Object.keys(props).sort().map((k) => [k, `${Array.isArray(props[k]?.type) ? props[k].type.join('|') : props[k]?.type ?? '?'}${props[k]?.readonly ? ':readonly' : ''}`])) };
        continue;
      }
      const { data, total } = await woo.get(path, { ...probeQuery(args.query), per_page: 1, page: 1 });
      out[path] = isObj(data) && isObj(data.routes) ? { status: 200, routes: Object.keys(data.routes).sort() } : { status: 200, total, shape: shapeOf(data) };
    } catch (e) {
      out[path] = e instanceof WooError ? { status: e.status, error: e.message.slice(0, 300) } : { status: 0 };
    }
  }
  return json(200, { action: 'probe_dokan', auth: woo.hasDokanAuth, paths: out });
}

// ---------------------------------------------------------------- accounts (phase 4, decisions 5 / 6)

const numOrNull = (v: unknown) => { const t = typeof v === 'string' || typeof v === 'number' ? String(v).trim() : ''; return t !== '' && Number.isFinite(Number(t)) ? Number(t) : null; };
const strOrNull = (v: unknown, max = 40) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
const localTs = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?/.test(v.trim()) ? v.trim().slice(0, 19).replace('T', ' ') : null);
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** A dokan/v1/withdraw item → a dokan_withdrawals row (allow-listed: no details / ip / note), or null without ids. */
export { mapWithdrawal }; // _shared/dokan-withdraw.js (the portal makes requests too)

/** the meeting of 23 Nov [#19]: a request the system made (withdraw_create's fixed note) — the note is read for this only, never stored */
export const internalRequest = (w: Json) => isObj(w) && String(w.note ?? '').trim() === WITHDRAW_NOTE;

async function makersWithStore(run: Run) {
  const makers: Json[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await run.db.from('vendors').select('id, woo_vendor_id').order('id').range(from, from + 999);
    if (error) throw new Error(`vendors: ${error.message}`);
    makers.push(...(data ?? []).filter((v: Json) => wooId(v.woo_vendor_id) !== null));
    if ((data ?? []).length < 1000) break;
  }
  makers.sort((a, b) => Number(a.woo_vendor_id) - Number(b.woo_vendor_id));
  return makers;
}

// Every withdraw request (every status), page by page → dokan_withdrawals (mapWithdrawal's allow-list). GET only.
// 0078: a request that turned approved on Dokan itself — pending in our mirror before, or new to it and asked from SETTLE_FROM on
// (never the history) — settles the maker's open moves (acc_settle_withdrawal, source 'dokan'); idempotent with withdraw_approve.
async function pullWithdrawals(run: Run, makers: Json[], now: string) {
  const woo = run.woo();
  const scrub = makeScrubber(run.env);
  const byStore = new Map(makers.map((v) => [Number(v.woo_vendor_id), v.id]));
  let withdrawals = 0, skipped = 0, failedRows = 0, settled = 0;
  const settledMakers = new Set<string>(); // their Dokan balance is read again in the same run (the request lowered it)
  const res = await woo.eachPage('dokan/v1/withdraw', { status: 'all' }, async (page: Json[]) => {
    const rows = page.filter(isObj).map((w) => mapWithdrawal(w, (store) => byStore.get(store) ?? null)).filter((r): r is NonNullable<typeof r> => r !== null).map((r) => ({ ...r, synced_at: now }));
    skipped += page.length - rows.length;
    const was = new Map<number, string>();
    if (rows.length) {
      const { data: before, error } = await run.db.from('dokan_withdrawals').select('id, status').in('id', rows.map((r) => r.id));
      if (error) throw new Error(`dokan_withdrawals: ${error.message}`);
      for (const b of before ?? []) was.set(Number(b.id), String(b.status));
    }
    const { bad } = await upsertRows(run.db, 'dokan_withdrawals', rows, 'id');
    for (const b of bad) await logSync(run.db, { kind: run.kind, direction: 'in', entity: 'dokan_withdrawals', entity_id: b.key, action: 'upsert', result: 'error', detail: { error: errorText(b.error, scrub) } });
    withdrawals += rows.length - bad.length; failedRows += bad.length;
    const failed = new Set(bad.map((b) => String(b.key)));
    // [#19]: the requests the system made (Dokan keeps withdraw_create's note) → internal (0152); never set back to false here
    const mine = page.filter(internalRequest).map((w) => wooId(w.id)).filter((id): id is number => id !== null && !failed.has(String(id)));
    if (mine.length) { const { error: ie } = await run.db.from('dokan_withdrawals').update({ internal: true }).in('id', mine); if (ie && ie.code !== '42703') await logSync(run.db, { kind: run.kind, direction: 'in', entity: 'dokan_withdrawals', entity_id: 'internal', action: 'upsert', result: 'error', detail: { error: errorText(ie, scrub) } }); }
    for (const r of rows) {
      if (failed.has(String(r.id)) || r.status !== 'approved' || !r.vendor_id) continue;
      const before = was.get(r.id);
      if (before === 'pending' || (before === undefined && String(r.requested_at ?? '') >= SETTLE_FROM)) { if (await settle(run, r.id, 'dokan', null)) { settled++; settledMakers.add(String(r.vendor_id)); } }
    }
  });
  return { withdrawals, skipped, failedRows, settled, settledMakers, pages: res.pages, done: res.done };
}

// The makers' Dokan balances now (stores/{id}/stats, GET) → dokan_balances — _shared/dokan-balances.js (woo-webhook reads them too)
const readBalances = (run: Run, makers: Json[], now: string, limit = 1) =>
  readDokanBalances({ db: run.db, woo: run.woo(), kind: run.kind, now, scrub: makeScrubber(run.env), limit }, makers);

// 0078: settle the maker's open moves against an approved request (acc_settle_withdrawal — the server's only) → the numbers, or
// null when it failed (logged with the code; the hourly run tries again for a request it still sees turning approved)
const SETTLE_FROM = '2026-11-11';
async function settle(run: Run, id: number, source: 'system' | 'dokan', by: string | null) {
  const { data, error } = await run.db.rpc('acc_settle_withdrawal', { p_withdraw: id, p_source: source, p_by: by });
  if (error) { await logSync(run.db, { kind: run.kind, direction: 'in', entity: 'acc_vendor_settlements', entity_id: String(id), action: 'settle', result: 'error', detail: { code: error.code ?? null } }); return null; }
  const s = Array.isArray(data) ? data[0] : data;
  if (!isObj(s)) return null;
  const n = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  return { amount: n(s.amount), consumed: n(s.consumed), cash: n(s.cash), carry_out: n(s.carry_out), moves: n(s.moves) };
}

// 0268 (ship-money-pickup ب4 — Safwat 15 Dec, decision 11): an order the maker's own courier collected turned «مكتمل» → Dokan credited the
// maker's part of it; the system asks Dokan for exactly that part (his earning on that order in his own statement — the sub-order he
// has, else the order) as an internal request and approves it at once (the first money write on Dokan with no person — Safwat's
// choice, for «تحصيل المبتكر» only), then settles this collection move alone (acc_settle_collect: no cash — the money is with him;
// Ibtekr's share stays on him as a carry). Once an order × maker (the move settles); a failure is logged with its reason and tried again
// an hour later (sync_state «maker_collect»). WOO_PUSH_ENABLED gates every call to Dokan.
// 0275 (Safwat 20 Dec — IB-184405: the maker carried the whole collection for an hour): its own cron (`collect`, every 5 minutes when one
// is due — the hourly accounts run still calls it too), a try again after 10 minutes, and one run at a time (`running_at`, 3 minutes —
// two runs must never both ask Dokan for the same move).
export const COLLECT_NOTE = 'تحصيل مندوب المبتكر من سيستم إبتكر';
const COLLECT_RETRY_MS = 600_000;
const COLLECT_LEASE_MS = 180_000;
// the maker's earning on the order = Dokan's own admin log of it (dokan/v1/admin/report-logs — vendor_id + order_id, `vendor_earning`).
// The live test of IB-184405 (20 Dec) found dokan/v1/vendor/reports/statement takes no vendor at all — it is always the statement of
// the user the site's keys belong to (the store «Test»), so it never had this maker's earning.
export function collectEarning(rows: Json[], store: number, ref: number) {
  let earning = 0;
  for (const r of rows) if (isObj(r) && wooId(r.order_id) === ref && wooId(r.vendor_id) === store) earning += numOrNull(r.vendor_earning) ?? 0;
  return Math.floor(Math.round(earning * 100)) / 100;
}
async function collectRun(run: Run) {
  const counts = { due: 0, settled: 0, failed: 0, waiting: 0 };
  if (!pushEnabled(run.env)) return { result: 'skipped', reason: 'push_disabled', counts };
  const { data, error } = await run.db.rpc('maker_collect_due', { p_limit: 5 });
  if (error) return { result: error.code === '42883' || error.code === 'PGRST202' ? 'skipped' : 'error', reason: 'read', counts };
  const due = (Array.isArray(data) ? data : []).filter(isObj); counts.due = due.length;
  if (!due.length) return { result: 'ok', counts };
  // the lease is taken in the database in one statement (maker_collect_claim — null: another run holds it); it is let go when this run
  // writes the state without running_at at its end
  const { data: claimed, error: ce } = await run.db.rpc('maker_collect_claim', { p_lease_s: Math.round(COLLECT_LEASE_MS / 1000) });
  if (ce) return { result: ce.code === '42883' || ce.code === 'PGRST202' ? 'skipped' : 'error', reason: ce.code === '42883' || ce.code === 'PGRST202' ? 'not_ready' : 'lease', counts };
  if (!isObj(claimed)) return { result: 'skipped', reason: 'running', counts };
  const state: Json = claimed; const tried: Json = isObj(state.tried) ? { ...state.tried } : {};
  const nowMs = Date.parse(run.now()); const woo = run.woo();
  const runningAt = String(state.running_at ?? run.now());
  const entry = (id: unknown) => ({ kind: 'push', direction: 'out', entity: 'dokan_withdrawals', entity_id: 'collect:' + String(id), action: 'collect_withdraw' });
  // tried[move] = { at, wd }: the last try, and the Dokan request it already made — a retry resumes that request (approve / settle),
  // it never asks Dokan for a second one (security review 19 Dec: a settle that failed after the approval must not withdraw twice)
  const recOf = (id: unknown) => { const r = tried[String(id)]; return isObj(r) ? r : { at: r ?? null, wd: null }; };
  const fail = async (m: Json, reason: string, extra: Json = {}) => {
    counts.failed++; tried[String(m.move_id)] = { at: run.now(), wd: recOf(m.move_id).wd ?? null };
    await logSync(run.db, { ...entry(m.move_id), result: 'error', detail: { reason, order: m.order_id, ...extra } });
  };
  for (const m of due) {
    const rec = recOf(m.move_id);
    const last = Date.parse(String(rec.at ?? ''));
    if (Number.isFinite(last) && nowMs - last < COLLECT_RETRY_MS) { counts.waiting++; continue; }
    const store = wooId(m.woo_vendor_id); const ref = wooId(m.sub_id);
    if (store === null || ref === null) { await fail(m, 'no_store'); continue; }
    try {
      let wd = wooId(rec.wd); let amount = 0;
      if (wd !== null) {
        // resume the request this move already made
        const cur = (await woo.get(`dokan/v1/withdraw/${wd}`)).data as Json;
        const st = strOrNull(isObj(cur) ? cur.status : null, 20);
        if (st === 'cancelled' || !isObj(cur)) { tried[String(m.move_id)] = { at: run.now(), wd: null }; await fail(m, 'request_cancelled', { id: wd }); continue; }
        amount = Number(cur.amount) || 0;
      } else {
        const { data: open } = await run.db.from('dokan_withdrawals').select('id').eq('woo_vendor_id', store).eq('status', 'pending');
        if ((open ?? []).length) { await fail(m, 'pending_exists'); continue; }
        const { data: logs } = await woo.get('dokan/v1/admin/report-logs', { vendor_id: store, order_id: ref, per_page: 20 });
        const earning = collectEarning(Array.isArray(logs) ? logs.filter(isObj) : [], store, ref);
        if (!(earning > 0)) { await fail(m, 'no_earning'); continue; } // Dokan has not credited it yet — next hour
        // never more than the maker collected: what Dokan owes him beyond it stays in his balance, paid the usual way (security review)
        amount = Math.round(Math.min(earning, Number(m.amount) || 0) * 100) / 100;
        if (!(amount > 0)) { await fail(m, 'no_amount'); continue; }
        const { data: stats } = await woo.get(`dokan/v1/stores/${store}/stats`);
        const balance = numOrNull(isObj(stats) && isObj(stats.others) ? stats.others.balance : null);
        if (balance === null || balance < amount) { await fail(m, 'balance', { balance }); continue; }
        let created: Json;
        try { created = (await woo.post('dokan/v1/withdraw', { user_id: store, amount, method: 'bank', note: COLLECT_NOTE })).data as Json; }
        catch (e) {
          if (e instanceof WooError && e.status >= 400 && e.status < 500 && e.status !== 401 && e.status !== 403) {
            const code = (/"code"\s*:\s*"([a-z0-9_]{1,60})"/i.exec(String(e.message)) ?? [])[1] ?? String(e.status);
            await fail(m, 'refused', { code }); continue;
          }
          throw e;
        }
        const row = isObj(created) ? mapWithdrawal(created, () => String(m.vendor_id)) : null;
        if (!row) { await fail(m, 'no_answer'); continue; }
        wd = Number(row.id);
        tried[String(m.move_id)] = { at: run.now(), wd }; // kept before anything else can fail
        await setState(run.db, 'maker_collect', { tried, last_run: run.now(), running_at: runningAt }, run.now());
        await upsertRows(run.db, 'dokan_withdrawals', [{ ...row, synced_at: run.now() }], 'id');
        await run.db.from('dokan_withdrawals').update({ internal: true }).eq('id', wd);
      }
      let status = 'approved';
      const { data: mine } = await run.db.from('dokan_withdrawals').select('status').eq('id', wd).maybeSingle();
      if (!isObj(mine) || mine.status !== 'approved') {
        const after = (await woo.put(`dokan/v1/withdraw/${wd}`, { status: 'approved' })).data;
        status = strOrNull(isObj(after) ? after.status : null, 20) ?? 'approved';
        await run.db.from('dokan_withdrawals').update({ status, synced_at: run.now() }).eq('id', wd);
      }
      if (status !== 'approved') { await fail(m, 'not_approved', { id: wd, status }); continue; }
      const { error: se } = await run.db.rpc('acc_settle_collect', { p_withdraw: wd, p_move: m.move_id });
      if (se) { await fail(m, 'settle', { id: wd, code: se.code ?? null }); continue; }
      delete tried[String(m.move_id)]; counts.settled++;
      await readBalances(run, [{ id: m.vendor_id, woo_vendor_id: store }], run.now());
      await logSync(run.db, { ...entry(m.move_id), entity_id: String(wd), result: 'ok', detail: { order: m.order_id, amount } });
    } catch (e) {
      await fail(m, 'unreachable');
    }
  }
  await setState(run.db, 'maker_collect', { tried, last_run: run.now() }, run.now());
  return { result: 'ok', counts };
}

async function pullAccounts(run: Run) {
  const makers = await makersWithStore(run);
  const now = run.now();
  // the requests, every status, page by page
  const w = await pullWithdrawals(run, makers, now);
  // the balances: the next batch of makers, going round the list — and every maker a request was just settled for (0078)
  const state = await getState(run.db, 'accounts');
  const offset = Number.isInteger(state.offset) && state.offset >= 0 && state.offset < makers.length ? state.offset : 0;
  const batch = makers.slice(offset, offset + ACCOUNTS_BATCH);
  const inBatch = new Set(batch.map((v) => String(v.id)));
  const b = await readBalances(run, batch.concat(makers.filter((v) => w.settledMakers.has(String(v.id)) && !inBatch.has(String(v.id)))), now);
  const next = offset + batch.length >= makers.length ? 0 : offset + batch.length;
  await setState(run.db, 'accounts', { offset: next, last_run: now, makers: makers.length }, now);
  let collect: Json = null as unknown as Json; // 0268 (ب4): the collections of completed orders → internal Dokan requests
  try { collect = await collectRun(run) as Json; } catch { collect = { result: 'error' }; }
  return { collect, withdrawals: w.withdrawals, skipped: w.skipped, settled: w.settled, pages: w.pages, done: w.done, balances: b.balances, missing: b.missing, failed: b.failed, failed_rows: w.failedRows + b.failedRows, offset, next };
}

// phase 12 T7: the visitor's abandoned carts — the site's snippet over CartFlows' table, mirrored on cart_id (no contents, no address)
// The snippet not on the site: 404, or 401 «invalid_username» — the route is unknown, so WordPress core reads the WooCommerce keys
// as an application password and refuses them before routing (live 9–14 Nov, every run: the owner keeps the snippet off — 9 Nov)
const cartsMissing = (e: unknown) => e instanceof WooError && (e.status === 404 || (e.status === 401 && /invalid_username|rest_no_route/.test(e.message)));
// the probe (the admin): what the site keeps abandoned carts in — the tables found, their columns, the name-mapping, row counts; no rows
async function probeCarts(run: Run) {
  const woo = run.woo();
  try {
    const res = await woo.get(CART_PATH, { probe: 1 });
    return { installed: true, probe: isObj(res.data) ? res.data : {} };
  } catch (e) {
    if (cartsMissing(e)) return { installed: false, probe: null };
    throw e;
  }
}
async function pullCarts(run: Run) {
  const woo = run.woo();
  let data: Json[] = [];
  try {
    const res = await woo.get(CART_PATH, { hours: CART_HOURS });
    data = Array.isArray(res.data) ? res.data : [];
  } catch (e) {
    if (cartsMissing(e)) return { installed: false, carts: 0, bad: 0, failed_rows: 0 }; // the snippet or the plugin is not on the site
    throw e;
  }
  const { rows, bad } = cartRows(data, { siteUrl: run.env.WOO_URL, now: run.now() });
  const { bad: failed } = rows.length ? await upsertRows(run.db, 'cs_carts', rows, 'cart_id') : { bad: [] };
  return { installed: true, carts: rows.length - failed.length, bad, failed_rows: failed.length };
}

// the maker's Dokan statement (read from Dokan per maker, not stored): _shared/dokan-statement.js — the portal reads the same (portal v2)
export { statementRows };
async function statement(run: Run, args: Json) {
  const vendorId = typeof args.vendor_id === 'string' && UUID.test(args.vendor_id) ? args.vendor_id.toLowerCase() : null;
  const from = typeof args.from === 'string' && ISO_DAY.test(args.from) ? args.from : null;
  const to = typeof args.to === 'string' && ISO_DAY.test(args.to) ? args.to : null;
  const days = from && to ? (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000 : NaN;
  if (vendorId === null || !(days >= 0 && days <= STATEMENT_MAX_DAYS)) return json(400, { error: 'bad_request' });
  const { data: row, error } = await run.db.from('vendors').select('id, woo_vendor_id').eq('id', vendorId).maybeSingle();
  if (error) throw new Error(`vendors: ${error.message}`);
  if (!row) return json(404, { error: 'vendor_not_found' });
  const st = await readStatement({ db: run.db, woo: run.woo(), store: wooId(row.woo_vendor_id), vendorId, from: from as string, to: to as string });
  if (!st) return json(200, { action: 'statement', result: 'no_store', rows: [] });
  return json(200, { action: 'statement', result: 'ok', store: st.store, from, to, rows: st.rows, done: st.done });
}

// ---------------------------------------------------------------- withdraw_approve (phase 4.1)

// The owner's one write from the accounts page (28 Oct): approve a pending Dokan withdraw request. The body names the request
// only; it must be pending in our mirror and still pending on Dokan (GET first), else skipped/stale and the mirror is
// corrected. WOO_PUSH_ENABLED gates every call to Dokan. Never an amount: Dokan lowers the balance itself (a reject: withdrawReject).
// Nothing of the request's bank details is read into the log or the mirror (mapWithdrawal's allow-list rule).
async function withdrawApprove(run: Run, args: Json, by: string | null = null) {
  const id = wooId(args.id);
  if (id === null) return json(400, { error: 'bad_request' });
  const { data: row, error } = await run.db.from('dokan_withdrawals').select('id, woo_vendor_id, vendor_id, amount, status').eq('id', id).maybeSingle();
  if (error) throw new Error(`dokan_withdrawals: ${error.message}`);
  if (!row) return json(404, { error: 'withdraw_not_found' });
  const entry = { kind: 'push', direction: 'out', entity: 'dokan_withdrawals', entity_id: String(id), action: 'withdraw_approve' };
  const skip = async (reason: string, status: string) => {
    await logSync(run.db, { ...entry, result: 'skipped', detail: { reason, status } });
    return json(200, { action: 'withdraw_approve', result: 'skipped', reason, status });
  };
  if (row.status !== 'pending') return await skip('not_pending', row.status);
  if (!pushEnabled(run.env)) return await skip('push_disabled', row.status);
  const woo = run.woo();
  const mirror = async (status: string) => {
    const upd = await run.db.from('dokan_withdrawals').update({ status, synced_at: run.now() }).eq('id', id);
    if (upd.error) throw new Error(`dokan_withdrawals: ${upd.error.message}`);
  };
  const before = (await woo.get(`dokan/v1/withdraw/${id}`)).data;
  const current = strOrNull(isObj(before) ? before.status : null, 20) ?? 'unknown';
  if (current !== 'pending') { await mirror(current); return await skip('stale', current); }
  const after = (await woo.put(`dokan/v1/withdraw/${id}`, { status: 'approved' })).data;
  const status = strOrNull(isObj(after) ? after.status : null, 20) ?? 'approved';
  await mirror(status);
  // the maker's balance right away (Dokan lowered it); a failure here waits for the hourly run
  const store = wooId(row.woo_vendor_id);
  if (store !== null && row.vendor_id) await readBalances(run, [{ id: row.vendor_id, woo_vendor_id: store }], run.now());
  // 0078: the maker's open moves settle against it — what the request covered and what is transferred to the maker
  const settlement = status === 'approved' ? await settle(run, id, 'system', by) : null;
  // 0143 (the owner 19 Nov — «اي سحب … يجبلي الحساب»): the cash that goes to the maker leaves the account the approver picked
  const transfer = status === 'approved' ? await withdrawTransfer(run, row, args.account, settlement, by) : null;
  await logSync(run.db, { ...entry, result: 'ok', detail: { status, amount: row.amount, settled: settlement ? settlement.moves : null, transfer: transfer ? transfer.result : null } });
  return json(200, { action: 'withdraw_approve', result: 'ok', status, settlement, transfer });
}

// one account move per approved request (withdraw_id, unique while live): the cash after the settlement (the whole request when
// nothing settled), from one of the five accounts, the maker as its beneficiary — never when no account was named or nothing is paid
const MONEY_ACCOUNTS = ['حساب البنك', 'حساب بوسطة', 'حساب باي موب', 'محفظة إلكترونية', 'أوبريشن'];
async function withdrawTransfer(run: Run, row: Json, account: unknown, settlement: { cash: number } | null, by: string | null) {
  if (typeof account !== 'string' || !MONEY_ACCOUNTS.includes(account)) return null;
  const cash = Math.round((settlement ? settlement.cash : Number(row.amount) || 0) * 100) / 100;
  if (!(cash > 0)) return { result: 'nothing', amount: 0 };
  let name: string | null = null;
  if (row.vendor_id) { const v = await run.db.from('vendors').select('name').eq('id', row.vendor_id).maybeSingle(); name = v.data && typeof v.data.name === 'string' ? v.data.name.slice(0, 80) : null; }
  const day = new Date(Date.parse(run.now())).toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' });
  const { data, error } = await run.db.from('acc_account_moves').insert({ account, on_date: day, direction: 'withdraw', amount: cash,
    note: 'تحويل طلب السحب #' + row.id + (name ? ' — ' + name : ''), beneficiary_kind: row.vendor_id ? 'vendor' : 'other', beneficiary: name ?? 'مبتكر',
    vendor_id: row.vendor_id ?? null, withdraw_id: row.id, created_by: by, dup_ok: true }).select('id');
  if (error) { await logSync(run.db, { kind: run.kind, direction: 'in', entity: 'acc_account_moves', entity_id: String(row.id), action: 'withdraw_transfer', result: 'error', detail: { code: error.code ?? null } }); return { result: 'error', amount: cash }; }
  return { result: 'ok', amount: cash, id: Array.isArray(data) && data[0] ? data[0].id : null, account };
}

// ---------------------------------------------------------------- withdraw_reject (the owner 18 Nov)

// The owner (18 Nov — «ضفلي امكانية رفض طلب السحب و يسمع علي dokan بالرفض»): reject a pending Dokan withdraw request — Dokan has no
// «rejected», its reject is «cancelled» (the amount goes back to the maker's balance on its own). The same people and the same
// steps as an approve: pending in our mirror and still pending on Dokan (GET first, else skipped/stale and the mirror corrected),
// WOO_PUSH_ENABLED, never the sync secret. The member's reason goes to Dokan as the request's note (the maker may see it) — never
// into the log or our mirror. Nothing settles: the maker's open moves wait for the next request.
const rejectNote = (v: unknown) => (typeof v === 'string' ? v.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 200) : '');
async function withdrawReject(run: Run, args: Json) {
  const id = wooId(args.id);
  const note = rejectNote(args.note);
  if (id === null || note.length < 2) return json(400, { error: 'bad_request', field: id === null ? 'id' : 'note' });
  const { data: row, error } = await run.db.from('dokan_withdrawals').select('id, woo_vendor_id, vendor_id, amount, status').eq('id', id).maybeSingle();
  if (error) throw new Error(`dokan_withdrawals: ${error.message}`);
  if (!row) return json(404, { error: 'withdraw_not_found' });
  const entry = { kind: 'push', direction: 'out', entity: 'dokan_withdrawals', entity_id: String(id), action: 'withdraw_reject' };
  const skip = async (reason: string, status: string) => {
    await logSync(run.db, { ...entry, result: 'skipped', detail: { reason, status } });
    return json(200, { action: 'withdraw_reject', result: 'skipped', reason, status });
  };
  if (row.status !== 'pending') return await skip('not_pending', row.status);
  if (!pushEnabled(run.env)) return await skip('push_disabled', row.status);
  const woo = run.woo();
  const mirror = async (status: string) => {
    const upd = await run.db.from('dokan_withdrawals').update({ status, synced_at: run.now() }).eq('id', id);
    if (upd.error) throw new Error(`dokan_withdrawals: ${upd.error.message}`);
  };
  const before = (await woo.get(`dokan/v1/withdraw/${id}`)).data;
  const current = strOrNull(isObj(before) ? before.status : null, 20) ?? 'unknown';
  if (current !== 'pending') { await mirror(current); return await skip('stale', current); }
  const after = (await woo.put(`dokan/v1/withdraw/${id}`, { status: 'cancelled', note })).data;
  const status = strOrNull(isObj(after) ? after.status : null, 20) ?? 'cancelled';
  await mirror(status);
  // the maker's balance right away (Dokan gave the amount back); a failure here waits for the hourly run
  const store = wooId(row.woo_vendor_id);
  if (store !== null && row.vendor_id) await readBalances(run, [{ id: row.vendor_id, woo_vendor_id: store }], run.now());
  await logSync(run.db, { ...entry, result: 'ok', detail: { status, amount: row.amount } });
  return json(200, { action: 'withdraw_reject', result: 'ok', status });
}

// ---------------------------------------------------------------- withdraw_create (0078 — «تسوية دلوقتي»)

// The owner (11 Nov): when the maker has no request, the system asks Dokan for one — his whole Dokan balance, or (22 Nov) the amount typed (= the net + the moves
// we paid him, which Dokan does not count), pending until it is approved like any other. The body names the maker only: the
// amount is Dokan's own balance read now (stores/{id}/stats), the method the bank (the only one: the owner's rule), the note a
// fixed line. Never with a pending request (ours or Dokan's own check); WOO_PUSH_ENABLED gates it (skipped/push_disabled before
// any call); a refusal of Dokan's (4xx) comes back as refused with its code. The new request lands in the mirror at once.
const WITHDRAW_NOTE = 'تسوية من سيستم إبتكر';
async function withdrawCreate(run: Run, args: Json) {
  const vendorId = typeof args.vendor_id === 'string' && UUID.test(args.vendor_id) ? args.vendor_id.toLowerCase() : null;
  if (vendorId === null) return json(400, { error: 'bad_request' });
  // the owner 22 Nov («اقدر اعمل طلب سحب من السيستم ف اي وقت و يبقي بالمبلغ اللي اكتبه بايدي مدام لسه فيه رصيد … ولو المبلغ … مش قد
  // الرصيد … يرفض»): an amount the member typed — more than 0, two decimals at most — up to the maker's Dokan balance read now
  // (over it = skipped/over_balance with the balance, nothing written); none = the whole balance as before («تقفيل الحساب»)
  const typed = args.amount === undefined || args.amount === null || args.amount === '' ? null : Number(args.amount);
  if (typed !== null && !(Number.isFinite(typed) && typed > 0 && Math.round(typed * 100) === typed * 100 && typed <= 10_000_000)) return json(400, { error: 'bad_amount' });
  const { data: v, error } = await run.db.from('vendors').select('id, woo_vendor_id').eq('id', vendorId).maybeSingle();
  if (error) throw new Error(`vendors: ${error.message}`);
  if (!v) return json(404, { error: 'vendor_not_found' });
  const store = wooId(v.woo_vendor_id);
  if (store === null) return json(409, { error: 'no_store' });
  const entry = { kind: 'push', direction: 'out', entity: 'dokan_withdrawals', entity_id: 'store:' + store, action: 'withdraw_create' };
  const skip = async (reason: string, extra: Json = {}) => {
    await logSync(run.db, { ...entry, result: 'skipped', detail: { reason } });
    return json(200, { action: 'withdraw_create', result: 'skipped', reason, ...extra });
  };
  // the push check comes after «one pending at a time» (a pending one is said even with the push off) — then the shared request
  const { data: open, error: openErr } = await run.db.from('dokan_withdrawals').select('id').eq('woo_vendor_id', store).eq('status', 'pending');
  if (openErr) throw new Error(`dokan_withdrawals: ${openErr.message}`);
  if ((open ?? []).length) return await skip('pending_exists', { id: Number(open[0].id) });
  if (!pushEnabled(run.env)) return await skip('push_disabled');
  const r = await dokanWithdraw({ db: run.db, woo: run.woo(), vendorId: v.id, store, amount: typed, note: WITHDRAW_NOTE, now: run.now() });
  if (!r.ok) {
    const { reason, ok: _ok, ...extra } = r;
    if (reason === 'refused') {
      await logSync(run.db, { ...entry, result: 'skipped', detail: { reason: 'refused', code: extra.code, ...(extra.hint ? { hint: extra.hint } : {}) } });
      return json(409, { action: 'withdraw_create', result: 'refused', reason: extra.code, ...(extra.hint ? { hint: extra.hint } : {}) });
    }
    return await skip(reason, extra);
  }
  const row = r.row;
  // [#19]: the system made it — «داخلي» (0152; before the migration the column is unknown and the request stays unmarked)
  await run.db.from('dokan_withdrawals').update({ internal: true }).eq('id', row.id); // best effort: the request itself is made and mirrored
  await logSync(run.db, { ...entry, entity_id: String(row.id), result: 'ok', detail: { amount: row.amount, status: row.status } });
  return json(200, { action: 'withdraw_create', result: 'ok', id: row.id, amount: row.amount, status: row.status });
}

// ---------------------------------------------------------------- products (phase 5, decision 5)

// Every product write: WOO_PUSH_ENABLED first (skipped/push_disabled, no call to the site), a woo_sync_log row per
// attempt (entity products, the field names only — never a price or a description), and the mirror refreshed from
// WooCommerce's own answer. The Arabic translation (WPML) gets the status / price / stock too and its own name and
// descriptions; categories, brands and images stay on the product itself.
const productEntry = (id: number | null, action: string) => ({ kind: 'push', direction: 'out', entity: 'products', entity_id: id === null ? null : String(id), action });
const idList = (v: unknown, max: number) => (Array.isArray(v) && v.length >= 1 && v.length <= max && v.every((x) => wooId(x) !== null) ? [...new Set(v.map((x) => wooId(x) as number))] : null);
const pushSkip = async (run: Run, action: string, id: number | null, extra: Json = {}) => {
  await logSync(run.db, { ...productEntry(id, action), result: 'skipped', detail: { reason: 'push_disabled', ...extra } });
  return json(200, { action, result: 'skipped', reason: 'push_disabled' });
};
// the Arabic translation ids of these products, from the mirror (translation_ids.ar, when it is another product)
async function arIds(run: Run, ids: number[]) {
  const { data, error } = await run.db.from('products').select('id, translation_ids').in('id', ids);
  if (error) throw new Error(`products: ${error.message}`);
  const out = new Map<number, number>();
  for (const r of data ?? []) { const ar = wooId(isObj(r.translation_ids) ? r.translation_ids.ar : null); if (ar !== null && ar !== Number(r.id)) out.set(Number(r.id), ar); }
  return out;
}

// A bulk write the site is slow on (Safwat 27 Dec — docs/superpowers/plans/2026-12-27-products-fixes.md decision 1): a batch goes to the
// site WRITE_CHUNK products a request; a request the site did not answer (a timeout, a 5xx) is not «failed» — its products are read back
// from the site, the ones that took the write count as done, and only the rest is sent once more (the same absolute values, so a second
// send changes nothing twice). A clear refusal (4xx) still throws. → { rows: the site's rows of the products that have the write,
// failed: the ids that do not (or could not be checked) }.
const WRITE_CHUNK = 5;
const WRITE_BUDGET_MS = 75_000; // no new write starts after this — the request itself ends at 150 s; the page sends the rest again
const lostAnswer = (e: unknown) => e instanceof WooError && (e.status === 0 || (e.status >= 200 && e.status < 300) || e.status === 408 || e.status === 429 || e.status >= 500);
const COMPARABLE = ['status', 'regular_price', 'sale_price', 'manage_stock', 'stock_quantity', 'stock_status', 'backorders', 'low_stock_amount', 'categories', 'brands'];
// does the site's row carry the write? Terms as a set, numbers as numbers ('900' = '900.00'), an empty value as empty
function hasWrite(row: Json, want: Json): boolean {
  return Object.entries(want).every(([k, v]) => {
    if (k === 'id') return true;
    // an attribute write: the id alone says nothing (a style changed from «Bohemian» to «Rustic» keeps its id) — its options answer it
    if (k === 'attributes') return sameAttributes(row.attributes, v);
    const cur = row[k];
    if (Array.isArray(v)) { const set = (l: unknown) => (Array.isArray(l) ? [...new Set(l.map((x) => wooId(isObj(x) ? x.id : null)).filter((x) => x !== null))].sort().join() : null); return set(cur) === set(v); }
    if (v === null || v === '') return cur === null || cur === '' || cur === undefined;
    if (typeof v === 'boolean') return cur === v;
    const a = Number(v), b = Number(cur); if (cur !== '' && cur != null && Number.isFinite(a) && Number.isFinite(b)) return a === b;
    return String(cur ?? '') === String(v);
  });
}
async function safeBatch(run: Run, ctx: Ctx, updates: Json[], started: number, size = WRITE_CHUNK): Promise<{ rows: Json[]; failed: number[] }> {
  const rows: Json[] = []; const failed: number[] = [];
  const wait = Number(run.env.WOO_RECHECK_MS ?? 4000);
  const late = () => Date.now() - started > WRITE_BUDGET_MS;
  for (let i = 0; i < updates.length; i += size) {
    let left = updates.slice(i, i + size);
    for (let turn = 0; left.length && turn < 2; turn++) {
      if (late()) break;
      try {
        const res = (await ctx.woo.post('wc/v3/products/batch', { update: left })).data;
        const got = (isObj(res) && Array.isArray(res.update) ? res.update : []).filter((x: Json) => isObj(x) && !isObj(x.error) && wooId(x.id) !== null);
        rows.push(...got); const ok = new Set(got.map((x: Json) => wooId(x.id)));
        failed.push(...left.filter((u) => !ok.has(u.id)).map((u) => u.id as number)); left = []; // answered: a product it refused is not sent again
      } catch (e) {
        if (!lostAnswer(e)) throw e;
        await new Promise((r) => setTimeout(r, wait)); // the site often finishes the write after we stopped waiting
        try {
          const now = (await ctx.woo.get('wc/v3/products', { include: left.map((u) => u.id).join(','), per_page: String(size), lang: 'all', status: 'any' })).data;
          const by = new Map((Array.isArray(now) ? now : []).filter(isObj).map((r: Json) => [wooId(r.id), r]));
          const done = left.filter((u) => { const r = by.get(u.id as number); return r !== undefined && hasWrite(r, u); });
          rows.push(...done.map((u) => by.get(u.id as number) as Json)); left = left.filter((u) => !done.includes(u));
        } catch (e2) { if (!(e2 instanceof WooError)) throw e2; }
      }
    }
    failed.push(...left.map((u) => u.id as number));
  }
  return { rows, failed };
}
// one product's write (product_save) the same way: an answer that did not come is checked on the site when everything written can be
// compared; a text or an image cannot, so that error stays an error
async function safePut(run: Run, ctx: Ctx, id: number, payload: Json): Promise<Json> {
  try { return (await ctx.woo.put(`wc/v3/products/${id}`, toWoo(payload))).data; }
  catch (e) {
    if (!lostAnswer(e) || !Object.keys(payload).every((k) => COMPARABLE.includes(k))) throw e;
    await new Promise((r) => setTimeout(r, Number(run.env.WOO_RECHECK_MS ?? 4000)));
    const row = (await ctx.woo.get(`wc/v3/products/${id}`)).data;
    if (isObj(row) && hasWrite(row, payload)) return row;
    return (await ctx.woo.put(`wc/v3/products/${id}`, toWoo(payload))).data;
  }
}

// The brand in both places (the owner 15 Nov — docs/superpowers/plans/2026-11-15-comments.md decision 81: «المفروض البراند تسمع في
// مكانين علي الويب سايت»): after a write that set a product's WooCommerce brand (`brands` — the taxonomy the system reads), its
// «Product Brand» attribute (pa_brand) is written with the same names — on the product, then on its Arabic translation (the Arabic
// term is made as the English term's translation first, as the studio does). `rows` are the site's own answers to that write: they
// carry `brands` with their names and the product's `attributes`, which go back untouched but for the brand's. No brand = the
// attribute is taken off. Soft: the brand itself is saved either way, and the answer says how the attribute went —
// 'ok' | 'same' (already right) | 'no_attribute' (the site has no pa_brand) | 'partial' | 'failed'. Names only, never logged.
async function syncBrandAttr(run: Run, ctx: Ctx, rows: Json[], ar: Map<number, number>): Promise<{ state: string; written: number }> {
  const list = rows.filter((r) => isObj(r) && wooId(r.id) !== null);
  if (!list.length) return { state: 'same', written: 0 };
  let written = 0, failed = 0;
  try {
    const attrId = wooId((await attributeIds(run, ctx)).brand);
    if (attrId === null) return { state: 'no_attribute', written: 0 };
    // a brand the answer did not name (an older WooCommerce Brands answers ids only) is read from the mirror
    const nameless = [...new Set(list.flatMap((r) => (Array.isArray(r.brands) ? r.brands : []).filter((b: Json) => isObj(b) && wooId(b.id) !== null && !String(b.name ?? '').trim()).map((b: Json) => wooId(b.id) as number)))];
    const mirror = new Map<number, string>();
    if (nameless.length) { const { data } = await run.db.from('woo_brands').select('id, name').in('id', nameless); for (const b of data ?? []) mirror.set(Number(b.id), String(b.name ?? '')); }
    const namesOf = (r: Json) => brandNamesOf({ brands: (Array.isArray(r.brands) ? r.brands : []).filter(isObj).map((b: Json) => ({ id: b.id, name: String(b.name ?? '').trim() || mirror.get(Number(b.id)) || '' })) }) as string[];
    const send = async (upd: Json[]) => {
      for (let i = 0; i < upd.length; i += PRODUCT_BATCH_MAX) {
        const part = upd.slice(i, i + PRODUCT_BATCH_MAX);
        try {
          if (part.length === 1) { await ctx.woo.put(`wc/v3/products/${part[0].id}`, { attributes: part[0].attributes }); written += 1; continue; }
          const r = (await ctx.woo.post('wc/v3/products/batch', { update: part })).data;
          const ok = (isObj(r) && Array.isArray(r.update) ? r.update : []).filter((x: Json) => isObj(x) && !isObj(x.error) && wooId(x.id) !== null).length;
          written += ok; failed += part.length - ok;
        } catch (e) { if (!(e instanceof WooError)) throw e; failed += part.length; }
      }
    };
    const names = new Map<number, string[]>(); const update: Json[] = [];
    for (const r of list) { const id = wooId(r.id) as number; const n = namesOf(r); names.set(id, n); const a = withBrandAttr(r.attributes, attrId, n); if (a) update.push({ id, attributes: a }); }
    await send(update);
    // the translations: read as they are now (their attributes carry the Arabic terms), the brand's set the same way
    const enOf = new Map<number, number>(list.map((r) => [ar.get(wooId(r.id) as number), wooId(r.id) as number] as [number | undefined, number]).filter(([a]) => a != null) as [number, number][]);
    if (enOf.size) {
      const arIdList = [...enOf.keys()];
      const got = arIdList.length === 1 ? [(await ctx.woo.get(`wc/v3/products/${arIdList[0]}`)).data]
        : ((await ctx.woo.get('wc/v3/products', { include: arIdList.join(','), per_page: String(PRODUCT_BATCH_MAX), lang: 'all', status: 'any' })).data ?? []);
      const arUpdate: Json[] = []; const terms = new Set<string>();
      for (const p of (Array.isArray(got) ? got : []).filter(isObj)) {
        const en = enOf.get(wooId(p.id) as number); if (en == null) continue;
        const n = names.get(en) ?? []; const a = withBrandAttr(p.attributes, attrId, n);
        if (a) { arUpdate.push({ id: wooId(p.id), attributes: a }); n.forEach((x) => terms.add(x)); }
      }
      if (terms.size) { const options = [...terms]; if (!(await ensureArTerms(ctx, [{ id: attrId, options }], [{ id: attrId, options }]))) failed += 1; }
      await send(arUpdate);
    }
  } catch (e) { if (!(e instanceof WooError)) throw e; failed += 1; }
  return { state: failed ? (written ? 'partial' : 'failed') : written ? 'ok' : 'same', written };
}

// ---------------------------------------------------------------- the styles of the catalogue (ST33)
// Safwat 30 Dec (the styles on 1,154 products); Claude's answer of 2 Jan 2027 (`answer-ST33-v1.md`) is the whole of this action — the
// screen counts first, a trial on 5 products, then the rest, and each of its points is a fix of the v2 package. The style is written by
// the brand's own safe path: the product is read as the site has it, one attribute (`pa_style`) is set on that answer, and every other
// attribute goes back untouched — a style write can never drop the brand, the size, the colour or a variation link. The Arabic name is
// the site's own («بوهيمى», never «Bohemian»: `readStyles`), a style the site has not is refused by its name, an empty list takes the
// style off only on a restore, and the answer says what the style was before it (the way back). Behind WOO_PUSH_ENABLED, by a person
// (the admin or `products.bulk`), never by the sync secret.
const STYLE_COUNT_MAX = 100; // the rows of a sheet one request counts (the page sends them 100 a request)
const STYLE_WRITE = 10; // the products one write request carries (the page's WRITE_BATCH)
const STYLE_NAME_MAX = 40;
// the same styles, whatever their order or letter forms («بوهيمى» = «بوهيمي»)
const styleSame = (have: string[], want: string[]) => { const a = new Set(have.map(styleKey).filter(Boolean)); const b = new Set(want.map(styleKey).filter(Boolean)); return a.size === b.size && [...b].every((k) => a.has(k)); };
// the site's own styles by their English and their Arabic names — one lookup for the names a sheet carries
function styleLookup(styles: Json[]): Map<string, Json> {
  const by = new Map<string, Json>();
  for (const s of styles) for (const name of [s.en, s.ar]) { const k = styleKey(name); if (k && !by.has(k)) by.set(k, s); }
  return by;
}
// the site's own answer says which copy a row is: WPML names the English product of an Arabic row in `translations.en`
const isArCopy = (r: Json, id: number) => { const en = wooId(isObj(r.translations) ? r.translations.en : null); return en !== null && en !== id; };

// products_style { updates: [{ id, sku, styles }], commit?, restore? } (≤ 100 rows; the write goes 10 products a request):
// a count (no commit) reads the site and answers { counts: { add, replace, same, missing, sku, not_en }, rows } — the rows are the
// ones that are not a plain «add», each with what its style is now. A write answers { counts: { written, same, failed, ar_written,
// ar_failed, no_ar }, failed_ids, ar_failed_ids, changed_other, before }; `changed_other` is a product whose other attributes the
// site's own answer shows different from what was read before the write (the screen stops on it), and `before` is the way back.
async function productsStyle(run: Run, args: Json): Promise<Response> {
  const commit = args.commit === true;
  const restore = args.restore === true;
  const list = Array.isArray(args.updates) ? args.updates : null;
  if (!list || !list.length) return json(400, { error: 'bad_request', field: 'updates' });
  if (list.length > STYLE_COUNT_MAX) return json(400, { error: 'too_many' });
  const wanted: { id: number; sku: string; styles: string[] }[] = [];
  const seen = new Set<number>();
  for (const u of list) {
    const row = isObj(u) ? u : {};
    const id = wooId(row.id);
    if (id === null || seen.has(id)) return json(400, { error: 'bad_request', field: 'updates' });
    if (!Array.isArray(row.styles)) return json(400, { error: 'bad_request', field: 'styles' });
    const names: string[] = [];
    for (const x of row.styles as unknown[]) { const s = typeof x === 'string' ? x.trim() : ''; if (!s || s.length > STYLE_NAME_MAX) return json(400, { error: 'bad_request', field: 'styles' }); if (!names.includes(s)) names.push(s); }
    if (!names.length && !restore) return json(400, { error: 'bad_request', field: 'styles' }); // an empty list takes the style off: only a restore says that
    seen.add(id);
    wanted.push({ id, sku: typeof row.sku === 'string' ? String(row.sku).trim() : '', styles: names });
  }
  // the gate before any call to the site when the write is real (a count is a read and goes through)
  if (commit && !pushEnabled(run.env)) return await pushSkip(run, 'products_style', null, { count: wanted.length });
  const ctx = await run.ctx();
  let site: { attribute: boolean; attr?: number; styles: Json[] };
  try { site = await readStyles(ctx); } catch (e) { if (!(e instanceof WooError)) throw e; return json(502, { error: 'woo_error' }); }
  const attrId = wooId(site.attr);
  if (!site.attribute || attrId === null) return json(409, { error: 'no_attribute' });
  const byStyle = styleLookup(site.styles);
  // every name must be a style of the site with an Arabic name: the English product takes the English name, its translation the
  // Arabic one (never a new term in the Arabic shop). A name the site has not = 400 by its name, and nothing is written (18 Nov)
  const picked: { id: number; sku: string; en: string[]; ar: string[] }[] = [];
  for (const w of wanted) {
    const en: string[] = []; const ar: string[] = [];
    for (const name of w.styles) {
      const hit = byStyle.get(styleKey(name));
      if (!hit || !String(hit.ar ?? '').trim()) return json(400, { error: 'unknown_style', name });
      const siteEn = String(hit.en); const siteAr = String(hit.ar);
      if (!en.includes(siteEn)) { en.push(siteEn); ar.push(siteAr); }
    }
    picked.push({ id: w.id, sku: w.sku, en, ar });
  }
  const ids = picked.map((p) => p.id);
  const got: Json[] = [];
  try {
    for (let i = 0; i < ids.length; i += PRODUCT_BATCH_MAX) {
      const part = ids.slice(i, i + PRODUCT_BATCH_MAX);
      const rows = (await ctx.woo.get('wc/v3/products', { include: part.join(','), per_page: String(PRODUCT_BATCH_MAX), lang: 'all', status: 'any' })).data;
      got.push(...(Array.isArray(rows) ? rows : []).filter(isObj));
    }
  } catch (e) { if (!(e instanceof WooError)) throw e; return json(502, { error: 'woo_error' }); }
  const at = new Map<number, Json>();
  for (const r of got) { const id = wooId(r.id); if (id !== null) at.set(id, r); }
  // the translations: the mirror's, then the site's own answer
  const arOfEn = new Map<number, number>(await arIds(run, ids));
  for (const r of got) { const id = wooId(r.id); const a = wooId(isObj(r.translations) ? r.translations.ar : null); if (id !== null && a !== null && a !== id) arOfEn.set(id, a); }
  const arSet = new Set(arOfEn.values());
  type StyleState = 'add' | 'replace' | 'same' | 'missing' | 'sku' | 'not_en';
  const rows: { id: number; state: StyleState; now: string[]; site: Json | null }[] = [];
  for (const p of picked) {
    const r = at.get(p.id);
    if (!r) { rows.push({ id: p.id, state: 'missing', now: [], site: null }); continue; }
    // the row's id is the Arabic copy: it takes the Arabic names, never the English ones — refused as not_en
    if (isArCopy(r, p.id) || arSet.has(p.id)) { rows.push({ id: p.id, state: 'not_en', now: [], site: r }); continue; }
    const siteSku = String(r.sku ?? '').trim();
    if (!p.sku) { rows.push({ id: p.id, state: 'missing', now: [], site: r }); continue; } // no SKU on the row: nothing proves it is the product
    if (siteSku !== p.sku) { rows.push({ id: p.id, state: 'sku', now: [], site: r }); continue; }
    const now = attrOptions(r.attributes, attrId);
    rows.push({ id: p.id, state: styleSame(now, p.en) ? 'same' : now.length ? 'replace' : 'add', now, site: r });
  }
  const counts = { add: 0, replace: 0, same: 0, missing: 0, sku: 0, not_en: 0 };
  for (const r of rows) counts[r.state] += 1;
  // what the style was before the write: the way back (the screen keeps it, and the log says it too)
  const before = rows.filter((r) => r.state === 'add' || r.state === 'replace' || r.state === 'same').map((r) => ({ id: r.id, styles: r.now }));
  if (!commit) return json(200, { action: 'products_style', result: 'ok', dry: true, counts, rows: rows.filter((r) => r.state !== 'add').map((r) => ({ id: r.id, state: r.state, now: r.now })) });
  const want = new Map(picked.map((p) => [p.id, p] as [number, { id: number; sku: string; en: string[]; ar: string[] }]));
  const changes = styleUpdates(rows.filter((r) => r.state === 'add' || r.state === 'replace').map((r) => ({ id: r.id, attributes: r.site ? r.site.attributes : null, styles: (want.get(r.id) as { en: string[] }).en })), attrId);
  const started = Date.now();
  const en = await safeBatch(run, ctx, changes, started, STYLE_WRITE);
  const written = new Set(en.rows.map((r) => wooId(r.id)).filter((x): x is number => x !== null));
  const failedIds = en.failed;
  // the translations: every product whose English is right now — written, or already right (a re-run fixes the Arabic of the ones the
  // first run left as «same»). WPML may have carried the style over, so the Arabic copy is read first and only what differs is written
  const rightIds = [...new Set(rows.filter((r) => r.state === 'same').map((r) => r.id).concat([...written]))];
  const noAr = rightIds.filter((id) => !arOfEn.has(id));
  const arOf = new Map<number, number>(); const enOfAr = new Map<number, number>();
  for (const id of rightIds) { const a = arOfEn.get(id); if (a !== undefined) { arOf.set(id, a); enOfAr.set(a, id); } }
  const arFailed: number[] = [];
  let arWritten: Json[] = [];
  const changed = new Set<number>();
  for (const r of en.rows) { const id = wooId(r.id); const pre = id === null ? undefined : at.get(id); if (id !== null && pre && !sameOtherAttrs(pre.attributes, r.attributes, attrId)) changed.add(id); }
  if (arOf.size) {
    const arList = [...arOf.values()];
    const arRead = new Map<number, Json>();
    try {
      for (let i = 0; i < arList.length; i += PRODUCT_BATCH_MAX) {
        const part = arList.slice(i, i + PRODUCT_BATCH_MAX);
        const rows2 = (await ctx.woo.get('wc/v3/products', { include: part.join(','), per_page: String(PRODUCT_BATCH_MAX), lang: 'all', status: 'any' })).data;
        for (const r of (Array.isArray(rows2) ? rows2 : []).filter(isObj)) { const id = wooId(r.id); if (id !== null) arRead.set(id, r); }
      }
    } catch (e) { if (!(e instanceof WooError)) throw e; arFailed.push(...[...arOf.keys()]); }
    const arChanges: Json[] = [];
    for (const [enId, arId2] of arOf) {
      const r = arRead.get(arId2);
      if (!r) { if (!arFailed.includes(enId)) arFailed.push(enId); continue; }
      const wantAr = (want.get(enId) as { ar: string[] }).ar;
      if (styleSame(attrOptions(r.attributes, attrId), wantAr)) continue;
      const attrs = withTermAttr(r.attributes, attrId, wantAr);
      if (attrs) arChanges.push({ id: arId2, attributes: attrs });
    }
    if (arChanges.length) {
      const ar = await safeBatch(run, ctx, arChanges, Date.now(), STYLE_WRITE);
      arWritten = ar.rows;
      for (const f of ar.failed) { const enId = enOfAr.get(f); if (enId !== undefined && !arFailed.includes(enId)) arFailed.push(enId); }
      for (const r of arWritten) { const id = wooId(r.id); const pre = id === null ? undefined : arRead.get(id); const enId = id === null ? undefined : enOfAr.get(id); if (pre && enId !== undefined && !sameOtherAttrs(pre.attributes, r.attributes, attrId)) changed.add(enId); }
    }
  }
  await writeProducts(ctx, [...en.rows, ...arWritten].filter(isObj));
  const final = { written: written.size, same: rows.filter((r) => r.state === 'same').length, failed: failedIds.length, ar_written: arWritten.length, ar_failed: arFailed.length, no_ar: noAr.length };
  const changedOther = [...changed];
  const result = failedIds.length || arFailed.length ? (written.size ? 'partial' : 'failed') : 'ok';
  await logSync(run.db, { ...productEntry(null, 'products_style'), result: result === 'ok' ? 'ok' : 'error', detail: { ...final, before, ...(changedOther.length ? { changed_other: changedOther } : {}) } });
  return json(200, { action: 'products_style', result, counts: final, failed_ids: failedIds, ar_failed_ids: arFailed, changed_other: changedOther, before });
}

// The Arabic translation follows the categories (Safwat 22 Dec — docs/superpowers/plans/2026-12-22-category-delete.md decision 1:
// «مسح القسم بعد انشاؤه من السيستم فيه مشكلة»): WPML / WCML copies a category added to an English product onto its Arabic translation,
// but not one taken off it — after «إزالة من القسم» the Arabic product stayed in the Arabic category (the Arabic shop kept showing it
// there, and the category could not be deleted). So after a write that set a product's categories, each translation is read as it is
// now and given exactly the Arabic twins (woo_categories.ar_id, 0121) of its English product's categories, as the site answered them;
// an Arabic term that is no known category's twin is left as it is, and a translation is never left with no category. Soft, like the
// brand's attribute: the English categories are saved either way → { state: 'ok' | 'same' | 'partial' | 'failed', fixed, rows }
// (rows = the site's answers for the translations it changed, for the mirror). Counts only in the log.
async function syncArCategories(run: Run, ctx: Ctx, rows: Json[], ar: Map<number, number>): Promise<{ state: string; fixed: number; rows: Json[] }> {
  const idOf = (c: unknown) => wooId(isObj(c) ? c.id : null);
  // the translation: the mirror's, else the one the site's own answer names (WPML's `translations`)
  const arOf = (r: Json) => { const id = wooId(r.id) as number; const a = ar.get(id) ?? wooId(isObj(r.translations) ? r.translations.ar : null); return a !== null && a !== id ? a : null; };
  const list = rows.filter((r) => isObj(r) && wooId(r.id) !== null && Array.isArray(r.categories) && arOf(r) !== null);
  if (!list.length) return { state: 'same', fixed: 0, rows: [] };
  let fixed = 0, failed = 0; const done: Json[] = [];
  try {
    const { data: cats, error } = await run.db.from('woo_categories').select('id, ar_id').not('ar_id', 'is', null).range(0, 9999);
    if (error) return { state: 'failed', fixed: 0, rows: [] }; // the mirror unreadable (or before 0121): the English write stands
    const twin = new Map<number, number>();
    for (const c of cats ?? []) { const a = wooId(c.ar_id); if (a !== null && a !== Number(c.id)) twin.set(Number(c.id), a); }
    const twins = new Set(twin.values());
    if (!twins.size) return { state: 'same', fixed: 0, rows: [] };
    const want = new Map<number, number[]>(); // the translation's id → the twins of its English product's categories
    for (const r of list) {
      const en = (r.categories as unknown[]).map(idOf).filter((x): x is number => x !== null);
      want.set(arOf(r) as number, [...new Set(en.map((x) => twin.get(x)).filter((x): x is number => x != null))]);
    }
    const arIdList = [...want.keys()];
    const got = arIdList.length === 1 ? [(await ctx.woo.get(`wc/v3/products/${arIdList[0]}`)).data]
      : ((await ctx.woo.get('wc/v3/products', { include: arIdList.join(','), per_page: String(PRODUCT_BATCH_MAX), lang: 'all', status: 'any' })).data ?? []);
    const update: Json[] = [];
    for (const p of (Array.isArray(got) ? got : []).filter(isObj)) {
      const id = wooId(p.id); if (id === null || !want.has(id)) continue;
      const cur = (Array.isArray(p.categories) ? p.categories : []).map(idOf).filter((x: number | null): x is number => x !== null);
      const next = [...new Set([...cur.filter((x) => !twins.has(x)), ...(want.get(id) as number[])])];
      if (!next.length) continue; // never a translation with no category (WooCommerce would put it in «Uncategorized»)
      if (next.length === cur.length && next.every((x) => cur.includes(x))) continue;
      update.push({ id, categories: next.map((x) => ({ id: x })) });
    }
    for (let i = 0; i < update.length; i += PRODUCT_BATCH_MAX) {
      const part = update.slice(i, i + PRODUCT_BATCH_MAX);
      try {
        if (part.length === 1) { const r = (await ctx.woo.put(`wc/v3/products/${part[0].id}`, { categories: part[0].categories })).data; fixed += 1; if (isObj(r) && wooId(r.id) !== null) done.push(r); continue; }
        const r = (await ctx.woo.post('wc/v3/products/batch', { update: part })).data;
        const ok = (isObj(r) && Array.isArray(r.update) ? r.update : []).filter((x: Json) => isObj(x) && !isObj(x.error) && wooId(x.id) !== null);
        fixed += ok.length; failed += part.length - ok.length; done.push(...ok);
      } catch (e) { if (!(e instanceof WooError)) throw e; failed += part.length; }
    }
  } catch (e) { if (!(e instanceof WooError)) throw e; failed += 1; }
  return { state: failed ? (fixed ? 'partial' : 'failed') : fixed ? 'ok' : 'same', fixed, rows: done };
}

// product_get { id }: the product as it is on the site now (+ its Arabic translation's name / descriptions + its
// variations, up to 100), allow-listed (editView / variationView); the mirror is refreshed on the way.
async function productGet(run: Run, args: Json) {
  const id = wooId(args.id);
  if (id === null) return json(400, { error: 'bad_request' });
  const ctx = await run.ctx();
  const p = (await ctx.woo.get(`wc/v3/products/${id}`)).data;
  if (!isObj(p)) return json(502, { error: 'woo_error' });
  const arId = wooId(isObj(p.translations) ? p.translations.ar : null);
  let ar: Json | null = null;
  if (arId !== null && arId !== id) { try { ar = (await ctx.woo.get(`wc/v3/products/${arId}`)).data; } catch (e) { if (!(e instanceof WooError)) throw e; } }
  let variations: Json[] = [];
  if (p.type === 'variable') variations = ((await ctx.woo.get(`wc/v3/products/${id}/variations`, { per_page: 100, page: 1 })).data ?? []).map(variationView).filter(Boolean);
  await writeProducts(ctx, [p, ...(isObj(ar) ? [ar] : [])]);
  const arView = isObj(ar) ? editView(ar) : null;
  // the translation's status too: the page shows when it differs from the product's (a translation added after the product was published)
  return json(200, { action: 'product_get', product: editView(p), ar: arView && { id: arView.id, name: arView.name, short_description: arView.short_description, description: arView.description, seo_title: arView.seo_title, seo_description: arView.seo_description, status: arView.status }, variations });
}

// product_save { id, fields, ar?, variations? }: PUT the product with the allowed fields, the translation with its
// own fields + the shared ones, the variations through variations/batch (update only).
async function productSave(run: Run, args: Json) {
  const id = wooId(args.id);
  if (id === null) return json(400, { error: 'bad_request' });
  const main = cleanFields(args.fields ?? {}, EDIT_FIELDS);
  if (main.error) return json(400, { error: main.error, field: main.field });
  // an image by its link (the «الصور» sheet — Safwat 29 Nov): one of the site's own uploads only, its host the site's (WOO_URL / IMAGE_HOSTS)
  const hosts = imageHosts(run.env);
  if (imageSrcs(main.payload.images).some((src) => !siteImage(src, hosts))) return json(400, { error: 'bad_field', field: 'images' });
  const arF = cleanFields(args.ar ?? {}, AR_FIELDS);
  if (arF.error) return json(400, { error: arF.error, field: `ar.${arF.field}` });
  const vars = Array.isArray(args.variations) ? args.variations : [];
  if (vars.length > PRODUCT_BATCH_MAX) return json(400, { error: 'too_many' });
  const varPayload: Json[] = [];
  for (const v of vars) {
    const vid = wooId(isObj(v) ? v.id : null);
    const { id: _id, ...rest } = isObj(v) ? v : {};
    const c = cleanFields(rest, VARIATION_FIELDS);
    if (vid === null || c.error) return json(400, { error: c.error ?? 'bad_field', field: `variations.${c.field ?? 'id'}` });
    varPayload.push({ id: vid, ...c.payload });
  }
  const fields = Object.keys(main.payload), arFields = Object.keys(arF.payload);
  if (!fields.length && !arFields.length && !varPayload.length) return json(400, { error: 'nothing_to_save' });
  const detail = { fields, ar: arFields, variations: varPayload.length };
  if (!pushEnabled(run.env)) return await pushSkip(run, 'product_save', id, detail);
  const ctx = await run.ctx();
  const saved: Json[] = [];
  if (fields.length) saved.push(await safePut(run, ctx, id, main.payload));
  const shared = sharedOf(main.payload);
  // the translation: the mirror's, else the one the site's own answer names
  const named = isObj(saved[0]) && isObj(saved[0].translations) ? wooId(saved[0].translations.ar) : null;
  const arId = (await arIds(run, [id])).get(id) ?? (named !== id ? named : null);
  if (arFields.length && arId === null) return json(409, { error: 'no_translation' });
  // the Arabic copy did not take a status / price the English one has (Safwat 27 Dec): said, never lost — the English write stands
  let arFailed = false;
  if (arId !== null && (arFields.length || Object.keys(shared).length)) {
    try { const row = await safePut(run, ctx, arId, { ...shared, ...arF.payload }); saved.push(row); if (shared.status !== undefined && isObj(row) && row.status !== undefined && row.status !== shared.status) arFailed = true; }
    catch (e) { if (!(e instanceof WooError) || arFields.length || !fields.length) throw e; arFailed = true; }
  }
  let varFailed = 0;
  if (varPayload.length) {
    const r = (await ctx.woo.post(`wc/v3/products/${id}/variations/batch`, { update: varPayload })).data;
    varFailed = (isObj(r) && Array.isArray(r.update) ? r.update : []).filter((x: Json) => isObj(x) && isObj(x.error)).length;
  }
  // the brand in both places: the WooCommerce brand just written is the product's «Product Brand» attribute too
  const brandAttr = 'brands' in main.payload && isObj(saved[0]) ? await syncBrandAttr(run, ctx, [saved[0]], arId !== null ? new Map([[id, arId]]) : new Map()) : null;
  // the categories: the translation takes the Arabic twins of the ones just written (decision 1 of the category-delete plan)
  const arCats = 'categories' in main.payload && isObj(saved[0]) ? await syncArCategories(run, ctx, [saved[0]], arId !== null ? new Map([[id, arId]]) : new Map()) : null;
  await writeProducts(ctx, [...saved.filter(isObj), ...(arCats ? arCats.rows : [])]);
  const catNote = arCats ? { ar_categories: arCats.state, ar_fixed: arCats.fixed } : {};
  await logSync(run.db, { ...productEntry(id, 'product_save'), result: varFailed || arFailed ? 'error' : 'ok', detail: { ...detail, translation: arId !== null, ...(arFailed ? { ar_failed: true } : {}), variations_failed: varFailed, ...(brandAttr ? { brand_attr: brandAttr.state } : {}), ...catNote } });
  return json(200, { action: 'product_save', result: 'ok', counts: { saved: saved.length, variations: varPayload.length - varFailed, variations_failed: varFailed }, ...(arFailed ? { ar_failed: true } : {}), ...(brandAttr ? { brand_attr: brandAttr.state } : {}), ...(arCats ? { ar_categories: arCats.state } : {}) });
}

// products_batch { update: [{ id, ...fields }] } (≤ 100): wc/v3/products/batch with `update` only — the batch's
// `delete` removes for good, so it is never sent — then the same shared fields on the Arabic translations.
async function productsBatch(run: Run, args: Json) {
  const items = Array.isArray(args.update) ? args.update : null;
  if (!items || !items.length || items.length > PRODUCT_BATCH_MAX) return json(400, { error: 'bad_request' });
  const update: Json[] = [];
  for (const it of items) {
    const id = wooId(isObj(it) ? it.id : null);
    const { id: _id, ...rest } = isObj(it) ? it : {};
    const c = cleanFields(rest, BATCH_FIELDS);
    if (id === null || c.error || !Object.keys(c.payload).length) return json(400, { error: c.error ?? 'bad_field', field: c.field ?? 'id' });
    update.push({ id, ...c.payload });
  }
  const ids = update.map((u) => u.id as number);
  const fields = [...new Set(update.flatMap((u) => Object.keys(u).filter((k) => k !== 'id')))];
  if (!pushEnabled(run.env)) return await pushSkip(run, 'products_batch', null, { count: ids.length, fields });
  const ctx = await run.ctx();
  const ar = await arIds(run, ids);
  const started = Date.now();
  const en = await safeBatch(run, ctx, update, started);
  const okRows = en.rows; const okIds = new Set(okRows.map((r) => wooId(r.id) as number));
  // a product whose translation the mirror does not know yet: the site's own answer names it
  for (const r of okRows) { const id = wooId(r.id) as number; const a = isObj(r.translations) ? wooId(r.translations.ar) : null; if (!ar.has(id) && a !== null && a !== id) ar.set(id, a); }
  // the Arabic copies of the products that took the write; one that did not follow is a failed product (ar_failed_ids), never a silence
  const enOf = new Map<number, number>();
  const arUpdate = update.filter((u) => okIds.has(u.id as number) && ar.has(u.id as number)).map((u) => { const a = ar.get(u.id as number) as number; enOf.set(a, u.id as number); return { id: a, ...sharedOf(u) } as Json; }).filter((u) => Object.keys(u).length > 1);
  let arRows: Json[] = []; let arFailed: number[] = [];
  if (arUpdate.length) {
    try { const r2 = await safeBatch(run, ctx, arUpdate, started); arRows = r2.rows; arFailed = r2.failed.map((x) => enOf.get(x) as number); }
    catch (e) { if (!(e instanceof WooError)) throw e; arFailed = arUpdate.map((u) => enOf.get(u.id as number) as number); }
    const want = new Map(arUpdate.map((u) => [u.id as number, u.status]));
    for (const r of arRows) { const w = want.get(wooId(r.id) as number); if (w !== undefined && r.status !== undefined && r.status !== w) arFailed.push(enOf.get(wooId(r.id) as number) as number); }
  }
  // the brand in both places: every product whose WooCommerce brand this batch set gets its «Product Brand» attribute too
  const branded = new Set(update.filter((u) => 'brands' in u).map((u) => u.id as number));
  const brandAttr = branded.size ? await syncBrandAttr(run, ctx, okRows.filter((r: Json) => branded.has(wooId(r.id) as number)), ar) : null;
  // the categories: each translation takes the Arabic twins of its product's new categories (decision 1 of the category-delete plan)
  const categorized = new Set(update.filter((u) => 'categories' in u).map((u) => u.id as number));
  const arCats = categorized.size ? await syncArCategories(run, ctx, okRows.filter((r: Json) => categorized.has(wooId(r.id) as number)), ar) : null;
  await writeProducts(ctx, [...okRows, ...arRows, ...(arCats ? arCats.rows : [])]);
  const counts = { updated: okRows.length, failed: ids.length - okRows.length, translations: arRows.length };
  const catNote = arCats ? { ar_categories: arCats.state, ar_fixed: arCats.fixed } : {};
  await logSync(run.db, { ...productEntry(null, 'products_batch'), result: counts.failed || arFailed.length ? 'error' : 'ok', detail: { ...counts, ...(arFailed.length ? { ar_failed: arFailed.length } : {}), fields, ids: ids.slice(0, PRODUCT_BATCH_MAX), ...(brandAttr ? { brand_attr: brandAttr.state } : {}), ...catNote } });
  return json(200, { action: 'products_batch', result: 'ok', counts, failed_ids: ids.filter((i) => !okIds.has(i)), ar_failed_ids: arFailed, ...(brandAttr ? { brand_attr: brandAttr.state } : {}), ...(arCats ? { ar_categories: arCats.state } : {}) });
}

// products_trash { ids } / products_restore { ids } (≤ 100): to the trash = DELETE wc/v3/products/{id} with no query
// (never `force`: WordPress empties its trash after 30 days by itself); back = status draft. The product and its translation.
// products_vendor { ids, vendor_id } (≤ 100; the admin or products.bulk — the owner, 1 Nov): the products' maker on the site, the
// studio's own way (decision 9 of 5.2): Dokan's PUT dokan/v1/products/{id} { post_author } on each product and on its Arabic
// translation, the answer's post_author checked (never trusted); the mirror's vendor_id follows the ones that took it. (Phase 5
// decision 18 kept this to the WordPress dashboard — Dokan's route does take the author.) A maker without a store on the site: 409.
async function productsVendor(run: Run, args: Json) {
  const ids = Array.isArray(args.ids) ? [...new Set(args.ids.map((x: unknown) => wooId(x)).filter((x: number | null): x is number => x !== null))] : [];
  const vendorId = typeof args.vendor_id === 'string' && /^[0-9a-f-]{36}$/i.test(args.vendor_id) ? args.vendor_id : null;
  if (!vendorId) return json(400, { error: 'bad_request', field: 'vendor_id' });
  if (!ids.length || ids.length > PRODUCT_BATCH_MAX) return json(400, { error: 'bad_request', field: 'ids' });
  const { data: vendor } = await run.db.from('vendors').select('id, woo_vendor_id').eq('id', vendorId).maybeSingle();
  if (!isObj(vendor)) return json(404, { error: 'not_found' });
  const owner = wooId(vendor.woo_vendor_id);
  if (owner === null) return json(409, { error: 'no_store' });
  if (!pushEnabled(run.env)) return await pushSkip(run, 'products_vendor', null, { count: ids.length, vendor_id: vendorId });
  const ctx = await run.ctx();
  const ar = await arIds(run, ids);
  const put = async (id: number) => {
    try { return wooId(((await ctx.woo.put(`dokan/v1/products/${id}`, { post_author: owner })).data as Json)?.post_author) === owner; }
    catch (e) { if (!(e instanceof WooError)) throw e; return false; }
  };
  const moved: number[] = []; const failed: number[] = []; const rows: number[] = [];
  for (const id of ids) {
    if (!(await put(id))) { failed.push(id); continue; }
    moved.push(id); rows.push(id);
    const arId = ar.get(id);
    if (arId && await put(arId)) rows.push(arId);
  }
  if (rows.length) await run.db.from('products').update({ vendor_id: vendorId }).in('id', rows);
  await logSync(run.db, { ...productEntry(null, 'products_vendor'), result: failed.length ? 'error' : 'ok', detail: { moved: moved.length, failed: failed.length, vendor_id: vendorId, ids: ids.slice(0, PRODUCT_BATCH_MAX) } });
  return json(200, { action: 'products_vendor', result: 'ok', counts: { moved: moved.length, failed: failed.length }, failed_ids: failed });
}

// inventory_push { skus? } (phase 7, decision 1 c; the admin or inventory.edit + products.edit): the site quantity of the SKUs Ibtekr owns («ملك ابتكر» lots) = the hub's
// available pieces held «متاح للبيع» (siteQuantities). Off until the settings row «inventory» has wooSync = true, and gated by
// WOO_PUSH_ENABLED; a maker's «أمانة» SKU is never touched. The product of the mirror by its SKU (not the Arabic one), then its
// Arabic translation: PUT manage_stock + stock_quantity; the mirror follows. Counts and SKUs only in the log.
async function inventoryPush(run: Run, args: Json) {
  const skus = skuList(args.skus);
  if (skus === null) return json(400, { error: 'bad_request', field: 'skus' });
  const { data: set } = await run.db.from('settings').select('data').eq('section', 'inventory').maybeSingle();
  if (!(isObj(set) && isObj(set.data) && set.data.wooSync === true)) {
    await logSync(run.db, { ...productEntry(null, 'inventory_push'), result: 'skipped', detail: { reason: 'off', count: skus?.length ?? 0 } });
    return json(200, { action: 'inventory_push', result: 'skipped', reason: 'off' });
  }
  if (!pushEnabled(run.env)) return await pushSkip(run, 'inventory_push', null, { count: skus?.length ?? 0 });
  let q = run.db.from('inv_lots').select('id, sku, reason, mode, closed_at').eq('mode', OWNED);
  if (skus) q = q.in('sku', skus);
  const { data: lots, error: lotErr } = await q;
  if (lotErr) throw new Error(`inv_lots: ${lotErr.message}`);
  const lotIds = (lots ?? []).map((l: Json) => l.id);
  const { data: moves, error: mvErr } = lotIds.length ? await run.db.from('inv_moves').select('lot_id, type, qty').in('lot_id', lotIds) : { data: [], error: null };
  if (mvErr) throw new Error(`inv_moves: ${mvErr.message}`);
  const qty = siteQuantities(lots ?? [], moves ?? []) as Map<string, number>;
  const counts = { pushed: 0, missing: 0, failed: 0 };
  if (!qty.size) { await logSync(run.db, { ...productEntry(null, 'inventory_push'), result: 'ok', detail: { ...counts } }); return json(200, { action: 'inventory_push', result: 'ok', counts, missing: [], failed: [] }); }
  const { data: prods, error: pErr } = await run.db.from('products').select('id, sku, lang, translation_ids, trashed_at').in('sku', [...qty.keys()]);
  if (pErr) throw new Error(`products: ${pErr.message}`);
  const main = new Map<string, number>();
  for (const p of prods ?? []) { if (p.lang === 'ar' || p.trashed_at) continue; const k = String(p.sku ?? '').trim(); if (k && !main.has(k)) main.set(k, Number(p.id)); }
  const ar = main.size ? await arIds(run, [...main.values()]) : new Map<number, number>();
  const ctx = await run.ctx();
  const missing: string[] = []; const failed: string[] = [];
  for (const [sku, n] of qty) {
    const id = main.get(sku); if (id === undefined) { missing.push(sku); continue; }
    try {
      for (const pid of [id, ...(ar.has(id) ? [ar.get(id) as number] : [])]) {
        await ctx.woo.put(`wc/v3/products/${pid}`, { manage_stock: true, stock_quantity: n });
        await run.db.from('products').update({ manage_stock: true, stock_quantity: n }).eq('id', pid);
      }
      counts.pushed += 1;
    } catch (e) { if (!(e instanceof WooError)) throw e; failed.push(sku); }
  }
  counts.missing = missing.length; counts.failed = failed.length;
  await logSync(run.db, { ...productEntry(null, 'inventory_push'), result: failed.length ? 'error' : 'ok', detail: { ...counts, skus: [...qty.keys()].slice(0, 50) } });
  return json(200, { action: 'inventory_push', result: 'ok', counts, missing, failed });
}

// stock_push { skus? } (Safwat 19 Dec — docs/superpowers/plans/2026-12-19-product-stock.md, stage 2; 0273): the real stock on the site.
// The rows of product_stock_due() — a SKU switched on whose figure moved, or switched off and not put back yet — each written on its
// site entity: a Simple product (and its Arabic translation) or a Variation of a Variable product (WCML follows the translation's).
// The site entity is read first: its SKU must be the row's (a variation the page named is checked here), the first write saves what
// the site had (put back when the switch goes off), and a sale the site counted that the system has not read yet makes the row wait
// (stockPushPlan). Gated by WOO_PUSH_ENABLED; a person names the SKUs and writes now, the cron leaves a failure an hour before trying
// again. The row records the figure written; the log has counts and SKUs only.
async function stockPush(run: Run, args: Json) {
  const only = skuList(args.skus);
  if (only === null) return json(400, { error: 'bad_request', field: 'skus' });
  if (!pushEnabled(run.env)) return await pushSkip(run, 'stock_push', null, { count: only?.length ?? 0 });
  const { data, error } = await run.db.rpc('product_stock_due');
  if (error) throw new Error(`product_stock_due: ${error.message}`);
  const nowMs = Date.parse(run.now());
  let rows: Json[] = (Array.isArray(data) ? data : []).filter(isObj);
  rows = only ? rows.filter((r) => only.includes(String(r.sku))) : rows.filter((r) => !r.push_error || !r.tried_at || nowMs - Date.parse(String(r.tried_at)) >= 3600000);
  rows = rows.slice(0, STOCK_PUSH_MAX);
  const counts = { pushed: 0, restored: 0, waiting: 0, failed: 0 };
  const failed: string[] = [];
  if (!rows.length) return json(200, { action: 'stock_push', result: 'ok', counts, failed });
  const ctx = await run.ctx();
  const simple = [...new Set(rows.filter((r) => wooId(r.variation_id) === null).map((r) => wooId(r.product_id)).filter((x): x is number => x !== null))];
  const ar = simple.length ? await arIds(run, simple) : new Map<number, number>();
  const at = new Date(nowMs).toISOString();
  const mark = async (r: Json, patch: Json) => { await run.db.from('product_stock').update({ ...patch, tried_at: at }).eq('sku', r.sku).eq('site_sync', r.site_sync === true); };
  for (const r of rows) {
    const pid = wooId(r.product_id); const vid = wooId(r.variation_id);
    if (pid === null) continue;
    const path = vid === null ? `wc/v3/products/${pid}` : `wc/v3/products/${pid}/variations/${vid}`;
    try {
      const site = (await ctx.woo.get(path)).data;
      if (!isObj(site) || String(site.sku ?? '').trim() !== String(r.sku)) { counts.failed += 1; failed.push(String(r.sku)); await mark(r, { push_error: 'sku_mismatch' }); continue; }
      const plan = stockPushPlan(r, site, nowMs);
      if (plan.wait) { counts.waiting += 1; continue; }
      const saved: Json[] = [(await ctx.woo.put(path, plan.payload)).data];
      const arId = vid === null ? ar.get(pid) : undefined;
      if (arId !== undefined) saved.push((await ctx.woo.put(`wc/v3/products/${arId}`, plan.payload)).data);
      if (vid === null) await writeProducts(ctx, saved.filter(isObj));
      if (r.site_sync === true) { await mark(r, { pushed: r.desired, pushed_at: at, push_error: null, ...(plan.before ? { site_before: plan.before } : {}) }); counts.pushed += 1; }
      else { await mark(r, { pushed: null, pushed_at: null, site_before: null, push_error: null }); counts.restored += 1; }
    } catch (e) {
      if (!(e instanceof WooError)) throw e;
      counts.failed += 1; failed.push(String(r.sku));
      await mark(r, { push_error: e.status === 404 ? 'not_found' : 'woo_' + (Number(e.status) || 0) });
    }
  }
  await logSync(run.db, { ...productEntry(null, 'stock_push'), result: counts.failed ? 'error' : 'ok', detail: { ...counts, skus: rows.map((r) => String(r.sku)).slice(0, 50) } });
  return json(200, { action: 'stock_push', result: 'ok', counts, failed });
}

// product_duplicate { id } (phase 12 T2, decision 9; the admin or products.add = F; WOO_PUSH_ENABLED): «تكرار كمنتج جديد» — a draft copy on
// the site of the product as it is now: its texts, prices, stock, categories, brands, attributes and the same media (the ids), under a
// new SKU from the studio's serial (sku_serial_take with the member's own client: the RPC checks products.add), then its variations
// (each under its SKU on the new serial), then the Arabic translation (WPML, linked with translation_of — one that came back unlinked
// is trashed, never force), then the maker (Dokan's post_author = the source's store) on both, like the studio. The mirror takes the
// new rows. Names and counts in the log only.
async function productDuplicate(run: Run, args: Json, member: Db | null) {
  const srcId = wooId(args.id);
  if (srcId === null) return json(400, { error: 'bad_request', field: 'id' });
  if (!member) return json(401, { error: 'unauthorized' });
  if (!pushEnabled(run.env)) return await pushSkip(run, 'product_duplicate', srcId, { source: srcId });
  const ctx = await run.ctx();
  let src = (await ctx.woo.get(`wc/v3/products/${srcId}`)).data as Json;
  if (!isObj(src)) return json(502, { error: 'woo_error' });
  // the Arabic row was sent: copy from its English product (the translation follows)
  const en = isObj(src.translations) ? wooId(src.translations.en) : null;
  if (src.lang === 'ar' && en !== null && en !== srcId) { const e = (await ctx.woo.get(`wc/v3/products/${en}`)).data; if (isObj(e)) src = e; }
  const id = wooId(src.id) ?? srcId;
  const arId = isObj(src.translations) ? wooId(src.translations.ar) : null;
  const { data: serialRaw, error: serialErr } = await member.rpc('sku_serial_take', { n: 1 });
  const serial = serialErr ? null : Number(serialRaw);
  if (serial === null || !Number.isInteger(serial)) return json(serialErr?.code === '42501' ? 401 : 502, { error: serialErr?.code === '42501' ? 'unauthorized' : 'serial_failed' });
  const sku = duplicateSku(src.sku, serial);
  const entry = productEntry(null, 'product_duplicate');
  const res: Json = { source: id, sku, product: null, ar: null, variations: null, author: null, error: null };
  try {
    const created = (await ctx.woo.post('wc/v3/products', duplicatePayload(src, { sku }))).data;
    const newId = wooId(isObj(created) ? created.id : null);
    if (newId === null) { res.error = 'product_refused'; }
    else {
      res.product = newId;
      // the maker before the variations (a new variation takes its product's author — 5.2 decision 9); the answer checked, never trusted
      const owner = wooId(isObj(src.store) ? src.store.id : null);
      const authorOf = async (pid: number) => { try { return wooId(((await ctx.woo.put(`dokan/v1/products/${pid}`, { post_author: owner })).data as Json)?.post_author) === owner; } catch (e) { if (!(e instanceof WooError || e instanceof ConfigError)) throw e; return false; } };
      let authored = owner === null ? true : await authorOf(newId);
      if (src.type === 'variable') {
        const vars = ((await ctx.woo.get(`wc/v3/products/${id}/variations`, { per_page: 100, page: 1 })).data ?? []) as Json[];
        const create = vars.filter(isObj).map((v, i) => duplicateVariation(v, variationSku(v.sku, { serial, oldParent: src.sku, newParent: sku, n: i + 1 }))).filter(isObj);
        if (create.length) {
          const r = (await ctx.woo.post(`wc/v3/products/${newId}/variations/batch`, { create })).data;
          const made = isObj(r) && Array.isArray(r.create) ? r.create : [];
          const failed = made.filter((x: Json) => !isObj(x) || isObj(x.error) || wooId(x.id) === null).length + Math.max(0, create.length - made.length);
          res.variations = { done: create.length - failed, failed };
        } else res.variations = { done: 0, failed: 0 };
      }
      if (arId !== null && arId !== id) {
        try {
          const ar = (await ctx.woo.get(`wc/v3/products/${arId}`)).data;
          if (isObj(ar)) {
            const a = (await ctx.woo.post('wc/v3/products', duplicateAr(ar, { type: src.type, translationOf: newId }))).data;
            const newAr = wooId(isObj(a) ? a.id : null);
            const linked = isObj(a) && isObj(a.translations) && wooId(a.translations.en) === newId;
            if (newAr !== null && !linked) { await ctx.woo.del(`wc/v3/products/${newAr}`); res.ar_code = 'not_linked'; }
            else if (newAr !== null) { res.ar = newAr; if (owner !== null && !(await authorOf(newAr))) authored = false; }
            else res.ar_code = 'refused';
          }
        } catch (e) { if (!(e instanceof WooError)) throw e; res.ar_code = wooCode(e); }
      }
      res.author = owner === null ? 'no_store' : authored ? 'ok' : 'failed';
      const fresh = [(await ctx.woo.get(`wc/v3/products/${newId}`)).data];
      if (res.ar) { try { fresh.push((await ctx.woo.get(`wc/v3/products/${res.ar}`)).data); } catch (e) { if (!(e instanceof WooError)) throw e; } }
      await writeProducts(ctx, fresh.filter(isObj));
    }
  } catch (e) {
    if (!(e instanceof WooError || e instanceof ConfigError)) throw e;
    res.error = wooCode(e);
  }
  await logSync(run.db, { ...entry, entity_id: res.product == null ? String(id) : String(res.product), result: res.error ? 'error' : 'ok', detail: res });
  if (res.error) return json(502, { action: 'product_duplicate', result: 'error', error: res.error, source: id });
  return json(200, { action: 'product_duplicate', result: 'ok', id: res.product, sku, variations: res.variations, ar: res.ar, ar_code: res.ar_code ?? null, author: res.author });
}

async function productsTrash(run: Run, args: Json, restore: boolean) {
  const action = restore ? 'products_restore' : 'products_trash';
  const ids = idList(args.ids, PRODUCT_BATCH_MAX);
  if (!ids) return json(400, { error: 'bad_request' });
  if (!pushEnabled(run.env)) return await pushSkip(run, action, null, { count: ids.length });
  const ctx = await run.ctx();
  const ar = await arIds(run, ids);
  const rows: Json[] = [];
  const failed: number[] = [];
  for (const id of ids) {
    try {
      for (const pid of [id, ...(ar.has(id) ? [ar.get(id) as number] : [])]) {
        const r = restore ? await ctx.woo.put(`wc/v3/products/${pid}`, { status: 'draft' }) : await ctx.woo.del(`wc/v3/products/${pid}`);
        if (isObj(r.data)) rows.push(r.data);
      }
    } catch (e) {
      if (!(e instanceof WooError)) throw e;
      failed.push(id);
    }
  }
  await writeProducts(ctx, rows);
  const counts = { done: ids.length - failed.length, failed: failed.length };
  await logSync(run.db, { ...productEntry(null, action), result: failed.length ? 'error' : 'ok', detail: { ...counts, ids } });
  return json(200, { action, result: 'ok', counts, failed_ids: failed });
}

// ---------------------------------------------------------------- the product studio (phase 5.2, decisions 5–9)

// studio_upload { batch_id, index }: one batch item to WooCommerce, read from studio_batches (never from the request) and
// allow-listed by buildStudio; then, each step once (a retry goes on from the step that stopped): the images from the
// bucket to the media library, the product as a draft (with the site's WooCommerce brand when one is named like the batch's
// brand — matchWooBrand; a product made before it gets it on a retry), the maker as its author (Dokan's PUT dokan/v1/products/{id}
// { post_author } with the Application Password — before the variations, which take their product's vendor when Dokan
// creates them; a maker that did not stick = author_failed, no variations yet, the product stays; the batch's maker changed
// after the variations were sent = maker_changed, nothing written), its variations, the Arabic translation (WPML:
// wpml_language ar + translation_of; an answer that is not linked to the product is trashed, never left as a second
// product) and its author («failed» when it did not stick), the mirror. The item's result goes to
// studio_batches.result.items[index] (ids, the SKU, a short reason — never a price or a text); once the product is made its
// SKU there is the site's, and a retry whose item builds another writes nothing (brand_changed / sku_changed).
const STUDIO_BUCKET = 'studio';
const MIME: Record<string, string> = { webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg' };
const wooCode = (e: unknown) => (e instanceof WooError ? (/"code":"([a-z0-9_]{1,60})"/.exec(e.message)?.[1] ?? `http_${e.status}`) : e instanceof ConfigError ? 'config' : 'error');
const fileBase = (name: string) => String(name || 'Product').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'Product';
async function attributeIds(run: Run, ctx: Ctx) {
  const list = (await ctx.woo.get('wc/v3/products/attributes')).data;
  const bySlug = new Map((Array.isArray(list) ? list : []).filter(isObj).map((a: Json) => [String(a.slug), wooId(a.id)]));
  return Object.fromEntries(Object.entries(STUDIO_ATTRS).map(([k, slug]) => [k, bySlug.get(slug) ?? null]));
}
// The attribute terms the site shows are translated in WPML (Brown ↔ بنى, Sugar crafts ↔ Sugar crafts): a term WooCommerce
// made for the English product has no Arabic term, so the translation came without a size or a brand (the owner, 2 Nov).
// For every English option: its term (GET by search, the name compared), then the Arabic term — found with lang=ar, or made
// as the English term's translation (WCML's `lang` + `translation_of`, as category_create does). Soft: a failure is reported
// in the result (arAttrs), never the item's error; the translation's attributes are then written with the Arabic names.
const termKey = (s: unknown) => String(s ?? '').replace(/&amp;/g, '&').replace(/&#8211;|&ndash;/g, '–').replace(/&#215;|&times;/g, '×').normalize('NFKC').trim().toLowerCase();
async function ensureArTerms(ctx: Ctx, enAttrs: Json[], arAttrs: Json[]) {
  let ok = true;
  const find = async (attr: number, name: string, lang: string | null) => {
    const q: Record<string, string> = { search: name, per_page: '100' }; if (lang) q.lang = lang;
    const list = (await ctx.woo.get(`wc/v3/products/attributes/${attr}/terms`, q)).data;
    const hit = (Array.isArray(list) ? list : []).find((t: Json) => isObj(t) && termKey(t.name) === termKey(name));
    return hit ? wooId(hit.id) : null;
  };
  for (let i = 0; i < enAttrs.length; i++) {
    const en = enAttrs[i]; const ar = arAttrs[i]; const attr = wooId(en?.id);
    if (attr === null || !isObj(ar) || !Array.isArray(en.options) || !Array.isArray(ar.options)) continue;
    for (let j = 0; j < en.options.length; j++) {
      const enName = String(en.options[j]); const arName = String(ar.options[j] ?? enName);
      try {
        if (await find(attr, arName, 'ar') !== null) continue;
        const enId = await find(attr, enName, null);
        if (enId === null) { ok = false; continue; }
        await ctx.woo.post(`wc/v3/products/attributes/${attr}/terms`, { name: arName, lang: 'ar', translation_of: enId });
      } catch (e) {
        if (!(e instanceof WooError)) throw e;
        if (!/term_exists/.test(e.message)) ok = false;
      }
    }
  }
  return ok;
}
// studio_media { batch_id, path, name } (the three flows, decision 10): one photo of the batch to the site's media library under the
// name the sheet's link carries («<name EN>-<SKU>-NN.webp») — the bucket's file of this batch only, read here (never the request's
// bytes); once per path (result.media / result.urls keep the site's id and link). products.add = F, WOO_PUSH_ENABLED.
const MEDIA_NAME = /^[A-Za-z0-9][A-Za-z0-9-]{0,150}\.(webp|png|jpe?g)$/;
async function studioMedia(run: Run, args: Json) {
  const batchId = typeof args.batch_id === 'string' && UUID.test(args.batch_id) ? args.batch_id : null;
  const path = typeof args.path === 'string' && batchId && args.path.startsWith(batchId + '/') && /^[0-9a-f-]{36}\/[A-Za-z0-9._-]{1,160}\.(webp|png|jpe?g)$/i.test(args.path) ? args.path : null;
  const name = typeof args.name === 'string' && MEDIA_NAME.test(args.name) ? args.name : null;
  if (!batchId || !path || !name) return json(400, { error: 'bad_request', field: !batchId ? 'batch_id' : !path ? 'path' : 'name' });
  if (path.split('.').pop()!.toLowerCase().replace('jpeg', 'jpg') !== name.split('.').pop()!.toLowerCase().replace('jpeg', 'jpg')) return json(400, { error: 'bad_request', field: 'name' });
  const { data: batch, error } = await run.db.from('studio_batches').select('id, result, archived_at').eq('id', batchId).maybeSingle();
  if (error) throw new Error(`studio_batches: ${error.message}`);
  if (!batch || batch.archived_at) return json(404, { error: 'no_batch' });
  const had = isObj(batch.result) && isObj(batch.result.media) ? wooId(batch.result.media[path]) : null;
  if (had !== null) return json(200, { action: 'studio_media', result: 'ok', id: had, url: isObj(batch.result.urls) ? batch.result.urls[path] ?? null : null });
  if (!pushEnabled(run.env)) return await pushSkip(run, 'studio_media', null, { batch: batchId });
  const ctx = await run.ctx();
  const { data: blob, error: dlErr } = await run.db.storage.from(STUDIO_BUCKET).download(path);
  if (dlErr || !blob) return json(404, { error: 'image_missing' });
  const ext = name.split('.').pop()!.toLowerCase();
  let m: Json;
  try { m = (await ctx.woo.upload('wp/v2/media', new Uint8Array(await blob.arrayBuffer()), name, MIME[ext] ?? 'image/webp')).data as Json; }
  catch (e) { if (!(e instanceof WooError || e instanceof ConfigError)) throw e; return json(502, { error: wooCode(e) }); }
  const id = wooId(isObj(m) ? m.id : null);
  const url = isObj(m) && typeof m.source_url === 'string' && m.source_url.startsWith('https://') ? m.source_url : null;
  if (id === null) return json(502, { error: 'media_refused' });
  const { data: cur } = await run.db.from('studio_batches').select('result').eq('id', batchId).maybeSingle();
  const result: Json = isObj(cur?.result) ? { ...cur.result } : {};
  result.media = { ...(isObj(result.media) ? result.media : {}), [path]: id };
  result.urls = { ...(isObj(result.urls) ? result.urls : {}), ...(url ? { [path]: url } : {}) };
  const { error: upErr } = await run.db.from('studio_batches').update({ result }).eq('id', batchId);
  if (upErr) throw new Error(`studio_batches: ${upErr.message}`);
  await logSync(run.db, { ...productEntry(null, 'studio_media'), entity_id: String(id), result: 'ok' });
  return json(200, { action: 'studio_media', result: 'ok', id, url });
}
async function studioUpload(run: Run, args: Json) {
  const batchId = typeof args.batch_id === 'string' && UUID.test(args.batch_id) ? args.batch_id : null;
  const index = Number.isInteger(args.index) && (args.index as number) >= 0 && (args.index as number) < 500 ? (args.index as number) : null;
  if (!batchId || index === null) return json(400, { error: 'bad_request' });
  const { data: batch, error } = await run.db.from('studio_batches').select('id, type, state, result, brand_id, vendor_id, archived_at').eq('id', batchId).maybeSingle();
  if (error) throw new Error(`studio_batches: ${error.message}`);
  if (!batch || batch.archived_at) return json(404, { error: 'no_batch' });
  const item = Array.isArray(batch.state?.items) ? batch.state.items[index] : null;
  if (!isObj(item)) return json(404, { error: 'no_item' });
  const [{ data: brand }, { data: vendor }, { data: colorRows }, { data: wooBrands }] = await Promise.all([
    batch.brand_id ? run.db.from('brands').select('name, aliases').eq('id', batch.brand_id).maybeSingle() : Promise.resolve({ data: null }),
    batch.vendor_id ? run.db.from('vendors').select('woo_vendor_id').eq('id', batch.vendor_id).maybeSingle() : Promise.resolve({ data: null }),
    run.db.from('sku_colors').select('code, name_en, name_ar'), run.db.from('woo_brands').select('id, name, slug')]);
  const colors = Object.fromEntries((colorRows ?? []).map((c: Json) => [c.code, c.name_en]));
  const colorsAr = Object.fromEntries((colorRows ?? []).map((c: Json) => [c.code, c.name_ar]));
  const wooBrand = matchWooBrand(brand, wooBrands ?? []) as number | null; // decision 5: the site's WooCommerce brand, by name
  const check = buildStudio(item, { batchId, type: batch.type, brand: brand?.name ?? '', wooBrand, colors, colorsAr, attrs: {} }) as Json;
  if (check.error) return json(400, check);
  const entry = { ...productEntry(null, 'studio_upload'), entity_id: `${batchId}#${index}` };
  if (!pushEnabled(run.env)) return await pushSkip(run, 'studio_upload', null, { batch: batchId, index });
  const ctx = await run.ctx();
  // the brand in both places (the owner 15 Nov): a brand the site's WooCommerce Brands does not have yet is made there under its
  // own name — asked only when the product is about to take it (never for an item that is refused first); one that is there but
  // not in the mirror answers term_exists with its id; more than one match stays unset (null)
  let siteBrand = wooBrand; let brandMade = false; let brandAsked = false;
  const ensureBrand = async (): Promise<number | null> => {
    if (siteBrand !== null || brandAsked) return siteBrand;
    brandAsked = true;
    if (!(typeof brand?.name === 'string' && brand.name.trim() && !/[<>]/.test(brand.name)) || wooBrandIds(brand, wooBrands ?? []).length !== 0) return null;
    try {
      const made = (await ctx.woo.post('wc/v3/products/brands', { name: brand.name.trim().slice(0, 80) })).data;
      if (isObj(made) && wooId(made.id) !== null) { siteBrand = wooId(made.id); brandMade = true; await writeBrands(ctx, [made]); }
    } catch (e) {
      if (!(e instanceof WooError)) throw e;
      const there = /term_exists/.test(e.message) ? wooId(/"resource_id":\s*(\d+)/.exec(e.message)?.[1]) : null;
      if (there !== null) siteBrand = there;
    }
    return siteBrand;
  };
  // only the site's own styles go up (the owner 18 Nov): a style that is not a term of the site's style attribute is dropped and said
  // (styleDropped) — never made on the site; the site's styles not read = no style written
  let upItem: Json = item; let styleDropped: string[] = [];
  if (item.style) {
    let site: Json[] | null = null;
    try { site = (await readStyles(ctx)).styles; } catch (e) { if (!(e instanceof WooError)) throw e; }
    const kept = siteStylesOnly(item, site as { en: string; ar: string }[] | null) as { item: Json; dropped: string[] };
    upItem = kept.item; styleDropped = kept.dropped;
  }
  const built = buildStudio(upItem, { batchId, type: batch.type, brand: brand?.name ?? '', wooBrand, colors, colorsAr, attrs: await attributeIds(run, ctx) }) as Json;
  if (built.error) return json(400, built);
  const prev = isObj(batch.result) && Array.isArray(batch.result.items) && isObj(batch.result.items[index]) ? batch.result.items[index] : {};
  // the three flows (docs/superpowers/plans/2026-11-14-studio-flows.md): the photos went up first under their own names
  // (studio_media → result.media[path] = id); the product takes them as they are, never a second copy
  const shared: Json = isObj(batch.result) && isObj(batch.result.media) ? batch.result.media : {};
  // the SKU (decision 2) is fixed when the product is made: the result keeps it, and a retry whose item builds another (its
  // variations would take that one under a parent with the old) writes nothing — brand_changed when the brand's two letters
  // differ (another brand, or its name changed), sku_changed for the rest (a Simple's color, the serial, another row here)
  const made = wooId(prev.productId) !== null && typeof prev.sku === 'string';
  const res: Json = { ...prev, sku: made ? prev.sku : built.sku, media: isObj(prev.media) ? { ...prev.media } : {}, error: null, styleDropped: styleDropped.length ? styleDropped.slice(0, 10) : null };
  if (made && res.sku !== built.sku) res.error = res.sku.slice(3, 5) === built.sku.slice(3, 5) ? 'sku_changed' : 'brand_changed';
  // the maker (decision 9): Dokan's own route writes an admin's post_author when that user can dokan_add_product (otherwise
  // the caller) — the answer's post_author is checked, never trusted. The ids it took stay on the result with the maker they
  // took (authorOwner; a result written before it was kept counts as the batch's maker): a retry skips them while the batch's
  // maker is still that one, and for another maker the record starts again at its first PUT (both are asked again)
  const owner = wooId(vendor?.woo_vendor_id);
  let on = prev.authorOwner === undefined ? owner : wooId(prev.authorOwner);
  const authored = new Set<number>((Array.isArray(prev.authorIds) ? prev.authorIds : []).map((x: unknown) => wooId(x)).filter((x: number | null): x is number => x !== null));
  const authorOf = async (id: number) => {
    if (on !== owner) { authored.clear(); on = owner; }
    if (authored.has(id)) return;
    try { if (wooId(((await ctx.woo.put(`dokan/v1/products/${id}`, { post_author: owner })).data as Json)?.post_author) === owner) authored.add(id); }
    catch (e) { if (!(e instanceof WooError || e instanceof ConfigError)) throw e; }
  };
  const saveResult = async () => {
    const { data: cur } = await run.db.from('studio_batches').select('state, result').eq('id', batchId).maybeSingle();
    const items = isObj(cur?.result) && Array.isArray(cur.result.items) ? [...cur.result.items] : [];
    const rest: Json = isObj(cur?.result) ? { ...cur.result } : {}; // the flows' media / urls stay
    while (items.length < index) items.push(null);
    items[index] = res;
    const n = Array.isArray(cur?.state?.items) ? cur.state.items.length : 0;
    const done = n > 0 && Array.from({ length: n }, (_, i) => items[i]).every((x) => isObj(x) && wooId(x.productId) !== null && !x.error);
    const { error: upErr } = await run.db.from('studio_batches').update({ result: { ...rest, items }, status: done ? 'done' : 'uploading' }).eq('id', batchId);
    if (upErr) throw new Error(`studio_batches: ${upErr.message}`);
  };
  try {
    const paths = [...new Set([...built.images, ...built.variations.flatMap((v: Json) => [v.image, ...(v.gallery || [])]).filter(Boolean)])] as string[];
    for (const path of res.error ? [] : paths) {
      if (wooId(res.media[path]) !== null) continue;
      if (wooId(shared[path]) !== null) { res.media[path] = wooId(shared[path]); continue; }
      if (item.flow === 2) { res.error = 'images_first'; break; } // the flows: «ارفع الصور الأول» — the sheet's links are these files
      const { data: blob, error: dlErr } = await run.db.storage.from(STUDIO_BUCKET).download(path);
      if (dlErr || !blob) { res.error = 'image_missing'; break; }
      const k = built.images.indexOf(path); const v = built.variations.find((x: Json) => x.image === path);
      const ext = path.split('.').pop()!.toLowerCase();
      const fname = `${fileBase(item.nameEn)}-${String(k >= 0 ? k + 1 : 1).padStart(2, '0')}-${k >= 0 ? built.sku : v?.sku ?? built.sku}.${ext}`;
      const m = (await ctx.woo.upload('wp/v2/media', new Uint8Array(await blob.arrayBuffer()), fname, MIME[ext] ?? 'image/webp')).data;
      const mid = wooId(isObj(m) ? m.id : null);
      if (mid === null) { res.error = 'media_refused'; break; }
      res.media[path] = mid;
    }
    if (!res.error && wooId(res.productId) === null) {
      const b = await ensureBrand();
      const p = (await ctx.woo.post('wc/v3/products', { ...built.product, ...(b !== null ? { brands: [{ id: b }] } : {}), images: built.images.map((path: string) => ({ id: res.media[path] })) })).data;
      res.productId = wooId(isObj(p) ? p.id : null);
      if (res.productId === null) res.error = 'product_refused';
      else { res.wooBrand = b; if (brandMade) res.wooBrandNew = true; } // the site's WooCommerce brand went with the product (null: more than one matched)
    }
    // the maker before the variations: Dokan orders a variation by the variation's own author, gives a new variation its
    // product's vendor, and has no REST route to change a variation's author afterwards — so a product whose maker did not
    // stick gets no variations yet (author_failed; «جرّب تاني» asks again and goes on), and once its variations were sent on
    // a maker, another batch maker writes nothing (maker_changed: the product stays whole on the maker its variations have)
    if (!res.error && owner !== null) {
      if (on !== owner && isObj(res.variations)) res.error = 'maker_changed';
      else {
        await authorOf(res.productId);
        if (!authored.has(res.productId)) res.error = 'author_failed';
      }
    }
    // a product made before its WooCommerce brand was sent (woo-sync v33) gets it on a retry
    // … and one that went up while the site had no such brand (null) takes the brand a retry found or made
    if (!res.error && (res.wooBrand === undefined || res.wooBrand === null)) {
      const b = await ensureBrand();
      if (b !== null) await ctx.woo.put(`wc/v3/products/${res.productId}`, { brands: [{ id: b }] });
      res.wooBrand = b; if (brandMade) res.wooBrandNew = true;
    }
    if (!res.error && built.variations.length && !isObj(res.variations)) {
      if (!authored.has(res.productId)) { authored.clear(); on = null; } // made with no maker on their product (no store): theirs is none
      const r = (await ctx.woo.post(`wc/v3/products/${res.productId}/variations/batch`, { create: built.variations.map((v: Json) => ({ ...v.payload, ...(v.image ? { image: { id: res.media[v.image] } } : {}),
        ...(v.gallery && v.gallery.length ? { meta_data: [{ key: VARIATION_GALLERY_KEY, value: v.gallery.map((g: string) => res.media[g]).filter((x: unknown) => wooId(x) !== null) }] } : {}) })) })).data;
      const created = isObj(r) && Array.isArray(r.create) ? r.create : [];
      const failed = created.filter((x: Json) => !isObj(x) || isObj(x.error) || wooId(x.id) === null).length + Math.max(0, built.variations.length - created.length);
      res.variations = { done: built.variations.length - failed, failed };
    }
    // a product without its Arabic translation (never made, refused — arId null — or trashed as not linked) asks for it again
    // on every retry: the product itself is never made twice, so the translation is the one thing a retry here adds
    if (!res.error && built.ar && wooId(res.arId) === null) {
      try {
        // WCML's REST reads the language as `lang` (WPML's own key is wpml_language — both go); a refusal keeps the site's
        // scrubbed answer in arError so the batch report says why (the live uploads of 29 / 31 Oct answered 422 with no detail)
        // a translation added on a retry takes the product's status as it is now (the live product 182053 was published from the
        // product page before its translation existed — a draft translation would leave the Arabic site without it)
        let status = 'draft';
        if (made) { try { const p = (await ctx.woo.get(`wc/v3/products/${res.productId}`)).data; if (isObj(p) && p.status === 'publish') status = 'publish'; } catch (e) { if (!(e instanceof WooError)) throw e; } }
        // the Arabic terms first (the owner, 2 Nov), so the translation's attributes land on linked, translated terms
        const termsOk = await ensureArTerms(ctx, built.product.attributes, built.arAttributes);
        const a = (await ctx.woo.post('wc/v3/products', { ...built.ar, attributes: built.arAttributes, type: built.product.type, status, lang: 'ar', wpml_language: 'ar', translation_of: res.productId })).data;
        const arId = wooId(isObj(a) ? a.id : null);
        const linked = isObj(a) && isObj(a.translations) && wooId(a.translations.en) === res.productId;
        delete res.arNote; delete res.arError;
        if (arId !== null && !linked) { await ctx.woo.del(`wc/v3/products/${arId}`); res.arId = null; res.arNote = 'not_linked'; } else { res.arId = arId; res.arAttrs = termsOk ? 'ok' : 'partial'; }
      } catch (e) { if (!(e instanceof WooError)) throw e; res.arId = null; res.arNote = wooCode(e); res.arError = String(e.message).slice(0, 240); }
    }
    // a translation made before this run (or one whose terms failed then) gets its attributes on a retry: the Arabic terms, then
    // one PUT — never in the run that just posted the translation with them
    if (!res.error && wooId(prev.arId) !== null && wooId(res.arId) !== null && res.arAttrs !== 'ok' && Array.isArray(built.arAttributes) && built.arAttributes.length) {
      try {
        const termsOk = await ensureArTerms(ctx, built.product.attributes, built.arAttributes);
        await ctx.woo.put(`wc/v3/products/${res.arId}`, { attributes: built.arAttributes });
        res.arAttrs = termsOk ? 'ok' : 'partial';
      } catch (e) { if (!(e instanceof WooError)) throw e; res.arAttrs = 'failed'; }
    }
    if (!res.error && owner !== null && wooId(res.arId) !== null) await authorOf(res.arId);
    if (wooId(res.productId) !== null) {
      res.authorIds = [...authored];
      res.authorOwner = on;
      res.author = owner === null ? 'no_store' : on === owner && [res.productId, res.arId].filter((x) => wooId(x) !== null).every((x) => authored.has(x)) ? 'ok' : 'failed';
    }
    if (wooId(res.productId) !== null) {
      const fresh = [(await ctx.woo.get(`wc/v3/products/${res.productId}`)).data];
      if (wooId(res.arId) !== null) { try { fresh.push((await ctx.woo.get(`wc/v3/products/${res.arId}`)).data); } catch (e) { if (!(e instanceof WooError)) throw e; } }
      await writeProducts(ctx, fresh.filter(isObj));
    }
  } catch (e) {
    if (!(e instanceof WooError || e instanceof ConfigError)) throw e;
    res.error = wooCode(e);
  }
  await saveResult();
  await logSync(run.db, { ...entry, entity_id: res.productId == null ? entry.entity_id : String(res.productId), result: res.error ? 'error' : 'ok',
    // ar_code / ar_error, not ar_note: redactPII masks every key with «note» (the 29 / 31 Oct rows show <redacted>)
    detail: { batch: batchId, index, sku: res.sku, media: Object.keys(res.media).length, variations: res.variations ?? null, ar: res.arId ?? null, ar_code: res.arNote ?? null, ar_error: res.arError ?? null, ar_attrs: res.arAttrs ?? null, author: res.author ?? null, woo_brand: res.wooBrand ?? null, error: res.error } });
  return json(200, { action: 'studio_upload', result: res.error ? 'error' : 'ok', item: res });
}

// studio_sheet { url } (decision 13): a Google Sheets link → { result: 'ok', csv } | { result: 'error', reason: not_published |
// too_big | unreachable }; a link that is not a Google sheet → 400 bad_link. Read only: no Woo call, nothing stored.
// thumbs { urls } (comments decision 10): each photo's smallest copy the site has (thumbCandidates), by its own bytes. 8 s and
// 1.5 MB a photo, 4 MB the whole answer (what is over stays null); four at a time (eight of the whole-photo copies — a few KB each).
// bosta_send { ids: [order ids] } (the owner 19 Nov — «ابعت لبوسطة», the bulk bar only): each order as the site's Bosta plugin sends
// it (_shared/bosta.js) — the whole order, its status as it is, the cash = what is left on the customer (cash on delivery: the total
// minus the deposit; a paid order 0). The key is Vault's app_bosta (the settings page); without it 409 no_key and nothing is sent.
// An order already carrying a tracking number is skipped (already) — never sent twice; one Bosta refuses goes on to the next. The
// tracking number and Bosta's state land on the order here (orders.bosta_tracking / bosta_state — 0142 keeps them across syncs);
// the site's order is never written (a parent with sub-orders would be split again by Dokan — 0079). woo_sync_log + activity_log
// carry the order ids and the counts only (no phone, no address, no Bosta message); the page logs order.bosta per order (the member).
// return_to (Safwat 14 Dec — the shipping plan's decision 14, moved to the send): a pickup location id of Bosta's (checked against
// Bosta's own list) → its address goes in each delivery's create body as the return address (returnCreateOf — Bosta takes it at the
// creation only) and the delivery is read back after (retCheck: ret 'set' | 'ignored' | 'unread'); without it Bosta's default. A
// location without a street, a city or an area → 409 no_return_address and nothing is sent.
const BOSTA_MS = 20000;
// the return address the page chose: null (Bosta's default) · { loc, addr } · { error } (a 400 / 409 / 502 to answer)
async function retPick(fetchFn: typeof fetch, key: string, raw: unknown, list?: Json[]): Promise<Json | null> {
  if (raw === undefined || raw === null || raw === '') return null;
  if (typeof raw !== 'string' || !LOC_ID.test(raw)) return { error: 'bad_request', status: 400, field: 'return_to' };
  let locs = list;
  if (!locs) {
    let r: Json;
    try { r = await bostaLocations(fetchFn, key); } catch { return { error: 'unreachable', status: 502 }; }
    if (r.error) return { error: r.error, status: r.error === 'bad_key' ? 409 : 502 };
    locs = r.list as Json[];
  }
  const loc = locs.find((l) => l.id === raw);
  if (!loc) return { error: 'bad_request', status: 400, field: 'return_to' };
  const addr = returnCreateOf(loc);
  if (!addr) return { error: 'no_return_address', status: 409 };
  return { loc, addr };
}
// the delivery read back: did Bosta keep the return address? 'set' (the location too) · 'street' (the street only) · 'ignored' ·
// 'unread' (Bosta did not answer the read)
async function retCheck(fetchFn: typeof fetch, key: string, delivery: string, loc: Json): Promise<string> {
  try {
    const x = await bostaCall(fetchFn, key, 'GET', BOSTA_API + '/deliveries/business/' + encodeURIComponent(delivery));
    const now = x.status >= 200 && x.status < 300 ? returnOf(x.body) : null;
    return now ? returnState(now, loc) : 'unread';
  } catch { return 'unread'; }
}
// the products' photos per order for «السماح للعميل بفتح الشحنة» (Safwat 21 Dec): the mirror's image of each line's product (the site's
// own upload — products.image_url), the lines the order still has; order id → [https url]
async function orderPics(run: Run, lines: Json[]): Promise<Map<number, string[]>> {
  const live = lines.filter((l) => l.removed !== true && Number(l.product_id) > 0);
  const pids = [...new Set(live.map((l) => Number(l.product_id)))];
  const img = new Map<number, string>();
  if (pids.length) {
    const { data, error } = await run.db.from('products').select('id, image_url').in('id', pids);
    if (error) throw new Error(`products read failed (${error.code ?? 'error'})`);
    for (const p of (data ?? []) as Json[]) if (typeof p.image_url === 'string' && p.image_url) img.set(Number(p.id), p.image_url);
    // Safwat 21 Dec: «ياخد الصور من السيستم او من الموقع» — a product the mirror has no photo for is read from the site (a read, the first image)
    const gone = pids.filter((id) => !img.has(id));
    if (gone.length) {
      try {
        const r = (await run.woo().get('wc/v3/products', { include: gone.slice(0, 100).join(','), per_page: 100, status: 'any', lang: 'all' })).data;
        for (const p of (Array.isArray(r) ? r : []) as Json[]) {
          const src = Array.isArray(p?.images) && isObj(p.images[0]) ? p.images[0].src : null;
          if (typeof src === 'string' && src) img.set(Number(p.id), src);
        }
      } catch (e) { if (!(e instanceof WooError)) throw e; }
    }
  }
  const out = new Map<number, string[]>();
  for (const l of live) { const u = img.get(Number(l.product_id)); if (!u) continue; const k = Number(l.order_id); out.set(k, openImagesOf([...(out.get(k) ?? []), u])); }
  return out;
}
// bosta_prep { ids } (Safwat 21 Dec — the popup's two options): per order the shipping on the site (the flex amount it starts with) and
// how many product photos Bosta would get for «فتح الشحنة»; a read, nothing sent anywhere
async function bostaPrep(run: Run, args: Json) {
  const ids = Array.isArray(args.ids) ? [...new Set(args.ids.map((x: unknown) => wooId(x)).filter((x: number | null): x is number => x !== null))] : [];
  if (!ids.length || ids.length > BOSTA_MAX) return json(400, { error: 'bad_request', field: 'ids' });
  const { data: rows, error } = await run.db.from('orders').select('id, raw').in('id', ids);
  if (error) throw new Error(`orders read failed (${error.code ?? 'error'})`);
  const { data: lines, error: lerr } = await run.db.from('order_items').select('order_id, product_id, removed').in('order_id', ids);
  if (lerr) throw new Error(`order_items read failed (${lerr.code ?? 'error'})`);
  const pics = await orderPics(run, (lines ?? []) as Json[]);
  const byId = new Map(((rows ?? []) as Json[]).map((r) => [Number(r.id), r]));
  return json(200, { action: 'bosta_prep', result: 'ok', orders: ids.filter((id) => byId.has(id)).map((id) => ({ id, ship: shipTotalOf((byId.get(id) as Json).raw), pics: (pics.get(id) ?? []).length })) });
}
async function bostaSend(run: Run, args: Json, fetchFn: typeof fetch) {
  const ids = Array.isArray(args.ids) ? [...new Set(args.ids.map((x: unknown) => wooId(x)).filter((x: number | null): x is number => x !== null))] : [];
  if (!ids.length || ids.length > BOSTA_MAX) return json(400, { error: 'bad_request', field: 'ids' });
  const key = bostaKey(await secretOf(run.db, 'bosta'));
  if (!key) return json(409, { error: 'no_key' });
  const opts = sendOptsOf(args) as Json;
  if (opts.error) return json(400, { error: 'bad_request', field: opts.error });
  const ret = await retPick(fetchFn, key, args.return_to);
  if (ret?.error) return json(Number(ret.status), { error: ret.error, ...(ret.field ? { field: ret.field } : {}) });
  const hook = await hookOf(run);
  const { data: rows, error } = await run.db.from('orders').select('id, number, customer_name, customer_state, customer_address, payment_method, total, deposit, customer_note, customer_phone, bosta_tracking, bosta_district, address_set_at, deleted_at, raw').in('id', ids);
  if (error) throw new Error(`orders read failed (${error.code ?? 'error'})`);
  const { data: lines, error: lerr } = await run.db.from('order_items').select('order_id, product_id, name, qty, qty_set, total, total_set, removed').in('order_id', ids);
  if (lerr) throw new Error(`order_items read failed (${lerr.code ?? 'error'})`);
  const pics = opts.open ? await orderPics(run, (lines ?? []) as Json[]) : new Map<number, string[]>();
  const { data: st } = await run.db.from('woo_states').select('code, name');
  const names: Record<string, string> = {}; for (const r of (st ?? []) as Json[]) if (typeof r.code === 'string' && typeof r.name === 'string') names[r.code.toUpperCase()] = r.name;
  const byId = new Map((rows ?? []).map((r: Json) => [Number(r.id), r]));
  const results: Json[] = []; const counts: Record<string, number> = { sent: 0, already: 0, failed: 0, ...(ret ? { ret_set: 0, ret_street: 0, ret_ignored: 0 } : {}) }; let badKey = false;
  for (const id of ids) {
    const o = byId.get(id) as Json | undefined;
    if (!o || o.deleted_at) { results.push({ id, result: 'missing' }); counts.failed++; continue; }
    if (o.bosta_tracking) { results.push({ id, result: 'already', tracking: o.bosta_tracking }); counts.already++; continue; }
    const items = ((lines ?? []) as Json[]).filter((l) => Number(l.order_id) === id && l.removed !== true).map((l) => ({ name: l.name, qty: l.qty_set ?? l.qty, amount: l.total_set ?? l.total }));
    const d = deliveryOf({ id, customer_name: o.customer_name, state: o.customer_state, address: o.customer_address, payment_method: o.payment_method, total: o.total, deposit: o.deposit, customer_note: o.customer_note, phone: o.customer_phone, district: o.bosta_district, address_set: !!o.address_set_at, raw: o.raw }, items, names) as Json;
    if (d.error) { results.push({ id, result: 'error', reason: d.error }); counts.failed++; continue; }
    // the plugin's two calls (4.5.7): the bulk create, then the tracking number of what was created
    const post = async (path: string, payload: unknown) => {
      const r = await fetchFn(BOSTA_API + path, { method: 'POST', headers: { 'Content-Type': 'application/json', authorization: key, 'X-Requested-By': 'WooCommerce' }, body: JSON.stringify(payload), signal: AbortSignal.timeout(BOSTA_MS) });
      let body: unknown = null; try { body = await r.json(); } catch { body = null; }
      return { status: r.status, body };
    };
    const ex = sendExtrasOf(opts, pics.get(id) ?? [], (opts.amounts as Json)[String(id)] ?? shipTotalOf(o.raw)) as Json;
    if (ex.error) { results.push({ id, result: 'error', reason: ex.error }); counts.failed++; continue; }
    let made: Json;
    // Safwat 21 Dec (decision 39): Bosta's dashboard names «موقع إرجاع الشحنة» from the delivery's own businessLocationId (the pickup
    // AND return location), not from returnAddress — so the chosen return location is the delivery's location too: the courier picks
    // up there as well (his choice: the orders leave from where they come back to). Without return_to: Bosta's default, as before.
    const body = { ...d.body, ...(ex.extra as Json), ...(ret ? { businessLocationId: (ret.loc as Json).id, returnAddress: ret.addr } : {}), ...(hook ? { webhookUrl: hook } : {}) };
    try { const r = await post('/deliveries/bulk', { deliveries: [body], deleteFailedDeliveries: false }); made = createdOf(r.status, r.body) as Json; }
    catch { made = { error: 'unreachable' }; }
    // Safwat 21 Dec: refused with the location id inside the return address → once more with the spec's plain address
    if (made.error === 'refused' && ret) {
      try { const r = await post('/deliveries/bulk', { deliveries: [{ ...body, returnAddress: returnPlainOf(ret.addr) }], deleteFailedDeliveries: false }); made = createdOf(r.status, r.body) as Json; }
      catch { made = { error: 'unreachable' }; }
    }
    if (made.error === 'bad_answer' || made.error === 'unreachable') { const f = await bostaFind(fetchFn, key, String(d.body.businessReference)); if (f) made = { id: f.id }; } // made on Bosta all the same
    if (made.error) { results.push({ id, result: 'error', reason: made.error, message: made.message ?? null }); counts.failed++; if (made.error === 'bad_key') { badKey = true; break; } continue; }
    let res: Json | null = null;
    try { const r = await post('/deliveries/woocommerce-data', { deliveriesIds: [made.id] }); res = r.status >= 200 && r.status < 300 ? trackingOf(r.body, made.id) as Json | null : null; } catch { res = null; }
    // 0144: the delivery's id (the waybill, the cash edit) and the cash it carries
    const kept = { bosta_delivery: made.id, bosta_cod: d.body.cod, bosta_cod_due: false, bosta_cod_error: null };
    const rt = ret ? await retCheck(fetchFn, key, String(made.id), ret.loc as Json) : null;
    if (rt === 'set') counts.ret_set++; else if (rt === 'street') counts.ret_street++; else if (rt === 'ignored') counts.ret_ignored++;
    const retOut = rt ? { ret: rt } : {};
    if (!res) { const { error: kerr } = await run.db.from('orders').update(kept).eq('id', id); if (kerr) console.error(`bosta delivery save failed (${kerr.code ?? 'error'})`); results.push({ id, result: 'ok', tracking: null, state: null, cod: d.body.cod, delivery: made.id, ...retOut }); counts.sent++; continue; } // created — the tracking number comes with the next sync
    const { error: werr } = await run.db.from('orders').update({ ...kept, bosta_tracking: res.tracking, bosta_state: res.state }).eq('id', id);
    if (werr) console.error(`bosta tracking save failed (${werr.code ?? 'error'})`);
    results.push({ id, result: 'ok', tracking: res.tracking, state: res.state, cod: d.body.cod, delivery: made.id, ...retOut }); counts.sent++;
  }
  await logSync(run.db, { kind: 'push', direction: 'out', entity: 'order', entity_id: null, action: 'bosta_send', result: badKey || (counts.failed && !counts.sent) ? 'error' : 'ok', detail: { ...counts, ids: ids.slice(0, BOSTA_MAX), ...(ret ? { return_to: true } : {}), ...(opts.open ? { open: true } : {}), ...(opts.flex ? { flex: true } : {}), ...(badKey ? { reason: 'bad_key' } : {}),
    // Safwat 20 Dec: a refused order says why in the log (our codes only — never Bosta's own text, the address or the phone)
    ...(counts.failed ? { reasons: results.filter((r) => r.result === 'error' || r.result === 'missing').map((r) => `${r.id}:${String(r.reason ?? r.result).slice(0, 40)}`) } : {}) } });
  return json(200, { action: 'bosta_send', result: 'ok', counts, results });
}

// ---- 0144 (the owner 19 Nov): the cash follows the deposit, the waybill printed here, a pickup from the maker ----
async function bostaCall(fetchFn: typeof fetch, key: string, method: string, url: string, payload?: unknown) {
  const r = await fetchFn(url, { method, headers: { 'Content-Type': 'application/json', authorization: key, 'X-Requested-By': 'WooCommerce' }, ...(payload === undefined ? {} : { body: JSON.stringify(payload) }), signal: AbortSignal.timeout(BOSTA_MS) });
  let body: unknown = null; try { body = await r.json(); } catch { body = null; }
  return { status: r.status, body };
}

// a delivery on Bosta by its businessReference (foundOf) — null when Bosta has none or does not answer
async function bostaFind(fetchFn: typeof fetch, key: string, ref: string): Promise<Json | null> {
  if (!ref) return null;
  try { const x = await bostaCall(fetchFn, key, 'POST', BOSTA_API + '/deliveries/search', { businessReference: ref, pageLimit: 5 }); return x.status >= 200 && x.status < 300 ? foundOf(x.body, ref) as Json | null : null; }
  catch { return null; }
}

// bosta_cod { ids? } — the cron every 5 minutes (0144, only when something is due) or the page right after a deposit / total change:
// each order Bosta has whose cash is due (orders.bosta_cod_due — the trigger of 0144) gets the plugin's edit with the new cash (PUT
// deliveries/business/{delivery}); Bosta refusing (the courier has the parcel already, the delivery is gone) ends it with the reason on
// the order (bosta_cod_error — the page shows it); a bad key / Bosta unreachable leaves it due for the next run. 20 orders a run.
// 1 Dec — never a silent «ok» again (14 orders sat due from 20 Nov behind «kept: 1, ok» every 5 minutes): an edit Bosta answers 401 /
// 403 is checked by a neutral read with the same key (GET pickup-locations, once a run):
//   · the read is refused too → the key is rejected: woo_sync_log result error with reason bad_key («وجود عطل» names Bosta — notify
//     faultsSince), the orders stay due, and the key's mark in sync_state «bosta_bad_key» (keyDigest — never the key) keeps the cron
//     from calling Bosta with it more than once an hour (BOSTA_RETRY_MS) — another key (another digest) is tried at once, a
//     member's own run always tries, and a run the key gets through on clears the mark;
//   · the read works → the key is fine and Bosta refuses this delivery to it: the order ends like any refusal (bosta_cod_error —
//     the page shows it) and the run goes on to the next one — one delivery never holds the others back;
//   · the read says neither (Bosta down mid-run) → nothing is decided: the orders stay due, the row is an error (unverified).
const BOSTA_BAD_KEY = 'bosta_bad_key';
const BOSTA_RETRY_MS = 60 * 60 * 1000;
// the key's mark: SHA-256 of the service key and the Bosta key, cut to 12 bytes — sync_state is read by whoever sees the settings, so the
// mark says «the same key as before» and nothing a guess could be checked against without the server's own secret
const keyDigest = async (run: Run, key: string) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(run.env.SUPABASE_SERVICE_ROLE_KEY ?? '') + '\n' + key))).slice(0, 12), (b) => b.toString(16).padStart(2, '0')).join('');
async function bostaCod(run: Run, args: Json, fetchFn: typeof fetch) {
  const key = bostaKey(await secretOf(run.db, 'bosta'));
  if (!key) return json(run.kind === 'cron' ? 200 : 409, run.kind === 'cron' ? { action: 'bosta_cod', result: 'skipped', reason: 'no_key' } : { error: 'no_key' });
  const digest = await keyDigest(run, key); const bad = await getState(run.db, BOSTA_BAD_KEY);
  if (run.kind === 'cron' && bad.digest === digest && Date.parse(run.now()) - Date.parse(String(bad.at ?? '')) < BOSTA_RETRY_MS) return json(200, { action: 'bosta_cod', result: 'skipped', reason: 'bad_key' });
  const only = Array.isArray(args.ids) ? args.ids.map((x: unknown) => wooId(x)).filter((x: number | null): x is number => x !== null).slice(0, BOSTA_MAX) : null;
  let q = run.db.from('orders').select('id, customer_name, customer_state, customer_address, payment_method, total, deposit, customer_note, customer_phone, bosta_delivery, bosta_state, bosta_district, address_set_at, raw').eq('bosta_cod_due', true).is('deleted_at', null);
  if (only) q = q.in('id', only.length ? only : [0]);
  const { data: rows, error } = await q.limit(20);
  if (error) throw new Error(`orders read failed (${error.code ?? 'error'})`);
  const list = (rows ?? []) as Json[];
  const counts = { updated: 0, refused: 0, kept: 0 };
  if (!list.length) return json(200, { action: 'bosta_cod', result: 'ok', counts, results: [] });
  const ids = list.map((o) => Number(o.id));
  const { data: lines } = await run.db.from('order_items').select('order_id, name, qty, qty_set, total, total_set, removed').in('order_id', ids);
  const { data: st } = await run.db.from('woo_states').select('code, name');
  const names: Record<string, string> = {}; for (const r of (st ?? []) as Json[]) if (typeof r.code === 'string' && typeof r.name === 'string') names[r.code.toUpperCase()] = r.name;
  const results: Json[] = []; let badKey = false; let unsure = false; let reached = false; // reached = Bosta took the key and answered
  let keyOk: boolean | null = null; // the key by a neutral read, asked once a run when an edit comes back 401 / 403
  const checkKey = async () => { try { const p = await bostaLocations(fetchFn, key); return p.error === 'bad_key' ? false : p.error ? null : true; } catch { return null; } };
  let done = 0; // Safwat 2 Dec: a shipment Bosta finished (delivered / back / lost …) — its cash can't change: left, no refusal, no alert
  for (const o of list) {
    const id = Number(o.id);
    const set = (patch: Json) => run.db.from('orders').update(patch).eq('id', id);
    if (bostaDone(o.bosta_state)) { await set({ bosta_cod_due: false, bosta_cod_error: null }); results.push({ id, result: 'skipped', reason: 'done' }); done++; continue; }
    const items = ((lines ?? []) as Json[]).filter((l) => Number(l.order_id) === id && l.removed !== true).map((l) => ({ name: l.name, qty: l.qty_set ?? l.qty, amount: l.total_set ?? l.total }));
    const d = deliveryOf({ id, customer_name: o.customer_name, state: o.customer_state, address: o.customer_address, payment_method: o.payment_method, total: o.total, deposit: o.deposit, customer_note: o.customer_note, phone: o.customer_phone, district: o.bosta_district, address_set: !!o.address_set_at, raw: o.raw }, items, names) as Json;
    if (d.error) { await set({ bosta_cod_due: false, bosta_cod_error: d.error }); results.push({ id, result: 'error', reason: d.error }); counts.refused++; continue; }
    let r: Json;
    try { const x = await bostaCall(fetchFn, key, 'PUT', BOSTA_API + '/deliveries/business/' + encodeURIComponent(String(o.bosta_delivery)), updateOf(d.body)); r = editedOf(x.status, x.body) as Json; }
    catch { results.push({ id, result: 'kept', reason: 'unreachable' }); counts.kept++; continue; }
    if (r.ok) { await set({ bosta_cod: d.body.cod, bosta_cod_due: false, bosta_cod_error: null }); results.push({ id, result: 'ok', cod: d.body.cod }); counts.updated++; continue; }
    if (r.error === 'bad_key') {
      if (keyOk === null) keyOk = await checkKey();
      if (keyOk !== true) { results.push({ id, result: 'kept', reason: keyOk === false ? 'bad_key' : 'unverified' }); counts.kept++; if (keyOk === false) badKey = true; else unsure = true; break; }
      r = { error: 'forbidden', message: r.message ?? null }; // the key works: it is this delivery Bosta refuses to it
    }
    await set({ bosta_cod_due: false, bosta_cod_error: String(r.message ?? r.error).slice(0, 160) });
    results.push({ id, result: 'error', reason: r.error, message: r.message ?? null }); counts.refused++; reached = true;
  }
  const why = badKey ? 'bad_key' : unsure ? 'unverified' : null;
  if (badKey) await setState(run.db, BOSTA_BAD_KEY, { digest, at: run.now() });
  else if (bad.digest && (counts.updated || reached)) await setState(run.db, BOSTA_BAD_KEY, {}); // the key got through: Bosta answered it
  await logSync(run.db, { kind: 'push', direction: 'out', entity: 'order', entity_id: null, action: 'bosta_cod', result: why || (counts.refused && !counts.updated) ? 'error' : 'ok', detail: { ...counts, ids, ...(why ? { reason: why } : {}) } });
  return json(200, { action: 'bosta_cod', result: why ? 'error' : 'ok', ...(why ? { reason: why } : {}), counts, ...(done ? { done } : {}), results });
}

// bosta_zones — Bosta's governorates and their areas, the plugin's own list (GET cities/getAllDistricts for Egypt; the plugin asks it
// without the key) for «تعديل العنوان»: [{ code, name, en, areas: [{ id, name }] }]
async function bostaZones(run: Run, fetchFn: typeof fetch): Promise<Json> {
  const key = bostaKey(await secretOf(run.db, 'bosta'));
  const r = await fetchFn(BOSTA_API + '/cities/getAllDistricts?countryId=' + BOSTA_EGYPT, { headers: { 'Content-Type': 'application/json', 'X-Requested-By': 'WooCommerce', ...(key ? { authorization: key } : {}) }, signal: AbortSignal.timeout(BOSTA_MS) });
  let body: unknown = null; try { body = await r.json(); } catch { body = null; }
  if (r.status < 200 || r.status >= 300) return { error: 'bosta', status: r.status };
  const zones = zonesOf(body) as Json[];
  return zones.length ? { zones } : { error: 'bad_answer' };
}
// the URL Bosta calls when a delivery the system creates changes (shipping plan task 1, decision 5): our bosta-hook with the token of 0236
// (derived from the sync secret, never the secret); null before 0236 — the delivery goes without it and the 30-minute pull covers it
async function hookOf(run: Run): Promise<string | null> {
  try { const { data, error } = await run.db.rpc('bosta_hook_token'); return error ? null : hookUrlOf(run.env.SUPABASE_URL ?? '', data) as string | null; }
  catch { return null; }
}

// bosta_track { ids?, tracking? } — the 30-minute pull (cron «woo-sync-bosta-track», 0236) or the admin: the open Bosta shipments'
// states from Bosta (the plugin's read) onto order_tracking (trackRun). The log row carries counts and Bosta's unknown words only.
async function bostaTrack(run: Run, args: Json, fetchFn: typeof fetch) {
  const key = bostaKey(await secretOf(run.db, 'bosta'));
  if (!key) return json(run.kind === 'cron' ? 200 : 409, run.kind === 'cron' ? { action: 'bosta_track', result: 'skipped', reason: 'no_key' } : { error: 'no_key' });
  const digest = await keyDigest(run, key); const bad = await getState(run.db, BOSTA_BAD_KEY);
  if (run.kind === 'cron' && bad.digest === digest && Date.parse(run.now()) - Date.parse(String(bad.at ?? '')) < BOSTA_RETRY_MS) return json(200, { action: 'bosta_track', result: 'skipped', reason: 'bad_key' });
  const only = Array.isArray(args.ids) || Array.isArray(args.tracking) ? { ids: Array.isArray(args.ids) ? args.ids.map(String) : [], tracking: Array.isArray(args.tracking) ? args.tracking.map(String) : [] } : undefined;
  let r: Json;
  try { r = await trackRun(run.db, bostaRead(fetchFn, key), { source: 'pull', now: run.now(), only, one: bostaOne(fetchFn, key) }) as Json; }
  catch (e) { await logSync(run.db, { kind: 'sync', direction: 'in', entity: 'order', entity_id: null, action: 'bosta_track', result: 'error', detail: { reason: 'unreachable' } }); throw e; }
  // task 5 (decision 12): the delivered shipments' net in «حساب بوسطة» — Bosta's own collection and fees, one GET each (moneyRun)
  let money: Json = { result: 'skipped' };
  if (r.result === 'ok' && !only) {
    try { money = await moneyRun(run.db, (id) => bostaCall(fetchFn, key, 'GET', BOSTA_API + '/deliveries/business/' + encodeURIComponent(id), undefined)) as Json; }
    catch { money = { result: 'error' }; }
  }
  // decision 40 (Safwat 22 Dec): the carrier's own info for the tracking table — size, attempts, promised days, cash, its times (infoRun)
  let info: Json = { result: 'skipped' };
  if (r.result === 'ok' && !only) {
    try { info = await infoRun(run.db, (id) => bostaCall(fetchFn, key, 'GET', BOSTA_API + '/deliveries/business/' + encodeURIComponent(id), undefined), { now: run.now() }) as Json; }
    catch { info = { result: 'error' }; }
  }
  // decisions 29 and 30 (Safwat 15 Dec): a cancelled order's shipment the courier has not taken is stopped on Bosta, and an order whose
  // shipment is with the courier becomes «قيد الشحن» — the pull only (never a member's narrow read), each its own try
  let stopped: Json = { result: 'skipped' }, shipped: Json = { result: 'skipped' }, pickup: Json = { result: 'skipped' };
  if (r.result === 'ok' && !only) {
    // decision 36 (Safwat 19 Dec): «اتسجّلت — لسه مفيش بيك أب» vs «مستني المندوب» by Bosta's open pickup requests (read only)
    try { pickup = await pickupRun(run.db, { page: (n) => bostaCall(fetchFn, key, 'GET', BOSTA_API + '/pickups/search?page=' + n + '&limit=50', undefined) }, { now: run.now(), shipped: async (ids) => { for (const id of ids) await pushStatus(run, { order_id: id, status: 'قيد الشحن' }); } }) as Json; }
    catch { pickup = { result: 'error' }; }
    try { stopped = await autoTerminate(run, fetchFn, key, readWorked(r)); } catch { stopped = { result: 'error' }; }
    try { shipped = await autoShip(run); } catch { shipped = { result: 'error' }; }
  }
  // 0284 (Safwat 22 Dec): the orders still waiting for the customer's Bosta rate — the poke of a new order asks first; this catches what
  // it missed (half an hour at most)
  let rates: Json = { result: 'skipped' };
  if (r.result === 'ok' && !only) { try { rates = await ratesRun(run, fetchFn, key); } catch { rates = { result: 'error' }; } }
  await logSync(run.db, { kind: 'sync', direction: 'in', entity: 'order', entity_id: null, action: 'bosta_track', result: String(r.result), detail: { ...(r.counts as Json), ...(r.reason ? { reason: r.reason } : {}), ...((r.unknown as string[]).length ? { unknown: r.unknown } : {}), money: { result: money.result, ...((money.counts as Json) ?? {}) }, info: { result: info.result, ...(info.reason ? { reason: info.reason } : {}), ...((info.counts as Json) ?? {}) }, stopped: { result: stopped.result, ...((stopped.counts as Json) ?? {}) }, shipped: { result: shipped.result, ...((shipped.counts as Json) ?? {}) }, pickup: { result: pickup.result, ...(pickup.reason ? { reason: pickup.reason } : {}), ...((pickup.counts as Json) ?? {}) }, rates: { result: rates.result, ...(rates.reason ? { reason: rates.reason } : {}), ...((rates.counts as Json) ?? {}) } } });
  return json(200, { action: 'bosta_track', ...r, money, info, stopped, shipped, pickup, rates });
}

// ---- 0284 (Safwat 22 Dec — «نسبة نجاح استلام العميل من بوسطة»; docs/superpowers/plans/2026-12-22-bosta-rate.md) ----
// The customer's delivery success rate on Bosta, the way the site's Bosta plugin asks for it at checkout (bosta-woocommerce 4.5.7 —
// consignee/ranking with the business key; _shared/bosta-rate.js). Safwat's rules: an order takes the rate when it comes and keeps it,
// the customer holds the latest and the arrow when a new order moved it, a customer with none is asked once when the screens open him.
// Reads only on Bosta. The phones go to Bosta (they are its consignees) and nowhere else: no phone in a log, an answer or a row here
// but the customer's own (cs_customers.phone, as it is).
const rateCall = (fetchFn: typeof fetch, key: string, phones: string[]) => bostaCall(fetchFn, key, 'POST', BOSTA_API + RATE_PATH, rateBody(phones));
// a 401 / 403 is the key only when a neutral read with it is refused too (the rule of bosta_cod — 1 Dec); otherwise Bosta refuses this
// route to the key («refused»: the plugin's own route is not open to it any more) or does not answer
async function rateRefusal(fetchFn: typeof fetch, key: string): Promise<string> {
  try { const p = await bostaLocations(fetchFn, key); return p.error === 'bad_key' ? 'bad_key' : p.error ? 'unreachable' : 'refused'; }
  catch { return 'unreachable'; }
}

// one run: the orders waiting (the live ones from LIVE_FROM, not deleted nor in the archive, under RATE_TRIES — oldest first, RATE_RUN),
// their phones asked in calls of RATE_BATCH, the customers' rates now read for the arrows, and every write in one call
// (bosta_rates_put — an order already rated by another run stays as it is). Counts only in the answer.
// Bosta's «too many» (429 — decision 8): the run stops there, marks the route busy (RATE_BUSY) and counts no try for the phones it did not
// ask; while the mark stands no run calls Bosta (a skip, no log row); a 5xx / no answer is «unreachable» (the fault says it retries by itself)
async function ratesRun(run: Run, fetchFn: typeof fetch, key: string): Promise<Json> {
  if (rateBusy(await getState(run.db, RATE_BUSY), Date.parse(run.now()))) return { result: 'skipped', reason: 'busy', counts: { orders: 0 } };
  const { data, error } = await run.db.from('orders').select('id, customer_phone, bosta_rate_tries').is('bosta_rate_at', null).is('deleted_at', null).is('archived_at', null)
    .gte('placed_at', LIVE_FROM).lt('bosta_rate_tries', RATE_TRIES).order('placed_at', { ascending: true }).order('id', { ascending: true }).limit(RATE_RUN);
  if (error) throw new Error(`orders read failed (${error.code ?? 'error'})`);
  const rows = (data ?? []) as Json[];
  if (!rows.length) return { result: 'ok', counts: { orders: 0 } };
  const phones = rows.map((o) => ratePhone(o.customer_phone)).filter((p): p is string => !!p);
  const answers = new Map<string, Json>(); let calls = 0; let failedCalls = 0; let reason: string | null = null; let status: number | null = null; let busy = false;
  for (const batch of rateBatches(phones)) {
    calls++;
    let x: { status: number; body: unknown };
    try { x = await rateCall(fetchFn, key, batch); } catch { failedCalls++; reason = 'unreachable'; continue; }
    const m = x.status >= 200 && x.status < 300 ? ratesOf(x.body) : null;
    if (m) { for (const p of batch) answers.set(p, rateOf(m, p) as Json); continue; }
    failedCalls++; status = x.status;
    if (x.status === 429) { busy = true; reason = 'busy'; break; }
    if (x.status === 401 || x.status === 403) { reason = await rateRefusal(fetchFn, key); if (reason === 'bad_key' || reason === 'refused') break; }
    else reason = x.status >= 200 && x.status < 300 ? 'shape' : x.status >= 500 ? 'unreachable' : 'status';
  }
  if (busy) await setState(run.db, RATE_BUSY, { at: run.now() }, run.now());
  // the customers' rates now — each order's arrow starts from them (cs_customers.phone = norm_phone)
  const keys = [...new Set(rows.map((o) => phoneKey(o.customer_phone)).filter((k): k is string => !!k))];
  const known = new Map<string, number | null>();
  if (keys.length) {
    const { data: cus, error: cerr } = await run.db.from('cs_customers').select('phone, bosta_rate').in('phone', keys);
    if (cerr) throw new Error(`customers read failed (${cerr.code ?? 'error'})`);
    for (const c of (cus ?? []) as Json[]) known.set(String(c.phone), c.bosta_rate == null ? null : Number(c.bosta_rate));
  }
  const unasked = busy ? new Set(phones.filter((p) => !answers.has(p))) : null;
  const plan = ratePlan(rows.map((o) => ({ id: o.id, phone: o.customer_phone, tries: o.bosta_rate_tries })), known, answers, run.now(), { unasked }) as Json;
  const { data: put, error: perr } = await run.db.rpc('bosta_rates_put', { p_orders: plan.orders, p_customers: plan.customers });
  if (perr) throw new Error(`rates write failed (${perr.code ?? 'error'})`);
  const written = isObj(put) ? put : {};
  return { result: busy ? (answers.size ? 'ok' : 'skipped') : failedCalls && !answers.size ? 'error' : 'ok', counts: { orders: rows.length, ...(plan.counts as Json), calls, failed_calls: failedCalls, written_orders: Number(written.orders) || 0, written_customers: Number(written.customers) || 0 }, ...(reason ? { reason } : {}), ...(status ? { status } : {}) };
}

// bosta_rates — the poke of a new order (0284 — the sync secret), or the admin: one run; a key Bosta refused keeps the poke from calling
// it more than once an hour (the mark of bosta_cod — keyDigest, never the key). A run that read nothing writes no log row.
async function bostaRates(run: Run, fetchFn: typeof fetch) {
  const key = bostaKey(await secretOf(run.db, 'bosta'));
  if (!key) return json(run.kind === 'cron' ? 200 : 409, run.kind === 'cron' ? { action: 'bosta_rates', result: 'skipped', reason: 'no_key' } : { error: 'no_key' });
  const digest = await keyDigest(run, key); const bad = await getState(run.db, BOSTA_BAD_KEY);
  if (run.kind === 'cron' && bad.digest === digest && Date.parse(run.now()) - Date.parse(String(bad.at ?? '')) < BOSTA_RETRY_MS) return json(200, { action: 'bosta_rates', result: 'skipped', reason: 'bad_key' });
  let r: Json;
  try { r = await ratesRun(run, fetchFn, key); }
  catch (e) { await logSync(run.db, { kind: 'sync', direction: 'in', entity: 'order', entity_id: null, action: 'bosta_rates', result: 'error', detail: { reason: 'failed' } }); throw e; }
  if (r.reason === 'bad_key') await setState(run.db, BOSTA_BAD_KEY, { digest, at: run.now() });
  if (Number((r.counts as Json).orders)) await logSync(run.db, { kind: 'sync', direction: 'in', entity: 'order', entity_id: null, action: 'bosta_rates', result: String(r.result), detail: { ...(r.counts as Json), ...(r.reason ? { reason: r.reason } : {}), ...(r.status ? { status: r.status } : {}) } });
  return json(200, { action: 'bosta_rates', ...r });
}

// bosta_rate { customer_id } — «خدمة العملاء» opened a customer with no rate yet (Safwat, decision 4: «يسأل مرة لما ملفه يتفتح»): Bosta is
// asked once for the customer's phone, and the answer stays on the customer (bosta_rates_put — never over a rate an order wrote meanwhile);
// a customer asked before answers from what is stored, with no call. No Egyptian mobile = «none» (never asked). A merged customer
// answers for the one it was merged into.
async function bostaRateOne(run: Run, args: Json, fetchFn: typeof fetch) {
  const asked = typeof args.customer_id === 'string' && UUID.test(args.customer_id) ? args.customer_id : null;
  if (!asked) return json(400, { error: 'bad_request', field: 'customer_id' });
  const read = async (id: string) => {
    const { data, error } = await run.db.from('cs_customers').select('id, phone, merged_into, bosta_rate, bosta_rate_state, bosta_rate_trend, bosta_rate_at').eq('id', id).maybeSingle();
    if (error) throw new Error(`customer read failed (${error.code ?? 'error'})`);
    return data as Json | null;
  };
  let cu = await read(asked);
  if (cu && cu.merged_into) cu = await read(String(cu.merged_into));
  if (!cu) return json(404, { error: 'not_found' });
  const answer = (c: Json, didAsk: boolean) => json(200, { action: 'bosta_rate', result: 'ok', asked: didAsk, id: c.id, rate: c.bosta_rate == null ? null : Number(c.bosta_rate), state: c.bosta_rate_state ?? null, trend: c.bosta_rate_trend ?? null, at: c.bosta_rate_at ?? null });
  if (cu.bosta_rate_at) return answer(cu, false);
  const rp = ratePhone(cu.phone);
  let row: Json | null;
  if (!rp) row = askRow(String(cu.id), null, run.now()) as Json;
  else {
    const key = bostaKey(await secretOf(run.db, 'bosta'));
    if (!key) return json(409, { error: 'no_key' });
    // Bosta said «too many» a moment ago (decision 8): no call — the panel asks again in a minute
    if (rateBusy(await getState(run.db, RATE_BUSY), Date.parse(run.now()))) return json(503, { error: 'busy' });
    let x: { status: number; body: unknown };
    try { x = await rateCall(fetchFn, key, [rp]); } catch { return json(502, { error: 'unreachable' }); }
    if (x.status === 429) { await setState(run.db, RATE_BUSY, { at: run.now() }, run.now()); return json(503, { error: 'busy' }); }
    const m = x.status >= 200 && x.status < 300 ? ratesOf(x.body) : null;
    if (!m) {
      const why = x.status === 401 || x.status === 403 ? await rateRefusal(fetchFn, key) : x.status >= 200 && x.status < 300 ? 'shape' : x.status >= 500 ? 'unreachable' : 'status';
      await logSync(run.db, { kind: 'sync', direction: 'in', entity: 'customer', entity_id: null, action: 'bosta_rate', result: 'error', detail: { reason: why, status: x.status } });
      return json(502, { error: why === 'bad_key' ? 'bad_key' : 'bosta', reason: why });
    }
    row = askRow(String(cu.id), rateOf(m, rp), run.now()) as Json;
  }
  const { error: perr } = await run.db.rpc('bosta_rates_put', { p_orders: [], p_customers: [row] });
  if (perr) throw new Error(`rates write failed (${perr.code ?? 'error'})`);
  await logSync(run.db, { kind: 'sync', direction: 'in', entity: 'customer', entity_id: null, action: 'bosta_rate', result: 'ok', detail: { state: row?.state ?? null } });
  return answer((await read(String(cu.id))) ?? cu, !!rp);
}

// bosta_rate_probe { ids?, bosta? } — the check Safwat asked for («نتأكد إن الداتا دي جاية من بوسطة مظبوطة»): for up to 10 orders (the ids,
// or the latest rated ones) the rate the site's Bosta plugin saved on the order at checkout (the order's meta bosta_consignee_ranking — read
// from WooCommerce, never stored) next to ours. With bosta: true it also asks Bosta now (one call, the busy mark kept) and shows every
// entry Bosta lists for each order's phone (decision 9 — a phone listed twice). The admin or the sync secret; read only; no phone in the answer.
async function bostaRateProbe(run: Run, args: Json, fetchFn: typeof fetch) {
  const only = Array.isArray(args.ids) ? args.ids.map((x: unknown) => wooId(x)).filter((x: number | null): x is number => x !== null).slice(0, 10) : [];
  let q = run.db.from('orders').select('id, customer_phone, bosta_rate, bosta_rate_state, bosta_rate_trend, bosta_rate_at').is('deleted_at', null);
  q = only.length ? q.in('id', only) : q.not('bosta_rate_at', 'is', null).order('bosta_rate_at', { ascending: false });
  const { data, error } = await q.limit(only.length || 10);
  if (error) throw new Error(`orders read failed (${error.code ?? 'error'})`);
  const ours = (data ?? []) as Json[];
  if (!ours.length) return json(200, { action: 'bosta_rate_probe', result: 'ok', orders: [] });
  let site: Json[] = [];
  try { site = (await run.woo().get('wc/v3/orders', { include: ours.map((o) => o.id).join(','), per_page: ours.length, _fields: 'id,meta_data' })).data as Json[]; }
  catch (e) { if (e instanceof WooError) return json(502, { error: 'woo_error', status: e.status }); if (e instanceof ConfigError) return json(409, { error: 'not_configured' }); throw e; }
  const meta = new Map((Array.isArray(site) ? site : []).filter(isObj).map((o) => {
    const m = (Array.isArray(o.meta_data) ? o.meta_data : []).find((x: unknown) => isObj(x) && (x as Json).key === 'bosta_consignee_ranking') as Json | undefined;
    const v = m && isObj(m.value) ? m.value as Json : null;
    return [Number(o.id), v ? { rate: typeof v.deliverySuccessRate === 'number' ? v.deliverySuccessRate : v.deliverySuccessRate == null ? null : Number(v.deliverySuccessRate), new: v.isNewCustomer === true } : null] as const;
  }));
  // Bosta now (bosta: true): every entry it lists for each phone — one call for the ≤ 10 phones, never while the route rests (decision 8)
  let now: Map<string, (number | null)[]> | null = null; let nowWhy: string | null = null;
  if (args.bosta === true) {
    const key = bostaKey(await secretOf(run.db, 'bosta'));
    const phones = [...new Set(ours.map((o) => ratePhone(o.customer_phone)).filter((p): p is string => !!p))];
    if (!key) nowWhy = 'no_key';
    else if (rateBusy(await getState(run.db, RATE_BUSY), Date.parse(run.now()))) nowWhy = 'busy';
    else if (phones.length) {
      try {
        const x = await rateCall(fetchFn, key, phones);
        if (x.status === 429) { await setState(run.db, RATE_BUSY, { at: run.now() }, run.now()); nowWhy = 'busy'; }
        else { now = x.status >= 200 && x.status < 300 ? rateEntries(x.body) as Map<string, (number | null)[]> | null : null; if (!now) nowWhy = 'status_' + x.status; }
      } catch { nowWhy = 'unreachable'; }
    }
  }
  const orders = ours.map((o) => {
    const p = meta.has(Number(o.id)) ? meta.get(Number(o.id)) : undefined;
    const mine = o.bosta_rate == null ? null : Number(o.bosta_rate);
    const theirs = p ? p.rate : null;
    const rp = ratePhone(o.customer_phone);
    return { order: o.id, plugin: p === undefined ? 'not_read' : p, ours: { rate: mine, state: o.bosta_rate_state ?? null, trend: o.bosta_rate_trend ?? null, at: o.bosta_rate_at ?? null },
      same: p ? (p.new ? o.bosta_rate_state === 'new' : typeof theirs === 'number' && mine !== null && Math.abs(theirs - mine) < 0.05) : null,
      ...(args.bosta === true ? { bosta_now: now ? (rp ? now.get(rp) ?? [] : 'no_phone') : nowWhy } : {}) };
  });
  return json(200, { action: 'bosta_rate_probe', result: 'ok', orders });
}

// ---- decision 29: a Bosta shipment stopped (Bosta's own terminate — DELETE deliveries/business/{trackingNumber}/terminate) ----
// Only a shipment the courier has not taken (terminable: «Created» / «Pickup requested» — Bosta refuses the rest) and that never went past
// it (wentOut — decision 35); its row then moves on from Bosta's own read (trackRun, source «pull» — a terminated delivery leaves Bosta's
// read, and its own GET answers «Delivery not found»: Terminated) — never from the answer. Nothing about the customer read or written.
const bostaRead = (fetchFn: typeof fetch, key: string) => (ids: string[]) => bostaCall(fetchFn, key, 'POST', BOSTA_API + '/deliveries/woocommerce-data', { deliveriesIds: ids });
const bostaOne = (fetchFn: typeof fetch, key: string) => (id: string) => bostaCall(fetchFn, key, 'GET', BOSTA_API + '/deliveries/business/' + encodeURIComponent(id), undefined);
// the pull's read answered with this key (a delivery read or dropped) — a 401 / 403 on a stop in the same run is about that shipment
const readWorked = (r: Json) => isObj(r.counts) && (Number((r.counts as Json).read) > 0 || Number((r.counts as Json).missing) > 0);
type StopWord = 'stopped' | 'refused' | 'forbidden' | 'unreachable';
type StopAnswer = { word: StopWord; status: number; code: string | null };
async function terminateOn(fetchFn: typeof fetch, key: string, tracking: string): Promise<StopAnswer> {
  try {
    const x = await bostaCall(fetchFn, key, 'DELETE', BOSTA_API + '/deliveries/business/' + encodeURIComponent(tracking) + '/terminate', undefined);
    return { word: stopWordOf(x.status, x.body) as StopWord, status: x.status, code: bostaCodeOf(x.body) as string | null };
  } catch { return { word: 'unreachable', status: 0, code: null }; }
}
// one stop each; a 401 / 403 is read as the key only when a neutral read with it is refused too (keyOk: the caller saw it work this run)
async function stopMany(run: Run, fetchFn: typeof fetch, key: string, rows: Json[], keyOk?: boolean) {
  const counts = { stopped: 0, refused: 0, unreachable: 0 }; const done: string[] = []; const results: Json[] = []; let badKey = false;
  let keyGood: boolean | null | undefined = keyOk;
  for (const r of rows) {
    const a = await terminateOn(fetchFn, key, String(r.tracking));
    let word = a.word as string;
    if (word === 'forbidden') {
      if (keyGood === undefined) { try { const p = await bostaLocations(fetchFn, key); keyGood = p.error === 'bad_key' ? false : p.error ? null : true; } catch { keyGood = null; } }
      if (keyGood === false) { badKey = true; break; }
      word = keyGood ? 'refused' : 'unreachable';
    }
    counts[word === 'stopped' ? 'stopped' : word === 'refused' ? 'refused' : 'unreachable']++;
    results.push({ id: r.order_id, result: word, status: a.status, code: a.code });
    if (word === 'stopped') done.push(String(r.tracking));
  }
  // their rows from Bosta's own word right away (a terminated delivery: gone from the read, «Delivery not found» on its own GET → «اتلغت»)
  if (done.length) { try { await trackRun(run.db, bostaRead(fetchFn, key), { source: 'pull', now: run.now(), only: { tracking: done }, one: bostaOne(fetchFn, key) }); } catch { /* the next pull reads them */ } }
  return { counts, results, badKey };
}
const TRACK_COLS = 'order_id, company, delivery_id, tracking, stage, carrier_state, finished_at, started_at';
// the order ids whose current shipment went past «مستني المندوب» (its events since started_at) — never stopped (decision 35)
async function shippedOut(run: Run, rows: Json[]): Promise<number[]> {
  const ids = [...new Set(rows.map((r) => Number(r.order_id)))];
  if (!ids.length) return [];
  const { data, error } = await run.db.from('order_tracking_events').select('order_id, stage, at').in('order_id', ids).limit(2000);
  if (error) throw new Error(`order_tracking_events: ${error.message}`);
  return wentOut(rows, data ?? []) as number[];
}
// what the log keeps of each refusal: the order, Bosta's status and its numeric code — never its message
const refusalsOf = (results: Json[]) => results.filter((x) => x.result !== 'stopped').slice(0, 10).map((x) => ({ id: x.id, status: x.status, ...(x.code ? { code: x.code } : {}) }));

// bosta_terminate { ids } — a person (the admin or orders.status = F) stops the Bosta shipments of these orders: the tracking tab's ⋮ and
// its selection bar. A shipment the courier took already (or took and is bringing back) is answered «picked» with nothing sent.
async function bostaTerminate(run: Run, args: Json, fetchFn: typeof fetch) {
  const ids = Array.isArray(args.ids) ? [...new Set(args.ids.map((x: unknown) => wooId(x)).filter((x: number | null): x is number => x !== null))].slice(0, BOSTA_MAX) : [];
  if (!ids.length) return json(400, { error: 'bad_request' });
  const key = bostaKey(await secretOf(run.db, 'bosta'));
  if (!key) return json(409, { error: 'no_key' });
  const { data, error } = await run.db.from('order_tracking').select(TRACK_COLS).in('order_id', ids).eq('company', 'bosta').is('vendor_id', null).is('finished_at', null);
  if (error) throw new Error(`order_tracking: ${error.message}`);
  const rows = (data ?? []) as Json[];
  const out = new Set(await shippedOut(run, rows.filter((r) => terminable(r.stage))));
  const results: Json[] = [];
  for (const id of ids) {
    const r = rows.find((x) => Number(x.order_id) === id);
    if (!r) results.push({ id, result: 'missing' });
    else if (!terminable(r.stage) || !r.tracking || out.has(id)) results.push({ id, result: 'picked' });
  }
  const go = rows.filter((r) => terminable(r.stage) && r.tracking && !out.has(Number(r.order_id)));
  const x = await stopMany(run, fetchFn, key, go);
  results.push(...x.results.map((y) => ({ id: y.id, result: y.result })));
  const counts = { ...x.counts, skipped: results.filter((r) => r.result === 'missing' || r.result === 'picked').length };
  const refusals = refusalsOf(x.results);
  await logSync(run.db, { kind: 'push', direction: 'out', entity: 'order', entity_id: null, action: 'bosta_terminate', result: x.badKey ? 'error' : 'ok', detail: { ...counts, ids, by: 'member', ...(refusals.length ? { refusals } : {}), ...(x.badKey ? { reason: 'bad_key' } : {}) } });
  if (x.badKey) return json(409, { error: 'bad_key' });
  return json(200, { action: 'bosta_terminate', result: 'ok', counts, results });
}

// the pull's part of decision 29: a cancelled order (base «ملغي») whose Bosta shipment is still terminable and never went past it,
// cancelled at least CANCEL_GRACE_MS ago (its last «ملغي» in order_events) and still due by the pull's memory (decisions 34 / 35: each
// shipment is asked once — stopped or refused, never again; no answer STOP_TRIES runs — and a refusal or no answer is one fault for a
// person) — 10 a run. The memory is by order and shipment start, no tracking number; decision 34's marks (sync_state
// «bosta_terminate_tried») are no longer read.
const STOP_MEM = 'bosta_stop';
async function autoTerminate(run: Run, fetchFn: typeof fetch, key: string, keyOk = false) {
  const { data, error } = await run.db.from('order_tracking').select(TRACK_COLS).eq('company', 'bosta').is('vendor_id', null).is('finished_at', null).in('stage', ['label', 'waiting']).limit(200);
  if (error) throw new Error(`order_tracking: ${error.message}`);
  const rows = ((data ?? []) as Json[]).filter((r) => r.tracking);
  const was = await getState(run.db, STOP_MEM);
  let mem = stopPrune(was, rows.map((r) => String(r.order_id)), run.now()) as Json;
  const keep = async () => { if (JSON.stringify(mem) !== JSON.stringify(was)) await setState(run.db, STOP_MEM, mem); };
  if (!rows.length) { await keep(); return { result: 'ok', counts: { stopped: 0 } }; }
  const ids = rows.map((r) => Number(r.order_id));
  const { data: os, error: oe } = await run.db.from('orders').select('id, status').in('id', ids).eq('status', 'ملغي');
  if (oe) throw new Error(`orders: ${oe.message}`);
  const cancelled = ((os ?? []) as Json[]).map((o) => Number(o.id));
  if (!cancelled.length) { await keep(); return { result: 'ok', counts: { stopped: 0 } }; }
  const at: Record<string, string> = {};
  const { data: ev } = await run.db.from('order_events').select('order_id, at, new_value').in('order_id', cancelled).eq('kind', 'status').order('at', { ascending: false }).limit(500);
  for (const e of (ev ?? []) as Json[]) { const k = String(e.order_id); if (!at[k] && e.new_value === 'ملغي') at[k] = String(e.at); }
  const mine = rows.filter((r) => cancelled.includes(Number(r.order_id)));
  const past = await shippedOut(run, mine);
  const started = (r: Json) => (r.started_at == null ? null : String(r.started_at));
  const go = (terminatePlan(mine, os ?? [], at, run.now(), past) as Json[]).filter((r) => stopDue(mem, String(r.order_id), at[String(r.order_id)], started(r))).slice(0, 10);
  if (!go.length) { await keep(); return { result: 'ok', counts: { stopped: 0 } }; }
  const x = await stopMany(run, fetchFn, key, go, keyOk || undefined);
  const gaveUp: number[] = [];
  if (!x.badKey) for (const y of x.results) {
    const r = go.find((g) => Number(g.order_id) === Number(y.id));
    mem = stopRemember(mem, String(y.id), String(y.result), y.code ? String(y.code) : null, run.now(), r ? started(r) : null) as Json;
    const m = (mem as Json)[String(y.id)] as Json | undefined;
    if (y.result !== 'stopped' && isObj(m) && m.done) gaveUp.push(Number(y.id));
  }
  await keep();
  const refusals = refusalsOf(x.results);
  const reason = x.badKey ? 'bad_key' : gaveUp.length ? 'stop_refused' : x.counts.unreachable && !x.counts.stopped && !x.counts.refused ? 'unreachable' : null;
  await logSync(run.db, { kind: 'push', direction: 'out', entity: 'order', entity_id: null, action: 'bosta_terminate', result: reason ? 'error' : 'ok', detail: { ...x.counts, ids: go.map((r) => Number(r.order_id)), by: 'auto', ...(gaveUp.length ? { gave_up: gaveUp } : {}), ...(refusals.length ? { refusals } : {}), ...(reason ? { reason } : {}) } });
  return { result: reason ? 'error' : 'ok', counts: { ...x.counts, ...(gaveUp.length ? { gave_up: gaveUp.length } : {}) } };
}

// decision 30 (33: from the courier's pickup — «مستني المندوب» is not enough): an order «جاري التنفيذ» / «جاهز للشحن» whose shipment
// (any company) is with the courier or after (SHIP_ON) → «قيد الشحن» here
// (only while it is still the status we read) and on the site the page's own way (pushStatus — WOO_PUSH_ENABLED, the sub-orders of a
// multi-maker order); an order with pieces gathered in the hub is left (shipPlan) — 20 a run
async function autoShip(run: Run) {
  const { data, error } = await run.db.from('order_tracking').select(TRACK_COLS).is('vendor_id', null).is('finished_at', null).in('stage', [...SHIP_ON]).limit(300); // 0268: a maker's part never moves the whole order
  if (error) throw new Error(`order_tracking: ${error.message}`);
  const rows = (data ?? []) as Json[];
  if (!rows.length) return { result: 'ok', counts: { shipped: 0, held: 0 } };
  const ids = [...new Set(rows.map((r) => Number(r.order_id)))];
  const { data: os, error: oe } = await run.db.from('orders').select('id, status, archived_at, deleted_at').in('id', ids).in('status', ['جاري التنفيذ', 'جاهز للشحن']);
  if (oe) throw new Error(`orders: ${oe.message}`);
  const open = ((os ?? []) as Json[]).map((o) => Number(o.id));
  if (!open.length) return { result: 'ok', counts: { shipped: 0, held: 0 } };
  const hub = new Set<number>();
  const { data: lots } = await run.db.from('inv_lots').select('order_id').in('order_id', open).eq('reason', 'تجميع أوردر').is('closed_at', null);
  for (const l of (lots ?? []) as Json[]) hub.add(Number(l.order_id));
  const { data: cons } = await run.db.from('inv_consolidations').select('order_id').in('order_id', open).eq('status', 'open');
  for (const c of (cons ?? []) as Json[]) hub.add(Number(c.order_id));
  const go = (shipPlan(rows, os ?? [], [...hub]) as number[]).slice(0, 20);
  const counts = { shipped: 0, held: open.filter((id) => hub.has(id)).length, pushed: 0 };
  for (const id of go) {
    const was = ((os ?? []) as Json[]).find((o) => Number(o.id) === id)!.status;
    const { data: up, error: ue } = await run.db.from('orders').update({ status: 'قيد الشحن' }).eq('id', id).eq('status', was).select('id');
    if (ue) throw new Error(`orders: ${ue.message}`);
    if (!(up ?? []).length) continue; // changed meanwhile — left
    counts.shipped++;
    try { const p = await pushStatus(run, { order_id: id, status: 'قيد الشحن' }); if (p.status === 200) counts.pushed++; } catch { /* the site's status stays; the order here is «قيد الشحن» */ }
  }
  if (counts.shipped) await logSync(run.db, { kind: 'sync', direction: 'in', entity: 'order', entity_id: null, action: 'tracking_ship', result: 'ok', detail: { ...counts, ids: go } });
  return { result: 'ok', counts };
}

// bosta_probe { ids? } — the tracking's first step (Safwat 7 Dec, task 1 of the shipping plan): Bosta's answers for a few deliveries,
// as shapes only (shapeOf — keys and kinds; the state words and the money numbers kept, never a name, phone or address), so the state
// codes and the fees the tracking reads come from Bosta, not from a guess. Read only (GET a delivery, POST deliveries/search — a read);
// the admin or the sync secret; nothing logged (the answer goes back to whoever asked).
async function bostaProbe(run: Run, args: Json, fetchFn: typeof fetch) {
  const key = bostaKey(await secretOf(run.db, 'bosta'));
  if (!key) return json(409, { error: 'no_key' });
  const only = Array.isArray(args.ids) ? args.ids.map((x: unknown) => wooId(x)).filter((x: number | null): x is number => x !== null).slice(0, 4) : [];
  let q = run.db.from('orders').select('id, bosta_delivery, bosta_tracking, bosta_state').not('bosta_delivery', 'is', null).is('deleted_at', null);
  q = only.length ? q.in('id', only) : q.order('placed_at', { ascending: false });
  const { data } = await q.limit(only.length || 3);
  const out: Json[] = [];
  for (const o of (data ?? []) as Json[]) {
    const one: Json = { order: o.id, state_here: o.bosta_state ?? null };
    for (const [name, method, url, body] of [
      ['by_delivery', 'GET', BOSTA_API + '/deliveries/business/' + encodeURIComponent(String(o.bosta_delivery)), undefined],
      ['by_tracking', 'GET', BOSTA_API + '/deliveries/business/' + encodeURIComponent(String(o.bosta_tracking ?? '')), undefined],
      ['search', 'POST', BOSTA_API + '/deliveries/search', { businessReference: 'Woocommerce_' + String(o.id), pageLimit: 1 }],
    ] as [string, string, string, unknown][]) {
      if (name === 'by_tracking' && !o.bosta_tracking) continue;
      try {
        const x = await bostaCall(fetchFn, key, method, url, body);
        // decision 40: the values the tracking table reads (no person in them — factsOf), beside the shape
        one[name] = { status: x.status, shape: bostaShape(x.body) as Json, ...(method === 'GET' ? { facts: bostaFacts(x.body) as Json } : {}) };
      }
      catch { one[name] = { status: 0 }; }
    }
    out.push(one);
  }
  return json(200, { action: 'bosta_probe', result: 'ok', deliveries: out });
}

async function bostaZonesAction(run: Run, fetchFn: typeof fetch) {
  let z: Json; try { z = await bostaZones(run, fetchFn); } catch { return json(502, { error: 'unreachable' }); }
  if (z.error) return json(502, { error: z.error });
  return json(200, { action: 'bosta_zones', result: 'ok', zones: z.zones });
}

// order_address { order_id, address, state, district } — the customer's address from «تعديل الأوردر › بيانات العميل» (the owner 19
// Nov: «تعديل العنوان و خليه يسمع ف بوسطة و ف الويبسايت»; answers: the address + governorate + area from Bosta's list, and an order of
// several makers here and on Bosta only). The governorate and the area are checked against Bosta's list; the order here takes them
// (customer_address / customer_state / customer_city = the area's name / bosta_district / address_set_at — from then on Bosta's delivery
// reads these, deliveryOf); the site's order gets them the way the plugin keeps them (billing + shipping, _billing_area) only when the
// order has no sub-orders (0079: the parent of several makers is never written) and the push is on; the order's Bosta delivery, if
// any, gets the plugin's edit with the new address (refused — the courier has it — comes back with Bosta's message). The log holds
// ids and the outcomes only — never the address.
async function orderAddress(run: Run, args: Json, fetchFn: typeof fetch) {
  const id = wooId(args.order_id);
  if (id === null) return json(400, { error: 'bad_request', field: 'order_id' });
  const inp = addressInputOf(args) as Json;
  if (inp.error) return json(400, { error: 'bad_request', field: inp.error });
  const input = inp.ok as Json;
  let z: Json; try { z = await bostaZones(run, fetchFn); } catch { return json(502, { error: 'unreachable' }); }
  if (z.error) return json(502, { error: 'zones' });
  const city = (z.zones as Json[]).find((c) => c.code === input.state);
  if (!city) return json(400, { error: 'bad_request', field: 'state' });
  const area = (city.areas as Json[]).find((a) => a.id === input.district);
  if (!area) return json(400, { error: 'bad_request', field: 'district' });
  const { data: o, error } = await run.db.from('orders').select('id, customer_name, customer_phone, customer_note, payment_method, total, deposit, bosta_delivery, deleted_at, raw').eq('id', id).maybeSingle();
  if (error) throw new Error(`orders read failed (${error.code ?? 'error'})`);
  if (!o || o.deleted_at) return json(404, { error: 'order_not_found' });
  const { error: werr } = await run.db.from('orders').update({ customer_address: input.address, customer_state: input.state, customer_city: String(area.name).slice(0, 80), bosta_district: input.district, address_set_at: run.now() }).eq('id', id);
  if (werr) throw new Error(`orders write failed (${werr.code ?? 'error'})`);
  // the site — an order of one maker only
  const { data: subs } = await run.db.from('sub_orders').select('id').eq('order_id', id).limit(1);
  let site = 'ok';
  if ((subs ?? []).length) site = 'multi';
  else if (!pushEnabled(run.env)) site = 'push_disabled';
  else {
    try { const after = (await run.woo().put(`wc/v3/orders/${id}`, siteAddressOf(input, area.name))).data as Json; site = isObj(after) && isObj(after.billing) && after.billing.address_1 === input.address ? 'ok' : 'failed'; }
    catch (e) { site = orderGone(e) ? 'gone' : 'failed'; }
  }
  // Bosta — the order's delivery, if it has one
  let bosta = 'none'; let message: string | null = null;
  if (o.bosta_delivery) {
    const key = bostaKey(await secretOf(run.db, 'bosta'));
    if (!key) bosta = 'no_key';
    else {
      const { data: lines } = await run.db.from('order_items').select('order_id, name, qty, qty_set, total, total_set, removed').eq('order_id', id);
      const items = ((lines ?? []) as Json[]).filter((l) => l.removed !== true).map((l) => ({ name: l.name, qty: l.qty_set ?? l.qty, amount: l.total_set ?? l.total }));
      const d = deliveryOf({ id, customer_name: o.customer_name, state: input.state, address: input.address, district: input.district, address_set: true, payment_method: o.payment_method, total: o.total, deposit: o.deposit, customer_note: o.customer_note, phone: o.customer_phone, raw: o.raw }, items, { [String(input.state).toUpperCase()]: String(city.en || city.name) }) as Json;
      if (d.error) bosta = String(d.error);
      else {
        try { const x = await bostaCall(fetchFn, key, 'PUT', BOSTA_API + '/deliveries/business/' + encodeURIComponent(String(o.bosta_delivery)), updateOf(d.body)); const r = editedOf(x.status, x.body) as Json; bosta = r.ok ? 'ok' : String(r.error); message = r.message ? String(r.message) : null; }
        catch { bosta = 'unreachable'; }
      }
    }
  }
  await logSync(run.db, { kind: 'push', direction: 'out', entity: 'order', entity_id: String(id), action: 'order_address', result: (site === 'failed' || (bosta !== 'ok' && bosta !== 'none')) ? 'error' : 'ok', detail: { site, bosta } });
  return json(200, { action: 'order_address', result: 'ok', site, bosta, message, state: input.state, city: area.name, district: input.district });
}

// bosta_awb { ids?: [order ids], pickups?: [pickup ids] } — the waybills as one PDF (the plugin's mass-awb, Arabic): the orders' Bosta
// deliveries (orders.bosta_delivery — the system's or the site plugin's) and the maker pickups'. Orders without a delivery come back in
// `missing`. The PDF goes back as base64 (the page prints it); nothing is stored. No write on Bosta: the return address is chosen at
// the send (bosta_send / bosta_pickup return_to — Bosta never edits it on a normal delivery after it is made; decision 14, 14 Dec).
async function bostaAwb(run: Run, args: Json, fetchFn: typeof fetch) {
  const key = bostaKey(await secretOf(run.db, 'bosta'));
  if (!key) return json(409, { error: 'no_key' });
  const oids = Array.isArray(args.ids) ? [...new Set(args.ids.map((x: unknown) => wooId(x)).filter((x: number | null): x is number => x !== null))].slice(0, AWB_MAX) as number[] : [];
  const pids = Array.isArray(args.pickups) ? [...new Set(args.pickups.map((x: unknown) => wooId(x)).filter((x: number | null): x is number => x !== null))].slice(0, AWB_MAX) as number[] : [];
  if (!oids.length && !pids.length) return json(400, { error: 'bad_request', field: 'ids' });
  const deliveries: string[] = []; const missing: number[] = [];
  if (oids.length) {
    const { data, error } = await run.db.from('orders').select('id, bosta_delivery').in('id', oids).is('deleted_at', null);
    if (error) throw new Error(`orders read failed (${error.code ?? 'error'})`);
    const by = new Map(((data ?? []) as Json[]).map((r) => [Number(r.id), r.bosta_delivery]));
    for (const id of oids) { const d = by.get(id); if (typeof d === 'string' && d) deliveries.push(d); else missing.push(id); }
  }
  if (pids.length) {
    const { data, error } = await run.db.from('bosta_pickups').select('id, delivery_id, deliveries').in('id', pids);
    if (error) throw new Error(`bosta_pickups read failed (${error.code ?? 'error'})`);
    for (const r of (data ?? []) as Json[]) {
      const all = Array.isArray(r.deliveries) ? (r.deliveries as Json[]).filter((d) => d && typeof d.delivery === 'string' && d.delivery) as Json[] : [];
      const list = all.length ? all : (typeof r.delivery_id === 'string' && r.delivery_id ? [{ delivery: r.delivery_id }] : []);
      for (const d of list) deliveries.push(String(d.delivery));
    }
  }
  const path = awbPath(deliveries);
  if (!path) return json(409, { error: 'no_delivery', missing });
  let r: Json;
  try { const x = await bostaCall(fetchFn, key, 'GET', BOSTA_API + path); r = awbOf(x.status, x.body) as Json; }
  catch { return json(502, { error: 'unreachable' }); }
  if (r.error) return json(r.error === 'bad_key' ? 409 : 502, { error: r.error, message: r.message ?? null });
  return json(200, { action: 'bosta_awb', result: 'ok', pdf: r.pdf, count: deliveries.length, missing });
}

// the business's pickup locations (Bosta: «Settings › Pickup locations» — the makers' addresses and the warehouse)
async function bostaLocations(fetchFn: typeof fetch, key: string) {
  const x = await bostaCall(fetchFn, key, 'GET', BOSTA_API + '/pickup-locations');
  if (x.status === 401 || x.status === 403) return { error: 'bad_key' };
  if (x.status < 200 || x.status >= 300) return { error: 'refused' };
  return { list: locationsOf(x.body) as Json[] };
}
async function bostaSettings(db: Db) {
  const { data } = await db.from('settings').select('data').eq('section', 'bosta').maybeSingle();
  const s = (data?.data ?? {}) as Json;
  return { warehouse: typeof s.warehouse === 'string' ? s.warehouse : '', receiver: typeof s.receiver === 'string' ? s.receiver.slice(0, 60) : '', phone: typeof s.phone === 'string' ? s.phone.slice(0, 20) : '' };
}

// bosta_locations — the pickup popup's lists: Bosta's locations (no business id, no geo) + the warehouse and the receiver of the
// settings («bosta»; the warehouse defaults to Bosta's default location)
async function bostaLocationsAction(run: Run, fetchFn: typeof fetch) {
  const key = bostaKey(await secretOf(run.db, 'bosta'));
  if (!key) return json(409, { error: 'no_key' });
  let r: Json;
  try { r = await bostaLocations(fetchFn, key); } catch { return json(502, { error: 'unreachable' }); }
  if (r.error) return json(r.error === 'bad_key' ? 409 : 502, { error: r.error });
  const cfg = await bostaSettings(run.db);
  const list = r.list as Json[];
  const wh = list.find((l) => l.id === cfg.warehouse) ?? list.find((l) => l.isDefault) ?? null;
  return json(200, { action: 'bosta_locations', result: 'ok', locations: list, warehouse: wh ? wh.id : '', receiver: cfg.receiver || (wh?.contact ?? ''), phone: cfg.phone || (wh?.phone ?? '') });
}

// bosta_location_add { name, first, last, phone, address, state, district, building?, floor?, apartment? } — ship-money-pickup ج3
// (decision 23): a maker with no pickup location on Bosta; a person only (the pickup's own right). Bosta's own spec first: a field
// missing or wrong = 409 missing + field and nothing sent; the governorate and area from Bosta's own list; then the list is read again
// and the new location comes back. The log holds the outcome only — never the address or the phone.
async function bostaLocationAdd(run: Run, args: Json, fetchFn: typeof fetch) {
  const key = bostaKey(await secretOf(run.db, 'bosta'));
  if (!key) return json(409, { error: 'no_key' });
  const inp = locationInputOf(args) as Json;
  if (inp.missing) return json(409, { error: 'missing', field: inp.missing });
  const i = inp.ok as Json;
  let z: Json; try { z = await bostaZones(run, fetchFn); } catch { return json(502, { error: 'unreachable' }); }
  if (z.error) return json(502, { error: 'zones' });
  const city = (z.zones as Json[]).find((c) => c.code === i.state);
  if (!city) return json(409, { error: 'missing', field: 'state' });
  if (!(city.areas as Json[]).some((a) => a.id === i.district)) return json(409, { error: 'missing', field: 'district' });
  let x: { status: number; body: unknown };
  try { x = await bostaCall(fetchFn, key, 'POST', BOSTA_API + '/pickup-locations', locationBodyOf(i, String(city.en || city.name))); }
  catch { return json(502, { error: 'unreachable' }); }
  const entry = { kind: 'push', direction: 'out', entity: 'bosta_location', entity_id: null, action: 'bosta_location_add' };
  if (x.status === 401 || x.status === 403) { await logSync(run.db, { ...entry, result: 'error', detail: { reason: 'bad_key' } }); return json(409, { error: 'bad_key' }); }
  if (x.status < 200 || x.status >= 300) {
    const msg = isObj(x.body) && typeof x.body.message === 'string' ? x.body.message.replace(/[<>]/g, '').slice(0, 200) : null;
    await logSync(run.db, { ...entry, result: 'error', detail: { reason: 'refused', status: x.status } });
    return json(502, { error: 'refused', message: msg });
  }
  const d = isObj(x.body) && isObj(x.body.data) ? x.body.data : {};
  const made = ['_id', 'id', 'pickupId', 'locationId'].map((k) => d[k]).find((v) => typeof v === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(v)) ?? null;
  // read the list again (decision 23): the location as Bosta has it now
  let list: Json[] = [];
  try { const r = await bostaLocations(fetchFn, key) as Json; if (!r.error) list = r.list as Json[]; } catch { /* the id is enough */ }
  const loc = list.find((l) => l.id === made) ?? list.find((l) => String(l.name ?? '').trim() === i.name) ?? null;
  await logSync(run.db, { ...entry, entity_id: loc ? String(loc.id) : made, result: 'ok', detail: { found: !!loc } });
  return json(200, { action: 'bosta_location_add', result: 'ok', id: loc ? loc.id : made, location: loc, locations: list });
}

// ---- «عناوين المبتكر» (Safwat 21 Dec — docs/superpowers/plans/2026-12-21-maker-addresses.md; 0281) ----
// A maker's addresses live in vendor_addresses; a row on Bosta (bosta_id) is changed here only — Bosta first, then the row — so the
// two never drift. A person only (the admin or vendors.edit F / P — the contact rule), never the sync secret. The log holds ids and
// outcomes — never the address, the name or the phone.
const ADDR_COLS = 'id, vendor_id, name, first_name, last_name, phone, state, state_name, district, district_name, first_line, second_line, building, floor, apartment, is_store, bosta_id, bosta_at';
async function addrRow(run: Run, id: unknown): Promise<Json | null> {
  if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data, error } = await run.db.from('vendor_addresses').select(ADDR_COLS).eq('id', id).maybeSingle();
  if (error) throw new Error(`vendor_addresses read failed (${error.code ?? 'error'})`);
  return (data as Json | null) ?? null;
}
async function addrVendorOk(run: Run, vendorId: unknown): Promise<boolean> {
  if (typeof vendorId !== 'string' || !/^[0-9a-f-]{36}$/i.test(vendorId)) return false;
  const { data } = await run.db.from('vendors').select('id, archived_at').eq('id', vendorId).maybeSingle();
  return !!data && !(data as Json).archived_at;
}
const addrRefused = (x: { status: number; body: unknown }) => (isObj(x.body) && typeof x.body.message === 'string' ? x.body.message.replace(/[<>]/g, '').slice(0, 200) : null);
// vendor_address_bosta { id } — register a row that is not on Bosta yet (POST /pickup-locations), then stamp its bosta_id
async function vendorAddressBosta(run: Run, args: Json, fetchFn: typeof fetch) {
  const key = bostaKey(await secretOf(run.db, 'bosta'));
  if (!key) return json(409, { error: 'no_key' });
  const row = await addrRow(run, args.id);
  if (!row) return json(404, { error: 'not_found' });
  if (row.bosta_id) return json(409, { error: 'already', bosta_id: row.bosta_id });
  if (!(await addrVendorOk(run, row.vendor_id))) return json(409, { error: 'vendor' });
  let z: Json; try { z = await bostaZones(run, fetchFn); } catch { return json(502, { error: 'unreachable' }); }
  if (z.error) return json(502, { error: 'zones' });
  const names = zoneNamesOf(z.zones, row.state, row.district) as Json | null;
  if (!names) return json(409, { error: 'missing', field: 'district' });
  const entry = { kind: 'push', direction: 'out', entity: 'bosta_location', entity_id: String(row.id), action: 'vendor_address_bosta' };
  let x: { status: number; body: unknown };
  try { x = await bostaCall(fetchFn, key, 'POST', BOSTA_API + '/pickup-locations', makerLocationBodyOf(row, String(names.city))); }
  catch { return json(502, { error: 'unreachable' }); }
  if (x.status === 401 || x.status === 403) { await logSync(run.db, { ...entry, result: 'error', detail: { reason: 'bad_key' } }); return json(409, { error: 'bad_key' }); }
  if (x.status < 200 || x.status >= 300) { await logSync(run.db, { ...entry, result: 'error', detail: { reason: 'refused', status: x.status } }); return json(502, { error: 'refused', message: addrRefused(x) }); }
  let made = madeLocationIdOf(x.body) as string | null;
  if (!made) { // the id not in the answer: Bosta's list read again, the new location by its name
    try { const r = await bostaLocations(fetchFn, key) as Json; if (!r.error) { const { data: taken } = await run.db.from('vendor_addresses').select('bosta_id').not('bosta_id', 'is', null); const used = new Set(((taken ?? []) as Json[]).map((t) => t.bosta_id)); const hit = (r.list as Json[]).filter((l) => String(l.name ?? '').trim() === row.name && !used.has(l.id)); if (hit.length === 1) made = String(hit[0].id); } } catch { /* stays unknown */ }
  }
  if (!made) { await logSync(run.db, { ...entry, result: 'error', detail: { reason: 'no_id' } }); return json(502, { error: 'no_id' }); }
  const { error } = await run.db.from('vendor_addresses').update({ bosta_id: made, bosta_at: run.now(), state_name: names.state_name, district_name: names.district_name }).eq('id', row.id);
  if (error) throw new Error(`vendor_addresses write failed (${error.code ?? 'error'})`);
  await logSync(run.db, { ...entry, result: 'ok', detail: { bosta: made } });
  return json(200, { action: 'vendor_address_bosta', result: 'ok', id: row.id, bosta_id: made });
}
// vendor_address_update { id, name, first, last, phone, address, state, district, building?, floor?, apartment?, landmark? } — a row on
// Bosta: PUT /pickup-locations/{bosta_id} (the spec's update: locationName, contacts, address without the city), then the row
async function vendorAddressUpdate(run: Run, args: Json, fetchFn: typeof fetch) {
  const key = bostaKey(await secretOf(run.db, 'bosta'));
  if (!key) return json(409, { error: 'no_key' });
  const row = await addrRow(run, args.id);
  if (!row) return json(404, { error: 'not_found' });
  if (!row.bosta_id) return json(409, { error: 'not_on_bosta' });
  if (!(await addrVendorOk(run, row.vendor_id))) return json(409, { error: 'vendor' });
  const inp = makerAddressOf(args) as Json;
  if (inp.missing) return json(409, { error: 'missing', field: inp.missing });
  const next = inp.ok as Json;
  let z: Json; try { z = await bostaZones(run, fetchFn); } catch { return json(502, { error: 'unreachable' }); }
  if (z.error) return json(502, { error: 'zones' });
  const names = zoneNamesOf(z.zones, next.state, next.district) as Json | null;
  if (!names) return json(409, { error: 'missing', field: 'district' });
  const entry = { kind: 'push', direction: 'out', entity: 'bosta_location', entity_id: String(row.id), action: 'vendor_address_update' };
  let x: { status: number; body: unknown };
  try { x = await bostaCall(fetchFn, key, 'PUT', BOSTA_API + '/pickup-locations/' + encodeURIComponent(String(row.bosta_id)), makerLocationBodyOf(next, null)); }
  catch { return json(502, { error: 'unreachable' }); }
  if (x.status === 401 || x.status === 403) { await logSync(run.db, { ...entry, result: 'error', detail: { reason: 'bad_key' } }); return json(409, { error: 'bad_key' }); }
  if (x.status === 404) { await logSync(run.db, { ...entry, result: 'error', detail: { reason: 'gone' } }); return json(409, { error: 'gone' }); }
  if (x.status < 200 || x.status >= 300) { await logSync(run.db, { ...entry, result: 'error', detail: { reason: 'refused', status: x.status } }); return json(502, { error: 'refused', message: addrRefused(x) }); }
  const patch: Json = { ...next, state_name: names.state_name, district_name: names.district_name };
  const { error } = await run.db.from('vendor_addresses').update(patch).eq('id', row.id);
  if (error) throw new Error(`vendor_addresses write failed (${error.code ?? 'error'})`);
  await logSync(run.db, { ...entry, result: 'ok', detail: { bosta: row.bosta_id } });
  return json(200, { action: 'vendor_address_update', result: 'ok', id: row.id, row: { ...row, ...patch } });
}
// vendor_address_delete { id } — a row on Bosta: DELETE /pickup-locations/{bosta_id} (gone there already = fine), then the row
async function vendorAddressDelete(run: Run, args: Json, fetchFn: typeof fetch) {
  const row = await addrRow(run, args.id);
  if (!row) return json(404, { error: 'not_found' });
  const entry = { kind: 'push', direction: 'out', entity: 'bosta_location', entity_id: String(row.id), action: 'vendor_address_delete' };
  if (row.bosta_id) {
    const key = bostaKey(await secretOf(run.db, 'bosta'));
    if (!key) return json(409, { error: 'no_key' });
    let x: { status: number; body: unknown };
    try { x = await bostaCall(fetchFn, key, 'DELETE', BOSTA_API + '/pickup-locations/' + encodeURIComponent(String(row.bosta_id)), undefined); }
    catch { return json(502, { error: 'unreachable' }); }
    if (x.status === 401 || x.status === 403) { await logSync(run.db, { ...entry, result: 'error', detail: { reason: 'bad_key' } }); return json(409, { error: 'bad_key' }); }
    if (x.status !== 404 && (x.status < 200 || x.status >= 300)) { await logSync(run.db, { ...entry, result: 'error', detail: { reason: 'refused', status: x.status } }); return json(502, { error: 'refused', message: addrRefused(x) }); }
  }
  const { error } = await run.db.from('vendor_addresses').delete().eq('id', row.id);
  if (error) throw new Error(`vendor_addresses delete failed (${error.code ?? 'error'})`);
  await logSync(run.db, { ...entry, result: 'ok', detail: { bosta: row.bosta_id ?? null } });
  return json(200, { action: 'vendor_address_delete', result: 'ok', id: row.id });
}
// vendor_address_locations — the addresses section's own read of Bosta's locations (the link list, a Bosta address's live values):
// the makers' locations only — never the warehouse, Bosta's default or the pickup settings (the receiver and his phone); the orders'
// people keep bosta_locations (security review 21 Dec)
async function vendorAddressLocations(run: Run, fetchFn: typeof fetch) {
  const key = bostaKey(await secretOf(run.db, 'bosta'));
  if (!key) return json(409, { error: 'no_key' });
  let r: Json; try { r = await bostaLocations(fetchFn, key); } catch { return json(502, { error: 'unreachable' }); }
  if (r.error) return json(r.error === 'bad_key' ? 409 : 502, { error: r.error });
  const cfg = await bostaSettings(run.db);
  return json(200, { action: 'vendor_address_locations', result: 'ok', locations: (r.list as Json[]).filter((l) => !l.isDefault && l.id !== cfg.warehouse) });
}
// vendor_address_link { vendor_id, bosta_id } — a location already on Bosta becomes the maker's row (its data read from Bosta's list)
async function vendorAddressLink(run: Run, args: Json, fetchFn: typeof fetch) {
  const key = bostaKey(await secretOf(run.db, 'bosta'));
  if (!key) return json(409, { error: 'no_key' });
  if (!(await addrVendorOk(run, args.vendor_id))) return json(409, { error: 'vendor' });
  if (typeof args.bosta_id !== 'string' || !LOC_ID.test(args.bosta_id)) return json(400, { error: 'bad_request', field: 'bosta_id' });
  const { data: taken } = await run.db.from('vendor_addresses').select('id, vendor_id').eq('bosta_id', args.bosta_id).maybeSingle();
  if (taken) return json(409, { error: 'linked', vendor_id: (taken as Json).vendor_id });
  let r: Json; try { r = await bostaLocations(fetchFn, key); } catch { return json(502, { error: 'unreachable' }); }
  if (r.error) return json(r.error === 'bad_key' ? 409 : 502, { error: r.error });
  const loc = (r.list as Json[]).find((l) => l.id === args.bosta_id);
  if (!loc) return json(404, { error: 'not_on_bosta' });
  // the warehouse and Bosta's default location are the business's own — never a maker's (security review 21 Dec)
  const cfg = await bostaSettings(run.db);
  if (loc.isDefault || loc.id === cfg.warehouse) return json(409, { error: 'warehouse' });
  let z: Json; try { z = await bostaZones(run, fetchFn); } catch { return json(502, { error: 'unreachable' }); }
  if (z.error) return json(502, { error: 'zones' });
  const made = rowFromLocation(loc, z.zones) as Json;
  if (made.missing) return json(409, { error: 'incomplete', field: made.missing });
  const { data: had } = await run.db.from('vendor_addresses').select('id').eq('vendor_id', args.vendor_id);
  const ins = { ...(made.ok as Json), vendor_id: args.vendor_id, bosta_id: args.bosta_id, bosta_at: run.now(), is_store: false };
  const { data, error } = await run.db.from('vendor_addresses').insert(ins).select(ADDR_COLS).single();
  if (error) throw new Error(`vendor_addresses write failed (${error.code ?? 'error'})`);
  await logSync(run.db, { kind: 'push', direction: 'in', entity: 'bosta_location', entity_id: String((data as Json).id), action: 'vendor_address_link', result: 'ok', detail: { bosta: args.bosta_id, first: !((had ?? []) as Json[]).length } });
  return json(200, { action: 'vendor_address_link', result: 'ok', row: data });
}

// bosta_pickup { vendor_id?, location, date, slot, receiver, phone, warehouse: [{ note, parcels }], orders: [numbers] } — a maker pickup
// (0144; several waybills — 0145, the owner 19 Nov): a bosta_pickups row, then the waybills from the maker's location — each warehouse
// row a delivery to the warehouse (the settings' «bosta».warehouse, else Bosta's default location) to the receiver with its note
// (the order numbers coming) and cartons, cash 0; each order typed a delivery to its customer the way bosta_send builds it (the plugin's
// request, the cash = what is left on the customer) with the maker's location as the pickup — its tracking number lands on the order
// like a send; an order on Bosta already, gone or missing data is listed and left out — then the courier's one visit on the day (the
// plugin's POST pickups). The row keeps every waybill (deliveries) and the pickup's id, or why it stopped; a refused pickup request
// after waybills were made keeps them (the waybills print) and says so. woo_sync_log carries ids, counts and the state only.
// return_to (decision 14, 14 Dec): the return address of the orders to their customers (retPick — as bosta_send), read back after.
async function bostaPickup(run: Run, args: Json, fetchFn: typeof fetch, by: string | null) {
  const key = bostaKey(await secretOf(run.db, 'bosta'));
  if (!key) return json(409, { error: 'no_key' });
  const hook = await hookOf(run);
  const today = new Date(Date.parse(run.now())).toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' });
  const inp = pickupInputOf(args, today) as Json;
  if (inp.error) return json(400, { error: 'bad_request', field: inp.error });
  const input = inp.ok as Json;
  let r: Json;
  try { r = await bostaLocations(fetchFn, key); } catch { return json(502, { error: 'unreachable' }); }
  if (r.error) return json(r.error === 'bad_key' ? 409 : 502, { error: r.error });
  const list = r.list as Json[];
  const loc = list.find((l) => l.id === input.location);
  if (!loc) return json(400, { error: 'bad_request', field: 'location' });
  const ret = input.orders.length ? await retPick(fetchFn, key, args.return_to, list) : null;
  if (ret?.error) return json(Number(ret.status), { error: ret.error, ...(ret.field ? { field: ret.field } : {}) });
  const cfg = await bostaSettings(run.db);
  const wh = list.find((l) => l.id === cfg.warehouse) ?? list.find((l) => l.isDefault) ?? null;
  if (input.rows.length && !wh) return json(409, { error: 'no_warehouse' });
  // phase د (decisions 24–26): «من المخزن» — the courier comes to the warehouse; its waybills go to the customers only (no row to the
  // warehouse); the pickup row says so (source, 0269) and the pull ships its pieces out when the courier took it (د2)
  const fromWh = args.from === 'warehouse';
  if (fromWh) {
    if (!wh) return json(409, { error: 'no_warehouse' });
    if (loc.id !== wh.id) return json(400, { error: 'bad_request', field: 'location' });
    if (input.rows.length) return json(400, { error: 'bad_request', field: 'warehouse' });
    if (!input.orders.length) return json(400, { error: 'bad_request', field: 'orders' });
  }
  if (input.rows.length && wh && wh.id === loc.id) return json(400, { error: 'bad_request', field: 'location' });
  let vendorId: string | null = null; let vendorName = loc.name as string;
  if (typeof args.vendor_id === 'string' && /^[0-9a-f-]{36}$/i.test(args.vendor_id)) {
    const { data: v } = await run.db.from('vendors').select('id, name').eq('id', args.vendor_id).maybeSingle();
    if (v) { vendorId = v.id; vendorName = v.name ?? vendorName; }
  }
  // decision 15: another maker's location — only once the person said the pieces are there (before any waybill)
  if (vendorId && !fromWh && args.other_ok !== true) {
    const other = await otherMakerAt(run.db, String(loc.id), vendorId);
    if (other) return json(409, { error: 'other_maker', owner: other, field: 'location' });
  }
  const first = input.rows[0] as Json | undefined;
  const { data: row, error: ierr } = await run.db.from('bosta_pickups').insert({ vendor_id: vendorId, vendor_name: String(vendorName).slice(0, 80), location_id: loc.id, location_name: String(loc.name).slice(0, 80), scheduled_date: input.date, slot: input.slot, receiver_name: input.rows.length ? input.receiver : null, note: first?.note || null, parcels: first?.parcels ?? 1, created_by: by, ...(fromWh ? { source: 'warehouse' } : {}) }).select('id').single();
  if (ierr || !row) throw new Error(`bosta_pickups insert failed (${ierr?.code ?? 'error'})`);
  const pid = Number(row.id);
  // ship-money-pickup ج4 (0269): the maker's own products this pickup carries — their status follows the courier's pickup (pickupRun);
  // only lines of this maker are kept (never another maker's), and before 0269 nothing is kept (the column is unknown)
  const want = (Array.isArray(args.lines) ? args.lines : []).map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 300);
  if (vendorId && want.length && !fromWh) {
    const { data: mine } = await run.db.from('order_items').select('id').in('id', want).eq('vendor_id', vendorId);
    const ids = (mine ?? []).map((x: Json) => Number(x.id));
    if (ids.length) await run.db.from('bosta_pickups').update({ item_ids: ids }).eq('id', pid);
  }
  const made: Json[] = [];
  const create = async (body: Json): Promise<Json> => {
    try {
      const x = await bostaCall(fetchFn, key, 'POST', BOSTA_API + '/deliveries/bulk', { deliveries: [body], deleteFailedDeliveries: false });
      let c = createdOf(x.status, x.body) as Json;
      if (c.error === 'bad_answer') { const f = await bostaFind(fetchFn, key, String(body.businessReference)); if (f) c = { id: f.id }; }
      if (c.error) return { error: c.error, message: c.message ?? null };
      let tracking: string | null = null; let state: string | null = null;
      try { const y = await bostaCall(fetchFn, key, 'POST', BOSTA_API + '/deliveries/woocommerce-data', { deliveriesIds: [c.id] }); const t = y.status >= 200 && y.status < 300 ? trackingOf(y.body, c.id) as Json | null : null; tracking = t ? t.tracking : null; state = t ? t.state : null; } catch { tracking = null; }
      return { delivery: c.id, tracking, state };
    } catch {
      const f = await bostaFind(fetchFn, key, String(body.businessReference));
      return f ? { delivery: f.id, tracking: f.tracking, state: f.state } : { error: 'unreachable' };
    }
  };
  let badKey = false;
  // the warehouse waybills
  for (let i = 0; i < input.rows.length && !badKey; i += 1) {
    const rw = input.rows[i] as Json;
    const d = pickupDeliveryOf(rw, input, wh, pid + '-' + (i + 1), vendorName) as Json;
    const c = d.error ? { error: d.error } : await create(d.body);
    if (c.error === 'bad_key') badKey = true;
    made.push({ kind: 'warehouse', note: rw.note, parcels: rw.parcels, ...c });
  }
  // the orders straight to their customers, from the maker
  if (input.orders.length && !badKey) {
    const ids = input.orders as number[];
    const { data: rows, error } = await run.db.from('orders').select('id, customer_name, customer_state, customer_address, payment_method, total, deposit, customer_note, customer_phone, bosta_tracking, bosta_delivery, bosta_district, address_set_at, deleted_at, raw').in('id', ids);
    if (error) throw new Error(`orders read failed (${error.code ?? 'error'})`);
    const { data: lines } = await run.db.from('order_items').select('order_id, name, qty, qty_set, total, total_set, removed').in('order_id', ids);
    const { data: st } = await run.db.from('woo_states').select('code, name');
    const names: Record<string, string> = {}; for (const z of (st ?? []) as Json[]) if (typeof z.code === 'string' && typeof z.name === 'string') names[z.code.toUpperCase()] = z.name;
    const byId = new Map(((rows ?? []) as Json[]).map((o) => [Number(o.id), o]));
    for (const id of ids) {
      if (badKey) break;
      const o = byId.get(id) as Json | undefined;
      if (!o || o.deleted_at) { made.push({ kind: 'order', order_id: id, error: 'missing' }); continue; }
      // already on Bosta (the owner 19 Nov: «اظهرلي اني اطبع البوليصة حتي لو مبعوتة قبل كده»): never a second waybill — its own delivery
      // goes with the pickup and prints with the rest (existing); a tracking number without the delivery id is looked up on Bosta once
      if (o.bosta_tracking || o.bosta_delivery) {
        let dl = o.bosta_delivery ? String(o.bosta_delivery) : '';
        if (!dl) { const f = await bostaFind(fetchFn, key, 'Woocommerce_' + id) ?? await bostaFind(fetchFn, key, 'WC_' + id); if (f && f.id) { dl = String(f.id); const { error: ferr } = await run.db.from('orders').update({ bosta_delivery: dl }).eq('id', id); if (ferr) console.error(`bosta order save failed (${ferr.code ?? 'error'})`); } }
        made.push(dl ? { kind: 'order', order_id: id, delivery: dl, tracking: o.bosta_tracking ?? null, existing: true } : { kind: 'order', order_id: id, error: 'already', tracking: o.bosta_tracking ?? null });
        continue;
      }
      const items = ((lines ?? []) as Json[]).filter((l) => Number(l.order_id) === id && l.removed !== true).map((l) => ({ name: l.name, qty: l.qty_set ?? l.qty, amount: l.total_set ?? l.total }));
      const d = deliveryOf({ id, customer_name: o.customer_name, state: o.customer_state, address: o.customer_address, payment_method: o.payment_method, total: o.total, deposit: o.deposit, customer_note: o.customer_note, phone: o.customer_phone, district: o.bosta_district, address_set: !!o.address_set_at, raw: o.raw }, items, names) as Json;
      if (d.error) { made.push({ kind: 'order', order_id: id, error: d.error }); continue; }
      const cBody = { ...d.body, businessLocationId: input.location, ...(ret ? { returnAddress: ret.addr } : {}), ...(hook ? { webhookUrl: hook } : {}) };
      let c = await create(cBody);
      if (c.error === 'refused' && ret) c = await create({ ...cBody, returnAddress: returnPlainOf(ret.addr) }); // Safwat 21 Dec: once more without the id
      if (c.error === 'bad_key') badKey = true;
      if (!c.error && ret) c.ret = await retCheck(fetchFn, key, String(c.delivery), ret.loc as Json);
      if (!c.error) {
        const { error: werr } = await run.db.from('orders').update({ bosta_delivery: c.delivery, bosta_cod: d.body.cod, bosta_cod_due: false, bosta_cod_error: null, ...(c.tracking ? { bosta_tracking: c.tracking, bosta_state: c.state } : {}) }).eq('id', id);
        if (werr) console.error(`bosta order save failed (${werr.code ?? 'error'})`);
      }
      made.push({ kind: 'order', order_id: id, cod: d.body.cod, ...c });
    }
  }
  const ok = made.filter((m) => m.delivery);
  const deliveries = made.map((m) => ({ kind: m.kind, order_id: m.order_id ?? null, note: m.note ?? null, parcels: m.parcels ?? null, delivery: m.delivery ?? null, tracking: m.tracking ?? null, cod: m.cod ?? (m.kind === 'warehouse' ? 0 : null), error: m.error ? String(m.error) : null, message: m.message ? String(m.message).slice(0, 160) : null, ...(m.existing ? { existing: true } : {}), ...(m.ret ? { ret: m.ret } : {}) }));
  const done = async (patch: Json, status: number, body: Json) => {
    await run.db.from('bosta_pickups').update({ deliveries, delivery_id: ok[0]?.delivery ?? null, tracking: ok[0]?.tracking ?? null, ...patch }).eq('id', pid);
    // the reason (23 Dec): the programmer's check words a refused courier (pickup) apart from refused waybills (no_waybill) / the key
    const why = patch.state === 'sent' ? null : body.step === 'pickup' ? 'pickup' : String(patch.error ?? 'refused');
    await logSync(run.db, { kind: 'push', direction: 'out', entity: 'order', entity_id: null, action: 'bosta_pickup', result: patch.state === 'sent' ? 'ok' : 'error', detail: { pickup: pid, state: patch.state, made: ok.length, failed: made.length - ok.length, step: body.step ?? null, ...(why ? { reason: why } : {}) } });
    return json(status, { action: 'bosta_pickup', id: pid, deliveries, ...body });
  };
  if (badKey) return await done({ state: 'failed', error: 'bad_key' }, 409, { error: 'bad_key', step: 'delivery' });
  if (!ok.length) return await done({ state: 'failed', error: 'no_waybill' }, 200, { result: 'failed', error: 'no_waybill', step: 'delivery' });
  let pk: Json;
  try { const x = await bostaCall(fetchFn, key, 'POST', BOSTA_V0 + '/pickups', pickupBodyOf(input)); pk = pickupMadeOf(x.status, x.body) as Json; }
  catch { pk = { error: 'unreachable' }; }
  if (pk.error) return await done({ state: 'failed', error: 'pickup: ' + String(pk.message ?? pk.error).slice(0, 150) }, 200, { result: 'partial', error: pk.error, message: pk.message ?? null, step: 'pickup' });
  return await done({ state: 'sent', pickup_id: pk.id, error: null }, 200, { result: 'ok', pickup: pk.id, delivery: ok[0].delivery, tracking: ok[0].tracking ?? null });
}
// decision 15 (Safwat 24 Dec — live pickup 15: Antikiano's piece was asked from «Medo crafts»' location in Ras El Bar, his own is in
// Giza; «اطلب المندوب يوم تاني» would have sent the courier there again): a maker's pickup from a Bosta location another maker has on his
// page (vendor_addresses) and he has not → that maker's name — bosta_pickup / bosta_pickup_again refuse it (409 other_maker) unless the
// person said the pieces are there (other_ok). A location no maker has (ours, a shop's own) or one of his passes; a failed read passes
// (the guard is for a slip of the hand, never a reason to stop a pickup the screen already confirmed).
async function otherMakerAt(db: Db, location: string, vendorId: string | null): Promise<string | null> {
  if (!vendorId || !location) return null;
  const { data, error } = await db.from('vendor_addresses').select('vendor_id').eq('bosta_id', location).limit(20);
  if (error || !Array.isArray(data) || !data.length) return null;
  if (data.some((r: Json) => r.vendor_id === vendorId)) return null;
  const { data: v } = await db.from('vendors').select('name').eq('id', data[0].vendor_id).maybeSingle();
  return String(v?.name ?? '').trim().slice(0, 80) || 'مبتكر تاني';
}
// bosta_pickup_again { id, date, slot, fragile?, bulky?, big? } — the courier asked again for a pickup whose waybills were made and whose
// request Bosta refused (Safwat 23 Dec — live pickup 15: «You can schedule only one pickup per district per day»; the popup's «جرّب
// تاني» ran the whole pickup again = new waybills for the same cartons): the same location on another day — never a new waybill
// (the waybills to the customers already carry their tracking numbers, the warehouse ones print as they are). The row turns «sent»
// with Bosta's pickup and the new day; a refusal keeps it failed with Bosta's words. Both writes only while the row has no pickup —
// two clicks at once: Bosta takes one (one pickup a district a day) and the refusal never overwrites the one that was made.
async function bostaPickupAgain(run: Run, args: Json, fetchFn: typeof fetch) {
  const key = bostaKey(await secretOf(run.db, 'bosta'));
  if (!key) return json(409, { error: 'no_key' });
  const today = new Date(Date.parse(run.now())).toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' });
  const inp = pickupAgainOf(args, today) as Json;
  if (inp.error) return json(400, { error: 'bad_request', field: inp.error });
  const a = inp.ok as Json;
  const { data: row, error } = await run.db.from('bosta_pickups').select('id, vendor_id, location_id, pickup_id, state, deliveries, delivery_id, tracking').eq('id', a.id).maybeSingle();
  if (error) throw new Error(`bosta_pickups read failed (${error.code ?? 'error'})`);
  if (!row) return json(404, { error: 'not_found' });
  if (row.pickup_id || row.state === 'sent') return json(409, { error: 'already' });
  const made = pickupMadeWaybills(row) as Json[];
  if (!made.length) return json(409, { error: 'no_waybill' });
  // decision 15 (live pickup 15): the same courier to another maker's location — only once the person said the pieces are there
  if (args.other_ok !== true) {
    const other = await otherMakerAt(run.db, String(row.location_id ?? ''), typeof row.vendor_id === 'string' ? row.vendor_id : null);
    if (other) return json(409, { error: 'other_maker', owner: other });
  }
  let pk: Json;
  try { const x = await bostaCall(fetchFn, key, 'POST', BOSTA_V0 + '/pickups', pickupBodyOf({ ...a, location: row.location_id })); pk = pickupMadeOf(x.status, x.body) as Json; }
  catch { pk = { error: 'unreachable' }; }
  const patch = pk.error ? { state: 'failed', error: 'pickup: ' + String(pk.message ?? pk.error).slice(0, 150) } : { state: 'sent', pickup_id: pk.id, scheduled_date: a.date, slot: a.slot, error: null };
  const { error: uerr } = await run.db.from('bosta_pickups').update(patch).eq('id', a.id).is('pickup_id', null);
  if (uerr) console.error(`bosta_pickups write failed (${uerr.code ?? 'error'})`);
  await logSync(run.db, { kind: 'push', direction: 'out', entity: 'order', entity_id: null, action: 'bosta_pickup_again', result: pk.error ? 'error' : 'ok', detail: { pickup: a.id, state: patch.state, made: made.length, ...(pk.error ? { reason: pk.error === 'bad_key' ? 'bad_key' : 'pickup' } : {}) } });
  if (pk.error === 'bad_key') return json(409, { error: 'bad_key' });
  if (pk.error) return json(200, { action: 'bosta_pickup_again', id: a.id, result: 'failed', error: pk.error, message: pk.message ?? null, step: 'pickup' });
  return json(200, { action: 'bosta_pickup_again', id: a.id, result: 'ok', pickup: pk.id, date: a.date, slot: a.slot, made: made.length });
}
const THUMB_MS = 8000; const THUMB_MAX = 1536 * 1024; const THUMBS_TOTAL = 4 * 1024 * 1024;
const b64 = (bytes: Uint8Array) => { let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(bin); };

async function thumbs(run: Run, args: Json, fetchFn: typeof fetch) {
  const whole = args.whole === true; const step = whole ? 8 : 4;
  const urls = thumbUrls(args.urls, whole ? WHOLE_MAX : THUMBS_MAX) as string[] | null;
  if (!urls) return json(400, { error: 'bad_request', field: 'urls' });
  const hosts = imageHosts(run.env);
  const one = async (raw: string) => {
    const u = siteImage(raw, hosts);
    if (!u) return null;
    for (const href of (whole ? wholeCandidates(u) : thumbCandidates(u)) as string[]) {
      try {
        const r = await fetchFn(href, { redirect: 'error', signal: AbortSignal.timeout(THUMB_MS) });
        const declared = Number(r.headers.get('content-length'));
        if (!r.ok || (Number.isFinite(declared) && declared > THUMB_MAX)) { try { await r.body?.cancel(); } catch { /* nothing to drop */ } continue; }
        const bytes = new Uint8Array(await r.arrayBuffer());
        const type = imageKind(bytes) as string | null;
        if (type && bytes.length <= THUMB_MAX) return { type, bytes };
      } catch { /* the next copy */ }
    }
    return null;
  };
  const images: Json[] = []; let total = 0;
  for (let i = 0; i < urls.length; i += step) {
    const got = await Promise.all(urls.slice(i, i + step).map(one));
    got.forEach((g, k) => {
      const fits = !!g && total + g.bytes.length <= THUMBS_TOTAL;
      if (g && fits) total += g.bytes.length;
      images.push(g && fits ? { url: urls[i + k], type: g.type, data: b64(g.bytes) } : { url: urls[i + k], type: null, data: null });
    });
  }
  return json(200, { action: 'thumbs', result: 'ok', images });
}

async function studioSheet(args: Json, fetchFn: typeof fetch) {
  const r = await fetchSheetCsv(typeof args.url === 'string' ? args.url.slice(0, 2000) : '', fetchFn) as Json;
  if (r.error === 'bad_link') return json(400, { error: 'bad_link', field: 'url' });
  if (r.error) return json(200, { action: 'studio_sheet', result: 'error', reason: r.error });
  return json(200, { action: 'studio_sheet', result: 'ok', csv: r.csv });
}

// category_create { name_en, name_ar?, parent?, image? }: a new WooCommerce category in English and its Arabic translation
// (best effort, like studio_upload's), then into woo_categories — the English term only: the mirror is the default language's list
// (what the pull reads), so a translation there would show as a second category (B4).
const plainName = (v: unknown) => (typeof v === 'string' && v.trim().length >= 1 && v.trim().length <= 80 && !/[<>%]/.test(v) ? v.trim() : null);
// owner batch 14 Nov (decision 9): a category's slug — small English letters, digits and single «-», 1–80; '' / null = the site makes one
const catSlug = (v: unknown) => (v == null || v === '' ? null : typeof v === 'string' && v.length <= 80 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v) ? v : false);
// B4 (the owner, 11 Nov — «قسم رئيسي جديد … بصورة مربعة»): a category's image comes in the request as { data: base64 } — the page's
// square crop (catImage in products.js) — a PNG / JPEG / WebP of 2 MB at most, checked by its own bytes (never the stated type);
// it goes to the media library (wp/v2/media) and the category and its translation take it as `image: { id }`. undefined / null =
// no image; anything else that is not such an image = false (400).
const CAT_IMAGE_MAX = 2 * 1048576;
function catImageBytes(v: unknown): Uint8Array | null | false {
  if (v === undefined || v === null) return null;
  if (!isObj(v) || typeof v.data !== 'string' || v.data.length > Math.ceil(CAT_IMAGE_MAX / 3) * 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(v.data)) return false;
  let bytes: Uint8Array;
  try { bytes = Uint8Array.from(atob(v.data), (ch) => ch.charCodeAt(0)); } catch { return false; }
  return isPhotoBytes(bytes) && bytes.length <= CAT_IMAGE_MAX ? bytes : false;
}
async function catMedia(run: Run, ctx: Ctx, bytes: Uint8Array, name: string): Promise<number | null> {
  const ext = bytes[0] === 0x89 ? 'png' : bytes[0] === 0xff ? 'jpg' : 'webp';
  const media = (await ctx.woo.upload('wp/v2/media', bytes, `category-${name}-${run.now().replace(/[^0-9]/g, '').slice(2, 12)}.${ext}`, MIME[ext])).data;
  return wooId(isObj(media) ? media.id : null);
}
// a category as the page needs it: names, the parent, the site's count and the image's https URL (nothing else of the answer)
const catView = (c: unknown) => (isObj(c) ? { id: wooId(c.id), name: typeof c.name === 'string' ? c.name : '', parent: wooId(c.parent) ?? 0, count: Number.isInteger(Number(c.count)) ? Number(c.count) : 0,
  image: isObj(c.image) && typeof c.image.src === 'string' && /^https:\/\//.test(c.image.src) ? c.image.src.slice(0, 600) : null } : null);
// Safwat 22 Dec (category-ai plan decision 1 — «ال slug العربي هو هو الانجليزي مفيش تغيير اتاكد من ده عشان كان بيبعت للموقع 2 مختلفين»):
// a category's Arabic translation takes the English term's own slug — the one the site answered for it (the member's, or the one
// WordPress made from the English name). Before, the Arabic POST had no slug and WordPress made one from the Arabic name («باف»).
// WPML lets two languages share a slug (the site has dozens of such pairs); where the site still answers another one, the slug is
// asked once more on the Arabic term (PUT ?lang=ar — the request in Arabic), softly: the answer and the log say `ar_slug` —
// same · different (the site kept its own) · unread (no slug in its answer). A new category and a slug changed from «تعديل» only:
// the Arabic links of the categories made before stay as they are (decision 2).
const slugState = (got: unknown, want: string) => (typeof got !== 'string' || !got ? 'unread' : got === want ? 'same' : 'different');
async function arSlugPut(ctx: Ctx, arId: number, want: string): Promise<string> {
  try {
    const put = (await ctx.woo.put(`${CATEGORIES_PATH}/${arId}`, { slug: want }, { lang: 'ar' })).data;
    // WPML answering another term (it can map an id): the Arabic one did not take it (the English term already has this slug)
    return isObj(put) && wooId(put.id) === arId ? (slugState(put.slug, want) === 'same' ? 'same' : 'different') : 'different';
  } catch (e) { if (!(e instanceof WooError)) throw e; return 'different'; } // e.g. duplicate_term_slug: the Arabic keeps its own
}
// the Arabic term just made (POST with the English slug): its answer read, and the slug asked once more where it differs
async function arSlugOf(ctx: Ctx, arId: number, want: string, answer: unknown): Promise<string> {
  const s = slugState(isObj(answer) ? answer.slug : null, want);
  return s === 'different' ? await arSlugPut(ctx, arId, want) : s;
}
// the Arabic translation made with the English slug: a clean refusal with it (a 4xx — nothing was made) = made as before, from its
// Arabic name, and `arSlug` says the slug differs; a timeout / 5xx is never posted again (the term may stand already)
async function arMake(ctx: Ctx, body: Json, enSlug: string | null): Promise<{ a: unknown; arSlug: string | null }> {
  try { return { a: (await ctx.woo.post(CATEGORIES_PATH, { ...body, ...(enSlug ? { slug: enSlug } : {}) })).data, arSlug: null }; }
  catch (e) {
    if (!(e instanceof WooError) || !enSlug || e.status < 400 || e.status >= 500 || [401, 403, 408, 429].includes(e.status)) throw e;
    return { a: (await ctx.woo.post(CATEGORIES_PATH, body)).data, arSlug: 'different' };
  }
}
// a category's Arabic translation read in Arabic (WPML's `lang`), taken only when it is that term and linked to the English one
async function catArabic(ctx: Ctx, id: number, en: Json): Promise<Json | null> {
  const arId = wooId(isObj(en.translations) ? en.translations.ar : null);
  if (arId === null || arId === id) return null;
  const a = (await ctx.woo.get(`${CATEGORIES_PATH}/${arId}`, { lang: 'ar' })).data;
  const linked = isObj(a) && wooId(a.id) === arId && (!isObj(a.translations) || wooId(a.translations.en) === id);
  return linked ? a : null;
}
// ---------------------------------------------------------------- vendor_delete (the owner 16 Nov — plan 2026-11-16 decision 7)
// vendor_delete { vendor_id, reason }: «حذف المبتكر» — the admin only, a person only, WOO_PUSH_ENABLED for a maker with a store.
// The store goes first: DELETE dokan/v1/stores/{id}?reassign=<the site's admin> — his WordPress user and store are deleted, his
// products move to the site's admin (never deleted); the site's admin = WOO_REASSIGN_USER, else the administrator with the lowest id
// (wc/v3/customers?role=administrator). A store already gone (404 / 410) counts as deleted; any other failure = nothing changed here.
// Then here: a maker nothing points at is deleted (his brands, login and rows go with him); one with orders / account moves / … (23503)
// is archived — archived_at, archived_by, the reason (≤ 300), status inactive — and keeps his name on them. → { result, store, mode:
// deleted | archived }. The log: ids and the mode only (the reason stays on the row).
async function vendorDelete(run: Run, args: Json, uid: string | null) {
  const vendorId = typeof args.vendor_id === 'string' && UUID.test(args.vendor_id) ? args.vendor_id.toLowerCase() : null;
  const reason = typeof args.reason === 'string' ? args.reason.replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, 300) : '';
  if (!vendorId) return json(400, { error: 'bad_request', field: 'vendor_id' });
  if (!reason) return json(400, { error: 'bad_request', field: 'reason' });
  const { data: row, error } = await run.db.from('vendors').select('id, name, woo_vendor_id').eq('id', vendorId).maybeSingle();
  if (error) throw new Error(`vendors: ${error.message}`);
  if (!row) return json(404, { error: 'vendor_not_found' });
  // before 0112 there is no archive: refused before the store is touched (a maker with orders could not be archived after it)
  const ready = await run.db.from('vendors').select('archived_at').eq('id', vendorId).maybeSingle();
  if (ready.error) return json(503, { error: 'not_ready' });
  if (isObj(ready.data) && ready.data.archived_at != null) return json(409, { error: 'archived' });
  const storeId = wooId(row.woo_vendor_id);
  const entry = { kind: 'push', direction: 'out', entity: 'vendor', entity_id: vendorId, action: 'vendor_delete' };
  if (storeId !== null) {
    if (!pushEnabled(run.env)) { await logSync(run.db, { ...entry, result: 'skipped', detail: { reason: 'push_disabled' } }); return json(409, { error: 'push_disabled' }); }
    const ctx = await run.ctx();
    try {
      let to = wooId(run.env.WOO_REASSIGN_USER ?? null);
      if (to === null) {
        const admins = (await ctx.woo.get('wc/v3/customers', { role: 'administrator', orderby: 'id', order: 'asc', per_page: '5' })).data;
        to = (Array.isArray(admins) ? admins : []).map((a: Json) => wooId(isObj(a) ? a.id : null)).find((x) => x !== null && x !== storeId) ?? null;
      }
      if (to === null || to === storeId) { await logSync(run.db, { ...entry, result: 'skipped', detail: { reason: 'no_admin' } }); return json(409, { error: 'no_admin' }); }
      try { await ctx.woo.delStore(storeId, to); }
      catch (e) { if (!(e instanceof WooError) || ![404, 410].includes(e.status)) throw e; }
    } catch (e) {
      if (!(e instanceof WooError)) throw e;
      await logSync(run.db, { ...entry, at: run.now(), result: 'error', detail: { store: storeId, error: errorText(e, (x: string) => ctx.woo.scrub(x)) } });
      return json(502, { error: 'woo_error', action: 'vendor_delete' });
    }
  }
  // here: delete, or archive when something points at him
  let mode = 'deleted';
  const del = await run.db.from('vendors').delete().eq('id', vendorId);
  if (del.error) {
    if (String(del.error.code) !== '23503') throw new Error(`vendors: ${del.error.message}`);
    const { error: aErr } = await run.db.from('vendors').update({ archived_at: run.now(), archived_by: uid, archive_reason: reason, status: 'inactive' }).eq('id', vendorId);
    if (aErr) throw new Error(`vendors archive: ${aErr.message}`);
    mode = 'archived';
  }
  await logSync(run.db, { ...entry, entity_id: storeId === null ? vendorId : String(storeId), result: 'ok', detail: { vendor_id: vendorId, store: storeId, mode } });
  await logActivity(await run.ctx(), mode === 'archived' ? 'vendor.archive' : 'vendor.delete', vendorId, storeId === null ? [mode] : ['#' + storeId, mode]);
  return json(200, { action: 'vendor_delete', result: 'ok', store: storeId, mode });
}

// ---------------------------------------------------------------- brand_site (the owner 16 Nov — plan 2026-11-16 decision 6)
// brand_site { brand_id, image?: { data: base64 } }: the maker's brand on the site in both places — WooCommerce Brands (the term with
// this name, made when there is none; more than one with the name = left unset, said) with its own picture (2 MB, PNG / JPEG / WebP
// by its bytes → wp/v2/media → the brand's `image`), and a term of the «Product Brand» attribute (pa_brand) with its Arabic
// translation (as the studio's terms). Admin or vendors.edit = F; a person only; WOO_PUSH_ENABLED. The mirror woo_brands takes the
// site's answer. → { result, brand, made, image: ok | none | failed, attr: ok | same | no_attribute | failed }; nothing named is logged
// but the brand's id.
async function brandSite(run: Run, args: Json) {
  const brandId = typeof args.brand_id === 'string' && UUID.test(args.brand_id) ? args.brand_id.toLowerCase() : null;
  if (!brandId) return json(400, { error: 'bad_request', field: 'brand_id' });
  const img = catImageBytes(args.image);
  if (img === false) return json(400, { error: 'bad_request', field: 'image' });
  const { data: brand, error } = await run.db.from('brands').select('id, name, aliases, origin_vendor_id').eq('id', brandId).maybeSingle();
  if (error) throw new Error(`brands: ${error.message}`);
  if (!brand) return json(404, { error: 'brand_not_found' });
  if (typeof brand.origin_vendor_id === 'string' && await isArchived(run, brand.origin_vendor_id)) return json(409, { error: 'archived' });
  const name = String(brand.name ?? '').trim();
  if (!name || name.length > 80 || /[<>]/.test(name)) return json(409, { error: 'bad_name' });
  const entry = { kind: 'push', direction: 'out', entity: 'brand', entity_id: brandId, action: 'brand_site' };
  if (!pushEnabled(run.env)) { await logSync(run.db, { ...entry, result: 'skipped', detail: { reason: 'push_disabled' } }); return json(200, { action: 'brand_site', result: 'skipped', reason: 'push_disabled' }); }
  const ctx = await run.ctx();
  const { data: mirror } = await run.db.from('woo_brands').select('id, name, slug');
  let siteId = matchWooBrand(brand, mirror ?? []) as number | null; let made = false;
  if (siteId === null) {
    if ((wooBrandIds(brand, mirror ?? []) as number[]).length !== 0) { await logSync(run.db, { ...entry, result: 'skipped', detail: { reason: 'ambiguous' } }); return json(409, { error: 'ambiguous' }); }
    try {
      const got = (await ctx.woo.post('wc/v3/products/brands', { name })).data;
      if (isObj(got) && wooId(got.id) !== null) { siteId = wooId(got.id); made = true; await writeBrands(ctx, [got]); }
    } catch (e) {
      if (!(e instanceof WooError)) throw e;
      siteId = /term_exists/.test(e.message) ? wooId(/"resource_id":\s*(\d+)/.exec(e.message)?.[1]) : null;
      if (siteId === null) { await logSync(run.db, { ...entry, at: run.now(), result: 'error', detail: { error: errorText(e, (x: string) => ctx.woo.scrub(x)) } }); return json(502, { error: 'woo_error', action: 'brand_site' }); }
    }
  }
  // the picture (soft: the brand stands either way)
  let image = 'none';
  if (img) {
    try {
      const media = await catMedia(run, ctx, img, 'brand-' + siteId);
      if (media === null) image = 'failed';
      else { const got = (await ctx.woo.put(`wc/v3/products/brands/${siteId}`, { image: { id: media } })).data; if (isObj(got)) await writeBrands(ctx, [got]); image = 'ok'; }
    } catch (e) { if (!(e instanceof WooError)) throw e; image = 'failed'; }
  }
  // the «Product Brand» attribute's term and its Arabic translation (soft)
  let attr = 'same';
  try {
    const attrId = wooId((await attributeIds(run, ctx)).brand);
    if (attrId === null) attr = 'no_attribute';
    else {
      const list = (await ctx.woo.get(`wc/v3/products/attributes/${attrId}/terms`, { search: name, per_page: '100' })).data;
      const there = (Array.isArray(list) ? list : []).some((t: Json) => isObj(t) && termKey(t.name) === termKey(name));
      if (!there) {
        try { await ctx.woo.post(`wc/v3/products/attributes/${attrId}/terms`, { name }); attr = 'ok'; }
        catch (e) { if (!(e instanceof WooError)) throw e; if (!/term_exists/.test(e.message)) attr = 'failed'; }
      }
      if (attr !== 'failed' && !(await ensureArTerms(ctx, [{ id: attrId, options: [name] }], [{ id: attrId, options: [name] }]))) attr = 'failed';
    }
  } catch (e) { if (!(e instanceof WooError)) throw e; attr = 'failed'; }
  await logSync(run.db, { ...entry, entity_id: String(siteId), result: 'ok', detail: { brand_id: brandId, made, image, attr } });
  await logActivity(ctx, 'vendor.brand.site', typeof brand.origin_vendor_id === 'string' ? brand.origin_vendor_id : null, ['#' + siteId]);
  return json(200, { action: 'brand_site', result: 'ok', brand: siteId, made, image, attr });
}
// ---------------------------------------------------------------- site_brands / brand_delete (Safwat 21 Dec — «اعمل مكان في السيستم
// امسحه منه و يسمع في الويبسايت»: the test maker's brand stayed on the site after the maker was deleted; plan 2026-12-21-maker-addresses.md
// decision 11)
// A term's name as WooCommerce answers it is HTML-escaped («WOOD &amp; ROPE»): shown and searched by its letters
const termText = (s: unknown) => String(s ?? '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&#8211;|&ndash;/g, '–').replace(/&#215;|&times;/g, '×').trim();
// site_brands: the site's WooCommerce Brands with how many products each carries (the site's own count) — GET only, page by page; the
// mirror woo_brands takes the names on the way (nothing is deleted from it here). Whoever sees the products (the settings list
// «براندات الموقع» reads it). → { result: ok, plugin, brands: [{ id, name, count, parent }] } (a site without WooCommerce Brands: plugin false).
async function siteBrands(run: Run) {
  const ctx = await run.ctx();
  const out: Json[] = [];
  try {
    await ctx.woo.eachPage('wc/v3/products/brands', {}, async (page: Json[]) => {
      await writeBrands(ctx, page);
      for (const b of page) {
        const id = wooId(isObj(b) ? b.id : null); const name = isObj(b) ? termText(b.name) : '';
        if (id !== null && name) out.push({ id, name: name.slice(0, 120), count: Math.max(0, Math.floor(Number(b.count) || 0)), parent: wooId(b.parent) ?? 0 });
      }
    });
  } catch (e) {
    if (!(e instanceof WooError)) throw e;
    if (e.status === 404) return json(200, { action: 'site_brands', result: 'ok', plugin: false, brands: [] });
    return json(200, { action: 'site_brands', result: 'error', reason: wooCode(e) });
  }
  return json(200, { action: 'site_brands', result: 'ok', plugin: true, brands: out });
}
// brand_delete { id }: a site brand deleted for good (a term has no trash — force=true, as category_delete) in both places brand_site makes
// it: the WooCommerce Brands term (and its Arabic translation, when WPML links one), and the «Product Brand» attribute's term (pa_brand) of
// the same name with its Arabic translation; then the mirror's row. Refused first (409, nothing on the site) while anything still carries
// it: a product in the mirror (any status, the trash too — brand_ids), a brand under it, the site's own count on the brand, or on any of
// the attribute's terms. Every read comes before the first delete (a failed read = nothing deleted). The admin or products.add = F (the
// categories' people); a person only; WOO_PUSH_ENABLED. The system's own brands (a maker's — brands) stay: brand_site puts one back on the
// site. → { result: ok, id, gone, attr: ok | none | no_attribute | failed, ar: ok | none | failed }; the log holds the id and outcomes only.
async function brandDelete(run: Run, args: Json) {
  const id = wooId(args.id);
  if (id === null) return json(400, { error: 'bad_request', field: 'id' });
  const entry = { kind: 'push', direction: 'out', entity: 'woo_brands', entity_id: String(id), action: 'brand_delete' };
  const refuse = async (reason: string, count: number) => { await logSync(run.db, { ...entry, result: 'skipped', detail: { reason, count } }); return json(409, { error: reason, count }); };
  const failed = async (e: unknown, step: string) => { await logSync(run.db, { ...entry, result: 'error', detail: { error: wooCode(e), step } }); return json(200, { action: 'brand_delete', result: 'error', reason: wooCode(e) }); };
  const q = async (p: PromiseLike<{ data: unknown; error: { message: string } | null }>, what: string) => { const { data, error } = await p; if (error) throw new Error(`${what}: ${error.message}`); return Array.isArray(data) ? data.length : 0; };
  const prods = await q(run.db.from('products').select('id').contains('brand_ids', [id]).limit(1000), 'products');
  if (prods) return await refuse('has_products', prods);
  const kids = await q(run.db.from('woo_brands').select('id').eq('parent_id', id).limit(1000), 'woo_brands');
  if (kids) return await refuse('has_children', kids);
  const { data: mine, error: mErr } = await run.db.from('woo_brands').select('id, name').eq('id', id).maybeSingle();
  if (mErr) throw new Error(`woo_brands: ${mErr.message}`);
  if (!pushEnabled(run.env)) { await logSync(run.db, { ...entry, result: 'skipped', detail: { reason: 'push_disabled' } }); return json(200, { action: 'brand_delete', result: 'skipped', reason: 'push_disabled' }); }
  const ctx = await run.ctx();
  let cur: Json | null = null; let gone = false;
  try { cur = (await ctx.woo.get(`wc/v3/products/brands/${id}`)).data; }
  catch (e) { if (!(e instanceof WooError)) throw e; if (e.status === 404 || e.status === 410) gone = true; else return await failed(e, 'read'); }
  if (!gone && (!isObj(cur) || wooId(cur.id) !== id)) return json(502, { error: 'woo_error' });
  if (gone && !isObj(mine)) return json(404, { error: 'missing' });
  const name = termText(gone ? (mine as Json).name : (cur as Json).name);
  let arBrand: number | null = null;
  if (!gone) {
    const c = cur as Json;
    if ((Number(c.count) || 0) > 0) return await refuse('has_products', Number(c.count));
    try {
      const under = (await ctx.woo.get('wc/v3/products/brands', { parent: id, per_page: 1 })).data;
      if (Array.isArray(under) && under.length) return await refuse('has_children', under.length);
      const a = wooId(isObj(c.translations) ? c.translations.ar : null);
      if (a !== null && a !== id) {
        const t = (await ctx.woo.get(`wc/v3/products/brands/${a}`, { lang: 'ar' })).data;
        if (isObj(t) && wooId(t.id) === a && (!isObj(t.translations) || wooId(t.translations.en) === id)) {
          if ((Number(t.count) || 0) > 0) return await refuse('has_products', Number(t.count));
          arBrand = a;
        }
      }
    } catch (e) { if (!(e instanceof WooError)) throw e; if (e.status !== 404 && e.status !== 410) return await failed(e, 'read'); }
  }
  // the «Product Brand» attribute's terms of the same name — the Arabic list first, so a term both answers name is deleted with lang=ar
  let attrId: number | null = null; const terms: { id: number; lang: string | null }[] = []; let attr = 'none';
  if (name) {
    try {
      attrId = wooId((await attributeIds(run, ctx)).brand);
      if (attrId === null) attr = 'no_attribute';
      else for (const lang of ['ar', null]) {
        const qq: Record<string, string> = { search: name, per_page: '100' }; if (lang) qq.lang = lang;
        const list = (await ctx.woo.get(`wc/v3/products/attributes/${attrId}/terms`, qq)).data;
        for (const t of Array.isArray(list) ? list : []) {
          if (!isObj(t) || termKey(termText(t.name)) !== termKey(name)) continue;
          const tid = wooId(t.id); if (tid === null || terms.some((x) => x.id === tid)) continue;
          if ((Number(t.count) || 0) > 0) return await refuse('has_products', Number(t.count));
          terms.push({ id: tid, lang });
        }
      }
    } catch (e) { if (!(e instanceof WooError)) throw e; return await failed(e, 'attribute'); }
  }
  // the deletes: the brand first (its failure stops here — nothing else goes), then its translation and the attribute's terms (soft)
  if (!gone) { try { await ctx.woo.delBrand(id); } catch (e) { if (!(e instanceof WooError)) throw e; if (e.status !== 404 && e.status !== 410) return await failed(e, 'delete'); } }
  let ar = arBrand === null ? 'none' : 'ok';
  if (arBrand !== null) { try { await ctx.woo.delBrand(arBrand, 'ar'); } catch (e) { if (!(e instanceof WooError)) throw e; if (e.status !== 404 && e.status !== 410) ar = 'failed'; } }
  if (attrId !== null && terms.length) {
    attr = 'ok';
    for (const t of terms) { try { await ctx.woo.delTerm(attrId, t.id, t.lang ?? undefined); } catch (e) { if (!(e instanceof WooError)) throw e; if (e.status !== 404 && e.status !== 410) attr = 'failed'; } }
  }
  const { error: delErr } = await run.db.from('woo_brands').delete().in('id', arBrand === null ? [id] : [id, arBrand]);
  if (delErr) throw new Error(`woo_brands: ${delErr.message}`);
  await logSync(run.db, { ...entry, result: 'ok', detail: { gone, attr, ar, terms: terms.length } });
  return json(200, { action: 'brand_delete', result: 'ok', id, gone, attr, ar });
}
async function categoryCreate(run: Run, args: Json) {
  const name = plainName(args.name_en); const nameAr = args.name_ar == null || args.name_ar === '' ? null : plainName(args.name_ar);
  const parent = args.parent == null || args.parent === 0 ? 0 : wooId(args.parent);
  const img = catImageBytes(args.image); const slug = catSlug(args.slug);
  if (!name || (args.name_ar && !nameAr) || parent === null || img === false || slug === false) return json(400, { error: 'bad_request', ...(img === false ? { field: 'image' } : slug === false ? { field: 'slug' } : {}) });
  const entry = { kind: 'push', direction: 'out', entity: 'woo_categories', entity_id: null, action: 'category_create' };
  if (!pushEnabled(run.env)) { await logSync(run.db, { ...entry, result: 'skipped', detail: { reason: 'push_disabled' } }); return json(200, { action: 'category_create', result: 'skipped', reason: 'push_disabled' }); }
  const ctx = await run.ctx();
  let mediaId: number | null = null;
  if (img) {
    try { mediaId = await catMedia(run, ctx, img, name); } catch (e) { if (!(e instanceof WooError || e instanceof ConfigError)) throw e; await logSync(run.db, { ...entry, result: 'error', detail: { error: wooCode(e), step: 'image' } }); return json(200, { action: 'category_create', result: 'error', reason: 'media_refused' }); }
    if (mediaId === null) { await logSync(run.db, { ...entry, result: 'error', detail: { error: 'media_refused' } }); return json(200, { action: 'category_create', result: 'error', reason: 'media_refused' }); }
  }
  const image = mediaId === null ? {} : { image: { id: mediaId } };
  let c: Json;
  try { c = (await ctx.woo.post(CATEGORIES_PATH, { name, parent, ...(slug ? { slug } : {}), lang: 'en', wpml_language: 'en', ...image })).data; }
  catch (e) { if (!(e instanceof WooError)) throw e; await logSync(run.db, { ...entry, result: 'error', detail: { error: wooCode(e) } }); return json(200, { action: 'category_create', result: 'error', reason: wooCode(e) }); }
  const id = wooId(isObj(c) ? c.id : null);
  if (id === null) return json(502, { error: 'woo_error' });
  // the English term's slug as the site answered it (else the member's) — the Arabic translation takes the same (decision 1)
  const enSlug = isObj(c) && typeof c.slug === 'string' && c.slug ? c.slug : slug;
  let arId: number | null = null; let arSlug: string | null = null;
  if (nameAr) {
    // phase 13 decision 56: a sub-category's Arabic translation sits under the parent's Arabic translation (WPML's `translations` on the
    // parent, when the site answers it; else WPML keeps it where it puts it)
    let parentAr: number | null = null;
    if (parent) { try { const pc = (await ctx.woo.get(`${CATEGORIES_PATH}/${parent}`)).data; parentAr = wooId(isObj(pc) && isObj(pc.translations) ? pc.translations.ar : null); } catch (e) { if (!(e instanceof WooError)) throw e; } }
    try {
      const m = await arMake(ctx, { name: nameAr, lang: 'ar', wpml_language: 'ar', translation_of: id, ...(parentAr ? { parent: parentAr } : {}), ...image }, enSlug);
      arId = wooId(isObj(m.a) ? m.a.id : null);
      arSlug = m.arSlug ?? (arId !== null && enSlug ? await arSlugOf(ctx, arId, enSlug, m.a) : null);
    }
    catch (e) { if (!(e instanceof WooError)) throw e; }
  }
  // the twin in the mirror right away (the English term was answered before its translation existed, and the categories cron comes
  // every 15 minutes): the Arabic products follow the category from its first minute (syncArCategories — category-delete plan decision 1)
  await writeCategories(ctx, [arId !== null ? { ...c, translations: { ...(isObj(c.translations) ? c.translations : {}), en: id, ar: arId } } : c]);
  await logSync(run.db, { ...entry, entity_id: String(id), result: 'ok', detail: { ar: arId, image: mediaId !== null, ...(arSlug ? { ar_slug: arSlug } : {}) } });
  return json(200, { action: 'category_create', result: 'ok', id, ar_id: arId, ar_slug: arSlug, slug: enSlug ?? null, image: catView(c)?.image ?? null });
}

// ---------------------------------------------------------------- the site's updates (comments decision 71)

// wp_updates (the owner 15 Nov — «زودلي قسم المبرمج يجيبله ابديتس للوردر بريس»): what WooCommerce's own system status report says
// about the site — the WordPress, WooCommerce and PHP versions, the theme and every plugin with the version installed and the
// newest one the site knows of — and WordPress.org's newest release (a fixed public address; not read = no core update is
// claimed). Two GETs, nothing written on the site; the list (names and versions only — _shared/wp-updates.js) is kept as the
// one row site_checks('wp_updates') for the developer's section (0109; not there yet = answered without being kept).
async function wpUpdates(run: Run, fetchFn: typeof fetch, uid: string | null) {
  let sys: Json;
  try { sys = (await run.woo().get('wc/v3/system_status', { _fields: SYSTEM_FIELDS })).data; }
  catch (e) { if (e instanceof ConfigError) throw e; return json(200, { action: 'wp_updates', result: 'error', reason: wooCode(e) }); }
  let latest = '';
  try {
    const r = await fetchFn(CORE_CHECK, { headers: { Accept: 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(8000) });
    if (r.ok) latest = coreLatest(await r.json());
  } catch { latest = ''; }
  const data = wpStatus(sys, latest); const now = run.now();
  const { error } = await run.db.from('site_checks').upsert({ kind: 'wp_updates', data, checked_at: now, checked_by: uid }, { onConflict: 'kind' });
  return json(200, { action: 'wp_updates', result: 'ok', data, checked_at: now, stored: !error });
}

// site_speed (ش45 decision 1 — the owner 17 Nov: «خلي المبرمج يقدر يعرف البيرفورمانس بتاع الموقع عندي»): Google PageSpeed Insights on the
// linked site's home page, its newest published product (the mirror's link, same host only) and /shop/, mobile and desktop, in
// parallel — read only, nothing written on the site. The numbers (_shared/site-speed.js) are kept as site_checks('pagespeed') (0119;
// not there yet = answered without being kept). PAGESPEED_API_KEY is optional (without it Google gives a small quota).
const SPEED_TIMEOUT = 90_000;
async function siteSpeed(run: Run, fetchFn: typeof fetch, uid: string | null) {
  const { data: prod } = await run.db.from('products').select('permalink').eq('status', 'publish').not('permalink', 'is', null).order('id', { ascending: false }).limit(1).maybeSingle();
  const pages = speedPages(run.env.WOO_URL ?? '', isObj(prod) ? prod.permalink : null);
  if (!pages.length) return json(200, { action: 'site_speed', result: 'error', reason: 'config' });
  const key = (run.env.PAGESPEED_API_KEY ?? '').trim();
  const runs: { kind: string; url: string; strategy: string; body: Json | null; error?: string }[] = await Promise.all(pages.flatMap((p) => STRATEGIES.map(async (strategy) => {
    try {
      const r = await fetchFn(psiUrl(p.url, strategy, key && key !== '__unset' ? key : ''), { headers: { Accept: 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(SPEED_TIMEOUT) });
      if (!r.ok) return { ...p, strategy, body: null, error: 'http_' + r.status };
      return { ...p, strategy, body: await r.json() };
    } catch (e) { return { ...p, strategy, body: null, error: e instanceof DOMException && e.name === 'TimeoutError' ? 'timeout' : 'network' }; }
  })));
  const data = speedReport(runs); const now = run.now();
  if (!data.ok) return json(200, { action: 'site_speed', result: 'error', reason: runs.find((x) => x.error)?.error ?? 'no_score' });
  const { error } = await run.db.from('site_checks').upsert({ kind: 'pagespeed', data, checked_at: now, checked_by: uid }, { onConflict: 'kind' });
  return json(200, { action: 'site_speed', result: 'ok', data, checked_at: now, stored: !error });
}

// ---------------------------------------------------------------- the categories tab (B4, the owner 11 Nov)

// category_get { id }: the category live from the site for «تعديل» — its name, image and count, and its Arabic translation's
// (read with lang=ar, kept only when linked). A read: nothing written, nothing logged.
// styles (comments decision 51 — «الاستايل ييجي من الاستايلات اللي علي الويبسايت بس»): the terms of the site's «Product Style» attribute
// (pa_style), each with its Arabic translation's name where WPML links one. GET only; whoever sees the products (the studio and
// the product page read it); nothing stored, nothing logged. No such attribute on the site → an empty list (attribute: false).
async function siteStyles(run: Run) {
  const ctx = await run.ctx();
  try {
    const r = await readStyles(ctx);
    return json(200, { action: 'styles', result: 'ok', attribute: r.attribute, styles: r.styles });
  } catch (e) {
    if (!(e instanceof WooError)) throw e;
    return json(200, { action: 'styles', result: 'error', reason: wooCode(e) });
  }
}
// style_create { en, ar } / style_update { id, en?, ar? } (the owner 18 Nov — «لما اضيف استايل جديد … لو ضيفته علي السيستم ضيفه علي
// الويبسايت انجليزي و عربي … اعملي مكان ليه فالاعدادات»; «المسح لا»): a style of the site's «Product Style» attribute — the English term,
// then the Arabic one as its WPML translation; a rename writes the names given (the Arabic made when it has none). Never a delete. The
// admin or products.add = F (the same people as the categories), never the sync secret, WOO_PUSH_ENABLED; a name another style already
// has (styleKey — the Arabic letter forms fold) = 409 exists. woo_sync_log keeps the ids only.
const styleName = (v: unknown) => { const t = typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : ''; return t.length >= 2 && t.length <= 40 && !/[<>%"\\]/.test(t) ? t : null; };
const AR_LETTERS = /[\u0600-\u06FF]/;
// «تخيّل» — the whole-look coupons (part two — decision 16, phase 9; Safwat 23 Dec «كوبون لكل لوك»): one WooCommerce coupon a published
// look (couponPlan — its pieces only, a minimum spend of the look's value, «individual use»), made or brought up to date; the site's coupons
// with the prefix and no published look behind them go to draft (never deleted). The settings' sell.coupon = the prefix once they are on
// the site (the public page adds the look's code to the checkout link only then). An editor's save asks it — a person, never the cron.
async function imagineCoupons(run: Run) {
  const entry = { kind: 'push', direction: 'out', entity: 'coupon', entity_id: null, action: 'imagine_coupons' };
  if (!pushEnabled(run.env)) { await logSync(run.db, { ...entry, result: 'skipped', detail: { reason: 'push_disabled' } }); return json(200, { action: 'imagine_coupons', result: 'skipped', reason: 'push_disabled' }); }
  const { data: cfg, error: ce } = await run.db.rpc('imagine_cfg');
  if (ce || !isObj(cfg)) return json(503, { error: 'not_ready' });
  const sell: Json = isObj(cfg.sell) ? cfg.sell : {};
  const plan: Json[] = couponPlan(sell.tiers); // one coupon a fixed value on the cart (decision 16 — صفوت «رقم ٣»)
  const ctx = await run.ctx();
  const counts = { made: 0, updated: 0, drafted: 0, failed: 0 };
  let site: Json[] = [];
  try {
    for (let page = 1; page <= 10; page++) {
      const r = (await ctx.woo.get('wc/v3/coupons', { search: COUPON_PREFIX, per_page: 100, page, status: 'any' })).data;
      const list = Array.isArray(r) ? r.filter((c: Json) => isObj(c) && isOurCoupon(c.code)) : []; // ours only: «imagine-<value>» (decision 22)
      site = site.concat(list); if (!Array.isArray(r) || r.length < 100) break;
      if (page === 10) throw new WooError(0, 'too_many', ''); // a list cut short is never read as the whole one (no strays drafted)
    }
  } catch (e) { if (!(e instanceof WooError)) throw e; await logSync(run.db, { ...entry, result: 'error', detail: { error: wooCode(e) } }); return json(200, { action: 'imagine_coupons', result: 'error', reason: wooCode(e) }); }
  const byCode = new Map(site.map((c: Json) => [String(c.code).toLowerCase(), c]));
  for (const c of plan) {
    const body = { discount_type: 'percent', amount: c.amount, individual_use: true, product_ids: [], minimum_amount: c.minimum_amount, limit_usage_to_x_items: null, description: c.description, status: 'publish' };
    const cur = byCode.get(c.code);
    try {
      if (cur) { await ctx.woo.put(`wc/v3/coupons/${wooId(cur.id)}`, body); counts.updated++; }
      else { await ctx.woo.post('wc/v3/coupons', { code: c.code, ...body }); counts.made++; }
    } catch (e) { if (!(e instanceof WooError)) throw e; counts.failed++; }
  }
  const want = new Set(plan.map((c: Json) => c.code));
  for (const c of site) {
    if (want.has(String(c.code).toLowerCase()) || c.status === 'draft' || c.status === 'trash') continue;
    try { await ctx.woo.put(`wc/v3/coupons/${wooId(c.id)}`, { status: 'draft' }); counts.drafted++; } catch (e) { if (!(e instanceof WooError)) throw e; counts.failed++; }
  }
  // the public page's switch: the prefix once every planned coupon is on the site (a failure keeps the links without a coupon)
  const on = plan.length > 0 && counts.failed === 0;
  // only the coupon's name is written, in SQL (security review: a team save in between is never overwritten)
  const nextSell = { coupon: on ? COUPON_PREFIX.replace(/-$/, '') : null };
  if ((sell.coupon ?? null) !== nextSell.coupon) {
    const { error } = await run.db.rpc('imagine_sell_coupon_set', { p_on: on });
    if (error) { await logSync(run.db, { ...entry, result: 'error', detail: { ...counts, reason: 'settings' } }); return json(500, { error: 'settings' }); }
  }
  await logSync(run.db, { ...entry, result: counts.failed ? 'error' : 'ok', detail: { ...counts, looks: plan.length } });
  return json(200, { action: 'imagine_coupons', result: counts.failed ? 'partial' : 'ok', counts, looks: plan.length, coupon: nextSell.coupon });
}

async function styleWrite(run: Run, args: Json, mode: 'create' | 'update') {
  const action = mode === 'create' ? 'style_create' : 'style_update';
  const id = mode === 'update' ? wooId(args.id) : null;
  const en = args.en == null || args.en === '' ? null : styleName(args.en);
  const ar = args.ar == null || args.ar === '' ? null : styleName(args.ar);
  const bad = (args.en && !en) ? 'en' : (args.ar && (!ar || !AR_LETTERS.test(ar))) ? 'ar' : mode === 'create' && !en ? 'en' : mode === 'create' && !ar ? 'ar' : mode === 'update' && id === null ? 'id' : mode === 'update' && !en && !ar ? 'nothing' : null;
  if (bad) return json(400, { error: 'bad_request', field: bad });
  const entry = { kind: 'push', direction: 'out', entity: 'pa_style', entity_id: id === null ? null : String(id), action };
  if (!pushEnabled(run.env)) { await logSync(run.db, { ...entry, result: 'skipped', detail: { reason: 'push_disabled' } }); return json(200, { action, result: 'skipped', reason: 'push_disabled' }); }
  const ctx = await run.ctx();
  const fail = async (e: unknown) => { if (!(e instanceof WooError)) throw e; await logSync(run.db, { ...entry, result: 'error', detail: { error: wooCode(e) } }); return json(200, { action, result: 'error', reason: wooCode(e) }); };
  let site: { attribute: boolean; attr?: number; styles: Json[] };
  try { site = await readStyles(ctx); } catch (e) { return await fail(e); }
  if (!site.attribute || !site.attr) return json(409, { error: 'no_attribute' });
  const path = `wc/v3/products/attributes/${site.attr}/terms`;
  const cur = id === null ? null : site.styles.find((x) => wooId(x.id) === id) ?? null;
  if (mode === 'update' && !cur) return json(404, { error: 'not_found' });
  const others = site.styles.filter((x) => x !== cur);
  if ((en && others.some((x) => styleKey(x.en) === styleKey(en) || styleKey(x.ar) === styleKey(en))) || (ar && others.some((x) => styleKey(x.ar) === styleKey(ar) || styleKey(x.en) === styleKey(ar))))
    return json(409, { error: 'exists', field: en && others.some((x) => styleKey(x.en) === styleKey(en) || styleKey(x.ar) === styleKey(en)) ? 'en' : 'ar' });
  // a style only in Arabic on the site (no English term): the term itself is the Arabic one
  const arOnly = !!cur && wooId(cur.arId) === id; // styleTerms gives it its own id as arId (and its Arabic name as en)
  let enId = id; let arId = cur && cur.arId != null && (arOnly || wooId(cur.arId) !== id) ? wooId(cur.arId) : null;
  try {
    if (mode === 'create') { const t = (await ctx.woo.post(path, { name: en, lang: 'en', wpml_language: 'en' })).data; enId = wooId(isObj(t) ? t.id : null); if (enId === null) return json(502, { error: 'woo_error' }); }
    else if (en && en !== cur!.en && !arOnly) await ctx.woo.put(`${path}/${id}`, { name: en });
  } catch (e) { return await fail(e); }
  // the Arabic: soft — a failure is said in the answer, the English term stays
  let arState = 'none';
  if (ar && (mode === 'create' || ar !== cur!.ar || arId === null)) {
    try {
      if (arId !== null) await ctx.woo.put(`${path}/${arId}`, { name: ar }, { lang: 'ar' });
      else { const t = (await ctx.woo.post(path, { name: ar, lang: 'ar', wpml_language: 'ar', translation_of: enId })).data; arId = wooId(isObj(t) ? t.id : null); }
      arState = 'ok';
    } catch (e) { if (!(e instanceof WooError)) throw e; arState = 'failed'; }
  }
  await logSync(run.db, { ...entry, entity_id: String(enId), result: 'ok', detail: { id: enId, ar_id: arId, ar: arState } });
  return json(200, { action, result: 'ok', id: enId, arId, ar: arState });
}

// the site's style terms (a read) — also what studio_upload checks a product's style against (the owner 18 Nov: «الاستايل ييجي من
// الاستايلات اللي علي الويبسايت فقط»)
async function readStyles(ctx: Ctx): Promise<{ attribute: boolean; attr?: number; styles: Json[] }> {
  {
    const attrs = (await ctx.woo.get('wc/v3/products/attributes')).data;
    const attr = (Array.isArray(attrs) ? attrs : []).find((a: Json) => isObj(a) && String(a.slug) === STUDIO_ATTRS.style);
    const id = attr ? wooId(attr.id) : null;
    if (id === null) return { attribute: false, styles: [] };
    const read = async (lang: string | null) => {
      const out: Json[] = [];
      for (let page = 1; page <= 3; page++) {
        const q: Record<string, string> = { per_page: '100', page: String(page) }; if (lang) q.lang = lang;
        const list = (await ctx.woo.get(`wc/v3/products/attributes/${id}/terms`, q)).data;
        if (!Array.isArray(list)) break;
        out.push(...list.filter(isObj));
        if (list.length < 100) break;
      }
      return out;
    };
    const en = await read('en');
    let ar: Json[] = [];
    try { ar = await read('ar'); } catch (e) { if (!(e instanceof WooError)) throw e; } // the English names alone still make the list
    // one entry per style: the Arabic terms WPML hands back with the English read are folded into their English term, and the
    // same style twice is once (owner 16 Nov — `styleTerms`)
    const styles = styleTerms(en, ar, plainName) as Json[];
    return { attribute: true, attr: id, styles };
  }
}

async function categoryGet(run: Run, args: Json) {
  const id = wooId(args.id);
  if (id === null) return json(400, { error: 'bad_request' });
  const ctx = await run.ctx();
  let c: Json;
  try { c = (await ctx.woo.get(`${CATEGORIES_PATH}/${id}`)).data; }
  catch (e) { if (!(e instanceof WooError)) throw e; if (e.status === 404) return json(404, { error: 'not_found' }); return json(200, { action: 'category_get', result: 'error', reason: wooCode(e) }); }
  if (!isObj(c) || wooId(c.id) !== id) return json(502, { error: 'woo_error' });
  let ar: Json | null = null;
  try { ar = await catArabic(ctx, id, c); } catch (e) { if (!(e instanceof WooError)) throw e; }
  return json(200, { action: 'category_get', result: 'ok', category: catView(c), ar: ar ? catView(ar) : null });
}

// category_update { id, name_en?, name_ar?, image? }: a category's English name and image (PUT on the term), then its Arabic
// translation's name and the same image — read first in Arabic and written (lang=ar) only when it is this category's translation;
// a category without one gets it made like category_create's. Only what changed is sent; the English term goes back to the mirror.
async function categoryUpdate(run: Run, args: Json) {
  const id = wooId(args.id);
  const name = args.name_en == null || args.name_en === '' ? null : plainName(args.name_en);
  const nameAr = args.name_ar == null || args.name_ar === '' ? null : plainName(args.name_ar);
  const img = catImageBytes(args.image); const slug = catSlug(args.slug);
  // owner batch 14 Nov (decision 9): the bulk «تغيير القسم الأب» — a new parent (0 = a main category), never itself or one under it
  const parent = args.parent === undefined || args.parent === null ? null : args.parent === 0 ? 0 : wooId(args.parent);
  if (id === null || (args.name_en && !name) || (args.name_ar && !nameAr) || img === false || slug === false || (args.parent != null && parent === null) || parent === id) return json(400, { error: 'bad_request', ...(img === false ? { field: 'image' } : slug === false ? { field: 'slug' } : parent === id || (args.parent != null && parent === null) ? { field: 'parent' } : {}) });
  if (!name && !nameAr && !img && !slug && parent === null) return json(400, { error: 'bad_request', field: 'nothing' });
  if (parent) {
    const { data: tree } = await run.db.from('woo_categories').select('id, parent_id').range(0, 9999);
    const up = new Map<number, number>((tree ?? []).map((r: Json) => [Number(r.id), Number(r.parent_id) || 0] as [number, number]));
    let x: number = parent; const seen = new Set<number>();
    while (x && !seen.has(x)) { if (x === id) return json(400, { error: 'bad_request', field: 'parent' }); seen.add(x); x = up.get(x) ?? 0; }
  }
  const entry = { kind: 'push', direction: 'out', entity: 'woo_categories', entity_id: String(id), action: 'category_update' };
  if (!pushEnabled(run.env)) { await logSync(run.db, { ...entry, result: 'skipped', detail: { reason: 'push_disabled' } }); return json(200, { action: 'category_update', result: 'skipped', reason: 'push_disabled' }); }
  const ctx = await run.ctx();
  let cur: Json;
  try { cur = (await ctx.woo.get(`${CATEGORIES_PATH}/${id}`)).data; }
  catch (e) { if (!(e instanceof WooError)) throw e; if (e.status === 404) return json(404, { error: 'not_found' }); await logSync(run.db, { ...entry, result: 'error', detail: { error: wooCode(e) } }); return json(200, { action: 'category_update', result: 'error', reason: wooCode(e) }); }
  if (!isObj(cur) || wooId(cur.id) !== id) return json(502, { error: 'woo_error' });
  let mediaId: number | null = null;
  if (img) {
    try { mediaId = await catMedia(run, ctx, img, name ?? (typeof cur.slug === 'string' ? cur.slug : String(id))); } catch (e) { if (!(e instanceof WooError || e instanceof ConfigError)) throw e; await logSync(run.db, { ...entry, result: 'error', detail: { error: wooCode(e), step: 'image' } }); return json(200, { action: 'category_update', result: 'error', reason: 'media_refused' }); }
    if (mediaId === null) { await logSync(run.db, { ...entry, result: 'error', detail: { error: 'media_refused' } }); return json(200, { action: 'category_update', result: 'error', reason: 'media_refused' }); }
  }
  const image = mediaId === null ? {} : { image: { id: mediaId } };
  const enBody = { ...(name && name !== cur.name ? { name } : {}), ...(slug && slug !== cur.slug ? { slug } : {}), ...(parent !== null && parent !== (wooId(cur.parent) ?? 0) ? { parent } : {}), ...image };
  let c: Json = cur;
  if (Object.keys(enBody).length) {
    try { c = (await ctx.woo.put(`${CATEGORIES_PATH}/${id}`, enBody)).data; }
    catch (e) { if (!(e instanceof WooError)) throw e; await logSync(run.db, { ...entry, result: 'error', detail: { error: wooCode(e) } }); return json(200, { action: 'category_update', result: 'error', reason: wooCode(e) }); }
  }
  // the translation: soft — a failure there is said in the answer (ar), never undoes the English term
  // decision 1: a slug changed from «تعديل» goes on the Arabic translation too (its own PUT after the rest — a refusal of the slug
  // never undoes the Arabic name, image or parent), and a translation made here takes the English slug
  const enSlug = isObj(c) && typeof c.slug === 'string' && c.slug ? c.slug : slug ?? (typeof cur.slug === 'string' && cur.slug ? cur.slug : null);
  let ar = 'none'; let madeAr: number | null = null; let arSlug: string | null = null;
  if (nameAr || mediaId !== null || 'parent' in enBody || 'slug' in enBody) {
    try {
      const a = await catArabic(ctx, id, cur);
      const arId = isObj(a) ? wooId(a.id) : null;
      if (a && arId !== null) {
        // a new parent: the translation goes under the parent's Arabic translation (0 = a main category)
        let arParent: Json = {};
        if ('parent' in enBody) { const np = Number(enBody.parent) || 0; if (!np) arParent = { parent: 0 }; else { const pc = (await ctx.woo.get(`${CATEGORIES_PATH}/${np}`)).data; const pa = wooId(isObj(pc) && isObj(pc.translations) ? pc.translations.ar : null); if (pa) arParent = { parent: pa }; } }
        const b = { ...(nameAr && nameAr !== a.name ? { name: nameAr } : {}), ...arParent, ...image };
        ar = 'ok';
        if (Object.keys(b).length) {
          const put = (await ctx.woo.put(`${CATEGORIES_PATH}/${arId}`, b, { lang: 'ar' })).data;
          // WPML answering another term than the translation (it can map an id to the request's language): that term just took the
          // Arabic name — the English name goes straight back on it, and the answer says so
          if (!isObj(put) || wooId(put.id) !== arId) {
            const enName = isObj(c) && typeof c.name === 'string' ? c.name : typeof cur.name === 'string' ? cur.name : null;
            if (wooId(isObj(put) ? put.id : null) === id && 'name' in b && enName) await ctx.woo.put(`${CATEGORIES_PATH}/${id}`, { name: enName });
            ar = 'mismatch';
          }
        }
        if ('slug' in enBody && enSlug) arSlug = ar === 'mismatch' ? 'different' : a.slug === enSlug ? 'same' : await arSlugPut(ctx, arId, enSlug);
      } else if (wooId(isObj(cur.translations) ? cur.translations.ar : null) !== null) ar = 'not_linked';
      else if (nameAr) {
        const parent = wooId(cur.parent) ?? 0;
        let parentAr: number | null = null;
        if (parent) { const pc = (await ctx.woo.get(`${CATEGORIES_PATH}/${parent}`)).data; parentAr = wooId(isObj(pc) && isObj(pc.translations) ? pc.translations.ar : null); }
        const m = await arMake(ctx, { name: nameAr, lang: 'ar', wpml_language: 'ar', translation_of: id, ...(parentAr ? { parent: parentAr } : {}), ...image }, enSlug);
        madeAr = wooId(isObj(m.a) ? m.a.id : null);
        ar = 'made';
        arSlug = m.arSlug ?? (madeAr !== null && enSlug ? await arSlugOf(ctx, madeAr, enSlug, m.a) : null);
      }
    } catch (e) { if (!(e instanceof WooError)) throw e; ar = wooCode(e); }
  }
  // a translation just made: its twin in the mirror right away, as category_create does
  if (isObj(c) && wooId(c.id) === id) await writeCategories(ctx, [madeAr !== null && madeAr !== id ? { ...c, translations: { ...(isObj(c.translations) ? c.translations : {}), en: id, ar: madeAr } } : c]);
  await logSync(run.db, { ...entry, result: 'ok', detail: { name: 'name' in enBody, slug: 'slug' in enBody, parent: 'parent' in enBody, image: mediaId !== null, ar, ...(arSlug ? { ar_slug: arSlug } : {}) } });
  return json(200, { action: 'category_update', result: 'ok', id, ar, ar_slug: arSlug, image: catView(c)?.image ?? null });
}

// category_order { parent, ids } (comments decision 56 — the owner 15 Nov: «الترتيب ال 6 نقط … في الكاتيجوري و يسمع علي الويبسايت ف الاقسام —
// سواء رئيسي او فرعي»): the order of one parent's children (parent 0 = the main categories) as the member dragged them, written as
// WooCommerce's own category order (menu_order 1, 2, 3 … — what «Category order» sorts by on the shop). The list must be exactly
// that parent's children in the mirror (409 stale otherwise: someone added, moved or deleted one — the page reads them again). One
// read of the terms, then one batch with only the categories whose number changes; their Arabic translations (WPML — each term
// keeps its own number) take the same numbers in a second batch, softly. The mirror follows (0108); the log holds counts.
const ORDER_MAX = 100;
async function categoryOrder(run: Run, args: Json) {
  const parent = args.parent === undefined || args.parent === null || args.parent === 0 ? 0 : wooId(args.parent);
  if (parent === null) return json(400, { error: 'bad_request', field: 'parent' });
  const ids = (Array.isArray(args.ids) ? args.ids : []).map(wooId);
  if (ids.length < 2 || ids.length > ORDER_MAX || ids.some((x) => x === null) || new Set(ids).size !== ids.length) return json(400, { error: 'bad_request', field: 'ids' });
  const list = ids as number[];
  const { data: tree, error: treeErr } = await run.db.from('woo_categories').select('id, parent_id').range(0, 9999);
  if (treeErr) throw new Error(`woo_categories: ${treeErr.message}`);
  const kids = (tree ?? []).filter((r: Json) => (Number(r.parent_id) || 0) === parent).map((r: Json) => Number(r.id));
  if (kids.length !== list.length || !kids.every((k: number) => list.includes(k))) return json(409, { error: 'stale' });
  const entry = { kind: 'push', direction: 'out', entity: 'woo_categories', entity_id: parent ? String(parent) : null, action: 'category_order' };
  if (!pushEnabled(run.env)) { await logSync(run.db, { ...entry, result: 'skipped', detail: { reason: 'push_disabled' } }); return json(200, { action: 'category_order', result: 'skipped', reason: 'push_disabled' }); }
  const ctx = await run.ctx();
  const want = new Map<number, number>(list.map((id, i) => [id, i + 1] as [number, number]));
  let terms: Json[];
  try {
    const got = (await ctx.woo.get(CATEGORIES_PATH, { include: list.join(','), per_page: ORDER_MAX })).data;
    terms = (Array.isArray(got) ? got : []).filter((t: Json) => isObj(t) && want.has(wooId(t.id) ?? -1));
    if (terms.length !== list.length) return json(409, { error: 'stale' });
    const moved = terms.filter((t) => Number(t.menu_order) !== want.get(wooId(t.id) as number)).map((t) => ({ id: wooId(t.id) as number, menu_order: want.get(wooId(t.id) as number) as number }));
    if (moved.length) {
      const ans = (await ctx.woo.orderCategories(moved)).data;
      const done = new Map<number, number>((isObj(ans) && Array.isArray(ans.update) ? ans.update : []).filter((u: Json) => isObj(u) && wooId(u.id) !== null && !isObj(u.error)).map((u: Json) => [wooId(u.id) as number, Number(u.menu_order)] as [number, number]));
      const kept = moved.filter((m) => done.get(m.id) !== m.menu_order);
      if (kept.length) { await logSync(run.db, { ...entry, result: 'error', detail: { error: 'woo_kept_order', count: list.length, kept: kept.length } }); return json(502, { error: 'woo_kept_order', kept: kept.length }); }
    }
    // the translations: soft — a failure there is said in the answer (ar), never undoes the English terms
    let ar = 'none';
    const arItems = terms.map((t) => ({ id: wooId(isObj(t.translations) ? t.translations.ar : null), menu_order: want.get(wooId(t.id) as number) as number })).filter((x) => x.id !== null && !want.has(x.id as number));
    if (arItems.length) { try { await ctx.woo.orderCategories(arItems, 'ar'); ar = 'ok'; } catch (e) { if (!(e instanceof WooError)) throw e; ar = wooCode(e); } }
    await writeCategories(ctx, terms.map((t) => ({ ...t, menu_order: want.get(wooId(t.id) as number) })));
    await logSync(run.db, { ...entry, result: 'ok', detail: { count: list.length, moved: moved.length, ar } });
    return json(200, { action: 'category_order', result: 'ok', parent, count: list.length, moved: moved.length, ar, stored: (ctx as Json).catOrder === true });
  } catch (e) {
    if (!(e instanceof WooError)) throw e;
    await logSync(run.db, { ...entry, result: 'error', detail: { error: wooCode(e), count: list.length } });
    return json(200, { action: 'category_order', result: 'error', reason: wooCode(e) });
  }
}

// category_delete { id }: WooCommerce has no trash for a category, so it goes for good — refused first (409, nothing on the site)
// while anything still uses it: a product in the mirror (any status, the trash too — the site would take the category off it; and a
// product made in Arabic only, by the category's Arabic twin — 0121), a sub-category (ours or the site's), a maker's «الفئة
// الأساسية» (0080), or a product the site itself holds in it. Then DELETE force=true on the English term and on its Arabic
// translation (404 / 410 = already gone), and the rows leave the mirror.
// Safwat 22 Dec (docs/superpowers/plans/2026-12-22-category-delete.md decision 2 — «لما شيلتهم بقا قالي فيه منتجات في القسم شيلها و
// القسم فاضي قدامي»): the site is asked which products are in the category (both terms, any status but the trash, every language),
// not how many its counts say — the Arabic twin's count kept the Arabic products whose English product had left the category (WPML
// copies an added category onto the translation, never a removed one), and a count can be stale. An Arabic product whose English
// product is no longer in the category is such a leftover: the delete takes the term off it, as off any product, and the answer
// says how many (ar_left). A product the site holds in the English term, or one made in Arabic only in the Arabic twin, is a real
// product of the category: refused with up to 10 of their names (never logged).
const CAT_SCAN_PAGE = 100;
const CAT_SCAN_PAGES = 5;
// → { list, total, done }: done = every page was read. firstHit: stop after the first page that holds the term (enough to refuse); a scan
// that ran out of pages with nothing found is not done — the caller refuses then (never deletes on a partial read)
async function productsIn(ctx: Ctx, term: number, maxPages: number, firstHit = false): Promise<{ list: Json[]; total: number | null; done: boolean }> {
  const list: Json[] = []; let total: number | null = null;
  for (let page = 1; page <= maxPages; page++) {
    const r = await ctx.woo.get('wc/v3/products', { category: String(term), status: 'any', lang: 'all', per_page: String(CAT_SCAN_PAGE), page: String(page) });
    if (page === 1) total = Number.isFinite(r.total) ? Number(r.total) : null;
    const got = (Array.isArray(r.data) ? r.data : []).filter(isObj);
    // the term itself on the product (a tax query also takes the children's products, and WPML may hand back another language's)
    list.push(...got.filter((p: Json) => (Array.isArray(p.categories) ? p.categories : []).some((c: Json) => isObj(c) && wooId(c.id) === term)));
    if (got.length < CAT_SCAN_PAGE || (r.pages !== null && page >= r.pages)) return { list, total, done: true };
    if (firstHit && list.length) return { list, total, done: false };
  }
  return { list, total, done: false };
}
const productBrief = (p: Json) => ({ id: wooId(p.id), name: typeof p.name === 'string' ? p.name.replace(/&amp;/g, '&').slice(0, 120) : '', sku: typeof p.sku === 'string' ? p.sku.slice(0, 60) : '' });
// a product with an English side: English itself, or a translation of an English product (WPML's translations / lang)
const hasEnglish = (p: Json) => { const id = wooId(p.id); const en = wooId(isObj(p.translations) ? p.translations.en : null); return p.lang === 'en' || (en !== null && en !== id); };
async function categoryDelete(run: Run, args: Json) {
  const id = wooId(args.id);
  if (id === null) return json(400, { error: 'bad_request' });
  const entry = { kind: 'push', direction: 'out', entity: 'woo_categories', entity_id: String(id), action: 'category_delete' };
  const refuse = async (reason: string, count: number, more: Json = {}) => {
    await logSync(run.db, { ...entry, result: 'skipped', detail: { reason, count, ...(typeof more.where === 'string' ? { where: more.where } : {}) } });
    return json(409, { error: reason, count, ...more });
  };
  const q = async (p: PromiseLike<{ data: unknown; error: { message: string } | null }>, what: string) => { const { data, error } = await p; if (error) throw new Error(`${what}: ${error.message}`); return Array.isArray(data) ? data.length : 0; };
  const prods = await q(run.db.from('products').select('id').contains('category_ids', [id]).limit(1000), 'products');
  if (prods) return await refuse('has_products', prods, { where: 'mirror' });
  // a product made in Arabic only sits in the Arabic twin (0121 — the page counts it in the English category: categoryEn)
  const twinRow = await run.db.from('woo_categories').select('ar_id').eq('id', id).maybeSingle();
  const twin = twinRow.error ? null : wooId(isObj(twinRow.data) ? twinRow.data.ar_id : null);
  if (twin !== null && twin !== id) {
    const { data: arRows, error: arErr } = await run.db.from('products').select('id, lang, translation_ids').contains('category_ids', [twin]).limit(1000);
    if (arErr) throw new Error(`products: ${arErr.message}`);
    const own = (arRows ?? []).filter((r: Json) => !hasEnglish({ id: r.id, lang: r.lang, translations: r.translation_ids }));
    if (own.length) return await refuse('has_products', own.length, { where: 'mirror' });
  }
  const kids = await q(run.db.from('woo_categories').select('id').eq('parent_id', id).limit(1000), 'woo_categories');
  if (kids) return await refuse('has_children', kids);
  const makers = await q(run.db.from('vendors').select('id').contains('main_categories', [id]).limit(1000), 'vendors');
  if (makers) return await refuse('has_makers', makers);
  if (!pushEnabled(run.env)) { await logSync(run.db, { ...entry, result: 'skipped', detail: { reason: 'push_disabled' } }); return json(200, { action: 'category_delete', result: 'skipped', reason: 'push_disabled' }); }
  const ctx = await run.ctx();
  const failed = async (e: unknown, step?: string) => { if (!(e instanceof WooError)) throw e; await logSync(run.db, { ...entry, result: 'error', detail: { error: wooCode(e), ...(step ? { step } : {}) } }); return json(200, { action: 'category_delete', result: 'error', reason: wooCode(e) }); };
  let cur: Json;
  try { cur = (await ctx.woo.get(`${CATEGORIES_PATH}/${id}`)).data; }
  catch (e) {
    if (!(e instanceof WooError)) throw e;
    if (e.status === 404 || e.status === 410) { await run.db.from('woo_categories').delete().eq('id', id); await logSync(run.db, { ...entry, result: 'ok', detail: { gone: true } }); return json(200, { action: 'category_delete', result: 'ok', id, gone: true }); }
    return await failed(e);
  }
  if (!isObj(cur) || wooId(cur.id) !== id) return json(502, { error: 'woo_error' });
  let siteKids: unknown = [];
  try { siteKids = (await ctx.woo.get(CATEGORIES_PATH, { parent: id, per_page: 1 })).data; } catch (e) { return await failed(e); }
  if (Array.isArray(siteKids) && siteKids.length) return await refuse('has_children', siteKids.length);
  // the translation must be read before anything goes: a failed read stops here (nothing deleted, never an orphaned Arabic term)
  let a: Json | null = null;
  try { a = await catArabic(ctx, id, cur); }
  catch (e) { if (!(e instanceof WooError)) throw e; if (e.status !== 404 && e.status !== 410) return await failed(e, 'ar'); }
  const arId = a ? wooId(a.id) : null;
  // what the site holds in the category, product by product (decision 2): a failed read stops here too
  let onEn: { list: Json[]; total: number | null; done: boolean };
  try { onEn = await productsIn(ctx, id, CAT_SCAN_PAGES, true); } catch (e) { return await failed(e, 'products'); }
  if (onEn.list.length) return await refuse('has_products', Math.max(onEn.list.length, onEn.total ?? 0), { where: 'site', products: onEn.list.slice(0, 10).map(productBrief) });
  if (!onEn.done) return await refuse('has_products', onEn.total ?? 0, { where: 'site' }); // more than the scan reads: fail closed
  let onAr: { list: Json[]; total: number | null; done: boolean } = { list: [], total: 0, done: true };
  if (arId !== null) { try { onAr = await productsIn(ctx, arId, CAT_SCAN_PAGES); } catch (e) { return await failed(e, 'ar_products'); } }
  const own = onAr.list.filter((p) => !hasEnglish(p));
  if (own.length) return await refuse('has_products', own.length, { where: 'site_ar', products: own.slice(0, 10).map(productBrief) });
  if (!onAr.done) return await refuse('has_products', Math.max(onAr.list.length, onAr.total ?? 0), { where: 'site_ar' }); // too many to look through
  try { await ctx.woo.delCategory(id); }
  catch (e) { if (!(e instanceof WooError)) throw e; if (e.status !== 404 && e.status !== 410) return await failed(e); }
  let ar = arId === null ? 'none' : 'ok';
  if (arId !== null) { try { await ctx.woo.delCategory(arId, 'ar'); } catch (e) { if (!(e instanceof WooError)) throw e; ar = e.status === 404 || e.status === 410 ? 'ok' : wooCode(e); } }
  const { error: delErr } = await run.db.from('woo_categories').delete().in('id', arId === null ? [id] : [id, arId]);
  if (delErr) throw new Error(`woo_categories: ${delErr.message}`);
  const arLeft = onAr.list.length;
  await logSync(run.db, { ...entry, result: 'ok', detail: { ar, ...(arLeft ? { ar_left: arLeft } : {}) } });
  return json(200, { action: 'category_delete', result: 'ok', id, ar, ar_left: arLeft });
}

// ---------------------------------------------------------------- product_images_add (phase 5.4 T8)

// product_images_add { id, paths?, images?, first? }: the images tool's results (bucket ai-images — a member sends paths of their own
// folder only, the admin any) and / or pictures from the member's device (images: [{ data: base64 }] — comments decision 55) onto a
// site product: every path downloaded first (one missing → 404, nothing sent), each sent to
// wp/v2/media, then one PUT with the current images + the new media (first → ahead of them); the translation shares the gallery
// through WPML; the mirror follows the answer; the log holds counts only.
const TOOL_BUCKET = 'ai-images';
const TOOL_PATH = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/[A-Za-z0-9._-]{1,120}\.(webp|png|jpe?g)$/i;
const IMAGES_ADD_MAX = 10;
// comments decision 55: a picture from the member's device comes in the request as { data: base64 } — a PNG / JPEG / WebP of
// 3 MB at most, known by its own bytes (never a stated type or name); four a request at most (the page sends more in turns)
const UPLOAD_MAX = 4;
const UPLOAD_BYTES = 3 * 1048576;
function uploadBytes(v: unknown): Uint8Array | false {
  if (!isObj(v) || typeof v.data !== 'string' || !v.data.length || v.data.length > Math.ceil(UPLOAD_BYTES / 3) * 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(v.data)) return false;
  let bytes: Uint8Array;
  try { bytes = Uint8Array.from(atob(v.data), (ch) => ch.charCodeAt(0)); } catch { return false; }
  return isPhotoBytes(bytes) && bytes.length <= UPLOAD_BYTES ? bytes : false;
}
async function productImagesAdd(run: Run, args: Json, who: { uid: string | null; admin: boolean }) {
  const id = wooId(args.id);
  if (id === null) return json(400, { error: 'bad_request', field: 'id' });
  const paths = Array.isArray(args.paths) ? [...new Set(args.paths)] : [];
  const sent = args.images === undefined || args.images === null ? [] : args.images;
  if (!Array.isArray(sent) || sent.length > UPLOAD_MAX) return json(400, { error: 'bad_request', field: 'images' });
  const ups = sent.map(uploadBytes);
  if (ups.some((b) => b === false)) return json(400, { error: 'bad_request', field: 'images' });
  if ((!paths.length && !ups.length) || paths.length > IMAGES_ADD_MAX || !paths.every((p) => typeof p === 'string' && TOOL_PATH.test(p))) return json(400, { error: 'bad_request', field: 'paths' });
  if (paths.length && !who.admin && !(who.uid && paths.every((p) => (p as string).startsWith(who.uid + '/')))) return json(401, { error: 'unauthorized' });
  const first = args.first === true;
  const detail = { count: paths.length + ups.length, first, ...(ups.length ? { uploaded: ups.length } : {}) };
  if (!pushEnabled(run.env)) return await pushSkip(run, 'product_images_add', id, detail);
  const blobs: { tag: string; bytes: Uint8Array; ext: string }[] = [];
  for (const path of paths as string[]) {
    const { data: blob, error } = await run.db.storage.from(TOOL_BUCKET).download(path);
    if (error || !blob) return json(404, { error: 'not_found', field: 'paths' });
    blobs.push({ tag: 'ai', bytes: new Uint8Array(await blob.arrayBuffer()), ext: path.split('.').pop()!.toLowerCase() });
  }
  for (const bytes of ups as Uint8Array[]) blobs.push({ tag: 'up', bytes, ext: bytes[0] === 0x89 ? 'png' : bytes[0] === 0xff ? 'jpg' : 'webp' });
  const ctx = await run.ctx();
  const p = (await ctx.woo.get(`wc/v3/products/${id}`)).data;
  if (!isObj(p)) return json(502, { error: 'woo_error' });
  const current = (Array.isArray(p.images) ? p.images : []).map((i: Json) => wooId(isObj(i) ? i.id : null)).filter((x): x is number => x !== null);
  const media: number[] = [];
  const stamp = run.now().replace(/[^0-9]/g, '').slice(2, 12);
  for (const [k, b] of blobs.entries()) {
    const m = (await ctx.woo.upload('wp/v2/media', b.bytes, `${fileBase(p.name)}-${b.tag}-${stamp}-${String(k + 1).padStart(2, '0')}.${b.ext}`, MIME[b.ext] ?? 'image/webp')).data;
    const mid = wooId(isObj(m) ? m.id : null);
    if (mid === null) { await logSync(run.db, { ...productEntry(id, 'product_images_add'), result: 'error', detail: { ...detail, media: media.length, error: 'media_refused' } }); return json(502, { error: 'media_refused', media }); }
    media.push(mid);
  }
  const images = (first ? [...media, ...current] : [...current, ...media]).map((i) => ({ id: i }));
  const saved = (await ctx.woo.put(`wc/v3/products/${id}`, { images })).data;
  await writeProducts(ctx, [saved].filter(isObj));
  await logSync(run.db, { ...productEntry(id, 'product_images_add'), result: 'ok', detail: { ...detail, media: media.length, images: images.length } });
  return json(200, { action: 'product_images_add', result: 'ok', media, count: media.length, images: images.length });
}

// ---------------------------------------------------------------- the orders archive (0182)

// the order actions a person takes: an order in the archive is read-only until it is taken out (decisions 5 and 9)
const ARCHIVE_GUARDED = ['push_status', 'order_trash', 'suborder_trash', 'line_trash', 'line_qty', 'line_add', 'suborder_status', 'bosta_send', 'order_address', 'bosta_pickup'];
// the orders an action names: order_id, ids (bosta_send), orders (bosta_pickup's «للعميل على طول» — numbers in a text)
// the order ids an action will act on, read with the action's own parsers (no parser differential — security review 30 Nov): wooId for
// order_id / ids (every guarded action reads them so), bosta.js orderIdsOf for bosta_pickup's typed «orders» (Arabic digits, «IB-»)
function archiveIdsOf(args: Json): number[] {
  const out = new Set<number>();
  const add = (v: unknown) => { const n = wooId(v); if (n !== null) out.add(n); };
  add(args.order_id);
  if (Array.isArray(args.ids)) args.ids.forEach(add);
  if (args.orders !== undefined && args.orders !== null) (orderIdsOf(args.orders) as number[]).forEach(add);
  return [...out];
}
// the ones in the archive. Fails closed: a read that fails throws (the call answers 503) — only a project before 0182 (no archived_at
// column, 42703) has nothing in the archive
async function archivedOrders(db: Deps['db'], ids: number[]): Promise<number[]> {
  const found: number[] = [];
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await db.from('orders').select('id').in('id', ids.slice(i, i + 200)).not('archived_at', 'is', null);
    if (error) { if (String((error as Json).code ?? '') === '42703') return []; throw new Error('archive_check'); }
    ((data ?? []) as Json[]).forEach((r) => { const n = Number(r.id); if (Number.isInteger(n)) found.push(n); });
  }
  return found;
}

// ---------------------------------------------------------------- the makers' execution limits (0246)

// Safwat 13 Dec (docs/superpowers/plans/2026-12-13-maker-exec.md): every 15 minutes while «إيقاف مؤقت للمبتكر …» is on — each maker's work
// in hand (maker_exec_counts: his «قيد التنفيذ» products' orders and pieces) against his limits; reaching either puts his published
// products to draft on the site (each language's row by its own id — the ones that took it are kept on maker_exec), within `warn` and
// back under by `back` are events only (notify tells the team). WOO_PUSH_ENABLED off = no pause at all (nothing told either).
const statusBatch = async (ctx: Ctx, ids: number[], status: 'draft' | 'publish') => {
  const ok: Json[] = [];
  for (let i = 0; i < ids.length; i += PRODUCT_BATCH_MAX) {
    const part = ids.slice(i, i + PRODUCT_BATCH_MAX).map((id) => ({ id, status }));
    try { const r = (await ctx.woo.post('wc/v3/products/batch', { update: part })).data; for (const x of (isObj(r) && Array.isArray(r.update) ? r.update : [])) if (isObj(x) && !isObj(x.error) && wooId(x.id) !== null && x.status === status) ok.push(x); }
    catch (e) { if (!(e instanceof WooError)) throw e; }
  }
  if (ok.length) await writeProducts(ctx, ok);
  return ok.map((x) => wooId(x.id) as number);
};

async function execTick(run: Run) {
  const { data: set } = await run.db.from('settings').select('data').eq('section', 'makers').maybeSingle();
  const rules = execRules(isObj(set) && isObj(set.data) ? set.data.exec : null);
  if (!rules.on) return json(200, { action: 'exec_tick', result: 'skipped', reason: 'off' });
  const { data: counted, error: cErr } = await run.db.rpc('maker_exec_counts', { p_vendor: null });
  if (cErr) return json(503, { error: 'counts' });
  const counts = new Map((Array.isArray(counted) ? counted : []).map((x: Json) => [String(x.vendor_id), { orders: Number(x.orders) || 0, pieces: Number(x.pieces) || 0 }]));
  const { data: rowsRaw } = await run.db.from('maker_exec').select('vendor_id, near_at, paused_at, product_ids, back_at, armed').limit(5000);
  const rows = new Map((Array.isArray(rowsRaw) ? rowsRaw : []).map((x: Json) => [String(x.vendor_id), x]));
  const ids = [...new Set([...counts.keys(), ...rows.keys()])];
  if (!ids.length) return json(200, { action: 'exec_tick', result: 'ok', counts: { makers: 0 } });
  const { data: vs } = await run.db.from('vendors').select('id, exec_orders_max, exec_pieces_max, archived_at').in('id', ids).limit(5000);
  const V = new Map((Array.isArray(vs) ? vs : []).map((v: Json) => [String(v.id), v]));
  const now = run.now(); const tally = { near: 0, paused: 0, back: 0, held: 0, drafted: 0 };
  for (const vid of ids) {
    const v = V.get(vid); if (!v || v.archived_at) continue;
    const lim = limitsOf(rules, v); const row = rows.get(vid) ?? null;
    const step = execStep(rules, lim, counts.get(vid) ?? { orders: 0, pieces: 0 }, row, now);
    if (!step.patch && !step.event) continue;
    let products = 0; const patch: Json = { ...(step.patch ?? {}), updated_at: now };
    if (step.pause) {
      if (!pushEnabled(run.env)) { tally.held++; continue; } // the site is not written: no pause, nothing told
      const { data: prods } = await run.db.from('products').select('id, status').eq('vendor_id', vid).eq('status', 'publish').limit(5000);
      const want = draftable(Array.isArray(prods) ? prods : []);
      const done = want.length ? await statusBatch(await run.ctx(), want, 'draft') : [];
      patch.product_ids = done; products = done.length; tally.drafted += done.length;
    }
    await run.db.from('maker_exec').upsert({ vendor_id: vid, ...patch }, { onConflict: 'vendor_id' });
    if (step.event) {
      tally[step.event as 'near' | 'paused' | 'back']++;
      await run.db.from('maker_exec_events').insert({ vendor_id: vid, kind: step.event, orders: step.s.orders, pieces: step.s.pieces, o_max: lim.o, p_max: lim.p,
        products: step.event === 'paused' ? products : (Array.isArray(row?.product_ids) ? row.product_ids.length : 0), at: now });
    }
  }
  await logSync(run.db, { kind: 'push', direction: 'out', entity: 'vendors', entity_id: null, action: 'exec_tick', result: 'ok', detail: tally });
  return json(200, { action: 'exec_tick', result: 'ok', counts: tally });
}

// «رجّع المنتجات» (a person — the back alert or the maker's file): the products this system put to draft that are still draft go back to
// published; the row clears, and when he is still at the limit no new pause until he is under it first (armed = false)
async function execResume(run: Run, args: Json, uid: string | null) {
  const vid = typeof args.vendor_id === 'string' && UUID.test(args.vendor_id) ? args.vendor_id : null;
  if (!vid) return json(400, { error: 'bad_request', field: 'vendor_id' });
  const { data: row } = await run.db.from('maker_exec').select('vendor_id, paused_at, product_ids').eq('vendor_id', vid).maybeSingle();
  if (!isObj(row) || !row.paused_at) return json(409, { error: 'not_paused' });
  if (!pushEnabled(run.env)) return await pushSkip(run, 'exec_resume', null, { vendor_id: vid });
  const kept = Array.isArray(row.product_ids) ? row.product_ids.map(Number).filter((x: number) => Number.isInteger(x) && x > 0) : [];
  const { data: prods } = kept.length ? await run.db.from('products').select('id, status').in('id', kept).limit(5000) : { data: [] };
  const back = restorable(kept, Array.isArray(prods) ? prods : []);
  const done = back.length ? await statusBatch(await run.ctx(), back, 'publish') : [];
  const { data: set } = await run.db.from('settings').select('data').eq('section', 'makers').maybeSingle();
  const rules = execRules(isObj(set) && isObj(set.data) ? set.data.exec : null);
  const { data: v } = await run.db.from('vendors').select('id, exec_orders_max, exec_pieces_max').eq('id', vid).maybeSingle();
  const { data: c } = await run.db.rpc('maker_exec_counts', { p_vendor: vid });
  const cnt = Array.isArray(c) && c[0] ? { orders: Number(c[0].orders) || 0, pieces: Number(c[0].pieces) || 0 } : { orders: 0, pieces: 0 };
  const lim = limitsOf(rules, isObj(v) ? v : null); const s = standing(rules, lim, cnt); const now = run.now();
  await run.db.from('maker_exec').update({ paused_at: null, product_ids: [], back_at: null, near_at: null, armed: !s.reached, resumed_at: now, resumed_by: uid, updated_at: now }).eq('vendor_id', vid);
  await run.db.from('maker_exec_events').insert({ vendor_id: vid, kind: 'resumed', orders: s.orders, pieces: s.pieces, o_max: lim.o, p_max: lim.p, products: done.length, by: uid, at: now });
  await logSync(run.db, { kind: 'push', direction: 'out', entity: 'vendors', entity_id: vid, action: 'exec_resume', result: done.length === back.length ? 'ok' : 'error', detail: { published: done.length, kept: kept.length, wanted: back.length } });
  await run.db.from('activity_log').insert({ actor: uid, action: 'vendor.exec.resume', entity: 'vendor', entity_id: vid, new_value: String(done.length) });
  return json(200, { action: 'exec_resume', result: 'ok', published: done.length, skipped: kept.length - done.length, still: s.reached });
}

// ---------------------------------------------------------------- handler

export async function handler(req: Request, deps: Deps): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' });
  let body: unknown;
  try { body = await req.json(); } catch { return json(400, { error: 'bad_json' }); }
  const args: Json = isObj(body) ? body : {};
  const action = typeof args.action === 'string' ? args.action : '';
  const mode = await authorize(req, deps, action, args);
  if (!mode) return json(401, { error: 'unauthorized' });
  if (!ACTIONS.includes(action)) return json(400, { error: 'unknown_action' });
  // 0127: WooCommerce is no longer the store (the admin switched to another platform) — nothing here reaches it any more
  const store = STORE_FREE_ACTIONS.includes(action) ? null : await readStore(deps.db);
  // SF-035: on the move day (`system`) every action has its own row in `_shared/store/acts.js`; another platform keeps the 409
  const platform = store ? store.platform : 'woo';
  if (store && !wooActive(store) && platform !== 'system') return json(409, { error: 'store_off', action });
  const orderId = Number(args.id ?? args.order_id ?? 0);
  let origin: string | null = null;
  if (orderId > 0) {
    const { data: row } = await deps.db.from('orders').select('origin').eq('id', orderId).maybeSingle();
    origin = row && typeof (row as Json).origin === 'string' ? String((row as Json).origin) : null;
  }
  const act = actOf(action, { origin, platform });
  if (act.error) return json(400, { error: act.error });
  if (act.skipped) return json(200, { action, ...act.skipped });
  // SF-042: on `system` the maker's accounts are the book's — same request and answer, the numbers from `mk_*` (0471)
  if (platform === 'system' && MAKER_MONEY_ACTIONS.includes(action)) {
    const book = { rpc: async (name: string, rpcArgs: Json) => {
      const { data, error } = await deps.db.rpc(name, rpcArgs);
      if (error) throw new Error(`${name}: ${error.message}`);
      return data;
    } };
    const acts = makerMoneyActs({ db: book, now: new Date() });
    const actFn = (acts as unknown as Record<string, (a: Json) => Promise<{ status: number; body: unknown }>>)[action];
    const answer = await actFn(args);
    return json(answer.status, answer.body);
  }
  // single-seller mode (the plan 2026-11-17-stores-single.md T3): nothing of Dokan (stores, sub-orders, balances, withdrawals) is read or
  // written — skipped, not an error (the crons keep calling); the pages hide these actions anyway
  const single = !!store && isSingle(store);
  if (single && SINGLE_OFF_ACTIONS.includes(action)) return json(200, { action, result: 'skipped', reason: 'single_mode' });
  // data-real decision 9: the site unlinked («فصل» — 0139, or never linked) = the crons have nothing to read: skipped quietly (no
  // error row every 15 minutes, no «failed cron» note for the developer agent); a member's call still answers not_configured
  if (mode === 'system' && !String(deps.env.WOO_URL ?? '').trim()) return json(200, { action, result: 'skipped', reason: 'not_linked' });

  // the orders archive (0182 — docs/superpowers/plans/2026-11-30-orders-archive.md, decisions 5 and 9): a person's action on an order in the
  // archive is refused before anything is read or written — it is taken out of the archive first (the service key writes past 0182's guards)
  if (mode !== 'system' && ARCHIVE_GUARDED.includes(action)) {
    let locked: number[];
    try { locked = await archivedOrders(deps.db, archiveIdsOf(args)); } catch { return json(503, { error: 'archive_check' }); }
    if (locked.length) return json(409, { error: 'archived', ids: locked });
  }

  let woo: ReturnType<typeof wooApi> | null = null;
  let ctx: Promise<Ctx> | null = null;
  const run: Run = {
    db: deps.db, env: deps.env, now: deps.now, kind: mode === 'system' ? 'cron' : 'manual', single,
    woo: () => (woo ??= wooApi(deps.env, deps.fetch)),
    ctx: () => (ctx ??= writeContext({ db: deps.db, woo: run.woo(), kind: 'sync', now: deps.now, pushEnabled: pushEnabled(deps.env) })),
  };
  try {
    if (action === 'exec_tick') return await execTick(run);
    if (action === 'exec_resume') { const jwt = /^Bearer\s+(\S+)$/i.exec(req.headers.get('authorization') ?? '')?.[1] ?? ''; return await execResume(run, args, deps.userId && jwt ? await deps.userId(jwt) : null); }
    if (action === 'push_status') return await pushStatus(run, args);
    if (action === 'order_trash') return await orderTrash(run, args);
    if (action === 'suborder_trash') return await suborderTrash(run, args);
    if (action === 'line_trash') return await lineTrash(run, args);
    if (action === 'line_qty') return await lineQty(run, args);
    if (action === 'line_add') return await lineAdd(run, args);
    if (action === 'suborder_status') return await suborderStatus(run, args);
    if (action === 'order_create') return await orderCreate(run, args);
    if (action === 'order_pay_link') return await orderPayLink(run, args);
    if (action === 'push_vendor') return await pushVendor(run, args);
    if (action === 'vendor_photo') return await vendorPhoto(run, args);
    if (action === 'brand_site') return await brandSite(run, args);
    if (action === 'site_brands') return await siteBrands(run);
    if (action === 'brand_delete') return await brandDelete(run, args);
    if (action === 'vendor_delete') { const jwt = /^Bearer\s+(\S+)$/i.exec(req.headers.get('authorization') ?? '')?.[1] ?? ''; return await vendorDelete(run, args, deps.userId && jwt ? await deps.userId(jwt) : null); }
    if (action === 'vendor_store') { const jwt = /^Bearer\s+(\S+)$/i.exec(req.headers.get('authorization') ?? '')?.[1] ?? ''; return await vendorStore(run, args, deps.userDb && jwt ? deps.userDb(jwt) : null); }
    if (action === 'register_webhooks') return await registerWebhooks(run, args);
    if (action === 'probe_store') return await probeStore(run, args);
    if (action === 'legacy_report') return await legacyReport(run, args);
    if (action === 'legacy_import') return await legacyImport(run, args);
    if (action === 'probe_dokan') return await probeDokan(run, args);
    if (action === 'statement') return await statement(run, args);
    if (action === 'withdraw_approve') { const jwt = /^Bearer\s+(\S+)$/i.exec(req.headers.get('authorization') ?? '')?.[1] ?? ''; return await withdrawApprove(run, args, deps.userId && jwt ? await deps.userId(jwt) : null); }
    if (action === 'withdraw_reject') return await withdrawReject(run, args);
    if (action === 'withdraw_create') return await withdrawCreate(run, args);
    if (action === 'product_get') return await productGet(run, args);
    if (action === 'product_save') return await productSave(run, args);
    if (action === 'products_batch') return await productsBatch(run, args);
    if (action === 'products_style') return await productsStyle(run, args);
    if (action === 'products_vendor') return await productsVendor(run, args);
    if (action === 'products_trash' || action === 'products_restore') return await productsTrash(run, args, action === 'products_restore');
    if (action === 'products' && args.full === true) return await fullProducts(run, args);
    if (action === 'studio_upload') return await studioUpload(run, args);
    if (action === 'studio_media') return await studioMedia(run, args);
    if (action === 'category_create') return await categoryCreate(run, args);
    if (action === 'style_create' || action === 'style_update') return await styleWrite(run, args, action === 'style_create' ? 'create' : 'update');
    if (action === 'category_get') return await categoryGet(run, args);
    if (action === 'category_update') return await categoryUpdate(run, args);
    if (action === 'category_delete') return await categoryDelete(run, args);
    if (action === 'category_order') return await categoryOrder(run, args);
    if (action === 'studio_sheet') return await studioSheet(args, deps.fetch);
    if (action === 'thumbs') return await thumbs(run, args, deps.fetch);
    if (action === 'product_photos') return await productPhotos(run);
    if (action === 'bosta_send') return await bostaSend(run, args, deps.fetch);
    if (action === 'bosta_prep') return await bostaPrep(run, args);
    if (action === 'bosta_cod') return await bostaCod(run, args, deps.fetch);
    if (action === 'bosta_awb') return await bostaAwb(run, args, deps.fetch);
    if (action === 'bosta_locations') return await bostaLocationsAction(run, deps.fetch);
    if (action === 'bosta_location_add') return await bostaLocationAdd(run, args, deps.fetch);
    if (action === 'vendor_address_bosta') return await vendorAddressBosta(run, args, deps.fetch);
    if (action === 'vendor_address_update') return await vendorAddressUpdate(run, args, deps.fetch);
    if (action === 'vendor_address_delete') return await vendorAddressDelete(run, args, deps.fetch);
    if (action === 'vendor_address_link') return await vendorAddressLink(run, args, deps.fetch);
    if (action === 'vendor_address_locations') return await vendorAddressLocations(run, deps.fetch);
    if (action === 'bosta_zones') return await bostaZonesAction(run, deps.fetch);
    if (action === 'bosta_probe') return await bostaProbe(run, args, deps.fetch);
    if (action === 'bosta_track') return await bostaTrack(run, args, deps.fetch);
    if (action === 'bosta_rates') return await bostaRates(run, deps.fetch);
    if (action === 'bosta_rate') return await bostaRateOne(run, args, deps.fetch);
    if (action === 'bosta_rate_probe') return await bostaRateProbe(run, args, deps.fetch);
    if (action === 'bosta_terminate') return await bostaTerminate(run, args, deps.fetch);
    if (action === 'order_address') return await orderAddress(run, args, deps.fetch);
    if (action === 'bosta_pickup') { const jwt = /^Bearer\s+(\S+)$/i.exec(req.headers.get('authorization') ?? '')?.[1] ?? ''; return await bostaPickup(run, args, deps.fetch, deps.userId && jwt ? await deps.userId(jwt) : null); }
    if (action === 'bosta_pickup_again') return await bostaPickupAgain(run, args, deps.fetch);
    if (action === 'styles') return await siteStyles(run);
    if (action === 'site_speed') { const jwt = /^Bearer\s+(\S+)$/i.exec(req.headers.get('authorization') ?? '')?.[1] ?? ''; return await siteSpeed(run, deps.fetch, deps.userId && jwt ? await deps.userId(jwt) : null); }
    if (action === 'imagine_coupons') return await imagineCoupons(run);
    if (action === 'wp_updates') { const jwt = /^Bearer\s+(\S+)$/i.exec(req.headers.get('authorization') ?? '')?.[1] ?? ''; return await wpUpdates(run, deps.fetch, deps.userId && jwt ? await deps.userId(jwt) : null); }
    if (action === 'inventory_push') return await inventoryPush(run, args);
    if (action === 'stock_push') return await stockPush(run, args);
    if (action === 'store_hub') return await storeHub(run);
    if (action === 'collect') return json(200, { action, ...(await collectRun(run)) });
    if (action === 'product_duplicate') { const jwt = /^Bearer\s+(\S+)$/i.exec(req.headers.get('authorization') ?? '')?.[1] ?? ''; return await productDuplicate(run, args, deps.userDb && jwt ? deps.userDb(jwt) : null); }
    if (action === 'product_images_add') {
      // who sends: the member's id (the paths must be of their folder) and whether they are the admin
      const jwt = /^Bearer\s+(\S+)$/i.exec(req.headers.get('authorization') ?? '')?.[1] ?? '';
      const uid = deps.userId ? await deps.userId(jwt) : null;
      const { data: adm, error: admErr } = deps.userDb ? await deps.userDb(jwt).rpc('is_admin') : { data: false, error: null };
      return await productImagesAdd(run, args, { uid, admin: !admErr && adm === true });
    }
    if (action === 'withdrawals') {
      try {
        const makers = await makersWithStore(run);
        const w = await pullWithdrawals(run, makers, run.now());
        // the owner 18 Nov («راجع حساب المبتكر antekama»): «تحديث من Dokan» reads every maker's balance too, not the requests only —
        // the hourly run left the page behind Dokan after two orders closed; four at a time (a few seconds for the whole list)
        const b = await readBalances(run, makers, run.now(), 4);
        const counts = { withdrawals: w.withdrawals, skipped: w.skipped, failed_rows: w.failedRows + b.failedRows, settled: w.settled, pages: w.pages, done: w.done, balances: b.balances, missing: b.missing, failed: b.failed };
        await logSync(run.db, { kind: run.kind, direction: 'in', entity: 'dokan_withdrawals', action: 'refresh', result: 'ok', detail: counts });
        return json(200, { action, result: 'ok', counts });
      } catch (e) {
        await logSync(run.db, { kind: run.kind, direction: 'in', entity: 'dokan_withdrawals', action: 'refresh', result: 'error', detail: { error: errorText(e, makeScrubber(run.env)) } });
        if (e instanceof ConfigError) return json(500, { error: 'not_configured' });
        return json(e instanceof WooError ? 502 : 500, { error: 'sync_failed', action });
      }
    }
    if (action === 'carts') {
      try {
        if (args.probe === true) { if (mode !== 'member') return json(401, { error: 'unauthorized' }); return json(200, { action, result: 'ok', ...(await probeCarts(run)) }); } // the admin's diagnostic, never the cron's
        const counts = await pullCarts(run);
        // the snippet not on the site = nothing to say every 10 minutes (the owner declined it, 9 Nov): no log row, the cron stays quiet
        if (counts.installed) await logSync(run.db, { kind: run.kind, direction: 'in', entity: 'cs_carts', action: 'sync', result: 'ok', detail: counts });
        return json(200, { action, result: 'ok', counts });
      } catch (e) {
        await logSync(run.db, { kind: run.kind, direction: 'in', entity: 'cs_carts', action: 'sync', result: 'error', detail: { error: errorText(e, makeScrubber(run.env)) } });
        if (e instanceof ConfigError) return json(500, { error: 'not_configured' });
        return json(e instanceof WooError ? 502 : 500, { error: 'sync_failed', action });
      }
    }
    if (action === 'accounts') {
      try {
        const counts = await pullAccounts(run);
        await logSync(run.db, { kind: run.kind, direction: 'in', entity: 'accounts', action: 'sync', result: 'ok', detail: counts });
        return json(200, { action, result: 'ok', counts });
      } catch (e) {
        await logSync(run.db, { kind: run.kind, direction: 'in', entity: 'accounts', action: 'sync', result: 'error', detail: { error: errorText(e, makeScrubber(run.env)) } });
        if (e instanceof ConfigError) return json(500, { error: 'not_configured' });
        return json(e instanceof WooError ? 502 : 500, { error: 'sync_failed', action });
      }
    }
    return await pull(run, action);
  } catch (e) {
    const isPush = action === 'push_status' || action === 'order_trash' || action === 'suborder_trash' || action === 'push_vendor' || action === 'withdraw_approve' || action === 'withdraw_reject' || PRODUCT_ACTIONS.includes(action);
    const entity = action === 'push_status' || action === 'order_trash' || action === 'suborder_trash' ? 'order' : action === 'push_vendor' ? 'vendor' : action === 'withdraw_approve' || action === 'withdraw_reject' ? 'dokan_withdrawals'
      : PRODUCT_ACTIONS.includes(action) || action === 'products' ? 'products' : 'webhooks';
    const entityId = action === 'push_status' || action === 'order_trash' || action === 'suborder_trash' ? wooId(args.order_id)?.toString() ?? null : action === 'push_vendor' && typeof args.vendor_id === 'string' ? args.vendor_id.slice(0, 36)
      : action === 'withdraw_approve' || action === 'withdraw_reject' || action === 'product_get' || action === 'product_save' || action === 'product_images_add' ? wooId(args.id)?.toString() ?? null : null;
    await logSync(deps.db, { kind: isPush ? 'push' : run.kind, direction: 'out', entity, entity_id: entityId, action, result: 'error', detail: { error: errorText(e, makeScrubber(deps.env)) } });
    if (e instanceof ConfigError) return json(500, { error: 'not_configured' });
    return json(e instanceof WooError ? 502 : 500, { error: e instanceof WooError ? 'woo_error' : 'failed' });
  }
}

// ---------------------------------------------------------------- runtime wiring

const NO_SESSION = { auth: { persistSession: false, autoRefreshToken: false } };
let service: Db = null;
async function realDeps(): Promise<Deps> {
  const raw = Deno.env.toObject();
  service ??= createClient(raw.SUPABASE_URL ?? '', raw.SUPABASE_SERVICE_ROLE_KEY ?? '', NO_SESSION);
  const env = await vaultEnv(service, raw); // the keys written from the settings page win over the Supabase secrets (0056)
  return {
    env, fetch: globalThis.fetch, db: service, now: () => new Date().toISOString(),
    userDb: (jwt) => createClient(env.SUPABASE_URL ?? '', env.SUPABASE_ANON_KEY ?? '', { ...NO_SESSION, global: { headers: { Authorization: `Bearer ${jwt}` } } }),
    userId: async (jwt) => { const { data, error } = await service.auth.getUser(jwt); return error ? null : data?.user?.id ?? null; },
  };
}

// Serve only as the entry point (the Supabase Edge Runtime defines EdgeRuntime); importing the module (tests) does not.
if (import.meta.main || 'EdgeRuntime' in globalThis) Deno.serve(async (req) => handler(req, await realDeps()));
