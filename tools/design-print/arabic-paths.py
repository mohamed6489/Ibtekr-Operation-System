# P7's first step (PLAN section 7): Arabic to SVG paths, tried on two words before any of the print files is built.
#
# The print file has to be font-independent — a printer without our font must still print the customer's words — and it has to keep
# the letters joined and in the right order. This reads the page's own font file, shapes two words with the font's own joined forms,
# and writes their outlines as an SVG of paths plus a PNG to look at. It answers the question the plan asks first; it is not the
# runtime yet.
import io, json, sys, unicodedata
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.misc.transform import Transform
from fontTools.varLib.instancer import instantiateVariableFont

FONT = 'design/fonts/cairo-5.3.1-arabic.woff2'
WEIGHT = 700
FORMS = {'ISOLATED': 'isolated', 'FINAL': 'final', 'INITIAL': 'initial', 'MEDIAL': 'medial'}


def table():
    """base letter name -> {form: codepoint} from the Unicode names of the presentation forms."""
    base = {}
    for cp in range(0x0600, 0x0700):
        try:
            n = unicodedata.name(chr(cp))
        except ValueError:
            continue
        if n.startswith('ARABIC LETTER '):
            base[n] = cp
    forms = {}
    for cp in range(0xFE70, 0xFF00):
        try:
            n = unicodedata.name(chr(cp))
        except ValueError:
            continue
        if not n.endswith(' FORM'):
            continue
        form = FORMS.get(n.split()[-2])
        letter = n[:-len(' ' + n.split()[-2] + ' FORM')]
        if form and letter in base:
            forms.setdefault(base[letter], {})[form] = cp
    return forms


def gsub(font):
    """The font's own joined forms, from its GSUB: {feature: {base glyph: joined glyph}} and the ligatures it makes.
    Half the page's fonts carry no presentation forms in their cmap at all (Aref Ruqaa, Reem Kufi, Marhey): their joined letters exist
    only as substitutions, so the letters have to come from here or they come out unjoined."""
    if 'GSUB' not in font:
        return {}, {}, {}
    t = font['GSUB'].table
    feats = {}
    for fr in t.FeatureList.FeatureRecord:
        feats.setdefault(fr.FeatureTag, []).extend(fr.Feature.LookupListIndex)
    single, ligs, multi = {}, {}, {}
    for tag in ('init', 'medi', 'fina', 'isol'):
        m = {}
        for li in feats.get(tag, []):
            lk = t.LookupList.Lookup[li]
            for st in lk.SubTable:
                if lk.LookupType == 7:  # an extension: the real lookup is inside
                    st, kind = st.ExtSubTable, st.ExtensionLookupType
                else:
                    kind = lk.LookupType
                if kind == 2:  # a letter that becomes several glyphs: the joined body and its own mark
                    for g, seq in (getattr(st, 'mapping', None) or {}).items():
                        multi.setdefault(tag, {})[g] = list(seq)
                    continue
                if kind != 1:
                    continue
                if getattr(st, 'Format', None) == 1:
                    # format 1 is a delta over glyph ids
                    for g in st.Coverage.glyphs:
                        gid = font.getGlyphID(g) + st.DeltaGlyphID
                        if 0 <= gid < len(font.getGlyphOrder()):
                            m[g] = font.getGlyphOrder()[gid]
                elif hasattr(st, 'Substitute'):
                    for g, sub in zip(st.Coverage.glyphs, st.Substitute):
                        m[g] = sub
        single[tag] = m
    # the ligatures (lam + alef, and whatever else the font joins into one glyph)
    for tag in ('rlig', 'liga'):
        for li in feats.get(tag, []):
            lk = t.LookupList.Lookup[li]
            for st in lk.SubTable:
                kind = lk.LookupType
                if kind == 7:
                    st, kind = st.ExtSubTable, st.ExtensionLookupType
                if kind != 4:
                    continue
                for first, ls in st.ligatures.items():
                    for lig in ls:
                        ligs.setdefault(first, []).append((tuple(lig.Component), lig.LigGlyph))
    return single, ligs, multi


def shape(word, forms):
    """The word's letters, each in the form its neighbours give it, with lam-alef made one letter. Returns codepoints, right to left."""
    out, i = [], 0
    chars = [ord(c) for c in word]
    while i < len(chars):
        c = chars[i]
        # lam + alef is one joined letter of its own (U+FEFB / U+FEFA)
        if c == 0x0644 and i + 1 < len(chars) and chars[i + 1] in (0x0622, 0x0623, 0x0625, 0x0627):
            # the joined letter has two forms: alone, or joined to the letter before it (its own left side never joins)
            prev_joins = bool(out and out[-1]['joins_next'])
            pair = 'FE' + ('FB' if chars[i + 1] == 0x0627 else 'F9')
            cp = int(pair, 16) if prev_joins else int(pair, 16) - 1   # …FC is the final form of …FB, …FA of …F9
            out.append({'base': cp, 'joins_next': False, 'joins_prev': True})
            i += 2
            continue
        f = forms.get(c, {})
        out.append({'base': c, 'joins_next': 'initial' in f, 'joins_prev': 'final' in f})
        i += 1
    # the form of each letter: it joins the letter before it (to its right) and the letter after it
    for k, o in enumerate(out):
        prev = out[k - 1] if k else None
        nxt = out[k + 1] if k + 1 < len(out) else None
        joined_prev = bool(prev and prev['joins_next'])
        joined_next = bool(nxt and nxt['joins_prev'] and o['joins_next'])
        o['form'] = 'medial' if joined_prev and joined_next else 'initial' if joined_next else 'final' if joined_prev else 'isolated'
        # the codepoint to draw: the letter's own joined form, and the plain letter when the font has no such form in its cmap
        f = forms.get(o['base'], {})
        o['cp'] = f.get(o['form'], o['base'])
    return out


def glyphs_for(word, forms, cmap, single, ligs, order, multi=None):
    """The word as glyphs, in the order it is written, each in the form its neighbours give it.
    The joined letter comes from the font's GSUB when it has one (single[form][base]), then from its own joined-form codepoint, and the
    letter itself when it has neither — an Arabic letter alone is drawn as its isolated shape."""
    letters = shape(word, forms)
    multi = multi or {}
    # a font may key its joined forms on a variant of the letter («kaf-ar.isol») rather than the letter the cmap gives («kaf-ar»)
    def cands(g):
        return [g + '.isol', g, g + '.init']

    tag = {'isolated': 'isol', 'final': 'fina', 'initial': 'init', 'medial': 'medi'}
    def pieces(g, form):
        # one letter can be several glyphs (a body and a mark): the font says so in a multiple substitution
        form = tag.get(form, form)
        for c in cands(g):
            seq = multi.get(form, {}).get(c)
            if seq:
                return list(seq)
            j = single.get(form, {}).get(c)
            if j:
                return [j]
        return []
    out = []
    k = 0
    while k < len(letters):
        o = letters[k]
        base = cmap.get(o['base'])
        nxt = letters[k + 1] if k + 1 < len(letters) else None
        # lam + alef, when the font makes it one letter: the ligature is keyed on the lam's joined form and its alef
        if nxt is not None and o['base'] == 0x0644 and nxt['base'] in (0x0622, 0x0623, 0x0625, 0x0627, 0xFEF5, 0xFEFB, 0xFEF7):
            alef = cmap.get({0xFEF5: 0x0622, 0xFEFB: 0x0627, 0xFEF7: 0x0623}.get(nxt['base'], 0x0627))
            for first in (joined(base, o['form']), base):
                for comps, lig in (ligs.get(first) or []):
                    if comps and alef and comps[0] == alef:
                        out.append(lig)
                        k += 2
                        break
                else:
                    continue
                break
            else:
                pass
            if out and out[-1] == lig:
                continue
        seq = pieces(base, o['form']) or ([cmap.get(o['cp'])] if o.get('cp') and cmap.get(o['cp']) else []) or [base]
        out.extend([g for g in seq if g])
        k += 1
    return out


def main():
    global FONT, WEIGHT
    argv = sys.argv[1:]
    if '--font' in argv:      # the page has six fonts; each one has to be tried the same way
        i = argv.index('--font'); FONT = argv[i + 1]; del argv[i:i + 2]
    if '--weight' in argv:
        i = argv.index('--weight'); WEIGHT = int(argv[i + 1]); del argv[i:i + 2]
    if '--out' in argv:
        i = argv.index('--out'); OUT = argv[i + 1]; del argv[i:i + 2]
    else:
        OUT = 'tools/design-print/arabic-paths.trial.svg'
    font = TTFont(io.BytesIO(open(FONT, 'rb').read()))
    # the page's fonts are variable (weight on an axis): the print file takes the weight the page shows, not the font's default
    if 'fvar' in font:
        font = instantiateVariableFont(font, {'wght': WEIGHT})
    upem = font['head'].unitsPerEm
    cmap, gs = font.getBestCmap(), font.getGlyphSet()
    order = font.getGlyphOrder()
    forms = table()
    single, ligs, multi = gsub(font)
    words = argv or ['كل', 'سنة']
    size = 200  # the trial's own size, in the SVG's units
    paths, x = [], 0.0
    built = []
    for wi, word in enumerate(words):
        names = glyphs_for(word, forms, cmap, single, ligs, order, multi)
        glyphs = []
        for gname in names:
            pen = SVGPathPen(gs)
            # the glyph is drawn with its baseline at y=0 and y growing down, the way SVG does
            gs[gname].draw(TransformPen(pen, Transform(1, 0, 0, -1, 0, 0)))
            glyphs.append({'d': pen.getCommands(), 'adv': gs[gname].width})
        # right to left: the first letter of the word is the rightmost
        width = sum(g['adv'] for g in glyphs)
        pen_x = 0.0
        placed = []
        for g in glyphs:
            placed.append({'d': g['d'], 'x': width - pen_x - g['adv']})
            pen_x += g['adv']
        k = size / upem
        built.append({'k': k, 'placed': placed, 'width': width * k})
        print(f'word {wi + 1}: {word}  glyphs {len(placed)}  width {width * k:.1f}', file=sys.stderr)
    # Arabic reads right to left: the first word is the rightmost one
    gap = size * 0.25
    pad = size * 0.12
    total = sum(b['width'] for b in built) + gap * (len(built) - 1) + pad * 2
    x = total - pad
    for b in built:
        x -= b['width']
        for p in b['placed']:
            paths.append((x + p['x'] * b['k'], p['d']))
        x -= gap
    h = size
    body = '\n'.join(f'  <path transform="translate({px:.2f} {h}) scale({size / upem:.6f})" d="{d}"/>' for px, d in paths)
    svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {total:.0f} {h + size * 0.4:.0f}" width="{total:.0f}" height="{h + size * 0.4:.0f}">
  <rect width="100%" height="100%" fill="#fff"/>
  <g fill="#111">
{body}
  </g>
</svg>
'''
    open(OUT, 'w').write(svg)
    print('wrote', OUT, file=sys.stderr)


if __name__ == '__main__':
    main()
