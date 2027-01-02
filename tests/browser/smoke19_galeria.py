"""Galeria de modelos: orçamento de triângulos por nível de detalhe, as cinco bases, volta ao título."""
import sys, json
from playwright.sync_api import sync_playwright

import os as _os
sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
from mer_comum import RESULTADOS, SOFTWARE, check, fim, lancar  # noqa: E402  (injeta NOLOCK_JS em toda página)


url, out = sys.argv[1], sys.argv[2]
__import__('pathlib').Path(out).mkdir(parents=True, exist_ok=True)
with sync_playwright() as p:
    b = lancar(p)
    pg = b.new_page(viewport={'width': 1280, 'height': 760})
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(url)
    pg.wait_for_selector('[data-action=galeria]', timeout=20000)
    check('title button', pg.locator('[data-action=galeria]').is_visible())
    pg.click('[data-action=galeria]')
    pg.wait_for_function('window.__gallery', timeout=20000)
    check('gallery url', 'gallery.html' in pg.url)
    st = pg.evaluate('window.__gallery.state()')
    check('compare one model', st['count'] == 1 and st['eyes'] == [2])
    budget = {'alto': 12500, 'medio': 8000, 'baixo': 4200, 'longe': 1800}
    table = {}
    for d in ['alto', 'medio', 'baixo', 'longe']:
        pg.evaluate('d => window.__gallery.set({view: "todas", detail: d, stage: 3})', d)
        antes = None
        for _ in range(160 if SOFTWARE else 40):  # sem GPU o escultor demora mais para trocar o detalhe
            s = pg.evaluate('window.__gallery.state()')
            # espera o detalhe pedido e a malha parada (a troca chega do escultor em segundo plano)
            if all(f['shown'] == d for f in s['faces']) and s['tris'] == antes: break
            antes = s['tris']
            pg.wait_for_timeout(250)
        table[d] = s['tris']
        check(f'all bases {d}', s['count'] == 5)
        check(f'budget {d}', max(s['tris']) < budget[d] and min(s['tris']) > 300)
    check('levels shrink', all(table['alto'][i] > table['medio'][i] > table['baixo'][i] > table['longe'][i] for i in range(5)))
    for base in ['bipede', 'quadrupede', 'cauda', 'nuvem', 'lesma']:
        for stage in [1, 5]:
            pg.evaluate('a => window.__gallery.set({view: "comparar", base: a[0], stage: a[1], detail: "alto", parts: {chifres: "galhada", bracos: "garras", costas: "asas", cauda: "leque", orelhas: "barbatana", cabeca: "bico"}})', [base, stage])
            s = pg.evaluate('window.__gallery.state()')
            check(f'{base} {stage} builds', s['count'] == 1 and s['tris'][0] > 2000 and s['bones'][0] >= 8)
    pg.evaluate('window.__gallery.set({base: "bipede", stage: 3, parts: {}, wire: true})')
    pg.wait_for_timeout(300)
    pg.screenshot(path=f'{out}/s19_wire.png')
    pg.evaluate('window.__gallery.set({wire: false, anim: true})')
    pg.wait_for_timeout(600)
    pg.screenshot(path=f'{out}/s19_anim.png')
    check('stats text', 'triângulos' in pg.inner_text('#stats'))
    pg.click('[data-action=voltar]')
    pg.wait_for_selector('[data-action=novo-jogo]', timeout=20000)
    check('back to title', 'gallery' not in pg.url)
    check('no page errors', not errs)
    print('tris', json.dumps(table))
    print('errors', errs[:4])
    b.close()

fim(out)
