"""Galeria de modelos: orçamento de triângulos por nível de detalhe, níveis que encolhem, as cinco bases,
os modelos GLB (fases 25 e 26), os clipes por base (fase 27) e a volta ao título.

Desde as fases 25 e 26 a vista "Comparar" mostra dois monstros novos (o esculpido e o GLB) além do v2, e a galeria
liga os modelos GLB ao abrir. O orçamento e os níveis são conferidos nos dois caminhos:
- esculpido (GLB desligado): os 4 níveis encolhem sempre (alto > médio > baixo > longe), como antes;
- GLB ligado: o GLB tem 2 níveis (alto e baixo, o médio usa o baixo) e o "longe" fica no esculpido,
  então alto > médio ≥ baixo > longe, e cada nível cabe no mesmo orçamento.
"""
import sys, json
from playwright.sync_api import sync_playwright

import os as _os
sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
from mer_comum import RESULTADOS, SOFTWARE, check, fim, lancar  # noqa: E402  (injeta NOLOCK_JS em toda página)

BASES = ['bipede', 'quadrupede', 'cauda', 'nuvem', 'lesma']
NIVEIS = ['alto', 'medio', 'baixo', 'longe']
BUDGET = {'alto': 12500, 'medio': 8000, 'baixo': 4200, 'longe': 1800}
PARTES = {'chifres': 'galhada', 'bracos': 'garras', 'costas': 'asas', 'cauda': 'leque', 'orelhas': 'barbatana', 'cabeca': 'bico'}


def esperar(pg, cond, vezes=None, ms=250):
    """Espera o estado da galeria cumprir `cond` (a malha chega do escultor e o GLB do servidor em segundo plano)."""
    s = None
    for _ in range(vezes or (160 if SOFTWARE else 60)):
        s = pg.evaluate('window.__gallery.state()')
        if cond(s):
            return s, True
        pg.wait_for_timeout(ms)
    return s, False


def tabela_de_niveis(pg, glb):
    table = {}
    for d in NIVEIS:
        pg.evaluate('d => window.__gallery.set({view: "todas", detail: d, stage: 3})', d)
        antes = {'tris': None}

        def parado(s, d=d):
            # detalhe pedido e a malha parada (a troca chega do escultor em segundo plano)
            ok = all(f['shown'] == d for f in s['faces']) and s['tris'] == antes['tris']
            antes['tris'] = s['tris']
            return ok

        s, _ = esperar(pg, parado)
        table[d] = s['tris']
        rotulo = 'glb' if glb else 'esculpido'
        check(f'{rotulo}: all bases {d}', s['count'] == 5)
        check(f'{rotulo}: budget {d}', max(s['tris']) < BUDGET[d] and min(s['tris']) > 300, s['tris'])
        if glb:
            # O longe fica no esculpido de propósito (orçamento de 1,8 mil); alto, médio e baixo são GLB.
            esperado = 'esculpido' if d == 'longe' else 'glb'
            check(f'glb: fonte no nível {d}', all(x == esperado for x in s['sources']), s['sources'])
    return table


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
    # Comparar: um monstro em duas malhas novas (esculpido e GLB), o mesmo rosto nas duas.
    st, pronto = esperar(pg, lambda s: s['sources'] == ['esculpido', 'glb'])
    check('compare one model', st['count'] == 2 and st['eyes'][0] == st['eyes'][1] and st['signatures'][0] == st['signatures'][1], st['sources'])
    check('glb models loaded', pronto and all(v == 'pronto' for v in st['modelos'].values()), st['modelos'])

    # Orçamento e níveis: primeiro só o esculpido, depois com o GLB.
    pg.evaluate('window.__gallery.set({glb: false})')
    esperar(pg, lambda s: all(x == 'esculpido' for x in s['sources']))
    t_esc = tabela_de_niveis(pg, glb=False)
    check('levels shrink', all(t_esc['alto'][i] > t_esc['medio'][i] > t_esc['baixo'][i] > t_esc['longe'][i] for i in range(5)), t_esc)
    pg.evaluate('window.__gallery.set({glb: true})')
    esperar(pg, lambda s: all(v == 'pronto' for v in s['modelos'].values()) and 'glb' in s['sources'])
    t_glb = tabela_de_niveis(pg, glb=True)
    check('glb: levels shrink', all(t_glb['alto'][i] > t_glb['medio'][i] >= t_glb['baixo'][i] > t_glb['longe'][i] for i in range(5)), t_glb)

    # Cada base monta, nos estágios 1 e 5, com as partes trocadas: esculpido e GLB.
    for base in BASES:
        for stage in [1, 5]:
            pg.evaluate('a => window.__gallery.set({view: "comparar", base: a[0], stage: a[1], detail: "alto", parts: a[2]})', [base, stage, PARTES])
            s, _ = esperar(pg, lambda s: s['count'] == 2 and s['sources'] == ['esculpido', 'glb'] and min(s['tris']) > 2000, vezes=20)
            check(f'{base} {stage} builds', s['count'] == 2 and min(s['tris']) > 2000 and min(s['bones']) >= 8, [s['sources'], s['tris'], s['bones']])

    # Fase 27: as 5 bases tocando o mesmo clipe; no GLB pelo AnimationMixer.
    pg.evaluate('window.__gallery.set({view: "clipes", base: "bipede", stage: 3, parts: {}, clipe: "combo.PP", clipeT: -1})')
    s, _ = esperar(pg, lambda s: s['count'] == 5 and all(c == 'combo.PP' for c in s['clipes']), vezes=20)
    check('clipes: 5 bases no mesmo clipe', s['count'] == 5 and all(c == 'combo.PP' for c in s['clipes']), s['clipes'])
    check('clipes: GLB toca pelo mixer', all(m == 'mixer' for m, f in zip(s['motores'], s['sources']) if f == 'glb') and 'mixer' in s['motores'], s['motores'])
    check('clipes: eventos no painel', 'impacto' in pg.inner_text('#stats'))
    pg.evaluate('window.__gallery.set({clipe: "", clipeT: -1, view: "comparar"})')

    # Vazamento na troca de modelo: cada volta troca as 5 bases (esculpido, GLB e v2) e o renderer.info.memory
    # tem de voltar ao mesmo valor. A primeira volta enche os caches compartilhados; a conta é comparada depois dela.
    def volta():
        for base in BASES:
            pg.evaluate('b => window.__gallery.set({view: "comparar", base: b, stage: 3, detail: "alto", parts: {}})', base)
            esperar(pg, lambda s: s['count'] == 2 and s['sources'] == ['esculpido', 'glb'] and min(s['tris']) > 2000, vezes=20)
            pg.wait_for_timeout(120)
        pg.evaluate('window.__gallery.set({base: "bipede"})')
        esperar(pg, lambda s: s['count'] == 2 and s['sources'] == ['esculpido', 'glb'] and min(s['tris']) > 2000, vezes=20)
        pg.wait_for_timeout(300)
        return pg.evaluate('window.__gallery.state().memoria')

    m1 = volta()
    for _ in range(3):
        mn = volta()
    check('troca de modelo: renderer.info.memory volta ao mesmo valor', mn == m1, [m1, mn])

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
    check('no page errors', not errs, errs[:3])
    print('tris esculpido', json.dumps(t_esc))
    print('tris glb', json.dumps(t_glb))
    print('errors', errs[:4])
    b.close()

fim(out)
