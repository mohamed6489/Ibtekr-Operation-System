-- 0484_shop_block_checks: a page's blocks, checked in the database the way the browser checks them (SF-023 §2 · 23.4 ·
-- 23.6). `shop_field_bad` (0470) has no case for the `blocks` type, so **every page document was refused with
-- `en.blocks: not-a-type`** — the panel could not save a page at all. This adds the case, and the check behind it reads
-- `shop_blocks` (0483, written by tools/storefront/shapes.mjs from storefront/lib/doc-shapes.js), so a block's fields are
-- written down once.

/**
 * One page's blocks: a list of at most forty, each an object whose `kind` is a block we have a shape for, its other keys
 * checked against that block's own fields — the same walk `IBDocShapes.blocksBad` does in the browser. A block that is
 * not ours is `unknown-block`; a field the block does not have is `unknown`; a value of the wrong type is the type's word.
 */
create or replace function public.shop_blocks_bad(p_val jsonb, p_path text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  i int;
  b jsonb;
  spec jsonb;
  k text;
  bad jsonb;
  fields jsonb;
begin
  if p_val is null then return null; end if;
  if jsonb_typeof(p_val) <> 'array' then
    return jsonb_build_object('path', p_path, 'why', 'not-a-list');
  end if;
  if jsonb_array_length(p_val) > 40 then
    return jsonb_build_object('path', p_path, 'why', 'too-many');
  end if;
  for i in 0 .. jsonb_array_length(p_val) - 1 loop
    b := p_val -> i;
    if jsonb_typeof(b) <> 'object' then
      return jsonb_build_object('path', p_path || '[' || i || ']', 'why', 'not-an-object');
    end if;
    select f.fields into spec from public.shop_blocks f where f.kind = b ->> 'kind';
    if spec is null then
      return jsonb_build_object('path', p_path || '[' || i || '].kind', 'why', 'unknown-block');
    end if;
    -- `hide` is the one key every block may carry and no block's shape lists: where it shows
    for k in select jsonb_object_keys(b) loop
      if k not in ('kind', 'hide') and not (spec ? k) then
        return jsonb_build_object('path', p_path || '[' || i || '].' || k, 'why', 'unknown');
      end if;
    end loop;
    if b ? 'hide' and (b ->> 'hide') not in ('none', 'mobile', 'desktop') then
      return jsonb_build_object('path', p_path || '[' || i || '].hide', 'why', 'not-a-choice');
    end if;
    bad := public.shop_obj_bad(spec, b - 'kind' - 'hide', p_path || '[' || i || ']');
    if bad is not null then return bad; end if;
  end loop;
  return null;
end $$;

revoke all on function public.shop_blocks_bad(jsonb, text) from public, anon, authenticated;
