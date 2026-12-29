# breaks the private trial in many ways and asks which of the two tests sees it
import subprocess, shutil, os, sys, re, concurrent.futures as cf
SRC='/tmp/claude-0/s/754515935193/scratchpad/sf/b5/t009'; OUT='/tmp/claude-0/s/754515935193/scratchpad/sf/b5/brk'
P='storefront/ui/picture.js'; C='storefront/ui/card.js'; B='storefront/ui/blocks.js'; J='storefront/src/shop.js'; S='storefront/src/blocks.css'; H='storefront/ui/shell.js'; W='storefront/worker.js'
BREAKS=[
 # --- pictures
 ('the hero waits like the others',P,"${first ? ' fetchpriority=\"high\"' : ' loading=\"lazy\"'}"," loading=\"lazy\""),
 ('the original instead of a middle size',P,"const all = widths(p).filter(([w], i, l) => w <= most || i === 0 || l[i - 1][0] < most), own = sizesOf(p)[0], mid = all.find(([w]) => w >= 380) ?? all.at(-1);","const all = widths(p), own = sizesOf(p)[0], mid = null;"),
 ('no room kept for a picture',P,"${own ? ` width=\"${own[0]}\" height=\"${own[1]}\"` : ''}",""),
 ('a size nobody made',P,"`-${w}x${h}$1`","`-${w + 1}x${h}$1`"),
 ('sizes left out',P,' sizes="${esc(sizes)}"',''),
 ('the phone gets the wide picture',B,"<source media=\"(max-width:1023px)\"","<source media=\"(max-width:399px)\" data-x=\"\" "),
 ('cards ask for the whole screen',C,"sizes = '(min-width:1024px) 300px, (min-width:600px) 30vw, 62vw'","sizes = '100vw'"),
 ('any address is a picture',P,"const okay = (u) => /^(https:\\/\\/|\\/(?!\\/))/.test(String(u ?? ''));","const okay = (u) => !!u;"),
 # --- cards
 ('EGP before the number in Arabic',C,'<bdi>${Number(n)','<span>${Number(n)'),
 ('the badge over the heart in Arabic',S,'.sf-off{position:absolute;inset-block-start:7px;inset-inline-start:7px','.sf-off{position:absolute;inset-block-start:7px;left:7px'),
 ('the add button shown on hover only',S,'.sf-add:hover{','.sf-add{opacity:0}.sf-card:hover .sf-add{opacity:1}.sf-add:hover{'),
 ('a card with choices goes to the cart',C,'go = c.choose || c.custom;','go = c.custom;'),
 ('a sold out card can be added',C,'c.stock === false ?','c.stock === 0 ?'),
 ('no price written as null',C,"if (c.price === null || c.price === undefined) return '';",''),
 ('buttons not on one line',S,'margin-block-start:auto;padding:4px 8px','margin-block-start:0;padding:4px 8px'),
 ('the name not escaped',C,'name = esc(c.name)','name = c.name'),
 ('the badge without its minus',C,'<bdi>-${esc(c.off)}%</bdi>','<bdi>${esc(c.off)}%</bdi>'),
 ('a heart with no name',C,"aria-label=\"${T(lang, 'Add to wishlist', 'أضف إلى المفضلة')}: ${name}\"","aria-label=\"${T(lang, 'Add to wishlist', 'أضف إلى المفضلة')}\""),
 ('the from is lost',C,"${was}${from}","${was}"),
 ('an English word in the Arabic card',C,"T(lang, 'Out of stock', 'خلص دلوقتي')","'Out of stock'"),
 # --- blocks
 ('an unknown block breaks the page',B,"const draw = Object.hasOwn(KIND, b.kind) ? KIND[b.kind] : null; if (!draw) return '';","const draw = KIND[b.kind];"),
 ('constructor is a block',B,"Object.hasOwn(KIND, b.kind) ? KIND[b.kind] : null","KIND[b.kind] ?? null"),
 ('an empty list still has its tab',B,"const l = list(b.lists).filter((x) => list(x.items).length); if (!l.length) return '';","const l = list(b.lists).map((x) => ({ ...x, items: list(x.items) }));"),
 ('the tabs are not links',B,'<a role="tab" id="${b.id}-t${i}" href="${href(x.to)}"','<a role="tab" id="${b.id}-t${i}" href="#"'),
 ('every list is drawn open',B,"aria-labelledby=\"${b.id}-t${i}\"${i ? ' hidden' : ''}>","aria-labelledby=\"${b.id}-t${i}\">"),
 ('the article has no day',B,'<time datetime="${d[0]}">','<time>'),
 ('months in English on the Arabic page',B,'${MONTHS[lang][Number(d[2]) - 1]}','${MONTHS.en[Number(d[2]) - 1]}'),
 ('two titles of level one',B,'<h2 class="sf-h2" id="${id}">${lines(b.title)}</h2>','<h1 class="sf-h2" id="${id}">${lines(b.title)}</h1>'),
 ('a raw address',B,'<li><a href="${href(x.to)}">${picture(x.pic, { alt: x.label, sizes: \'(min-width:1024px) 290px, 40vw\' })','<li><a href="${x.to}">${picture(x.pic, { alt: x.label, sizes: \'(min-width:1024px) 290px, 40vw\' })'),
 ('the photos on a phone too',B,"b.on === 'wide' ? ' sf-only-w'","b.on === 'wide' ? ''"),
 ('the blocks turned round',B,"return list(all).map((b, i) =>","return list(all).toReversed().map((b, i) =>"),
 # --- the look
 ('titles in 700',S,'.sf-h2{margin:0;font-size:24px;line-height:30px;font-weight:900','.sf-h2{margin:0;font-size:24px;line-height:30px;font-weight:700'),
 ('the hero with a gap',S,'.sf-sec.sf-k-banner{margin-block-start:0}','.sf-sec.sf-k-banner{margin-block-start:20px}'),
 ('the hero has no ground',S,'.sf-hero{background:var(--color-brand-default)}',''),
 ('the tiles in one line',S,'.sf-tiles{--w:calc((100% - 16px)/2.6);display:grid;grid-template-columns:repeat(4,var(--w))','.sf-tiles{--w:calc((100% - 16px)/2.6);display:grid;grid-auto-flow:column;grid-auto-columns:var(--w)'),
 ('two cards and a half on a phone',S,'grid-auto-columns:calc((100% - 10px)/1.55)','grid-auto-columns:calc((100% - 20px)/2.5)'),
 ('white words on gold',S,'background:var(--color-action-default);color:var(--color-text-primary);font-size:14px','background:var(--color-action-default);color:#fff;font-size:14px'),
 ('cream words on cream',S,'.sf-make-c p{margin','.sf-make-c p{color:#f5efe4;margin'),
 ('the club without its green',S,'.sf-club::before{content:""','.sf-club::before{content:none'),
 ('small presses on a phone',S,'.sf-gold{display:inline-flex;align-items:center;justify-content:center;min-block-size:44px','.sf-gold{display:inline-flex;align-items:center;justify-content:center;min-block-size:34px'),
 ('something wider than the page',S,'.sf-club-h{margin:0 0 28px;','.sf-club-h{inline-size:110vw;margin:0 0 28px;'),
 ('the row turned round in Arabic',S,'.sf-row{display:grid;','.sf-row{direction:ltr;display:grid;'),
 ('the page jumps',S,'.sf-tiles img{inline-size:100%;block-size:auto;aspect-ratio:270/250;','.sf-tiles img{inline-size:100%;block-size:auto;aspect-ratio:auto;'),
 # --- the script
 ('the arrows go the wrong way in Arabic',J,'left: s * (AR ? -1 : 1) * row.clientWidth','left: s * row.clientWidth'),
 ('the arrows never hide',J,'back.hidden = !fine.matches || x < 8; next.hidden = !fine.matches || x > more - 8;','back.hidden = next.hidden = !fine.matches;'),
 ('the arrows on a phone',J,"matchMedia('(min-width:1024px) and (hover:hover)')","matchMedia('(min-width:1px)')"),
 ('the arrow keys turned round in Arabic',J,'ArrowRight: AR ? -1 : 1, ArrowLeft: AR ? 1 : -1','ArrowRight: 1, ArrowLeft: -1'),
 ('the tab moves the page away',J,'e.preventDefault(); show(t); });','show(t); });'),
 ('the same product twice in the cart',J,'if (had) had.qty = Math.min(99, had.qty + (line.qty || 1)); else ',''),
 ('the cart is forgotten',J,"try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* the visit only */ }",''),
 ('a full device breaks it',J,"try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* the visit only */ }",'localStorage.setItem(k, JSON.stringify(v));'),
 ('the heart is not told',J,"b.setAttribute('aria-pressed', String(w.indexOf(Number(b.dataset.sfWish)) >= 0));","b.classList.toggle('on', w.indexOf(Number(b.dataset.sfWish)) >= 0);"),
 ('the note under the bar',S,'inset-block-end:76px;display:flex','inset-block-end:8px;display:flex'),
 ('the note is not said',J,"note.setAttribute('role', 'status');",''),
 ('X a level skipped',C,'level = 3','level = 4'),
 ('X the tiles read by columns',S,'.sf-tiles{--w:calc((100% - 16px)/2.6);display:grid;grid-template-columns:repeat(4,var(--w))','.sf-tiles{--w:calc((100% - 16px)/2.6);display:grid;grid-auto-flow:column;grid-template-rows:auto auto;grid-auto-columns:var(--w)'),
 ('X the title of a block is not its colour',S,'text-transform:uppercase;color:var(--color-brand-default)}\n.sf-gold{','text-transform:uppercase;color:var(--color-text-primary)}\n.sf-gold{'),
 ('X the heart too small on a phone',S,'display:grid;place-items:center;inline-size:44px;block-size:44px;padding:0;border:0','display:grid;place-items:center;inline-size:30px;block-size:30px;padding:0;border:0'),
 ('X a list opened is not said',J,"x.setAttribute('aria-selected', String(on));",""),
 ('X the old price is the new one',C,'${money(c.was)}</del>','${money(c.price)}</del>'),
 ('X the photos have no way out',B,'<li><a href="${href(b.to)}" rel="noopener"','<li><a href="/" rel="noopener"'),
 # --- the shell
 ('no name for the page',H,'<h1 class="sf-sr">${esc(p.heading || p.title)}</h1>${blocks',"${blocks"),
 ('a page with words lost its words',H,"if (p.blocks && p.blocks.length) return","if (p.blocks) return"),
]
only=sys.argv[1:] 
def tree(i):
    d=f'{OUT}/w{i}'
    if os.path.exists(d): shutil.rmtree(d)
    subprocess.run(['cp','-r','--reflink=auto','storefront','tests','tools','app','package.json','.gitignore','supabase',d+'/'],cwd=SRC) if False else None
    os.makedirs(d); subprocess.run(f"cd {SRC} && tar cf - --exclude=node_modules --exclude=.git --exclude=dist --exclude='tests/e2e/__*' storefront tests tools app package.json wrangler.toml 2>/dev/null | tar xf - -C {d}",shell=True)
    os.symlink(os.path.realpath(SRC+'/node_modules'),d+'/node_modules'); return d
def one(job):
    i,(name,f,old,new),d=job
    p=f'{d}/{f}'; s=open(p,encoding='utf8').read(); n=s.count(old)
    if n!=1: return (name,'NOT APPLIED',n)
    open(p,'w',encoding='utf8').write(s.replace(old,new))
    try:
        subprocess.run(['node','tools/storefront/assets.mjs'],cwd=d,capture_output=True)
        a=subprocess.run(['node','--test','tests/storefront/home-page.test.mjs'],cwd=d,capture_output=True,text=True,timeout=120)
        srv=re.findall(r'^not ok \d+ - (.*)$',a.stdout,re.M) if a.returncode else []
        srv=list(dict.fromkeys(srv))
        if srv: return (name,'server '+str(len(srv)),'-',[x[:70] for x in srv[:3]],[])
        b=subprocess.run(['npx','playwright','test','-c','tests/playwright.config.mjs','tests/e2e/storefront-home.spec.mjs','--trace','off','--reporter=line','--workers=2','--fully-parallel','--retries=0'],cwd=d,capture_output=True,text=True,timeout=300)
        t=re.sub(r'\x1b\[[0-9;]*m','',b.stdout); br=re.findall(r'^\s+\d+\) .*? › (.*?)(?: ─+)?\s*$',t,re.M); br=[re.sub(r'\s+',' ',x) for x in dict.fromkeys(br)]
        m=re.search(r'(\d+) failed',t); return (name,'server '+str(len(srv)),'browser '+(m.group(1) if m else '0'),[x[:58] for x in srv[:3]],[x[:80] for x in br[:3]])
    finally:
        open(p,'w',encoding='utf8').write(s)
if __name__=='__main__':
    todo=[(i,b) for i,b in enumerate(BREAKS) if not only or any(o in b[0] for o in only)]; N=4; ds=[tree(k) for k in range(N)]
    import queue,threading; q=queue.Queue(); [q.put(x) for x in todo]; res=[]; L=threading.Lock()
    def work(d):
        while True:
            try: i,b=q.get_nowait()
            except queue.Empty: return
            try: r=one((i,b,d))
            except Exception as e: r=(b[0],'ERROR',str(e)[:200])
            with L:
                res.append((i,r)); print(i,r,flush=True)
    th=[threading.Thread(target=work,args=(d,)) for d in ds]; [t.start() for t in th]; [t.join() for t in th]
    miss=[r for i,r in sorted(res) if r[1] in('NOT APPLIED','ERROR') or (r[1]=='server 0' and r[2]=='browser 0')]
    print('---- not seen by either, or not applied:',len(miss),'of',len(res)); [print(m) for m in miss]
