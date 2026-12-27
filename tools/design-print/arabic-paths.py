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


def main():
    font = TTFont(io.BytesIO(open(FONT, 'rb').read()))
    # the page's fonts are variable (weight on an axis): the print file takes the weight the page shows, not the font's default
    if 'fvar' in font:
        font = instantiateVariableFont(font, {'wght': 700})
    upem = font['head'].unitsPerEm
    cmap, gs = font.getBestCmap(), font.getGlyphSet()
    forms = table()
    words = sys.argv[1:] or ['كل', 'سنة']
    size = 200  # the trial's own size, in the SVG's units
    paths, x = [], 0.0
    built = []
    for wi, word in enumerate(words):
        glyphs = []
        for o in shape(word, forms):
            # the letter's joined form, and when the font has no such form the letter itself — an Arabic font's own letter is drawn
            # as its isolated shape, which is exactly what a letter that joins nothing should be
            cp = o['cp']
            gname = cmap.get(cp) or cmap.get(o['base'])
            if gname is None:
                print('missing', hex(cp), unicodedata.name(chr(cp), '?'), o['form'], file=sys.stderr)
                continue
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
    open('tools/design-print/arabic-paths.trial.svg', 'w').write(svg)
    print('wrote tools/design-print/arabic-paths.trial.svg', file=sys.stderr)


if __name__ == '__main__':
    main()
