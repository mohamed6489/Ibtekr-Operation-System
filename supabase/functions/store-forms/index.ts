// store-forms — الـ Worker بينده بالتوقيع (SF-029 §4 · SF-030). `verify_jwt = false` والتوقيع هو الباب.
// الأفعال: `count` (عدّ الـ 404) و`form` (رسالة من فورم الموقع).
import { createClient } from 'npm:@supabase/supabase-js@2.118.0';
import { handle } from './handle.js';

const env = (k: string) => (Deno.env.get(k) || '').trim();

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response(JSON.stringify({ error: 'method' }), { status: 405 });
  const body = await req.json().catch(() => ({}));
  const cl = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
  const deps = {
    secret: env('STORE_DOOR_SECRET'),
    add: async (rows: unknown) => {
      const { data, error } = await cl.rpc('shop_missing_add', { p_rows: rows });
      if (error) throw new Error(error.message);
      return data;
    },
    take: async (name: string, lang: string, fields: unknown, mark: string) => {
      const { data, error } = await cl.rpc('shop_form_take', {
        p_name: name,
        p_lang: lang,
        p_fields: fields,
        p_mark: mark,
      });
      if (error) throw new Error(error.message);
      return data as number;
    },
    log: (line: string) => console.log('store-forms', line),
  };
  const out = await handle(deps, { headers: req.headers, body }) as { status: number; body: Record<string, unknown> };
  if (out.status !== 200) console.log('store-forms', out.status, out.body.error);
  return new Response(JSON.stringify(out.body), {
    status: out.status,
    headers: { 'content-type': 'application/json' },
  });
});
