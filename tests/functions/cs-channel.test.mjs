import { test } from 'node:test'; import assert from 'node:assert/strict';
import {
  SCOPES, PUBLISH_SCOPES, SUBSCRIBED_FIELDS, authUrl, attachmentsOf, attachmentText, messageText, parseWebhook, commentThreadId, statusAfterIn, profileName, profileHandle, pagesOf, publicPages,
  graphErrorCode, graphPath, sendBody, privateReplyBody, hideBody, DEFAULT_NAME, permissionsOf, tokenlessCount, mergePages, businessIdsOf,
} from '../../supabase/functions/_shared/cs-channel.js';
// The Meta channel's pure part (phase 6.2): the dialog url, the attachments' labels, the webhook normalisation (messages, echoes,
// receipts, comments on Facebook and Instagram), the pages list, the error codes and the Graph addresses.

const REDIRECT = 'https://operation-system.ibtekr.club/meta-callback.html';

test('authUrl: the Facebook dialog with the app, the redirect, the state and the nine permissions (or a configuration)', () => {
  const u = new URL(authUrl('123', REDIRECT, 'st_' + 'x'.repeat(40)));
  assert.equal(u.origin + u.pathname, 'https://www.facebook.com/v21.0/dialog/oauth');
  assert.equal(u.searchParams.get('client_id'), '123'); assert.equal(u.searchParams.get('redirect_uri'), REDIRECT); assert.equal(u.searchParams.get('state'), 'st_' + 'x'.repeat(40));
  assert.deepEqual(u.searchParams.get('scope').split(','), SCOPES.concat(PUBLISH_SCOPES)); // 9.5.2: marketing's publishing and numbers too
  assert.deepEqual(PUBLISH_SCOPES, ['pages_manage_posts', 'instagram_content_publish', 'read_insights', 'instagram_manage_insights']);
  assert.ok(SCOPES.includes('pages_messaging') && SCOPES.includes('pages_read_user_content') && SCOPES.length === 10 && SCOPES.includes('business_management') && SCOPES.includes('instagram_manage_messages') && SCOPES.includes('instagram_manage_comments') && SCOPES.includes('pages_manage_engagement'));
  const c = new URL(authUrl('123', REDIRECT, 's'.repeat(40), '987654321'));
  assert.equal(c.searchParams.get('config_id'), '987654321'); assert.equal(c.searchParams.get('override_default_response_type'), 'true');
  assert.equal(c.searchParams.get('scope'), null, 'a configuration replaces the scopes'); assert.equal(c.searchParams.get('response_type'), 'code');
  assert.ok(SUBSCRIBED_FIELDS.includes('messages') && SUBSCRIBED_FIELDS.includes('message_echoes') && SUBSCRIBED_FIELDS.includes('feed'));
});

test('attachments: type + https url only, labels in Arabic, the inbox text falls back to the labels then «[رسالة]»', () => {
  const list = attachmentsOf([{ type: 'image', payload: { url: 'https://cdn.fbsbx.com/a.jpg' } }, { type: 'image', payload: { url: 'http://x/a.jpg' } }, { type: 'audio', payload: {} }, 'junk', { type: 'file', payload: { url: 'https://cdn/f.pdf', title: 'f.pdf' } }]);
  assert.deepEqual(list, [{ type: 'image', url: 'https://cdn.fbsbx.com/a.jpg', title: null }, { type: 'image', url: null, title: null }, { type: 'audio', url: null, title: null }, { type: 'file', url: 'https://cdn/f.pdf', title: 'f.pdf' }]);
  assert.equal(attachmentText(list), '[صورة] [رسالة صوتية] [ملف]');
  assert.equal(messageText('  أهلاً  ', list), 'أهلاً'); assert.equal(messageText('', list), '[صورة] [رسالة صوتية] [ملف]'); assert.equal(messageText('', []), '[رسالة]');
  assert.equal(messageText('x'.repeat(5000), []).length, 4000);
  assert.deepEqual(attachmentsOf(null), []);
});

test('parseWebhook: a Messenger delivery — a customer message, an echo of the page, a delivery and a read receipt, a postback ignored', () => {
  const body = { object: 'page', entry: [{ id: '111', time: 1762000000000, messaging: [
    { sender: { id: '900' }, recipient: { id: '111' }, timestamp: 1762000001000, message: { mid: 'm.1', text: 'الأوردر فين؟', attachments: [{ type: 'image', payload: { url: 'https://cdn/x.jpg' } }] } },
    { sender: { id: '111' }, recipient: { id: '900' }, timestamp: 1762000002000, message: { mid: 'm.2', text: 'في الطريق', is_echo: true, app_id: 5 } },
    { sender: { id: '900' }, recipient: { id: '111' }, timestamp: 1762000003000, delivery: { mids: ['m.2'], watermark: 1762000002500 } },
    { sender: { id: '900' }, recipient: { id: '111' }, timestamp: 1762000004000, read: { watermark: 1762000003500 } },
    { sender: { id: '900' }, recipient: { id: '111' }, postback: { payload: 'GET_STARTED' } },
    { sender: { id: 'bad id!' }, recipient: { id: '111' }, message: { mid: 'm.3', text: 'x' } },
  ] }] };
  const p = parseWebhook(body);
  assert.equal(p.platform, 'messenger'); assert.equal(p.entries.length, 1); assert.equal(p.entries[0].id, '111');
  const ev = p.entries[0].events;
  assert.deepEqual(ev[0], { type: 'message', platform: 'messenger', pageId: '111', userId: '900', mid: 'm.1', text: 'الأوردر فين؟', attachments: [{ type: 'image', url: 'https://cdn/x.jpg', title: null }], at: 1762000001000, echo: false, replyTo: null, deleted: false, unsupported: false });
  assert.deepEqual(ev[1], { type: 'message', platform: 'messenger', pageId: '111', userId: '900', mid: 'm.2', text: 'في الطريق', attachments: [], at: 1762000002000, echo: true, replyTo: null, deleted: false, unsupported: false });
  assert.deepEqual(ev[2], { type: 'delivery', platform: 'messenger', pageId: '111', userId: '900', watermark: 1762000002500, mids: ['m.2'] });
  assert.deepEqual(ev[3], { type: 'read', platform: 'messenger', pageId: '111', userId: '900', watermark: 1762000003500 });
  assert.deepEqual(ev[4], { type: 'other', field: 'postback' });
  assert.deepEqual(ev[5], { type: 'other', field: 'bad_id' }, 'a sender id outside the id shape is counted, never written'); assert.equal(ev.length, 6);
  assert.equal(parseWebhook({ object: 'user', entry: [] }), null); assert.equal(parseWebhook(null), null); assert.equal(parseWebhook({ object: 'page' }), null);
});

test('parseWebhook: Instagram DMs (seconds timestamps) and comments; Facebook feed comments (add / edited / remove), the page\'s own reply, other fields', () => {
  const ig = parseWebhook({ object: 'instagram', entry: [{ id: '777', time: 1762000000, messaging: [{ sender: { id: '55' }, recipient: { id: '777' }, timestamp: 1762000001, message: { mid: 'ig.1', attachments: [{ type: 'story_mention', payload: { url: 'https://cdn/s.jpg' } }] } }],
    changes: [{ field: 'comments', value: { id: 'c9', text: 'بكام؟', from: { id: '55', username: 'noha_h' }, media: { id: 'med1', media_product_type: 'FEED' }, parent_id: null } }, { field: 'mentions', value: {} }] }] });
  assert.equal(ig.platform, 'instagram');
  const e = ig.entries[0].events;
  assert.deepEqual(e[0], { type: 'message', platform: 'instagram', pageId: '777', userId: '55', mid: 'ig.1', text: '[ذكر في ستوري]', attachments: [{ type: 'story_mention', url: 'https://cdn/s.jpg', title: null }], at: 1762000001000, echo: false, replyTo: null, deleted: false, unsupported: false });
  assert.deepEqual(e[1], { type: 'comment', platform: 'instagram', pageId: '777', commentId: 'c9', postId: 'med1', parentId: null, fromId: '55', fromName: '@noha_h', text: 'بكام؟', at: 1762000000000, removed: false, edited: false });
  assert.deepEqual(e[2], { type: 'other', field: 'mentions' });
  const fb = parseWebhook({ object: 'page', entry: [{ id: '111', time: 1762000000, changes: [
    { field: 'feed', value: { item: 'comment', verb: 'add', comment_id: '111_c1', post_id: '111_p1', parent_id: '111_p1', from: { id: '42', name: 'Noha H' }, message: 'السعر؟', created_time: 1762000005 } },
    { field: 'feed', value: { item: 'comment', verb: 'add', comment_id: '111_c2', post_id: '111_p1', parent_id: '111_c1', from: { id: '111', name: 'Ibtekr Club' }, message: 'اتفضلي ع الخاص', created_time: 1762000006 } },
    { field: 'feed', value: { item: 'comment', verb: 'edited', comment_id: '111_c1', post_id: '111_p1', from: { id: '42', name: 'Noha H' }, message: 'السعر كام؟' } },
    { field: 'feed', value: { item: 'comment', verb: 'remove', comment_id: '111_c1', post_id: '111_p1', from: { id: '42' } } },
    { field: 'feed', value: { item: 'reaction', verb: 'add', post_id: '111_p1' } }, { field: 'feed', value: { item: 'comment', verb: 'hide', comment_id: '111_c1' } }, { field: 'ratings', value: {} }] }] });
  const f = fb.entries[0].events;
  assert.deepEqual(f[0], { type: 'comment', platform: 'facebook', pageId: '111', commentId: '111_c1', postId: '111_p1', parentId: '111_p1', fromId: '42', fromName: 'Noha H', text: 'السعر؟', at: 1762000005000, removed: false, edited: false });
  assert.equal(f[1].fromId, '111'); assert.equal(f[1].parentId, '111_c1');
  assert.deepEqual([f[2].edited, f[2].text, f[2].at], [true, 'السعر كام؟', 1762000000000]);
  assert.deepEqual([f[3].removed, f[3].text], [true, '']);
  assert.deepEqual(f.slice(4), [{ type: 'other', field: 'feed' }, { type: 'other', field: 'feed' }, { type: 'other', field: 'ratings' }]);
  assert.equal(commentThreadId('111_p1', '42'), '111_p1:42'); assert.equal(commentThreadId('p', null), 'p:anon');
  assert.equal(statusAfterIn(null), 'جديدة'); assert.equal(statusAfterIn('اتحلت'), 'مستنية ردنا'); assert.equal(statusAfterIn('جديدة'), 'مستنية ردنا');
});

test('profiles, pages, error codes, addresses and bodies', () => {
  assert.equal(profileName({ first_name: 'Noha', last_name: 'Hassan' }), 'Noha Hassan'); assert.equal(profileName({ name: 'نهى' }), 'نهى'); assert.equal(profileName({ username: 'noha' }), '@noha'); assert.equal(profileName({}), null); assert.equal(profileName(null), null);
  assert.equal(profileHandle({ username: 'noha' }), '@noha'); assert.equal(profileHandle({}), null);
  assert.deepEqual(DEFAULT_NAME, { messenger: 'عميل ماسنجر', instagram: 'عميل إنستجرام' });
  const pages = pagesOf({ data: [{ id: '111', name: 'Ibtekr Club', access_token: 'EAAB'.repeat(10), instagram_business_account: { id: '777', username: 'ibtekr.club' } }, { id: '222', name: 'Other', access_token: 'EAAC'.repeat(10) }, { id: '333', name: 'no token' }, 'junk'] });
  assert.deepEqual(pages, [{ id: '111', name: 'Ibtekr Club', token: 'EAAB'.repeat(10), ig: { id: '777', username: 'ibtekr.club' } }, { id: '222', name: 'Other', token: 'EAAC'.repeat(10), ig: null }]);
  assert.deepEqual(publicPages(pages), [{ id: '111', name: 'Ibtekr Club', ig: { id: '777', username: 'ibtekr.club' } }, { id: '222', name: 'Other', ig: null }]);
  assert.ok(!JSON.stringify(publicPages(pages)).includes('EAAB'), 'no token in the public list');
  assert.deepEqual(pagesOf(null), []);
  assert.equal(graphErrorCode({ error: { code: 10, error_subcode: 2018278, message: 'outside window' } }), 'graph_10:2018278'); assert.equal(graphErrorCode({ error: { code: 190 } }), 'graph_190'); assert.equal(graphErrorCode({}), 'graph_error');
  assert.equal(graphPath.send(), 'https://graph.facebook.com/v21.0/me/messages');
  assert.equal(graphPath.commentReply('c1', 'facebook'), 'https://graph.facebook.com/v21.0/c1/comments'); assert.equal(graphPath.commentReply('c1', 'instagram'), 'https://graph.facebook.com/v21.0/c1/replies');
  assert.equal(graphPath.profile('55', 'instagram'), 'https://graph.facebook.com/v21.0/55?fields=name,username'); assert.ok(graphPath.profile('55', 'messenger').endsWith('?fields=first_name,last_name,name'));
  assert.ok(graphPath.accounts().includes('instagram_business_account{id,username}'));
  assert.ok(graphPath.tokenExchange('1', REDIRECT, 'code-1').endsWith('&client_secret=')); assert.ok(graphPath.longLived('1').includes('grant_type=fb_exchange_token'));
  assert.deepEqual(sendBody('900', 'أهلاً'), { recipient: { id: '900' }, messaging_type: 'RESPONSE', message: { text: 'أهلاً' } });
  assert.deepEqual(privateReplyBody('c1', 'أهلاً'), { recipient: { comment_id: 'c1' }, message: { text: 'أهلاً' } });
  assert.deepEqual(hideBody('facebook'), { is_hidden: true }); assert.deepEqual(hideBody('instagram'), { hide: true });
});

test('the no-pages diagnosis: tokenless pages counted, permissions granted / declined / missing (business_management never required), merged pages once each, business ids', () => {
  assert.equal(tokenlessCount({ data: [{ id: '111', name: 'A' }, { id: '222', access_token: 'EAAB'.repeat(10) }, 'x'] }), 1); assert.equal(tokenlessCount(null), 0);
  const p = permissionsOf({ data: [{ permission: 'pages_show_list', status: 'granted' }, { permission: 'pages_messaging', status: 'declined' }, { permission: 'business_management', status: 'declined' }] });
  assert.deepEqual(p.granted, ['pages_show_list']); assert.deepEqual(p.declined, ['pages_messaging', 'business_management']);
  assert.ok(p.missing.includes('pages_messaging') && !p.missing.includes('pages_show_list') && !p.missing.includes('business_management')); assert.equal(p.missing.length, 8);
  assert.deepEqual(mergePages([{ id: '1', name: 'a' }], [{ id: '1', name: 'b' }, { id: '2', name: 'c' }]).map((x) => x.name), ['a', 'c']);
  assert.deepEqual(businessIdsOf({ data: [{ id: '5005' }, { id: 'bad id' }, 'x'] }), ['5005']);
  assert.ok(graphPath.businessPages('5005', 'owned').includes('/5005/owned_pages?') && graphPath.businessPages('5005', 'client').includes('/5005/client_pages?'));
});

test('a message id longer than 80 characters (88 live) is kept whole, never cut; an id with a space is dropped', () => {
  const MID = 'm_IL1l' + 'x'.repeat(72) + 'TKyfHPYcxg';
  const p = parseWebhook({ object: 'page', entry: [{ id: '111', time: 1762000000000, messaging: [
    { sender: { id: '111' }, recipient: { id: '900' }, timestamp: 1762000001000, message: { mid: MID, text: 'x', is_echo: true } },
    { sender: { id: '900' }, recipient: { id: '111' }, timestamp: 1762000002000, delivery: { mids: [MID], watermark: 1762000001500 } },
    { sender: { id: '900' }, recipient: { id: '111' }, message: { mid: 'bad mid', text: 'y' } }] }] });
  const ev = p.entries[0].events;
  assert.equal(ev[0].mid, MID); assert.equal(ev[0].mid.length, 88); assert.deepEqual(ev[1].mids, [MID]); assert.deepEqual(ev[2], { type: 'other', field: 'bad_id' }); assert.equal(ev.length, 3);
});

test('decision 19: a caption cut at 300 never splits an emoji (a lone half makes Postgres refuse the JSON body); stray halves dropped', async () => {
  const m = await import('../../supabase/functions/_shared/cs-channel.js');
  const long = 'أ'.repeat(299) + '🪑🪑';
  const p = m.postOf({ id: '1_2', message: long, permalink_url: 'https://www.facebook.com/x', created_time: '2026-11-04T05:41:05+0000' }, 'facebook');
  assert.equal(Array.from(p.caption).length, 300);
  assert.ok(!/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/.test(p.caption), 'no lone high surrogate');
  assert.doesNotThrow(() => JSON.parse(JSON.stringify(p)));
  assert.equal(m.cut('ab\uD83Dcd', 10), 'abcd');
  assert.equal(m.cut('🪑🪑🪑', 2), '🪑🪑');
  assert.equal(p.posted_at, '2026-11-04T05:41:05.000Z');
});

// phase 13 T3 (decision 6): our attachment through the Send API
import { attachmentBody, attachmentKind } from '../../supabase/functions/_shared/cs-channel.js';
test('attachmentKind / attachmentBody: images and PDF files by a signed link, anything else refused', () => {
  assert.equal(attachmentKind('image/png'), 'image'); assert.equal(attachmentKind('application/pdf'), 'file'); assert.equal(attachmentKind('audio/webm'), null);
  assert.deepEqual(attachmentBody('900', 'image', 'https://s.test/a?token=1'), { recipient: { id: '900' }, messaging_type: 'RESPONSE', message: { attachment: { type: 'image', payload: { url: 'https://s.test/a?token=1', is_reusable: false } } } });
});

// 29 Nov (Safwat — the comments of the last 30 days, the bulk delete): the window, the deep read's pages and cursors, the delete targets
import { KEEP_DAYS, PULL_WINDOW_MS, DEEP_CAPS, pulledComments, nextPageUrl, moreCommentsOf, deleteTargetsOf, goneCode, GRAPH } from '../../supabase/functions/_shared/cs-channel.js';
test('the comments window is 30 days; a comment read twice (the minute\'s read and the deep one) comes once, oldest first', () => {
  assert.equal(KEEP_DAYS, 30); assert.equal(PULL_WINDOW_MS, 30 * 864e5);
  const now = Date.parse('2026-11-29T12:00:00Z'); const iso = (d) => new Date(now - d * 864e5).toISOString().replace('.000Z', '+0000');
  const post = { id: '111_9', comments: { data: [{ id: '9_1', created_time: iso(29), message: 'جوه الشهر' }, { id: '9_2', created_time: iso(31), message: 'برّه الشهر' }] } };
  const ev = pulledComments({ data: [post, post] }, null, '111', now - PULL_WINDOW_MS, DEEP_CAPS);
  assert.deepEqual(ev.map((e) => e.commentId), ['9_1']);
  const many = { id: '111_8', comments: { data: Array.from({ length: 150 }, (_, i) => ({ id: '8_' + i, created_time: iso(1), message: 'x' })) } };
  assert.equal(pulledComments({ data: [many] }, null, '111', now - PULL_WINDOW_MS).length, 100, 'the minute\'s read: 100 a post');
  assert.equal(pulledComments({ data: [many] }, null, '111', now - PULL_WINDOW_MS, DEEP_CAPS).length, 150, 'the deep read: more');
});
test('nextPageUrl: Meta\'s next link without its token, on our version; a link to another host or an odd path is no next page', () => {
  const next = nextPageUrl({ paging: { next: 'https://graph.facebook.com/v19.0/111/feed?fields=id&limit=25&until=1700000000&__paging_token=abc&access_token=SECRET' } });
  assert.ok(next.startsWith(GRAPH + '/111/feed?'), next);
  assert.ok(!next.includes('SECRET') && !next.includes('access_token'), 'the token never in the url');
  assert.ok(next.includes('until=1700000000') && next.includes('__paging_token=abc'));
  assert.equal(nextPageUrl({ paging: { next: 'https://evil.test/v19.0/111/feed?x=1' } }), null);
  assert.equal(nextPageUrl({ paging: { next: 'http://graph.facebook.com/v19.0/111/feed' } }), null);
  assert.equal(nextPageUrl({ paging: { next: 'https://graph.facebook.com/v19.0/../me/accounts' } }), null);
  assert.equal(nextPageUrl({ paging: {} }), null); assert.equal(nextPageUrl(null), null);
});
test('moreCommentsOf: a full first page still inside the window gives its cursor; a short page or one reaching past the window does not', () => {
  const since = Date.parse('2026-11-01T00:00:00Z');
  const page = (n, at, after = 'QVFIUz') => ({ comments: { data: Array.from({ length: n }, (_, i) => ({ id: 'c' + i, created_time: at })), paging: { cursors: { after } } } });
  assert.equal(moreCommentsOf(page(100, '2026-11-20T00:00:00+0000'), since, 100), 'QVFIUz');
  assert.equal(moreCommentsOf(page(99, '2026-11-20T00:00:00+0000'), since, 100), null, 'a short page is the last');
  assert.equal(moreCommentsOf(page(100, '2026-10-20T00:00:00+0000'), since, 100), null, 'the window\'s start reached');
  assert.equal(moreCommentsOf(page(100, '2026-11-20T00:00:00+0000', 'bad cursor!'), since, 100), null, 'an odd cursor is none');
  assert.equal(moreCommentsOf({}, since, 100), null);
});
test('deleteTargetsOf: the customer\'s comments, then the page\'s own replies; a private reply (a DM), notes and odd ids left out', () => {
  const rows = [
    { kind: 'in', external_id: '9_1', meta: {} }, { kind: 'in', external_id: '9_1', meta: {} }, { kind: 'in', external_id: '1801_2', meta: {} },
    { kind: 'out', external_id: '9_3', meta: { reply_to_comment: '9_1' } }, { kind: 'out', external_id: '9_4', meta: { echo: true } },
    { kind: 'out', external_id: 'm_abc', meta: { private: true } }, { kind: 'out', external_id: '9_5', meta: { private: true } },
    { kind: 'out', external_id: null, meta: {} }, { kind: 'note', external_id: null, meta: {} }, { kind: 'event', external_id: '9_9', meta: {} },
  ];
  assert.deepEqual(deleteTargetsOf(rows), { theirs: ['9_1', '1801_2'], ours: ['9_3', '9_4'] });
  assert.deepEqual(deleteTargetsOf(null), { theirs: [], ours: [] });
  assert.equal(goneCode('graph_100:33', 400), true); assert.equal(goneCode('graph_x', 404), true);
  assert.equal(goneCode('graph_200', 403), false); assert.equal(goneCode('graph_100', 400), false);
});
test('graphPath (29 Nov): the deep feed asks for the window, the posts by id, a post\'s next comments by cursor, a comment\'s delete', () => {
  const f = new URL(graphPath.feedDeep('111', 1700000000.7));
  assert.equal(f.searchParams.get('since'), '1700000000'); assert.equal(f.searchParams.get('limit'), '25');
  assert.ok(f.searchParams.get('fields').includes('comments.filter(stream).order(reverse_chronological).limit(100)'));
  const b = new URL(graphPath.byIds(['111_1', '111_2'], 'facebook'));
  assert.equal(b.pathname, '/v21.0/'); assert.equal(b.searchParams.get('ids'), '111_1,111_2');
  assert.ok(new URL(graphPath.byIds(['1801'], 'instagram')).searchParams.get('fields').startsWith('comments.limit(50){'));
  assert.equal(new URL(graphPath.postComments('111_1', 'QV/FIU=')).searchParams.get('after'), 'QV/FIU=');
  assert.equal(graphPath.commentDelete('9_1'), GRAPH + '/9_1');
});

// 29 Nov — the Instagram DMs probe (docs/superpowers/plans/2026-11-29-cs-phase-2.md decision 6): read-only addresses, a reduced answer
import { igProbeOf, graphPath as GP } from '../../supabase/functions/_shared/cs-channel.js';
test('igProbeOf: the app\'s «instagram» subscription (with «messages», to our callback — a yes / no, never the address), the conversations\' count or code, the last delivery', () => {
  const ours = 'https://proj.supabase.co/functions/v1/cs-channel';
  const subs = { data: [{ object: 'page', callback_url: 'https://elsewhere.example/hook', active: true, fields: [{ name: 'messages' }] },
    { object: 'instagram', callback_url: ours + '/', active: true, fields: [{ name: 'messages', version: 'v21.0' }, { name: 'comments' }] }] };
  assert.deepEqual(igProbeOf(subs, null, { data: [{ id: 't1' }] }, null, '2026-11-20T10:00:00Z', ours.toUpperCase()),
    { app: { subscribed: true, messages: true, fields: ['messages', 'comments'], callback_ok: true }, conversations: { ok: true, count: 1 }, last_at: '2026-11-20T10:00:00Z' });
  // the page object's «messages» is not Instagram's; another callback; an inactive one
  assert.deepEqual(igProbeOf({ data: [subs.data[0]] }, null, null, 'graph_10', null, ours).app, { subscribed: false, messages: false, fields: [], callback_ok: null });
  assert.equal(igProbeOf({ data: [{ ...subs.data[1], callback_url: 'https://other.example/x' }] }, null, null, null, null, ours).app.callback_ok, false);
  assert.equal(igProbeOf({ data: [{ ...subs.data[1], active: false }] }, null, null, null, null, ours).app.subscribed, false);
  assert.deepEqual(igProbeOf(null, 'not_configured', null, 'graph_10', '', ours), { app: { error: 'not_configured' }, conversations: { error: 'graph_10' }, last_at: null });
  assert.ok(!JSON.stringify(igProbeOf(subs, null, null, null, null, ours)).includes('elsewhere'), 'no address in the answer');
  // the addresses: the app's subscriptions, the page's Instagram conversations (one, the ids and dates only)
  assert.equal(GP.appSubscriptions('123'), GRAPH + '/123/subscriptions');
  assert.equal(GP.igConvProbe('111'), GRAPH + '/111/conversations?platform=instagram&fields=id,updated_time&limit=1');
});

// 30 Nov — the Instagram DMs pull (docs/superpowers/plans/2026-11-30-ig-dms-pull.md): the Conversations API's page → the webhook's events
import { igDmEvents, igDmAttachments, DM_FRESH_MS, DM_AUTO_MS } from '../../supabase/functions/_shared/cs-channel.js';
test('igDmEvents: the latest conversations first, each one\'s messages oldest first; the page\'s own message an echo to the other side; history past 24 hours; a hidden person counted, never guessed', () => {
  const now = Date.parse('2026-11-30T12:00:00Z'); const ago = (m) => new Date(now - m * 60000).toISOString().replace('.000Z', '+0000');
  const IG = { id: '777', username: 'ibtekr.club' };
  const page = { data: [
    { id: 'c1', updated_time: ago(2), messages: { data: [
      { id: 'mid_c1_3', created_time: ago(2), from: { username: 'Ibtekr.Club', id: '999' }, to: { data: [{ username: 'noha_h', id: '501' }] }, message: 'أهلا بيكي' }, // the page by its username
      { id: 'mid_c1_2', created_time: ago(5), from: { username: 'noha_h', id: '501' }, to: { data: [{ username: 'ibtekr.club', id: '777' }] }, message: 'بكام الكرسي؟' },
      { id: 'mid_c1_1', created_time: ago(60 * 30), from: { username: 'noha_h', id: '501' }, to: { data: [{ username: 'ibtekr.club', id: '777' }] }, message: 'مساء الخير' },
    ] } },
    { id: 'c2', updated_time: ago(60 * 24 * 3), messages: { data: [
      { id: 'mid_c2_1', created_time: ago(60 * 24 * 3), from: { id: '777', username: 'ibtekr.club' }, to: { data: [{ id: '502', username: 'ali' }] }, message: 'تمام' },
      { id: 'mid_c2_0', created_time: ago(60 * 24 * 40), from: { id: '502', username: 'ali' }, message: 'قديم أوي' }, // past the window
      { id: 'mid_c2_x', created_time: ago(60 * 24 * 3), from: { username: 'someone' }, message: 'من غير id' }, // Graph hides the person
    ] } },
    { id: 'c3', updated_time: ago(60 * 24 * 50), messages: { data: [{ id: 'mid_c3', created_time: ago(60 * 24 * 50), from: { id: '503' }, message: 'x' }] } },
  ] };
  const r = igDmEvents(page, IG, { sinceMs: now - 31 * 86400000, windowMs: now - 30 * 86400000, nowMs: now });
  assert.equal(r.reached, true, 'c3 is older than the window: the rest of the list is older still');
  assert.equal(r.convs, 2); assert.equal(r.hidden, 1); assert.equal(r.newest, now - 2 * 60000);
  assert.deepEqual(r.events.map((e) => [e.mid, e.userId, e.echo, e.history, e.handle]), [
    ['mid_c1_1', '501', false, true, '@noha_h'], ['mid_c1_2', '501', false, false, '@noha_h'], ['mid_c1_3', '501', true, false, '@noha_h'],
    ['mid_c2_1', '502', true, true, '@ali'],
  ]);
  const e = r.events[1];
  assert.deepEqual([e.type, e.platform, e.pageId, e.text, e.pulled, e.replyTo, e.unsupported], ['message', 'instagram', '777', 'بكام الكرسي؟', true, null, false]);
  // a short window: the first conversation older than sinceMs stops the read
  const short = igDmEvents(page, IG, { sinceMs: now - 10 * 60000, windowMs: now - 30 * 86400000, nowMs: now });
  assert.deepEqual([short.reached, short.convs, short.events.length], [true, 1, 3]);
  assert.deepEqual(igDmEvents(null, IG, { sinceMs: 0, windowMs: 0, nowMs: now }), { events: [], newest: 0, reached: false, convs: 0, hidden: 0 });
  assert.equal(DM_FRESH_MS, 24 * 3600000); assert.equal(DM_AUTO_MS, 10 * 60000);
});
test('igDmAttachments: images / videos / audio / files, a shared post and a story → the webhook\'s shape, https links only', () => {
  const m = { attachments: { data: [
    { mime_type: 'image/jpeg', name: 'a.jpg', image_data: { url: 'https://lookaside.fbsbx.com/ig_messaging_cdn/?asset_id=1' } },
    { mime_type: 'video/mp4', video_data: { url: 'https://lookaside.fbsbx.com/v.mp4' } },
    { mime_type: 'audio/mpeg', file_url: 'https://cdn.fbsbx.com/a.mp3' },
    { mime_type: 'application/pdf', name: 'فاتورة.pdf', file_url: 'http://insecure.test/f.pdf' },
  ] }, shares: { data: [{ link: 'https://www.instagram.com/p/xyz/' }] }, story: { mention: { link: 'https://lookaside.fbsbx.com/story', id: '9' } } };
  assert.deepEqual(igDmAttachments(m), [
    { type: 'image', url: 'https://lookaside.fbsbx.com/ig_messaging_cdn/?asset_id=1', title: 'a.jpg' },
    { type: 'video', url: 'https://lookaside.fbsbx.com/v.mp4', title: null },
    { type: 'audio', url: 'https://cdn.fbsbx.com/a.mp3', title: null },
    { type: 'file', url: null, title: 'فاتورة.pdf' },
    { type: 'share', url: 'https://www.instagram.com/p/xyz/', title: null },
    { type: 'story_mention', url: 'https://lookaside.fbsbx.com/story', title: null },
  ]);
  assert.deepEqual(igDmAttachments({ story: { reply_to: { link: 'https://x.test/s' } } }), [{ type: 'story_reply', url: 'https://x.test/s', title: null }]);
  assert.deepEqual(igDmAttachments(null), []);
  // a message with an attachment and no text → its label
  const ev = igDmEvents({ data: [{ id: 'c', updated_time: '2026-11-30T11:59:00+0000', messages: { data: [{ id: 'mid_p', created_time: '2026-11-30T11:59:00+0000', from: { id: '501' }, attachments: { data: [{ mime_type: 'image/png', image_data: { url: 'https://lookaside.fbsbx.com/p' } }] } }] } }] },
    { id: '777' }, { sinceMs: 0, windowMs: 0, nowMs: Date.parse('2026-11-30T12:00:00Z') }).events[0];
  assert.deepEqual([ev.text, ev.attachments[0].type], ['[صورة]', 'image']);
});
test('graphPath.igDms: the page\'s Instagram conversations with their latest 20 messages, the full fields or the basic ones; the next page by its cursor, never the token', () => {
  assert.equal(GP.igDms('111'), GRAPH + '/111/conversations?platform=instagram&fields=id,updated_time,messages.limit(20){id,created_time,from,to,message,is_unsupported,attachments{mime_type,name,file_url,image_data,video_data},shares{link},story}&limit=10');
  assert.equal(GP.igDms('111', false), GRAPH + '/111/conversations?platform=instagram&fields=id,updated_time,messages.limit(20){id,created_time,from,to,message}&limit=10');
  const next = nextPageUrl({ paging: { next: 'https://graph.facebook.com/v21.0/111/conversations?platform=instagram&limit=25&after=QVFI&access_token=SECRET' } });
  assert.ok(next.startsWith(GRAPH + '/111/conversations?') && next.includes('after=QVFI') && next.includes('platform=instagram') && !next.includes('SECRET'));
  assert.equal(nextPageUrl({ paging: { next: 'https://graph.facebook.com/v21.0/111/messages?after=x' } }), null, 'only the edges the pulls page');
});
