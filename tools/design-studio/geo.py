"""geo.py: where every picture's product sits, for the page (one json a picture -> geo.js)"""
import json, glob, os
D = os.environ.get('STUDIO_DIR') or (os.environ.get('XDG_CACHE_HOME') or os.path.expanduser('~/.cache')) + '/ibtekr-studio'; G = {os.path.basename(f)[:-5]: json.load(open(f)) for f in sorted(glob.glob(D + '/geo/*.json'))}
for v in G.values(): [v.pop(k, None) for k in 'xys']
open(D + '/geo.js', 'w').write('window.GEO = ' + json.dumps(G, separators=(',', ':')) + ';\n'); print(len(G), 'pictures')
