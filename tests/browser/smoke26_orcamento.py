"""Fase 35: orçamento de desempenho. Reprova quando uma cena passa do limite.

Mede, na qualidade Média (a de referência do docs/QA.md, seção 10), nas cenas do roteiro de QA:
clareira, aldeia do Vale com todas as obras, oito selvagens em volta e luta com o Guardião do Vale.
Para cada cena lê renderer.info (chamadas de desenho, triângulos, geometrias, texturas) e,
quando o navegador expõe, performance.memory (memória JS em uso).

Os limites ficam em tests/browser/orcamento.json (versionado). Eles não dependem da placa de vídeo:
a mesma cena desenha as mesmas coisas em qualquer máquina; o FPS, que depende, fica no perf_fps.py.

Uso: python -I smoke26_orcamento.py <url> <pasta_saida> [--software] [--medir]
  --medir: imprime as medidas e um orçamento sugerido (medida + margem), sem reprovar.
"""
import json
import sys
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

import os as _os
sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
from mer_comum import check, fim, lancar  # noqa: E402  (injeta NOLOCK_JS em toda página)

URL = sys.argv[1]
OUT = Path(sys.argv[2])
OUT.mkdir(parents=True, exist_ok=True)
MEDIR = '--medir' in sys.argv
ORCAMENTO = json.loads((Path(__file__).resolve().parent / 'orcamento.json').read_text(encoding='utf-8'))
METRICAS = ['calls', 'triangles', 'geometries', 'textures', 'memoryMB']

# Qualidade Média, brilho ligado, sem qualidade automática (ela mudaria a cena no meio da medida) e sem dicas.
SETUP_JS = """localStorage.setItem('mer.settings.v1', JSON.stringify({graphics: {quality: 'media', showFps: false, bloom: true, autoQuality: false}}));
localStorage.setItem('mer.tips.v1', JSON.stringify(['mover','camera','falar','selvagem','aparar','esquivar','fome','sede','noite','frio','nivel','mapa','emote']));"""


def medir(pg, cena, segundos=3.0):
    """Maior valor de cada número durante alguns segundos (o pior quadro é o que conta)."""
    time.sleep(2.0)
    amostras = []
    t0 = time.time()
    while time.time() - t0 < segundos:
        time.sleep(0.4)
        amostras.append(pg.evaluate('window.__mer.render()'))
    linha = {m: max((a[m] or 0) for a in amostras) if any(a[m] is not None for a in amostras) else None for m in METRICAS}
    print('medida', cena, json.dumps(linha), flush=True)
    return linha


medidas = {}
erros = []
with sync_playwright() as p:
    b = lancar(p)
    ctx = b.new_context(viewport={'width': 1366, 'height': 768})
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: erros.append(str(e)))
    pg.add_init_script(SETUP_JS)
    pg.goto(URL)
    pg.wait_for_function("window.__mer && window.__mer.state().mode === 'title'", timeout=30000)
    pg.click('[data-action=novo-jogo]')
    pg.wait_for_selector('.core-screen:not(.hidden)')
    pg.click('.core-card[data-core=rubro]')
    pg.wait_for_selector('.hatch-screen:not(.hidden)')
    pg.click('[data-action=comecar]')
    pg.wait_for_function("window.__mer.state().mode === 'playing'", timeout=10000)
    check('qualidade de referência (Média)', pg.evaluate('window.__mer.state().perf.quality') == 'media')
    pg.evaluate('window.__mer.xp(40000)')
    pg.evaluate('window.__mer.hero(0, {hp: 99999})')

    pg.evaluate('window.__mer.world({hour: 12, weather: "limpo"}); window.__mer.clearWilds(); window.__mer.teleport(2, -8)')
    medidas['clareira'] = medir(pg, 'clareira')

    for q in ['c1_vale', 'v_abelhas', 'v_flores', 'v_defesa']:
        pg.evaluate(f"window.__mer.setQuest('{q}', 'entregue')")
    pg.evaluate("window.__mer.village({builds: {vale: ['celeiro', 'moinho', 'festa'], geada: ['forno', 'casas', 'festa'], oasis: ['cisterna', 'toldos', 'festa']}})")
    pg.evaluate('window.__mer.world({hour: 18.5}); window.__mer.clearWilds(); window.__mer.teleport(-78, 8)')
    medidas['aldeia'] = medir(pg, 'aldeia')

    pg.evaluate('window.__mer.world({hour: 12}); window.__mer.clearWilds(); window.__mer.teleport(-40, -40)')
    for i in range(8):
        pg.evaluate(f"window.__mer.spawnWild('rasteiro', 10, {3 + i % 4}, false)")
    medidas['oito_selvagens'] = medir(pg, 'oito_selvagens')

    pg.evaluate("window.__mer.clearWilds(); window.__mer.boss('guardiaoVale')")
    medidas['chefe'] = medir(pg, 'chefe')
    luta = pg.evaluate('window.__mer.state().boss')
    check('a luta com o Guardião do Vale está em andamento', bool(luta) and luta['id'] == 'guardiaoVale', luta and luta['id'])
    pg.evaluate('window.__mer.boss(null)')
    pg.screenshot(path=str(OUT / 'orcamento_chefe.png'))
    ctx.close()
    b.close()

(OUT / 'orcamento_medido.json').write_text(json.dumps(medidas, indent=1), encoding='utf-8')
check('sem erros de página', not erros, erros[:3])

if MEDIR:
    # Sugestão: 25% de margem (memória 40%), arredondada para cima.
    def folga(m, v):
        if v is None:
            return None
        f = 1.4 if m == 'memoryMB' else 1.25
        passo = 1000 if m == 'triangles' else 5
        return int(-(-v * f // passo) * passo)

    sugestao = {c: {m: folga(m, v) for m, v in linha.items()} for c, linha in medidas.items()}
    print('SUGESTAO', json.dumps(sugestao, indent=1))

for cena, limites in ORCAMENTO['cenas'].items():
    linha = medidas.get(cena)
    check(f'{cena}: cena medida', linha is not None)
    if not linha:
        continue
    for m in METRICAS:
        lim = limites.get(m)
        v = linha.get(m)
        if lim is None:
            continue
        if v is None:
            # performance.memory só existe no Chrome; em outro navegador a memória não é medida.
            print(f'info {cena}: {m} indisponível neste navegador', flush=True)
            continue
        if MEDIR:
            print(f'info {cena}: {m} = {v} (limite {lim})', flush=True)
            continue
        check(f'{cena}: {m} dentro do orçamento', v <= lim, f'{v} de {lim}')

fim(OUT)
