// deno-lint-ignore-file no-explicit-any
// Test doubles for the Woo Edge Functions (never deployed: nothing outside this folder imports it).
// fakeDb: an in-memory stand-in for the supabase-js client with the surface the functions use — from(t).select /
//   insert / upsert({onConflict}) / update, the filters eq / in / not('in') / is, select-after-write, single /
//   maybeSingle, and rpc(). It knows the 0007 columns (+ products.permalink of 0009, orders.customer_state and woo_states
//   of 0010, the team columns of vendors, vendor_rates and order_items.commission_rate / commission_fee of 0011, `leave`
//   of 0012, the phase-3.3 columns of vendors, vendor_rates.flat, vendor_category_rates and woo_categories of 0014,
//   activity_log of 0002 and ai_runs of 0024), not-null columns, checks, unique keys and the foreign keys the sync relies on, so a wrong column, a bad
//   value or a missing parent fails like PostgREST would ({ data, error }, 23505 for a duplicate key). A statement is
//   atomic. Every call is recorded in `calls` in order.
// fakeWoo: a fetch that routes "METHOD path" (path after /wp-json/) to a reply (or a network error) and records every
//   request.

type Row = Record<string, any>;
type DbErr = { code: string; message: string; details?: string };

const COLUMNS: Record<string, string[]> = {
  // the storefront's mirror (SF-005, 0450): there only when a test asks for it — fakeDb(seed, { mirror: true }); without it the code meets a
  // database the migration has not reached yet, which is what every older test runs on
  sf_products: ['product_id', 'short_description', 'description', 'seo_title', 'seo_description', 'chosen_categories', 'tags', 'shipping_class', 'attributes', 'default_attributes', 'has_addons', 'catalog_visibility', 'sold_individually', 'woo_modified_at', 'updated_at'],
  sf_variations: ['variation_id', 'product_id', 'sku', 'regular_price', 'sale_price', 'price', 'manage_stock', 'stock_quantity', 'stock_status', 'image_url', 'options', 'woo_modified_at', 'updated_at'],
  sf_terms: ['taxonomy', 'term_id', 'lang', 'name', 'slug', 'parent_id', 'twin_id', 'updated_at'],
  sf_pages: ['path', 'kind', 'lang', 'ref', 'name', 'title', 'description', 'heading', 'image', 'other', 'blocks', 'open', 'updated_at'], // 0482 (a page and its twin)
  shop_docs: ['kind', 'key', 'live', 'live_at', 'live_by', 'draft', 'draft_at', 'draft_by', 'version'], // 0478/0482 (the document a page is drawn from)
  status_map: ['id', 'system_status', 'woo_status', 'direction', 'sort', 'base'], // 0095: base
  vendors: ['id', 'woo_vendor_id', 'site_removed_at', 'name', 'aliases', 'phone', 'email', 'status', 'commission_pct', 'raw', 'created_at', 'updated_at',
    'legal_name', 'category', 'alt_phone', 'address', 'instagram', 'store_url', 'lead_days', 'deposit_policy', 'notes', 'joined_at', 'contract', 'opening_balance',
    'contact_name', 'address_parts', 'social', 'logo_url', 'banner_url', 'woo_payment_methods', 'woo_snapshot', 'push_pending', 'woo_synced_at', 'photo_path', 'main_categories', 'store_error', 'store_try_at', 'archived_at', 'archived_by', 'archive_reason',
    'label', 'label_note', 'label_at', 'label_by', 'exec_orders_max', 'exec_pieces_max'], // 0178 · 0246
  vendor_rates: ['id', 'vendor_id', 'rate', 'flat', 'since', 'set_by', 'created_at', 'commission_type'], // 0016: commission_type
  // 0001 + 0046 (phase 10, team-admin): the team's profiles, the roles, the members' HR data
  profiles: ['id', 'member_code', 'name', 'email', 'phone', 'role_id', 'level', 'title', 'dept', 'manager_id', 'status', 'twofa', 'custom_perms', 'extra_roles', 'created_at'],
  roles: ['id', 'name', 'description', 'is_system', 'permissions', 'level_perms', 'sort'],
  hr_members: ['member_id', 'shift_start', 'shift_end', 'hire_date', 'leave_days', 'contract_path', 'notes', 'updated_by', 'updated_at'],
  vendor_category_rates: ['id', 'vendor_id', 'woo_category_id', 'rate', 'flat', 'since', 'set_by', 'created_at'],
  woo_categories: ['id', 'name', 'slug', 'parent_id', 'image_url', 'menu_order', 'updated_at', 'ar_id'], // image_url: 0088 · menu_order: 0108 · ar_id: 0121
  woo_brands: ['id', 'name', 'slug', 'parent_id', 'updated_at'], // 0021 (phase 5)
  product_commissions: ['product_id', 'rate', 'type', 'fee', 'updated_at'], // 0021 (phase 5, decision 12)
  site_rates: ['since', 'rate', 'flat', 'set_by', 'created_at'], // 0452 (SF-007): the site's own rate from a day
  // 0011 + 0017 (phase 3.5): the five Dokan bank columns
  vendor_bank: ['vendor_id', 'method', 'bank_name', 'holder', 'iban', 'wallet', 'updated_by', 'updated_at', 'account_number', 'account_type', 'bank_address', 'routing_number', 'swift'],
  vendor_labels: ['id', 'name', 'sort', 'created_by', 'created_at'], // 0178 «حالة المتابعة»
  activity_log: ['id', 'at', 'actor', 'action', 'entity', 'entity_id', 'old_value', 'new_value'],
  order_events: ['id', 'at', 'order_id', 'item_id', 'actor', 'source', 'kind', 'old_value', 'new_value', 'detail'], // 0007: the orders' own status log (the tables' triggers write it)
  products: ['id', 'sku', 'name', 'image_url', 'vendor_id', 'price', 'status', 'raw', 'updated_at', 'permalink',
    // 0021 (phase 5): the mirror columns
    'lang', 'translation_ids', 'type', 'regular_price', 'sale_price', 'stock_quantity', 'stock_status', 'manage_stock', 'backorders',
    'low_stock_amount', 'total_sales', 'category_ids', 'brand_ids', 'image_count', 'weight', 'featured', 'desc_filled', 'short_desc_filled',
    'woo_modified_at', 'trashed_at', 'attrs', 'photos'], // attrs: 0221 («التفاصيل» — the site's colours / sizes / materials / styles)
  orders: ['id', 'number', 'customer_name', 'customer_phone', 'customer_city', 'customer_address', 'payment_method',
    'payment_title', 'status', 'woo_status', 'confirm', 'confirm_at', 'confirm_note', 'deposit', 'total', 'currency', 'note',
    'customer_note', 'placed_at', 'woo_updated_at', 'cancel', 'ret', 'raw', 'synced_at', 'created_at', 'updated_at', 'customer_state',
    'deleted_at', 'deleted_by', 'delete_reason', // 0033 (phase 5.5 decision 10)
    'attr_type', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'ad_platform', 'status_custom', 'bosta_tracking', 'bosta_state', 'bosta_delivery', 'bosta_cod', 'bosta_cod_due', 'bosta_cod_error', 'bosta_district', 'address_set_at', 'archived_at', 'archived_by', 'bosta_rate', 'bosta_rate_state', 'bosta_rate_trend', 'bosta_rate_at', 'bosta_rate_tries'], // 0052 (phase 9.5.3): the order's source; 0140: Bosta; 0182: the orders archive; 0284: the customer's Bosta rate
  sub_orders: ['id', 'order_id', 'vendor_id', 'woo_order_id', 'woo_status', 'total', 'dokan_earning', 'commission', 'raw', 'updated_at'],
  order_items: ['id', 'order_id', 'sub_order_id', 'product_id', 'sku', 'name', 'qty', 'total', 'vendor_id', 'status',
    'expected_at', 'comment', 'ready_at', 'waybill', 'pulled', 'ret', 'store', 'removed', 'raw', 'updated_at', 'commission_rate', 'commission_fee', 'dropped_at', 'qty_set', 'total_set', 'added_at', 'special', 'special_total', 'note_files', 'design_id'], // dropped_at: 0079; qty_set / total_set: 0091; added_at: 0094; special…: 0245; design_id: 0330
  // 0330: «اعمل تصميمك» (phase 1 — the design's number from the site to the order line)
  design_products: ['id', 'product_id', 'shape', 'active', 'created_at', 'updated_at',
    'print', 'ink', 'tools', 'copy', 'multi', 'gate', 'pages', 'photos', 'letters', 'safe', 'dpi', 'fields', 'name_buttons', 'mug', 'ai', 'ink_note', 'opts', 'layout', 'card_mm', 'threads', 'draw', 'name_box', 'gone_at', 'fresh_at', 'file', 'turn', 'faces', 'note', 'scene', 'frame'], // 0334 (the shapes) + 0336 + 0337 + 0338 + 0342 + 0349
  designs: ['ai_n', 'viewed_at', 'rule', 'told', 'id', 'no', 'design_product_id', 'variation_id', 'lang', 'status', 'token_hash', 'order_id', 'order_item_id', 'copied_from', 'locked_at', 'created_at', 'updated_at',
    'doc', 'doc_version', 'doc_at', 'area_id', 'confirmed_version', 'confirmed_at', 'notes', 'variant_group', 'lines', 'variant_key', 'price', 'cart_at',
    'site', 'preview_path', 'status_at', 'print_path', 'print_w', 'print_h', 'approved_by', 'approved_at', 'approved_version', 'print_files', 'print_version', 'got_at', 'printed_at', 'wait', 'asked', 'sent', 'sent_at', 'opened_at', 'prev_doc'], // 0331 (the editor) + 0334 + 0339 + 0341 + 0343/0344 (the preview and the print file)
  design_events: ['id', 'design_id', 'at', 'what', 'who'], // 0345
  design_links: ['hash', 'design_id', 'kind', 'expires_at', 'used_at', 'created_by', 'created_at'],
  design_areas: ['id', 'design_product_id', 'side', 'name_ar', 'name_en', 'w_mm', 'h_mm', 'clip', 'locked', 'extra_price', 'img_x', 'img_y', 'img_w', 'img_h', 'position', 'created_at', 'updated_at', 'opt', 'opt_value', 'first_template', 'page_key', 'question', 'off', 'gone_at', 'pic', 'pic_w', 'pic_h', 'pic_dark'], // 0331 + 0334 + 0335 + 0349
  design_templates: ['id', 'name_ar', 'name_en', 'occasions', 'bg', 'artwork', 'artwork_over', 'elements', 'w_mm', 'h_mm', 'size_w', 'size_h', 'position', 'pinned', 'archived', 'used_count', 'created_by', 'created_at', 'updated_at', 'gone_at', 'art_path', 'page'], // 0332: the seed's own order · 0349
  design_product_templates: ['design_product_id', 'template_id', 'active'],
  design_occasions: ['slug', 'name_ar', 'name_en', 'starts_on', 'ends_on', 'position', 'active', 'created_at'],
  design_fonts: ['slug', 'name_ar', 'name_en', 'family', 'weight', 'file_path', 'position', 'active', 'is_default', 'created_at', 'gone_at', 'latin', 'source'],
  design_assets: ['id', 'design_id', 'storage_path', 'mime', 'bytes', 'w', 'h', 'kind', 'created_at', 'removed_at'],
  design_rate: ['key', 'action', 'window_at', 'n'],
  woo_webhook_events: ['id', 'received_at', 'delivery_id', 'webhook_id', 'topic', 'resource_id', 'status', 'error', 'payload'],
  woo_sync_log: ['id', 'at', 'kind', 'direction', 'entity', 'entity_id', 'action', 'result', 'detail'],
  sync_state: ['key', 'value', 'updated_at'],
  woo_states: ['code', 'name', 'updated_at'],
  order_tracking: ['order_id', 'company', 'tracking', 'link', 'delivery_id', 'stage', 'carrier_state', 'stage_at', 'note', 'started_at', 'finished_at', 'checked_at', 'updated_at', 'updated_by', 'id', 'vendor_id', 'pay', 'pay_amount',
    'pkg_size', 'pkg_type', 'pkg_handling', 'pkg_weight', 'attempts', 'promise_at', 'promise_max_at', 'promise_late', 'carrier_cod', 'carrier_created_at', 'carrier_updated_at', 'area_city', 'area_zone', 'info_at', 'carrier_type'], // 0236 + 0268 + 0286 (decision 40) + 0293 (decision 42)
  order_tracking_events: ['id', 'order_id', 'stage', 'carrier_state', 'source', 'by_member', 'at', 'vendor_id'], // 0236 + 0268
  shipping_companies: ['id', 'name', 'kind', 'logo', 'track_url', 'account', 'active', 'builtin', 'sort'], // 0237
  vendor_addresses: ['id', 'vendor_id', 'name', 'first_name', 'last_name', 'phone', 'state', 'state_name', 'district', 'district_name', 'first_line', 'second_line', 'building', 'floor', 'apartment', 'is_store', 'bosta_id', 'bosta_at', 'created_at', 'created_by', 'updated_at'], // 0281
  bosta_pickups: ['id', 'vendor_id', 'vendor_name', 'location_id', 'location_name', 'scheduled_date', 'slot', 'receiver_name', 'note', 'parcels', 'delivery_id', 'tracking', 'pickup_id', 'state', 'error', 'created_by', 'created_at', 'deliveries', 'item_ids', 'lines_done_at', 'source'], // 0144, 0145, 0269
  bosta_pickup_fees: ['pickup_id', 'day', 'amount', 'move_id', 'created_at'], // 0279
  // 0019 (phase 4): the read-only Dokan mirrors of the accounts page
  dokan_withdrawals: ['id', 'woo_vendor_id', 'vendor_id', 'amount', 'charge', 'receivable', 'status', 'method', 'requested_at', 'synced_at', 'internal'],
  dokan_balances: ['vendor_id', 'woo_vendor_id', 'balance', 'earning', 'sales', 'orders', 'synced_at'],
  // 0013 brands (the name only here) and 0023 (phase 5.2, the studio)
  brands: ['id', 'name', 'code', 'aliases', 'store_vendor_id', 'origin_vendor_id', 'created_by'], // 0013 (created_by: 'system' on the automatic brand — vendor_store ties that one to the new store)
  brand_owners: ['id', 'brand_id', 'vendor_id', 'since', 'return_on', 'reason', 'set_by', 'created_at'], // 0013 (the portal reads the maker's brands)
  vendor_logins: ['vendor_id', 'username', 'email', 'pw_mode', 'status', 'must_change', 'invite_sent_at', 'password_set_at', 'secret_id', 'created_by', 'created_at', 'updated_at', 'fails', 'locked_until', 'own_password', 'last_login_at'], // 0012 + 0065
  acc_vendor_moves: ['id', 'vendor_id', 'on_date', 'direction', 'kind', 'kind_name', 'amount', 'note', 'created_by', 'created_at', 'updated_by', 'updated_at', 'voided_by', 'voided_at', 'settled_by', 'settled_at', 'account', 'order_id'], // 0019 + 0078 + 0143 + 0268
  acc_account_moves: ['id', 'account', 'on_date', 'direction', 'amount', 'note', 'beneficiary_kind', 'beneficiary', 'vendor_id', 'member_id', 'expense_id', 'vendor_move_id', 'pair_id', 'withdraw_id', 'created_by', 'dup_ok', 'created_at', 'voided_at'], // 0019 + 0143
  acc_vendor_settlements: ['id', 'withdraw_id', 'vendor_id', 'amount', 'moves_net', 'carry_in', 'consumed', 'carry_out', 'cash', 'moves', 'source', 'approved_by', 'settled_on', 'created_at'], // 0078
  sku_colors: ['id', 'name_en', 'name_ar', 'code', 'hex'],
  studio_batches: ['id', 'title', 'brand_id', 'vendor_id', 'type', 'state', 'step', 'status', 'result', 'created_by', 'updated_at', 'archived_at'],
  // 0024 (phase 5.3): one row per AI call
  ai_runs: ['id', 'created_at', 'created_by', 'action', 'source', 'label', 'product_id', 'batch_id', 'item_index', 'model', 'input_tokens', 'output_tokens',
    'cache_read_tokens', 'cache_write_tokens', 'cost_usd', 'status', 'error', 'output', 'credits', 'tool'], // credits: 0025 (phase 5.4); tool: 0187 (the video tools)
  // 0026 (phase 5.4 decision 8): the Magnific import queue
  image_imports: ['id', 'created_at', 'created_by', 'source', 'folder', 'label', 'product_id', 'urls', 'refs', 'status', 'paths', 'error', 'run_id', 'done_at', 'target', 'items', 'brand_id', 'vendor_id', 'batch_type', 'batch_id'], // 0027
  // 0028 (phase 5.4 decision 10 b): the photos sent to the Magnific site
  image_shares: ['id', 'created_at', 'created_by', 'batch_id', 'item_index', 'item_key', 'name', 'path', 'url', 'expires_at', 'status', 'creation_ref', 'error', 'sent_at'],
  // 0029 (phase 5.4 decision 11): the PKCE states of the Magnific bridge's sign-in
  magnific_oauth_states: ['state', 'verifier', 'created_by', 'created_at', 'used_at'],
  // 0030 (phase 5.4 decision 12): the category prompts of the Magnific flows
  shot_prompts: ['id', 'category', 'shot', 'name', 'prompt', 'negative', 'model', 'aspect', 'resolution', 'source_node', 'updated_at', 'updated_by'],
  // phase 9.5.1 (0049): the marketing campaigns and templates the AI actions read
  mkt_campaigns: ['id', 'name', 'goal', 'step', 'state', 'scheduled_at', 'created_by', 'created_at', 'updated_by', 'updated_at', 'archived_at', 'archived_by', 'test_used'],
  mkt_templates: ['id', 'name', 'kind', 'image', 'descr', 'used', 'created_by', 'created_at', 'updated_by', 'updated_at', 'deleted_at', 'deleted_by'],
  // phase 9.5.2 (0049 + 0051): the publishing log mkt-publish reads and writes
  mkt_posts: ['id', 'campaign_id', 'piece', 'kind', 'name', 'caption', 'caption_orig', 'tags', 'images', 'platform', 'day', 'time', 'how', 'status', 'was_live', 'post_url', 'published_at', 'published_by',
    'deleted_at', 'deleted_by', 'created_by', 'created_at', 'updated_by', 'updated_at', 'src', 'external_id', 'thumb', 'views', 'reach', 'likes', 'comments', 'shares', 'saves', 'eng', 'stats_at', 'error', 'attempts', 'claimed_at', 'work', 'thumb_path'],
  // 0052 (phase 9.5.3): Meta's ad objects and daily numbers (mkt-ads)
  mkt_ad_objects: ['platform', 'kind', 'id', 'parent_id', 'name', 'status', 'thumb', 'meta', 'updated_at', 'thumb_path'],
  mkt_ad_stats: ['platform', 'level', 'object_id', 'campaign_id', 'day', 'spend', 'impressions', 'reach', 'clicks', 'link_clicks', 'frequency', 'purchases', 'purchase_value', 'updated_at'],
  // 0053 (phase 9.5.4): the buyer's suggestions and the designer / developer requests; 0002's alerts (the daily report)
  mkt_suggestions: ['id', 'platform', 'kind', 'campaign_id', 'campaign_name', 'ad_id', 'title', 'sub', 'why', 'impact', 'pct', 'data', 'status', 'created_at', 'checked_at', 'decided_by', 'decided_at', 'value', 'note', 'result', 'error'],
  mkt_requests: ['id', 'kind', 'title', 'details', 'project', 'status', 'created_by', 'created_at', 'updated_by', 'updated_at', 'done_at'],
  mkt_video_jobs: ['id', 'campaign_id', 'piece', 'kind', 'scene', 'creation_ref', 'status', 'url', 'path', 'bytes', 'duration', 'error', 'data', 'created_by', 'created_at', 'updated_at', 'done_at'], // 0054 (phase 9.5.5)
  mkt_agent_chats: ['id', 'member_id', 'agent', 'title', 'created_at', 'updated_at', 'deleted_at'], // 0084 (the assistants' chats)
  user_prefs: ['user_id', 'key', 'data', 'updated_at'], // 0006 — the member's «إيقاف» in an assistant's chat reads «chat.stops» (Safwat 25 Nov)
  mkt_agent_messages: ['id', 'chat_id', 'role', 'text', 'images', 'run_id', 'created_at', 'source', 'shared'], // 0150: who answered and the data kinds it was given
  mkt_competitors: ['id', 'name', 'page_id', 'page_url', 'keyword', 'note', 'created_by', 'created_at', 'updated_by', 'archived_at', 'brief', 'brief_at'], // 0109 + 0160 (buyer-brain)
  price_scans: ['product_id', 'sku', 'name', 'our_price', 'matches', 'seen', 'scanned_at'], // 0192 (the competitors' prices — Google Lens)
  mkt_rival_ads: ['id', 'ad_id', 'competitor_id', 'page_id', 'page_name', 'started_on', 'platforms', 'format', 'video', 'title', 'body', 'cta', 'link', 'url', 'thumb', 'found_at', 'seen_at'], // 0191 (the competitors' ads)
  mkt_trends: ['id', 'batch', 'title', 'summary', 'source', 'url', 'kind', 'found_at', 'created_by', // 0109 (the designer's «آخر التريندات»)
    'platform', 'tag', 'thumb', 'thumb_src', 'thumb_tries', 'author', 'views', 'likes', 'comments', 'posted_at', 'external_id'], // 0118 (ش39)
  site_checks: ['kind', 'data', 'checked_at', 'checked_by'], // 0109 (the last WordPress updates check)
  ai_agents: ['id', 'name', 'icon', 'perm', 'sees', 'role', 'about', 'intro', 'instructions', 'suggestions', 'access', 'builtin', 'sort', 'created_at', 'updated_at', 'archived_at'], // 0120 (the assistants; 0185 `access`)
  ai_agent_notes: ['id', 'agent', 'kind', 'title', 'body', 'link', 'ref', 'created_at', 'perm', 'level', 'show_at'], // 0124 (the assistants' notes in the bell; 0150 `perm`; 0324 `level` and `show_at`)
  ai_proposals: ['id', 'agent', 'kind', 'entity_type', 'entity_id', 'lease_key', 'title', 'why', 'change', 'impact', 'level', 'status', 'ref', 'decided_by', 'decided_at', 'note', 'applied_at', 'result', 'tries', 'expires_at', 'created_at', 'updated_at'], // 0324 (what an assistant proposes and he decides)
  ai_agent_state: ['id', 'facts', 'at'], // 0150 (the numbers the assistants watch — one row, the server's)
  ai_agent_kb: ['id', 'kind', 'section', 'title', 'body', 'agents', 'def_key', 'sort', 'created_at'], // 0120 (their rules and skills; 0125 `def_key`)
  hr_attendance: ['id', 'member_id', 'day', 'in_at', 'out_at', 'remote', 'source', 'note', 'ot_from'],
  hr_requests_v: ['id', 'member_id', 'type', 'from_day', 'to_day', 'status'],
  alerts: ['id', 'at', 'kind', 'title', 'body', 'role_id', 'user_id', 'entity', 'entity_id', 'read_at', 'source_key', 'expires_at', 'rule_id', 'section_id', 'hide_at', 'meta'], // 0056: source_key / expires_at; 0157: rule_id / section_id / hide_at; 0161: meta
  notif_sections: ['id', 'parent_id', 'name', 'icon', 'sort', 'created_at'], // 0157
  reports: ['id', 'name', 'spec', 'shape', 'scope', 'role_id', 'home', 'send', 'last_sent', 'created_by', 'created_at', 'updated_at'], // 0195 (the saved reports)
  notif_rules: ['id', 'section_id', 'name', 'element', 'type', 'state', 'sub', 'param', 'at', 'repeat', 'days', 'show', 'hours', 'roles', 'channels', 'template', 'active', 'sort', 'last_run', 'created_by', 'created_at', 'updated_at', 'mode', 'conds', 'level', 'instant', 'audience', 'makers', 'maker_tpl', 'customer_tpl', 'customer_min', 'customer_tpl_low', 'customer_tiers', 'wa_number'], // 0157, 0162, 0165, 0194, 0212, 0213, 0217, 0277, 0283
  notif_ext_out: ['id', 'rule_id', 'entity_id', 'vendor_id', 'order_id', 'ch', 'title', 'body', 'at', 'sent_at', 'result', 'channel'], // 0213: the alert's own maker's messages (0214: the number; 0217: or the order's customer's)
  // 0006 + 0056 (phase 11): the read marks and the notifications engine's memory
  alert_reads: ['alert_id', 'user_id', 'read_at'],
  alert_state: ['source_key', 'entity_id', 'target', 'first_at', 'last_sent_at', 'sent_count', 'escalated_at', 'resolved_at', 'channel_log'],
  // the tables the notify engine reads (0045 tickets, 0046 HR, 0044 inventory, 0019 accounts, 0056 company_docs)
  // phase 12 T1 (the assistant reads with the member's client): orders_v (0033 — the columns a member reads) and hr_tasks (0048)
  orders_v: ['id', 'number', 'customer_name', 'customer_phone', 'customer_city', 'customer_address', 'payment_method', 'payment_title', 'status', 'woo_status', 'confirm', 'confirm_at', 'confirm_note', 'deposit', 'total', 'currency', 'note', 'customer_note', 'placed_at', 'woo_updated_at', 'cancel', 'ret', 'synced_at', 'created_at', 'updated_at', 'customer_state'],
  hr_tasks: ['id', 'member_id', 'title', 'status', 'day', 'reason', 'reviewer_id', 'until', 'review_note', 'done_at', 'created_by', 'created_at', 'updated_by', 'updated_at', 'deleted_at', 'deleted_by'],
  tickets: ['id', 'type', 'title', 'description', 'priority', 'assignee_role', 'order_number', 'order_id', 'customer', 'cs_customer_id', 'cs_conversation_id', 'vendor_id', 'vendor', 'reason', 'follow_up', 'attachments', 'status', 'project', 'created_by', 'created_by_name', 'created_by_role', 'created_at', 'last_update', 'reopen_count', 'resolution_outcome', 'assignee_member', 'assignee_member_name', 'members', 'resolved_at', 'closed_at'], // members: 0113
  hr_requests: ['id', 'member_id', 'type', 'from_day', 'to_day', 'at_time', 'hours', 'amount', 'months', 'note', 'doc_path', 'status', 'decided_by', 'decided_at', 'reason', 'created_by', 'created_at', 'ticket_id'], // ticket_id: 0071
  hr_overtime: ['id', 'member_id', 'day', 'start_at', 'end_at', 'minutes', 'kind', 'note', 'status', 'paid_minutes', 'decided_by', 'decided_at', 'reason', 'created_at', 'pay_month', 'ticket_id'], // ticket_id: 0069
  hr_leave_types: ['name', 'days', 'paid', 'doc', 'carry', 'approval', 'deducts', 'unpaid', 'sort', 'created_at'], // 0046
  hr_meetings: ['id', 'member_id', 'reason', 'status', 'day', 'time_text', 'place', 'outcome', 'plan', 'goals', 'support', 'review_on', 'progress', 'notes', 'ref', 'created_by', 'created_at', 'updated_at'],
  hr_pay: ['member_id', 'salary', 'holdback', 'allowances', 'updated_by', 'updated_at'],
  hr_payroll_lines: ['month', 'member_id', 'name', 'salary', 'holdback', 'paid'], // 0046 (4c2 reads the head count only)
  hr_payroll: ['month', 'status', 'opened_at', 'reviewed_by', 'reviewed_at', 'approved_by', 'approved_at', 'paid_by', 'paid_at', 'paid_account', 'total'],
  inv_consolidations: ['id', 'order_id', 'zone', 'status', 'carrier', 'since', 'created_by', 'created_at', 'closed_at', 'closed_by'],
  inv_consolidation_items: ['consolidation_id', 'item_id'],
  product_lead_days: ['product_id', 'days', 'updated_at'],
  product_seller_lines: ['product_id', 'ar', 'en', 'source', 'basis', 'updated_at', 'updated_by'], // 0307 («البائع الذكي»)
  seller_voice: ['product_id', 'lang', 'text_hash', 'voice', 'path', 'chars', 'at'], // 0316: one audio file a line
  hr_holidays: ['id', 'name', 'day', 'days', 'kind', 'status', 'created_by', 'created_at'],
  acc_subscriptions: ['name_key', 'status', 'hold_until', 'cycle', 'deleted_at', 'updated_by', 'updated_at', 'price_usd', 'plan', 'kind', 'name', 'ends', 'prior_usd', 'note'], // 0203, 0209
  acc_expenses: ['id', 'on_date', 'direction', 'category', 'beneficiary', 'beneficiary_other', 'amount', 'note', 'sub_name', 'sub_is_other', 'sub_ends', 'sub_alerts', 'sub_note', 'created_by', 'created_at', 'updated_by', 'updated_at', 'voided_by', 'voided_at', 'details', 'staff_kind', 'reason', 'recovered_at'],
  company_docs: ['id', 'name', 'type', 'doc_no', 'issued', 'expires', 'path', 'size', 'mime', 'notes', 'created_by', 'created_at', 'updated_at'],
  // 0002: the settings rows (ai-content reads the section «ai» — phase 5.3 decision 8)
  settings: ['section', 'data', 'updated_at', 'updated_by'],
  imagine_looks: ['id', 'title', 'title_en', 'descr', 'room', 'styles', 'colors', 'image_path', 'items', 'status', 'sort', 'created_by', 'created_at', 'updated_at', 'descr_en', 'light', 'hero'], // 0291 · descr_en / light / hero: 0294
  imagine_rate: ['tag', 'hour', 'n'], // 0291: a caller's asks by the hour (a salted hash, never the address)
  // 0246: the makers' execution limits
  maker_exec: ['vendor_id', 'near_at', 'paused_at', 'product_ids', 'orders', 'pieces', 'back_at', 'armed', 'resumed_at', 'resumed_by', 'updated_at'],
  maker_exec_events: ['id', 'vendor_id', 'kind', 'orders', 'pieces', 'o_max', 'p_max', 'products', 'by', 'at'],
  // 0044 (phase 7): the inventory hub's lots and moves (woo-sync inventory_push reads them)
  inv_lots: ['id', 'reason', 'status', 'sku', 'product_id', 'name', 'vendor_id', 'order_id', 'item_id', 'ref', 'loc', 'mode', 'cost', 'condition', 'condition_note', 'note', 'since', 'closed_at', 'created_by', 'created_at', 'updated_at'],
  inv_moves: ['id', 'lot_id', 'type', 'qty', 'label', 'reason', 'ref', 'note', 'by', 'at'],
  product_stock: ['sku', 'maker_ready', 'site_sync', 'when_out', 'product_id', 'variation_id', 'sync_since', 'site_before', 'pushed', 'pushed_at', 'push_error', 'tried_at', 'updated_at', 'updated_by'],
  portal_requests: ['id', 'vendor_id', 'kind', 'details', 'summary', 'status', 'reply', 'created_at', 'decided_at', 'decided_by', 'cancelled_at'], // 0287
  // 0034 / 0035 (phase 6.2): the customer-service tables the Meta channel writes
  cs_customers: ['id', 'phone', 'name', 'ig', 'city', 'province', 'address', 'address2', 'mood', 'tags', 'consent', 'auto_consent', 'source', 'created_from', 'blocked_at', 'blocked_by', 'merged_into', 'created_by', 'created_at', 'updated_at', 'bosta_rate', 'bosta_rate_state', 'bosta_rate_trend', 'bosta_rate_at', 'bday', 'bday_asked_at'],
  cs_contacts: ['id', 'customer_id', 'platform', 'external_id', 'handle', 'created_at'],
  cs_conversations: ['id', 'seg', 'platform', 'channel', 'customer_id', 'vendor_id', 'member_id', 'handle', 'external_id', 'status', 'assignee', 'outcome', 'tags', 'last_in_at', 'last_out_at', 'waiting_since', 'unread', 'snoozed_until', 'closed_at', 'closed_by', 'created_by', 'created_at', 'updated_at'],
  cs_messages: ['id', 'conversation_id', 'kind', 'text', 'author', 'external_id', 'delivery', 'meta', 'created_at', 'claimed_at', 'revoke_state', 'revoke_at'], // revoke_* and the kind «gone»: 0272
  cs_channels: ['id', 'name', 'audience', 'kind', 'status', 'number', 'cap_per_day', 'uses', 'campaigns', 'since', 'last_message_at', 'meta', 'updated_at'], // 0283: uses · 0285: campaigns
  cs_oauth_states: ['state', 'verifier', 'channel', 'created_by', 'created_at', 'used_at'],
  cs_channel_events: ['id', 'received_at', 'object', 'entry_id', 'status', 'error', 'summary'],
  // 0041 (phase 6.2 decision 19): the posts the comments are on
  cs_posts: ['id', 'platform', 'caption', 'permalink', 'thumb', 'kind', 'posted_at', 'seen_at'],
  // 0042 (phase 6.3 + 6.4): WhatsApp by QR and the campaigns' sending
  cs_wa_state: ['channel', 'status', 'qr_svg', 'phone', 'command', 'updated_at', 'down_since', 'logout_at', 'history'], // down_since / logout_at — 0180
  cs_wa_poke: ['id', 'topic'], // 0225 — the secret topic of the bridge's instant line
  cs_campaigns: ['id', 'name', 'segment_id', 'channel', 'body', 'image_path', 'discount_code', 'scheduled_at', 'cap_per_day', 'min_delay_s', 'test_phone', 'status', 'size', 'stats', 'created_by', 'created_at', 'updated_at', 'template_id', 'exclude_ids', 'skip_open_orders', 'run_from'], // 0285
  cs_campaign_recipients: ['id', 'campaign_id', 'customer_id', 'phone', 'status', 'at', 'reply', 'wa_id', 'error', 'claimed_at'],
  // 0058 (phase 6.5): the auto-reply page's tables and the engine's run log; 0045 ticket_events (the engine opens tickets as the server)
  cs_templates: ['id', 'lib', 'name', 'cat', 'tone', 'body', 'trig_kind', 'trig_on', 'trig_when', 'channels', 'quick_key', 'wa_template', 'wa_vars', 'used', 'active', 'created_by', 'created_at', 'updated_by', 'updated_at'],
  cs_quick_replies: ['id', 'key', 'label', 'text', 'created_by', 'created_at', 'updated_by', 'updated_at'],
  cs_auto_rules: ['id', 'name', 'grp', 'event', 'event_to', 'conds', 'action', 'template_id', 'role_id', 'tag', 'delay_min', 'once', 'ticket_if_silent', 'enabled', 'runs', 'last_run_at', 'created_by', 'created_at', 'updated_by', 'updated_at'],
  cs_auto_runs: ['id', 'rule_id', 'entity', 'customer_id', 'conversation_id', 'message_id', 'result', 'code', 'due_at', 'at'],
  cs_carts: ['cart_id', 'email', 'phone', 'name', 'total', 'items', 'status', 'unsubscribed', 'url', 'site_updated_at', 'first_seen_at', 'synced_at'], // 0062 (phase 12 T7)
  ticket_events: ['id', 'ticket_id', 'kind', 'at', 'actor', 'actor_name', 'actor_role', 'text', 'old_value', 'new_value', 'attachments'],
  // 0222 (the auto-reply live): its replies, the approvals, what it learned and the engine's log — the alerts' element «الرد الآلي» (2026-12-06-autoreply-alerts.md)
  ar_items: ['id', 'aud', 'kind', 'name', 'sub_id', 'spec', 'active', 'sort', 'created_by', 'created_at', 'updated_by', 'updated_at'],
  ar_approvals: ['id', 'item_id', 'aud', 'conversation_id', 'customer_id', 'vendor_id', 'member_id', 'title', 'answers', 'roles', 'level', 'channels', 'after', 'timeout_at', 'status', 'decided_by', 'decided_at', 'note', 'ticket_id', 'told', 'told_at', 'created_at', 'updated_at'],
  ar_learned: ['id', 'aud', 'message', 'how', 'reply', 'suggestion', 'conversation_id', 'status', 'decided_by', 'decided_at', 'created_at'],
  ai_phrases: ['id', 'aud', 'phrase', 'meaning', 'status', 'others', 'picks', 'seen_by', 'by_member', 'decided_by', 'decided_at', 'created_at', 'updated_at'], // 0260
  ar_runs: ['id', 'at', 'aud', 'channel', 'conversation_id', 'item_id', 'what', 'result', 'code', 'meta'],
  ar_states: ['conversation_id', 'item_id', 'step', 'answers', 'flags', 'updated_at'], // the engine's flags of a conversation (2026-12-06-autoreply-live.md phase 3)
};
const DEFAULTS: Record<string, Row> = {
  portal_requests: { status: 'pending', details: {} }, // 0287
  design_products: { shape: 'full', active: false, print: 'print', tools: [], copy: false, multi: false, fields: [] }, designs: { status: 'draft', lang: 'ar', no: 1001, doc_version: 0, notes: [], lines: [] }, design_assets: { kind: 'original' }, design_fonts: { active: true, weight: 400, position: 0, is_default: false }, design_occasions: { active: true, position: 0 }, design_templates: { archived: false, pinned: false, used_count: 0, elements: [], occasions: [] }, design_product_templates: { active: true }, design_areas: { side: 'front', clip: 'rect', locked: false, extra_price: 0, position: 0, page_key: null, question: null }, // 0330 (the real number is a sequence from 1001)
  status_map: { direction: 'both' },
  vendors: { aliases: [], status: 'active', lead_days: 7, opening_balance: 0 },
  orders: { confirm: 'غير مؤكد', deposit: 0, total: 0, currency: 'EGP', bosta_rate_tries: 0 },
  order_items: { qty: 1, total: 0, status: '', pulled: false, removed: false },
  sync_state: { value: {} },
  vendor_bank: { method: 'bank' },
  cs_customers: { tags: [], consent: true, auto_consent: true, created_from: 'manual' }, cs_conversations: { status: 'جديدة', tags: [], unread: 0 }, cs_messages: { meta: {} },
  cs_channels: { status: 'disconnected', cap_per_day: 300, uses: 'both', campaigns: false, meta: {} }, cs_channel_events: { summary: {} },
  cs_templates: { lib: 'customers', cat: 'متابعة', tone: 'brand', trig_kind: 'manual', trig_on: [], trig_when: 'فورًا', channels: 'كل القنوات', wa_vars: [], used: 0, active: true }, cs_quick_replies: {},
  cs_auto_rules: { conds: [], action: 'send', delay_min: 0, once: true, ticket_if_silent: false, enabled: false, runs: 0 }, cs_auto_runs: {}, cs_carts: { email: '', phone: '', name: '', total: 0, items: 0, status: 'normal', unsubscribed: false, url: '' }, ticket_events: { kind: 'event', attachments: [] },
  cs_wa_state: { status: 'offline' }, cs_campaigns: { status: 'مسودة', cap_per_day: 300, min_delay_s: 20, size: 0, stats: {}, exclude_ids: [], skip_open_orders: true }, cs_campaign_recipients: { status: 'queued' },
  mkt_trends: { platform: 'web', thumb_tries: 0 }, // 0118
  bosta_pickups: { state: 'new', parcels: 1 }, // 0144
  vendor_addresses: { is_store: false }, // 0281
  mkt_posts: { src: 'system', how: 'download', status: 'مجدول', was_live: false, attempts: 0, images: [], caption: '', caption_orig: '', tags: '' },
  mkt_suggestions: { platform: 'meta', status: 'pending', data: {} }, mkt_requests: { status: 'جديد' }, mkt_video_jobs: { status: 'queued', data: {} }, mkt_agent_chats: { title: 'شات جديد' }, mkt_agent_messages: { text: '', images: [], source: null, shared: [] },
  notif_ext_out: { title: '' }, alert_state: { sent_count: 0, channel_log: [] }, tickets: { status: 'open', attachments: [], reopen_count: 0 }, hr_requests: { status: 'جديد' }, hr_overtime: { status: 'مستني', kind: 'hours', paid_minutes: 0 }, hr_meetings: { status: 'مطلوب', goals: [] },
  hr_payroll: { status: 'مسودة' }, inv_consolidations: { status: 'open' }, acc_expenses: { direction: 'withdraw' },
  ar_items: { spec: {}, active: true, sort: 0 }, ar_approvals: { answers: {}, roles: [], level: 'manager', channels: ['bell', 'wa'], after: [], status: 'pending' }, ar_learned: { suggestion: {}, status: 'pending' }, ar_runs: { meta: {} }, ar_states: { step: 0, answers: {}, flags: {} },
};
const SERIAL: Record<string, 'int' | 'uuid'> = { design_events: 'int', designs: 'uuid', design_products: 'uuid', design_areas: 'uuid', design_assets: 'uuid', portal_requests: 'int', vendor_addresses: 'uuid', order_tracking_events: 'int', bosta_pickups: 'int', status_map: 'int', vendors: 'uuid', sub_orders: 'int', woo_webhook_events: 'int', woo_sync_log: 'int',
  vendor_rates: 'int', vendor_category_rates: 'int', activity_log: 'int', ai_runs: 'int', mkt_trends: 'int', mkt_rival_ads: 'int', image_imports: 'int', image_shares: 'int', shot_prompts: 'int',
  cs_customers: 'uuid', cs_contacts: 'int', cs_conversations: 'uuid', cs_messages: 'uuid', cs_channel_events: 'int', tickets: 'int', cs_templates: 'uuid', cs_quick_replies: 'uuid', cs_auto_rules: 'uuid', cs_auto_runs: 'int', ticket_events: 'int', hr_requests: 'int', hr_overtime: 'int', hr_meetings: 'int', inv_consolidations: 'uuid', acc_expenses: 'uuid', company_docs: 'uuid', cs_campaigns: 'uuid', cs_campaign_recipients: 'int', mkt_posts: 'int', mkt_suggestions: 'int', mkt_requests: 'int', mkt_video_jobs: 'int', alerts: 'int', notif_ext_out: 'int', mkt_agent_chats: 'uuid', mkt_agent_messages: 'int', ar_items: 'uuid', ar_approvals: 'uuid', ar_learned: 'uuid', ar_runs: 'int' };
const UNIQUE: Record<string, string[][]> = {
  design_products: [['id'], ['product_id']], designs: [['id'], ['token_hash'], ['order_item_id']], design_links: [['hash']], // 0330
  design_assets: [['id'], ['design_id', 'storage_path']], design_rate: [['key', 'action', 'window_at']], design_product_templates: [['design_product_id', 'template_id']], // 0331
  sf_products: [['product_id']], sf_variations: [['variation_id']], sf_terms: [['taxonomy', 'term_id', 'lang']],
  seller_voice: [['product_id', 'lang']], // 0316
  vendor_addresses: [['id'], ['bosta_id']], order_tracking: [['order_id']], order_tracking_events: [['id']], bosta_pickups: [['id']], status_map: [['id'], ['system_status']], vendors: [['id'], ['woo_vendor_id']], products: [['id']], orders: [['id']],
  sub_orders: [['id'], ['woo_order_id'], ['order_id', 'vendor_id']], order_items: [['id']],
  woo_webhook_events: [['id'], ['delivery_id']], woo_sync_log: [['id']], sync_state: [['key']], woo_states: [['code']],
  vendor_rates: [['id'], ['vendor_id', 'since']], vendor_category_rates: [['id'], ['vendor_id', 'woo_category_id', 'since']], woo_categories: [['id']], activity_log: [['id']],
  vendor_bank: [['vendor_id']], ai_runs: [['id']], settings: [['section']], ar_states: [['conversation_id']], image_imports: [['id']], image_shares: [['id']], magnific_oauth_states: [['state']], shot_prompts: [['id'], ['category', 'shot']],
  cs_customers: [['id'], ['phone']], cs_contacts: [['id'], ['platform', 'external_id']], cs_conversations: [['id'], ['channel', 'external_id']], cs_messages: [['id'], ['external_id']], cs_channels: [['id']],
  cs_oauth_states: [['state']], cs_channel_events: [['id']], cs_posts: [['id']], cs_wa_state: [['channel']], cs_campaigns: [['id']], cs_campaign_recipients: [['id'], ['campaign_id', 'customer_id']],
  cs_templates: [['id'], ['quick_key']], cs_quick_replies: [['id'], ['key']], cs_auto_rules: [['id']], cs_auto_runs: [['id'], ['rule_id', 'entity']], cs_carts: [['cart_id']], ticket_events: [['id']], // the live index on (rule_id, entity) is partial (result <> failed): the fake is stricter
  profiles: [['id'], ['email'], ['phone'], ['member_code']], roles: [['id']], hr_members: [['member_id']], mkt_posts: [['id'], ['platform', 'external_id']], mkt_ad_objects: [['platform', 'kind', 'id']], mkt_ad_stats: [['platform', 'level', 'object_id', 'day']],
  mkt_suggestions: [['id']], mkt_requests: [['id']], mkt_video_jobs: [['id']], alerts: [['id']], mkt_agent_chats: [['id']], mkt_agent_messages: [['id']], mkt_trends: [['id']], mkt_rival_ads: [['id'], ['ad_id']], price_scans: [['product_id']], site_checks: [['kind']], user_prefs: [['user_id', 'key']], ai_agent_state: [['id']],
  notif_ext_out: [['id']], alert_reads: [['alert_id', 'user_id']], alert_state: [['source_key', 'entity_id', 'target']], tickets: [['id']], hr_requests: [['id']], hr_overtime: [['id']], hr_meetings: [['id']], hr_payroll: [['month']], inv_consolidations: [['id']], acc_expenses: [['id']], company_docs: [['id']],
};
const NOT_NULL: Record<string, string[]> = {
  sf_products: ['product_id'], sf_variations: ['variation_id', 'product_id'], sf_terms: ['taxonomy', 'term_id', 'lang', 'name', 'slug'],
  seller_voice: ['product_id', 'lang', 'text_hash', 'voice', 'path', 'chars'], // 0316
  status_map: ['system_status'], vendors: ['name', 'aliases', 'status'], products: ['name'],
  orders: ['number', 'customer_name', 'status', 'confirm', 'deposit', 'total', 'placed_at'],
  order_items: ['order_id', 'name', 'qty', 'total', 'status', 'pulled', 'removed'], sub_orders: ['order_id'],
  woo_webhook_events: ['topic', 'status'], woo_sync_log: ['kind', 'result'], sync_state: ['value'], woo_states: ['code', 'name'],
  vendor_rates: ['vendor_id', 'rate', 'since'], vendor_category_rates: ['vendor_id', 'woo_category_id', 'since'], woo_categories: ['name'], activity_log: ['action'],
  cs_customers: ['name', 'created_from'], cs_contacts: ['customer_id', 'platform', 'external_id'], cs_conversations: ['seg', 'platform', 'channel', 'status'], cs_messages: ['conversation_id', 'kind', 'text'],
  cs_channels: ['name', 'audience', 'kind', 'status'], cs_oauth_states: ['verifier', 'channel', 'created_by'], cs_channel_events: ['object', 'status'],
  cs_templates: ['name', 'body'], cs_quick_replies: ['key', 'label', 'text'], cs_auto_rules: ['name', 'event', 'action'], cs_auto_runs: ['rule_id', 'entity', 'result'], cs_carts: ['cart_id', 'site_updated_at'], ticket_events: ['ticket_id', 'kind', 'actor_name', 'actor_role', 'text'],
  mkt_posts: ['kind', 'name', 'platform', 'day', 'time', 'how', 'status', 'src'], mkt_suggestions: ['kind', 'campaign_id', 'title'], mkt_requests: ['kind', 'title'], mkt_video_jobs: ['campaign_id', 'piece', 'kind', 'created_by'], alerts: ['kind', 'title'], notif_ext_out: ['rule_id', 'entity_id', 'ch', 'body', 'at'], // 0217: vendor_id or order_id mkt_trends: ['batch', 'title', 'source', 'url', 'kind'], mkt_rival_ads: ['ad_id', 'page_name', 'url'], price_scans: ['name'], mkt_agent_chats: ['member_id', 'agent', 'title'], mkt_agent_messages: ['chat_id', 'role'],
};
const CHECK: Record<string, Record<string, unknown[]>> = {
  seller_voice: { lang: ['ar', 'en'] }, // 0316
  mkt_trends: { kind: ['image', 'video', 'search'] }, // 0109 + 0175 (a Google Trends search)
  cs_customers: { created_from: ['orders', 'manual', 'import', 'channel'] }, cs_contacts: { platform: ['whatsapp', 'messenger', 'instagram', 'tiktok', 'facebook'] },
  cs_conversations: { seg: ['customers', 'vendors', 'comments', 'team'], platform: ['whatsapp', 'messenger', 'instagram', 'tiktok', 'facebook'], channel: ['wa1', 'wa2', 'wa3', 'wa4', 'wa5', 'wa6', 'wa7', 'wa12', 'messenger', 'instagram', 'tiktok', 'facebook'], status: ['جديدة', 'مستنية ردنا', 'مستنية العميل', 'مؤجلة', 'اتحلت'] },
  cs_messages: { kind: ['in', 'out', 'note', 'auto', 'event', 'gone'], delivery: [null, 'queued', 'sent', 'delivered', 'read', 'failed'], revoke_state: [null, 'queued', 'failed'] }, // external_id ≤ 1000 (0037)
  cs_auto_runs: { result: ['sent', 'held', 'skipped', 'failed', 'ticket', 'assigned', 'tagged'] }, cs_carts: { status: ['normal', 'completed', 'lost'] }, cs_auto_rules: { event: ['status', 'sub', 'first', 'afterhours', 'cart', 'transfer'], action: ['send', 'ticket', 'assign', 'tag'] },
  cs_channels: { status: ['disconnected', 'connected', 'error'], uses: ['alerts', 'auto', 'both', 'none'] }, cs_campaigns: { status: ['مسودة', 'مجدولة', 'شغالة', 'متوقفة', 'خلصت'] }, cs_campaign_recipients: { status: ['queued', 'sent', 'delivered', 'read', 'replied', 'ordered', 'failed', 'opted_out', 'skipped'] }, cs_oauth_states: { channel: ['messenger', 'instagram', 'ads_tiktok', 'ads_google', 'etsy', 'wa1', 'wa2', 'wa3', 'wa4', 'wa5', 'wa6', 'wa7'] }, cs_channel_events: { status: ['ok', 'ignored', 'error'] },
  vendors: { status: ['active', 'leave', 'inactive'] },
  woo_webhook_events: { status: ['ok', 'ignored', 'duplicate', 'error'] },
  woo_sync_log: { kind: ['webhook', 'sync', 'push', 'manual', 'cron'], direction: [null, 'in', 'out'], result: ['ok', 'error', 'conflict', 'skipped'] },
  ai_runs: { action: ['write', 'studio', 'image', 'marketing', 'assistant', 'voice'], source: [null, 'data', 'image', 'product', 'studio', 'tool', 'edit', 'import', 'campaign', 'template', 'post', 'buyer', 'video', 'chat', 'filter', 'agent', 'trends', 'research', 'voice'], status: ['pending', 'ok', 'refused', 'error', 'cap'] }, // image: 0025, import: 0026 (phase 5.4), buyer: 0053, video: 0054, assistant / chat / filter: 0059 (phase 12), agent: 0084, voice: 0316 (the action) and 0430 (the source)
  image_imports: { source: ['magnific'], status: ['pending', 'ok', 'partial', 'error'], target: [null, 'tool', 'studio', 'batch'], batch_type: [null, 'Simple', 'Variable'] },
  image_shares: { status: ['pending', 'sent', 'error'] },
  notif_ext_out: { ch: ['whatsapp', 'email'], result: [null, 'queued', 'sent', 'failed', 'no_contact', 'not_linked', 'off', 'stale', 'opted_out'] }, // 0213, 0217
  mkt_posts: { src: ['system', 'platform'], how: ['download', 'publish'], status: ['مجدول', 'اتنشر', 'فشل', 'اتحذف'], platform: ['انستجرام', 'فيسبوك', 'تيك توك'], kind: ['بوست', 'كاروسيل', 'ريل', 'ستوري'] },
};
// numeric checks of 0011 / 0014: rate 0–65, flat ≥ 0 (null passes)
const RANGE: Record<string, Record<string, [number, number]>> = {
  vendor_rates: { rate: [0, 65], flat: [0, Infinity] }, vendor_category_rates: { rate: [0, 65], flat: [0, Infinity], woo_category_id: [1, Infinity] },
};
// [column, referenced table, referenced column]
const FK: Record<string, [string, string, string][]> = {
  sf_products: [['product_id', 'products', 'id']], sf_variations: [['product_id', 'products', 'id']],
  orders: [['status', 'status_map', 'system_status']],
  products: [['vendor_id', 'vendors', 'id']],
  vendor_rates: [['vendor_id', 'vendors', 'id']], vendor_category_rates: [['vendor_id', 'vendors', 'id']], vendor_bank: [['vendor_id', 'vendors', 'id']],
  sub_orders: [['order_id', 'orders', 'id'], ['vendor_id', 'vendors', 'id']],
  order_items: [['order_id', 'orders', 'id'], ['sub_order_id', 'sub_orders', 'id'], ['vendor_id', 'vendors', 'id']],
};

const same = (a: unknown, b: unknown) => a !== null && a !== undefined && b !== null && b !== undefined && String(a) === String(b);
const clone = <T>(v: T): T => structuredClone(v);
const err = (code: string, message: string, details?: string): DbErr => ({ code, message, ...(details ? { details } : {}) });
const colsOf = (spec: string) => spec.split(',').map((c) => c.trim()).filter(Boolean);

export type Call = { table?: string; op: string; columns?: string; rows?: Row[]; patch?: Row; filters?: unknown[]; onConflict?: string; returning?: string | null; name?: string; args?: unknown; error?: DbErr | null };

export function fakeDb(seed: Record<string, Row[]> = {}, opts: { rpc?: Record<string, (args: any) => unknown>; fail?: (call: Call) => DbErr | null; storage?: Record<string, Uint8Array>; maxRows?: number; mirror?: boolean } = {}) {
  const tables: Record<string, Row[]> = Object.fromEntries(Object.keys(COLUMNS).map((t) => [t, []]));
  const calls: Call[] = [];
  let serial = 1000;

  let designNo = 1000; // designs.no is a sequence in the database (0330): every row gets its own number, never the same one twice
  function complete(table: string, row: Row): Row {
    const full: Row = Object.fromEntries(COLUMNS[table].map((c) => [c, null]));
    Object.assign(full, clone(DEFAULTS[table] ?? {}), clone(row));
    if (table === 'designs' && row.no == null) { designNo += 1; full.no = designNo; }
    if (SERIAL[table] && full.id == null) {
      serial += 1;
      full.id = SERIAL[table] === 'uuid' ? `00000000-0000-4000-8000-${String(serial).padStart(12, '0')}` : serial;
    }
    return full;
  }

  function validate(table: string, rows: Row[], all: Record<string, Row[]>): DbErr | null {
    for (const row of rows) {
      for (const c of NOT_NULL[table] ?? []) if (row[c] === null || row[c] === undefined) return err('23502', `null value in column "${c}" of relation "${table}" violates not-null constraint`, `Failing row contains (${Object.values(row).join(', ')})`);
      for (const [c, allowed] of Object.entries(CHECK[table] ?? {})) if (!allowed.includes(row[c] ?? null)) return err('23514', `new row for relation "${table}" violates check constraint "${table}_${c}_check"`);
      for (const [c, [lo, hi]] of Object.entries(RANGE[table] ?? {})) if (row[c] != null && (Number(row[c]) < lo || Number(row[c]) > hi)) return err('23514', `new row for relation "${table}" violates check constraint "${table}_${c}_check"`);
      for (const [c, ref, refCol] of FK[table] ?? []) {
        if (row[c] !== null && row[c] !== undefined && !all[ref].some((r) => same(r[refCol], row[c]))) return err('23503', `insert or update on table "${table}" violates foreign key constraint "${table}_${c}_fkey"`);
      }
    }
    for (const key of UNIQUE[table] ?? []) {
      const seen = new Set<string>();
      for (const row of all[table]) {
        if (key.some((c) => row[c] === null || row[c] === undefined)) continue;
        const k = key.map((c) => String(row[c])).join('|');
        if (seen.has(k)) return err('23505', `duplicate key value violates unique constraint "${table}_${key.join('_')}_key"`);
        seen.add(k);
      }
    }
    return null;
  }

  function checkColumns(table: string, names: string[]): DbErr | null {
    if (!COLUMNS[table] || (table.startsWith('sf_') && !opts.mirror)) return err('42P01', `relation "public.${table}" does not exist`);
    const bad = names.find((c) => c !== '*' && !COLUMNS[table].includes(c));
    return bad ? err('42703', `column "${bad}" of relation "${table}" does not exist`) : null;
  }

  // PostgREST's path into a json column («output->>path», «output->paths->>0»)
  const baseCol = (c: string) => String(c).split('->')[0];
  const cell = (row: any, col: string) => { const p = String(col).split(/->>?/); let v: any = row[p[0]]; for (const k of p.slice(1)) v = v == null ? undefined : v[/^\d+$/.test(k) ? Number(k) : k]; return v; };
  // two numbers as numbers (0284: a count under a cap; an id: '10000' < '9950' as text), anything else as text — ISO timestamps of one format
  const order = (a: unknown, b: unknown): number => (typeof a === 'number' && typeof b === 'number' ? a - b : String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0);
  function matches(row0: Row, filters: any[]): boolean {
    return filters.every(([kind, col, value]) => {
      const row: Row = typeof col === 'string' && col.includes('->') ? { [col]: cell(row0, col) } as Row : row0;
      if (kind === 'eq') return same(row[col], value);
      if (kind === 'in') return (value as unknown[]).some((v) => same(row[col], v));
      if (kind === 'is') return value === null ? row[col] === null || row[col] === undefined : row[col] === value;
      if (kind === 'not.in') return !String(value).replace(/^\(|\)$/g, '').split(',').some((v) => same(row[col], v.trim()));
      if (kind === 'gte') return row[col] != null && order(row[col], value) >= 0;
      if (kind === 'lte') return row[col] != null && order(row[col], value) <= 0;
      if (kind === 'gt') return row[col] != null && order(row[col], value) > 0;
      if (kind === 'lt') return row[col] != null && order(row[col], value) < 0;
      if (kind === 'neq') return !same(row[col], value);
      if (kind === 'not.null') return row[col] !== null && row[col] !== undefined;
      if (kind === 'overlaps') return Array.isArray(row[col]) && (value as unknown[]).some((v) => (row[col] as unknown[]).some((x) => same(x, v))); // 0294: any shared value
      if (kind === 'contains') return Array.isArray(row[col]) && (value as unknown[]).every((v) => (row[col] as unknown[]).some((x) => same(x, v))); // B4: an array column holds every value
      if (kind === 'like') return row[col] != null && new RegExp('^' + String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.') + '$', 's').test(String(row[col]));
      // «*» is PostgREST's own wildcard in a filter string (`or=(name.ilike.*x*)`), «%» supabase-js's
      if (kind === 'ilike') return row[col] != null && new RegExp('^' + String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%|\\\*/g, '.*').replace(/_/g, '.') + '$', 'is').test(String(row[col]));
      if (kind === 'or') return (value as any[]).some((f) => matches(row0, [f])); // PostgREST «or=(a.gte.x,b.eq.y)»
      throw new Error(`fakeDb: unsupported filter ${kind}`);
    });
  }

  const project = (rows: Row[], spec: string) => rows.map((r) => (spec.trim() === '*' ? clone(r) : Object.fromEntries(colsOf(spec).map((c) => (c.includes('->') ? [c.split(/->>?/).pop() as string, clone(c.split(/->>?/).slice(1).reduce((v: any, k) => (v == null ? null : v[k] ?? null), r[c.split('->')[0]]))] : [c, clone(r[c])])))));

  function run(q: any): { data: any; error: DbErr | null } {
    const call: Call = { table: q.table, op: q.op, ...(q.op === 'select' ? { columns: q.columns } : {}), filters: q.filters, ...(q.rows ? { rows: clone(q.rows) } : {}), ...(q.patch ? { patch: clone(q.patch) } : {}), ...(q.onConflict ? { onConflict: q.onConflict } : {}), returning: q.returning };
    calls.push(call);
    const done = (data: any, error: DbErr | null = null) => { call.error = error; return { data: error ? null : data, error }; };
    const injected = opts.fail?.(call);
    if (injected) return done(null, injected);
    const table = q.table as string;
    const names = [...(q.rows ?? []).flatMap((r: Row) => Object.keys(r)), ...Object.keys(q.patch ?? {}), ...q.filters.map((f: any) => (typeof f[1] === 'string' ? baseCol(f[1]) : f[1])),
      ...(q.op === 'select' ? colsOf(q.columns).map(baseCol) : []), ...(q.returning ? colsOf(q.returning) : []), ...(q.onConflict ? colsOf(q.onConflict) : [])];
    const colErr = checkColumns(table, names);
    if (colErr) return done(null, colErr);

    if (q.op === 'select') {
      let rows = tables[table].filter((r) => matches(r, q.filters));
      if (q.order) { rows = [...rows].sort((x, y) => (typeof x[q.order] === 'number' && typeof y[q.order] === 'number' ? x[q.order] - y[q.order] : String(x[q.order]).localeCompare(String(y[q.order])))); if (q.desc) rows.reverse(); }
      if (q.range) rows = rows.slice(q.range[0], q.range[1] + 1);
      if (opts.maxRows) rows = rows.slice(0, opts.maxRows); // the API's max rows (Supabase: 1000), opt-in
      return finish(done, project(rows, q.columns), q.single);
    }
    const next = clone(tables);
    let touched: Row[] = [];
    if (q.op === 'insert') {
      touched = q.rows.map((r: Row) => complete(table, r));
      next[table].push(...touched);
    } else if (q.op === 'upsert') {
      const key = colsOf(q.onConflict ?? 'id');
      const hit = new Set<Row>();
      for (const r of q.rows) {
        const found = next[table].find((x) => key.every((c) => r[c] != null && same(x[c], r[c]))); // nulls never conflict (Postgres)
        // Postgres forms the proposed tuple before `on conflict`: a not-null column without a default that is missing from the
        // upserted row fails even when the conflicting row carries it (seen live on vendors.name, 26 Oct)
        for (const c of NOT_NULL[table] ?? []) if ((!(c in r) && !(c in (DEFAULTS[table] ?? {}))) || r[c] === null) return done(null, err('23502', `null value in column "${c}" of relation "${table}" violates not-null constraint`));
        if (found && hit.has(found)) return done(null, err('21000', 'ON CONFLICT DO UPDATE command cannot affect row a second time'));
        if (found && q.ignore) continue; // on conflict do nothing: not touched, not returned
        if (found) { Object.assign(found, clone(r)); hit.add(found); touched.push(found); } else { const row = complete(table, r); next[table].push(row); hit.add(row); touched.push(row); }
      }
    } else if (q.op === 'update') {
      touched = next[table].filter((r) => matches(r, q.filters));
      for (const r of touched) Object.assign(r, clone(q.patch));
    } else if (q.op === 'delete') {
      next[table] = next[table].filter((r) => !matches(r, q.filters));
    }
    const bad = validate(table, touched, next);
    if (bad) return done(null, bad);
    for (const t of Object.keys(next)) tables[t] = next[t];
    return finish(done, q.returning ? project(touched, q.returning) : null, q.single);
  }

  function finish(done: (d: any, e?: DbErr | null) => any, data: any, single: string | null) {
    if (!single) return done(data);
    const rows = data ?? [];
    if (rows.length > 1 || (single === 'one' && rows.length !== 1)) return done(null, err('PGRST116', 'JSON object requested, multiple (or no) rows returned'));
    return done(rows[0] ?? null);
  }

  function from(table: string) {
    const q: any = { table, op: 'select', columns: '*', filters: [], returning: null, single: null, range: null };
    const b: any = {
      select(columns = '*') { if (q.op === 'select') q.columns = columns; else q.returning = columns; return b; },
      insert(rows: Row | Row[]) { q.op = 'insert'; q.rows = Array.isArray(rows) ? rows : [rows]; return b; },
      upsert(rows: Row | Row[], o: { onConflict?: string; ignoreDuplicates?: boolean } = {}) { q.op = 'upsert'; q.rows = Array.isArray(rows) ? rows : [rows]; q.onConflict = o.onConflict ?? 'id'; q.ignore = !!o.ignoreDuplicates; return b; },
      update(patch: Row) { q.op = 'update'; q.patch = patch; return b; },
      // B4: the one delete a function makes — a category gone from the site leaves the mirror (woo-sync category_delete)
      delete() { if (table !== 'woo_categories' && table !== 'woo_brands' && table !== 'vendors' && table !== 'vendor_addresses' && table !== 'design_assets' && table !== 'sf_variations' && table !== 'sf_terms') throw new Error('fakeDb: the functions must never delete'); q.op = 'delete'; return b; }, // 0331: an upload that was not a picture lets go of its own row
      eq(col: string, v: unknown) { q.filters.push(['eq', col, v]); return b; },
      in(col: string, v: unknown[]) { q.filters.push(['in', col, v]); return b; },
      is(col: string, v: unknown) { q.filters.push(['is', col, v]); return b; },
      gte(col: string, v: unknown) { q.filters.push(['gte', col, v]); return b; },
      lte(col: string, v: unknown) { q.filters.push(['lte', col, v]); return b; },
      gt(col: string, v: unknown) { q.filters.push(['gt', col, v]); return b; },
      lt(col: string, v: unknown) { q.filters.push(['lt', col, v]); return b; },
      neq(col: string, v: unknown) { q.filters.push(['neq', col, v]); return b; },
      ilike(col: string, v: unknown) { q.filters.push(['ilike', col, v]); return b; },
      like(col: string, v: unknown) { q.filters.push(['like', col, v]); return b; },
      contains(col: string, v: unknown[]) { q.filters.push(['contains', col, v]); return b; },
      overlaps(col: string, v: unknown[]) { q.filters.push(['overlaps', col, v]); return b; },
      // «a.gte.2026-…,b.is.null»: each part «column.operator.value» (the value may hold dots — an ISO time)
      or(expr: string) { q.filters.push(['or', null, String(expr).split(',').map((p) => { const m = /^([a-z_]+)\.([a-z]+)\.(.*)$/.exec(p.trim()); if (!m) throw new Error(`fakeDb: unsupported or part ${p}`);
        return [m[2], m[1], m[2] === 'is' && m[3] === 'null' ? null : m[3]]; })]); return b; },
      limit(n: number) { q.range = [0, n - 1]; return b; },
      not(col: string, op: string, v: unknown) { if (op === 'is' && v === null) { q.filters.push(['not.null', col, null]); return b; } if (op !== 'in') throw new Error(`fakeDb: unsupported not.${op}`); q.filters.push(['not.in', col, v]); return b; },
      range(a: number, z: number) { q.range = [a, z]; return b; },
      order(col: string, o: { ascending?: boolean } = {}) { q.order = col; q.desc = o.ascending === false; return b; },
      single() { q.single = 'one'; return b; },
      maybeSingle() { q.single = 'maybe'; return b; },
      then(ok: (v: any) => unknown, ko?: (e: unknown) => unknown) { return Promise.resolve().then(() => run(q)).then(ok, ko); },
    };
    return b;
  }

  // 0341: the cart's rows — one for each of the design's variants, written together under the design's own lock, and the rows of the
  // variants that are gone deleted. This mirrors the migration's function, so the tests read the same answers the database gives.
  function designCartRows(args: any) {
    const rows = tables.designs;
    const d = rows.find((r) => r.id === args.p_id && r.token_hash === args.p_hash);
    if (!d) return { ok: false, reason: 'design' };
    if (d.locked_at) return { ok: false, reason: 'locked' };
    const g = d.variant_group ?? d.id;
    const kept: unknown[] = [];
    const out: any[] = [];
    const at = new Date().toISOString();
    for (const one of (args.p_rows ?? []) as any[]) {
      if (one?.key == null) continue;
      let row = rows.find((r) => r.variant_group === g && r.variant_key === one.key && r.id !== d.id);
      if (!row) {
        row = complete('designs', { design_product_id: d.design_product_id, variation_id: one.variation ?? null, variant_group: g, variant_key: one.key,
          lang: d.lang, token_hash: one.hash, area_id: d.area_id, status: 'in_cart', doc: one.doc, doc_version: 1, confirmed_version: 1,
          confirmed_at: at, price: one.price ?? null, cart_at: at, lines: [] });
        rows.push(row);
      } else {
        row.doc = one.doc; row.doc_version = Number(row.doc_version) + 1; row.confirmed_version = row.doc_version;
        row.price = one.price ?? null; row.cart_at = at; row.status = 'in_cart';
      }
      kept.push(row.id);
      out.push({ id: row.id, key: one.key, price: row.price });
    }
    for (let i = rows.length - 1; i >= 0; i -= 1) {
      const r = rows[i];
      if (r.variant_group === g && r.id !== d.id && r.order_id == null && !kept.includes(r.id)) rows.splice(i, 1);
    }
    d.variant_group = g;
    return { ok: true, group: g, rows: out };
  }

  async function rpc(name: string, args: unknown = {}) {
    const call: Call = { op: 'rpc', name, args: clone(args) };
    calls.push(call);
    const fn = opts.rpc?.[name] ?? (name === 'design_cart_rows' ? designCartRows : undefined);
    if (!fn) { call.error = err('PGRST202', `Could not find the function public.${name}`); return { data: null, error: call.error }; }
    // a fake that throws an Error carrying a SQLSTATE `code` plays a database error (raise exception … using errcode); anything else is a test bug
    try { return { data: await fn(args), error: null }; } catch (e) { const code = (e as { code?: unknown })?.code; if (typeof code !== 'string') throw e; const hint = (e as { hint?: unknown })?.hint; call.error = { ...err(code, String((e as Error).message ?? code)), ...(typeof hint === 'string' ? { hint } : {}) }; return { data: null, error: call.error }; }
  }

  for (const [t, rows] of Object.entries(seed)) tables[t] = rows.map((r) => complete(t, r));
  const seeded = calls.length;
  return {
    from, rpc, calls,
    // phase 5.2: storage.from(bucket).download(path) over opts.storage ('bucket/path' → bytes); phase 5.4: upload(path, bytes, { contentType,
    // upsert }) writes there too (an existing path without upsert → the Storage API's 409 Duplicate), and a failing one via opts.fail
    storage: { from: (bucket: string) => ({
      download: async (path: string) => { calls.push({ op: 'download', table: bucket, args: { path } } as any); const b = opts.storage?.[`${bucket}/${path}`]; return b ? { data: new Blob([b as BlobPart]), error: null } : { data: null, error: { message: 'Object not found' } }; },
      // phase 5.4: a signed URL of an existing object (the fake host signed.test), none for a missing one
      // 0331 (the editor's photos): the one-file upload link the browser PUTs to
      createSignedUploadUrl: async (path: string) => { calls.push({ op: 'upload-sign', table: bucket, args: { path } } as any); return { data: { signedUrl: `https://signed.test/upload/${bucket}/${path}?token=u`, token: 'u', path }, error: null }; },
      createSignedUrl: async (path: string, seconds: number) => { calls.push({ op: 'sign', table: bucket, args: { path, seconds } } as any); return opts.storage?.[`${bucket}/${path}`] ? { data: { signedUrl: `https://signed.test/${bucket}/${path}?token=t` }, error: null } : { data: null, error: { message: 'Object not found' } }; },
      // 0333 (the eight): a file's own record in the bucket — its size — before anything is downloaded
      info: async (path: string) => { calls.push({ op: 'info', table: bucket, args: { path } } as any); const b = opts.storage?.[`${bucket}/${path}`]; return b ? { data: { name: path, size: b.length }, error: null } : { data: null, error: { message: 'Object not found' } }; },
      // «تخيّل» (24 Dec): many links in one call — a missing file answers its own error, like the real one
      createSignedUrls: async (paths: string[], seconds: number) => { calls.push({ op: 'signs', table: bucket, args: { paths, seconds } } as any); return { data: paths.map((path) => (opts.storage?.[`${bucket}/${path}`] ? { path, signedUrl: `https://signed.test/${bucket}/${path}?token=t`, error: null } : { path, signedUrl: '', error: 'Object not found' })), error: null }; },
      upload: async (path: string, body: Uint8Array | ArrayBuffer | Blob, o: { contentType?: string; upsert?: boolean } = {}) => {
        const call: Call = { op: 'upload', table: bucket, args: { path, contentType: o.contentType ?? null, upsert: !!o.upsert } };
        calls.push(call);
        const injected = opts.fail?.(call); if (injected) { call.error = injected; return { data: null, error: { message: injected.message } }; }
        if (!opts.storage) opts.storage = {};
        if (opts.storage[`${bucket}/${path}`] && !o.upsert) { call.error = err('409', 'The resource already exists'); return { data: null, error: { statusCode: '409', message: 'The resource already exists' } }; }
        opts.storage[`${bucket}/${path}`] = body instanceof Uint8Array ? body : new Uint8Array(body instanceof ArrayBuffer ? body : await (body as Blob).arrayBuffer());
        return { data: { path }, error: null };
      },
      // 4c2 (the sheets' day folders): list(prefix) = the names right under it — a folder for a deeper path, a file at its level
      list: async (prefix = '', _o: Record<string, unknown> = {}) => {
        calls.push({ op: 'list', table: bucket, args: { prefix } } as any);
        const pre = prefix ? prefix.replace(/\/$/, '') + '/' : ''; const names = new Set<string>();
        for (const k of Object.keys(opts.storage ?? {})) { if (!k.startsWith(bucket + '/' + pre)) continue; names.add(k.slice((bucket + '/' + pre).length).split('/')[0]); }
        return { data: [...names].map((name) => ({ name })), error: null };
      },
      // phase 5.4 (WebP): remove(paths) drops what exists and answers the names it dropped (a missing one is no error, as in Storage)
      remove: async (paths: string[]) => {
        calls.push({ op: 'remove', table: bucket, args: { paths } } as any);
        const gone = paths.filter((p) => opts.storage?.[`${bucket}/${p}`]);
        for (const p of gone) delete opts.storage![`${bucket}/${p}`];
        return { data: gone.map((name) => ({ name })), error: null };
      },
    }) },
    rows: (t: string): any[] => clone(tables[t]),
    row: (t: string, id: unknown, key = 'id'): any => clone(tables[t].find((r) => same(r[key], id)) ?? null),
    // a test's own hand taking a row out (what an admin's delete did between two runs) — the functions themselves never delete
    drop: (t: string, id: unknown, key = 'id'): void => { tables[t] = tables[t].filter((r) => !same(r[key], id)); },
    // a test's own hand changing a row while a function is between its read and its write (another writer, meanwhile)
    patch: (t: string, id: unknown, values: Row, key = 'id'): void => { const r = tables[t].find((x) => same(x[key], id)); if (r) Object.assign(r, values); },
    writes: (t?: string): any[] => calls.slice(seeded).filter((c) => ['insert', 'upsert', 'update'].includes(c.op) && (!t || c.table === t)),
  };
}

export type WooCall = { method: string; path: string; query: Record<string, string>; headers: Record<string, string>; body: any; timed: boolean; redirect?: string };
export type Reply = { status?: number; body?: unknown; text?: string; bytes?: Uint8Array; headers?: Record<string, string>; error?: Error };

export function fakeWoo(routes: Record<string, Reply | ((call: WooCall) => Reply | undefined)> = {}) {
  const calls: WooCall[] = [];
  const fetch = (input: string | URL | Request, init: RequestInit = {}) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
    const call: WooCall = {
      method: init.method ?? 'GET', path: url.pathname.replace(/^\/wp-json\//, ''), query: Object.fromEntries(url.searchParams),
      headers: Object.fromEntries(new Headers(init.headers).entries()), body: init.body instanceof Uint8Array ? { bytes: init.body.length } : init.body ? JSON.parse(String(init.body)) : undefined,
      timed: init.signal instanceof AbortSignal, redirect: init.redirect,
    };
    calls.push(call);
    const route = routes[`${call.method} ${call.path}`];
    const reply = typeof route === 'function' ? route(call) : route;
    if (!reply) return Promise.resolve(new Response(JSON.stringify({ code: 'rest_no_route', message: 'No route' }), { status: 404 }));
    if (reply.error) return Promise.reject(reply.error);
    return Promise.resolve(new Response((reply.bytes as BodyInit | undefined) ?? reply.text ?? JSON.stringify(reply.body ?? null), { status: reply.status ?? 200, headers: { 'content-type': 'application/json', ...reply.headers } })); // bytes: a file (an image)
  };
  return { fetch: fetch as typeof globalThis.fetch, calls };
}

// ---------------------------------------------------------------- fixtures (fake values only)

export const ENV: Record<string, string> = {
  SUPABASE_URL: 'https://proj.supabase.test', SUPABASE_ANON_KEY: 'anon-test-key', SUPABASE_SERVICE_ROLE_KEY: 'service-test-key',
  WOO_URL: 'https://woo.test', WOO_CK: 'ck_test_0001', WOO_CS: 'cs_test_0002', WOO_WEBHOOK_SECRET: 'test-secret',
};
export const WC_AUTH = 'Basic ' + btoa('ck_test_0001:cs_test_0002');
export const NOW = '2026-10-25T12:00:00.000Z';
export const PHONE = '01012345678';
/** an automatic message without its last line («— خدمة العملاء الذكية (رد آلي)» — AM-009): the tests read what the reply itself says; the line has its own test (cs-auto/auto_sign_test.ts) */
export const unsign = <T>(v: T): T => JSON.parse(JSON.stringify(v ?? null).replace(/\\n\\n— (?:خدمة العملاء الذكية \(رد آلي\)|Smart customer service \(an automatic reply\))(?=")/g, ''));


// The nine rows of 0007 as 0009 leaves them: «تم RTC» (sort 6) became «فشل» = failed, from_woo (sort 10) on the same row.
export const STATUS_MAP: Row[] = [
  ['قيد الانتظار', 'pending', 'both', 1], ['جاري التنفيذ', 'processing', 'both', 2], ['معلّق', 'on-hold', 'both', 3],
  ['جاهز للشحن', 'ready-shipping', 'both', 4], ['قيد الشحن', 'in-shipping', 'both', 5], ['فشل', 'failed', 'from_woo', 10],
  ['مكتمل', 'completed', 'both', 7], ['استرجاع', 'refunded', 'both', 8], ['ملغي', 'cancelled', 'both', 9],
].map(([system_status, woo_status, direction, sort], i) => ({ id: i + 1, system_status, woo_status, direction, sort }));

export const vendorId = (wooId: number) => `00000000-0000-4000-8000-${String(wooId).padStart(12, '0')}`;
export const vendorRow = (wooId: number, extra: Row = {}): Row => ({ id: vendorId(wooId), woo_vendor_id: wooId, name: `متجر ${wooId}`, ...extra });
const vendorMeta = (v: number) => [{ id: v, key: '_dokan_vendor_id', value: String(v) }];

/** A Woo parent order with two lines (makers 44 and 2376) and a customer phone. */
export function wooOrder(extra: Row = {}): Row {
  return {
    id: 1001, number: '1001', parent_id: 0, status: 'processing', currency: 'EGP', total: '450.00', created_via: 'checkout',
    date_created_gmt: '2026-10-20T10:00:00', date_modified_gmt: '2026-10-20T11:00:00',
    payment_method: 'cod', payment_method_title: 'الدفع عند الاستلام', customer_note: '',
    billing: { first_name: 'سلوى', last_name: 'زيتوني', phone: PHONE, email: 'rasha@example.test', city: 'القاهرة', address_1: 'شارع 9' },
    shipping: { first_name: 'سلوى', last_name: 'زيتوني', city: 'القاهرة', address_1: 'شارع 9', phone: '' },
    meta_data: [{ id: 7, key: 'bosta_customer_phone', value: PHONE }],
    line_items: [
      { id: 1, product_id: 501, name: 'كوباية', sku: 'CUP-1', quantity: 2, total: '200.00', meta_data: vendorMeta(44) },
      { id: 2, product_id: 502, name: 'شنطة', sku: 'BAG-1', quantity: 1, total: '250.00', meta_data: vendorMeta(2376) },
    ],
    ...extra,
  };
}

/** A Dokan sub-order of `parentId` for maker `vendor`. */
export function wooSub(id: number, parentId: number, vendor: number, extra: Row = {}): Row {
  return {
    id, number: String(id), parent_id: parentId, status: 'processing', currency: 'EGP', total: '200.00', created_via: 'dokan',
    date_created_gmt: '2026-10-20T10:00:05', date_modified_gmt: '2026-10-20T11:00:05',
    billing: { first_name: 'سلوى', phone: PHONE }, meta_data: vendorMeta(vendor), line_items: [{ id: id * 10, product_id: 501, quantity: 1, meta_data: [] }],
    ...extra,
  };
}

export const wooStore = (id: number, extra: Row = {}): Row => ({
  id, store_name: `Store ${id}`, enabled: true, phone: '01000000000', email: 'store@example.test', show_email: false,
  shop_url: `https://woo.test/store/${id}/`, registered: '2025-01-02 10:00:00', ...extra,
});

/** A dokan/v1/stores item with the whole phase-3.3 payload (the 37 fields' shapes; every value made up). */
export const wooStoreFull = (id: number, extra: Row = {}): Row => ({
  ...wooStore(id), first_name: 'Maker', last_name: `Owner ${id}`, featured: false, trusted: false, banner: `https://woo.test/b/${id}.jpg`, banner_id: 1,
  gravatar: `https://woo.test/g/${id}.jpg`, gravatar_id: 2, location: '', store_toc: '', toc_enabled: false, rating: { rating: '0', count: 0 },
  address: { street_1: `شارع ${id}`, street_2: '', city: 'القاهرة', state: 'EG-01', zip: '', country: 'EG' },
  social: { fb: `https://fb.test/${id}`, instagram: '', twitter: '', youtube: '', linkedin: '', pinterest: '', threads: '', flickr: '' },
  payment: { bank: { ac_name: 'x', ac_number: '1', ac_type: '', bank_name: '', bank_addr: '', iban: 'EG00TEST', swift: '', routing_number: '' }, paypal: { email: 'p@example.test' } },
  withdraw_options: [], active_payment_methods: { bank: {} }, admin_commission_type: 'fixed', admin_commission: '30', admin_additional_fee: '',
  admin_category_commission: [], ...extra,
});

export function wooProduct(id: number, vendor: number | null, extra: Row = {}): Row {
  return {
    id, name: `منتج ${id}`, sku: `SKU-${id}`, status: 'publish', type: 'simple', price: '120', regular_price: '150',
    date_modified_gmt: '2026-10-21T09:00:00', permalink: `https://woo.test/p/${id}`,
    images: [{ id: 1, src: `https://woo.test/img/${id}-a.jpg` }, { id: 2, src: `https://woo.test/img/${id}-b.jpg` }],
    ...(vendor === null ? {} : { store: { id: vendor, name: 'Owner Name', shop_name: `Store ${vendor}`, address: { street_1: 'x' } } }),
    ...extra,
  };
}

/** Base64(HMAC-SHA256(body, secret)) — the X-WC-Webhook-Signature value. */
export async function sign(body: string | Uint8Array, secret: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, typeof body === 'string' ? enc.encode(body) : (body as BufferSource)));
  return btoa(String.fromCharCode(...mac));
}

/** Every text written to woo_sync_log.detail / woo_webhook_events.error, for "no secret, no phone" checks. */
export const writtenText = (db: ReturnType<typeof fakeDb>) => JSON.stringify([db.rows('woo_sync_log'), db.rows('woo_webhook_events')]);
