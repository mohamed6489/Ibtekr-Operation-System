// store-events — الباب اللي الطابور بينده: `X-Sync-Secret` قبل أي قراية، وبعده `mail` (وبعدها `ads` في SF-028).
// نفس شكل باقي الدوال: `Deno.serve` + `_shared/supabase.js` للقاعدة، والرد JSON دايماً.
import { createClient } from 'npm:@supabase/supabase-js@2.118.0';
import { handle } from './handle.js';
import { mailAct } from './acts/mail.js';
import { mailSend } from '../_shared/mail-send.js';
import { build, wordsFor as mailWordsFor } from '../_shared/store-mail.js';
import * as adsBuild from '../_shared/store-ads.js';
import { adsAct } from './acts/ads.js';
import { adsSend } from '../_shared/ads-send.js';

const env = (k: string) => (Deno.env.get(k) || '').trim();

const db = () =>
  createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });

/** القراية اللي الفعل محتاجها: صفوف الطابور، والأوردر بإيميله، والكلمات. */
function bookFor(cl: ReturnType<typeof db>) {
  return {
    take: async (what: string, most: number) => {
      const { data, error } = await cl.rpc('shop_out_take', { p_what: what, p_most: most });
      if (error) throw new Error(error.message);
      return data || [];
    },
    order: async (id: number) => {
      // قراية واحدة من الداتابيز: رقم الأوردر، العنوان، الحالة، المفتاح، اللغة، والأوردر نفسه (shop_mail_book)
      const { data, error } = await cl.rpc('shop_mail_book', { p_order: id });
      if (error) throw new Error(error.message);
      if (!data) return null;
      // النوع جاي جاهز من نفس الدالة اللي التريجر بيناديها — مفيش خريطة تانية هنا
      return data as Record<string, unknown>;
    },
    done: async (id: number, state: string, why: string | null) => {
      const { data, error } = await cl.rpc('shop_out_done', { p_id: id, p_state: state, p_why: why });
      if (error) throw new Error(error.message);
      return data;
    },
  };
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response(JSON.stringify({ error: 'method' }), { status: 405 });
  const body = await req.json().catch(() => ({}));
  const cl = db();
  const deps = {
    secret: env('SYNC_SECRET'),
    ads: async (o: { most?: number }) =>
      adsAct({
        db: {
          takeEvents: async (most: number) => {
            const { data, error } = await cl.rpc('shop_event_take', { p_most: most });
            if (error) throw new Error(error.message);
            return data || [];
          },
          eventOrder: async (id: number) => {
            const { data, error } = await cl.rpc('shop_ads_book', { p_order: id });
            if (error) throw new Error(error.message);
            return data || null;
          },
          doneEvent: async (id: number, state: string, why: string | null) => {
            const { data, error } = await cl.rpc('shop_event_done', { p_id: id, p_state: state, p_why: why });
            if (error) throw new Error(error.message);
            return data;
          },
        },
        send: adsSend,
        build: adsBuild,
        site: env('SITE'),
        lang: 'ar',
        token: { meta: env('META_CAPI'), tiktok: env('TIKTOK_EVENTS'), ga4: env('GA4_SECRET') },
      }, o),
    mail: async (o: { what?: string; most?: number }) => {
      // الكلام من مستند «إيميلات الأوردر» اللي على الهوا: كل نوع ليه موضوعه وجملته وزراره ومفتاحه
      const { data } = await cl.from('shop_docs').select('live').eq('kind', 'mails').eq('key', '').maybeSingle();
      // نفس wordsFor اللي الشاشة بتعاين بيها — دالة واحدة في store-mail.js، مش نسختين
      const doc = (data && data.live) || {};
      const wordsFor = (kind: string, lang: string) => mailWordsFor(doc, kind, lang);
      return mailAct({
        db: bookFor(cl),
        send: mailSend,
        build,
        site: env('SITE'),
        words: {},
        wordsFor,
        lang: 'ar',
        resendKey: env('RESEND_KEY'),
        from: env('RESEND_FROM'),
        replyTo: env('CONTACT_EMAIL'),
      }, o);
    },
  };
  const out = (await handle(deps, { headers: Object.fromEntries(req.headers), body })) as {
    status: number;
    body: Record<string, unknown>;
  };
  // الـlog: رقم الصف والنتيجة بس — مفيش إيميل ولا اسم (27.5)
  if (out.status !== 200) console.log('store-events', out.status, out.body.error);
  return new Response(JSON.stringify(out.body), {
    status: out.status,
    headers: { 'content-type': 'application/json' },
  });
});
