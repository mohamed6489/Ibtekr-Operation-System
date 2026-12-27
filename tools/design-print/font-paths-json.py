# P7: the page's own font, as data — one JSON per font that gives outlines, so the engraving file can carry the words as paths.
#
# The trial (arabic-paths.py) proved the three steps against the browser: the letter's joined form, the right-to-left order, and lam +
# alef as one letter. This writes what the page needs to do the same three steps in JavaScript: for each Arabic letter and each of its
# four forms, the outline and the advance, and the lam-alef ligature. The page then composes a word itself — no font at print time, and
# no shaper in the page either, because the shapes are already here.
#
# Only the fonts that pass go through here (Cairo, Lalezar, Amiri). The other three have no joined forms in their cmap and their GSUB
# needs substitutions this tool does not read; their engraving file is the black-and-white picture the plan names as the fallback.
#
#     python3 tools/design-print/font-paths-json.py --font design/fonts/cairo-5.3.1-arabic.woff2 --weight 700 --family Cairo \
#         --out design/fonts/paths/cairo.json
import io, json, os, sys
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.misc.transform import Transform
from fontTools.varLib.instancer import instantiateVariableFont

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
def load():
    """The module's own readers: the presentation-form table and the font's GSUB, shared with the trial so the two cannot disagree."""
    import importlib.util
    spec = importlib.util.spec_from_file_location('arabic_paths', os.path.join(HERE, 'arabic-paths.py'))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


# the letters the page can print, and the eight presentation forms lam + alef is made of. The rest of the presentation forms block is
# a second copy of the same letters — including it doubled Cairo's data to 1.2 MB for a phone to download, so it is not here.
ARABIC = list(range(0x0620, 0x06FF)) + list(range(0xFEF5, 0xFEFD))
FORMS = ('isolated', 'final', 'initial', 'medial')
TAG = {'isolated': 'isol', 'final': 'fina', 'initial': 'init', 'medial': 'medi'}
ALEFS = {0x0622: '0622', 0x0623: '0623', 0x0625: '0625', 0x0627: '0627'}


def main():
    argv = sys.argv[1:]

    def arg(name, default=None):
        if name in argv:
            i = argv.index(name)
            v = argv[i + 1]
            del argv[i:i + 2]
            return v
        return default

    font_path = arg('--font')
    weight = int(arg('--weight', '400'))
    family = arg('--family')
    out = arg('--out')
    if not (font_path and family and out):
        sys.exit('--font, --family and --out are required')
    m = load()
    font = TTFont(io.BytesIO(open(font_path, 'rb').read()))
    if 'fvar' in font:
        font = instantiateVariableFont(font, {'wght': weight})
    upem = font['head'].unitsPerEm
    cmap, gs, order = font.getBestCmap(), font.getGlyphSet(), font.getGlyphOrder()
    forms = m.table()
    single, ligs, multi = m.gsub(font)

    def path_of(name):
        if name not in gs:
            return None
        # the font's own units are whole numbers: printing them without decimals is the same outline in a fraction of the bytes, and
        # the page composes at whatever size it needs anyway
        pen = SVGPathPen(gs, ntos=lambda v: str(int(round(v))))
        gs[name].draw(TransformPen(pen, Transform(1, 0, 0, -1, 0, 0)))
        d = pen.getCommands()
        if not d:
            return None
        return {'d': d, 'adv': round(gs[name].width, 2)}

    def cands(g):
        # a font may key its joined forms on a variant of the letter («kaf-ar.isol») rather than the letter the cmap gives
        return [g + '.isol', g, g + '.init']

    def pieces(g, form):
        # one letter can be several glyphs (a body and a mark): the font says so in a multiple substitution
        tag = TAG[form]
        for c in cands(g):
            seq = multi.get(tag, {}).get(c)
            if seq:
                return list(seq)
            j = single.get(tag, {}).get(c)
            if j:
                return [j]
        return []

    data = {'family': family, 'weight': weight, 'upem': upem, 'file': os.path.basename(font_path), 'letters': {}, 'ligs': {}}
    for cp in ARABIC:
        base = cmap.get(cp)
        if not base:
            continue
        entry = {}
        for form in FORMS:
            seq = pieces(base, form) or [base]
            glyphs = [p for p in (path_of(g) for g in seq) if p]
            if glyphs:
                entry[form] = glyphs
        if entry:
            data['letters'][f'{cp:04X}'] = entry
    # lam + alef, as one letter: the ligature is keyed on the lam's own joined glyph and the alef, in the lam's two forms
    lam = cmap.get(0x0644)
    if lam:
        for alef_cp, alef_key in ALEFS.items():
            alef = cmap.get(alef_cp)
            if not alef:
                continue
            found = {}
            for form in ('isolated', 'final'):
                first = pieces(lam, form)
                first = first[0] if first else lam
                for key in (first, lam):
                    hit = None
                    for comps, lig in (ligs.get(key) or []):
                        if comps and comps[0] == alef:
                            hit = path_of(lig)
                            break
                    if hit:
                        found[form] = hit
                        break
            if found:
                data['ligs'][f'0644+{alef_key}'] = found
    os.makedirs(os.path.dirname(out) or '.', exist_ok=True)
    with open(out, 'w', encoding='utf-8') as fh:
        json.dump(data, fh, ensure_ascii=False, separators=(',', ':'))
    print(f'{family} {weight}: {len(data["letters"])} letters, {len(data["ligs"])} ligatures, {os.path.getsize(out)} bytes → {out}', file=sys.stderr)


if __name__ == '__main__':
    main()
