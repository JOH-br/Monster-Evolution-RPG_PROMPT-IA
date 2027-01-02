"""Medida de FPS por cena e qualidade (fase 23, trazida para o repositório na fase 35).

Não entra no run_all.py: o FPS depende da máquina. Use para comparar duas versões na MESMA máquina,
uma logo depois da outra (veja docs/QA.md, seção "Fase 35").

Uso: python -I perf_fps.py <url> <pasta_saida> [--qualidades baixa,media,alta] [--rodadas N] [--software]
Sem --software, pede a GPU de verdade (--enable-gpu --ignore-gpu-blocklist --use-angle=d3d11 no Windows).
"""
import json
import sys
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

import os as _os
sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
from mer_comum import SOFTWARE, lancar  # noqa: E402  (injeta NOLOCK_JS em toda página)

URL = sys.argv[1]
OUT = Path(sys.argv[2])
OUT.mkdir(parents=True, exist_ok=True)


def opcao(nome, padrao):
    return sys.argv[sys.argv.index(nome) + 1] if nome in sys.argv else padrao


QUALIDADES = opcao('--qualidades', 'baixa,media,alta').split(',')
RODADAS = int(opcao('--rodadas', '1'))
GPU = [] if SOFTWARE else ['--enable-gpu', '--ignore-gpu-blocklist'] + (['--use-angle=d3d11'] if sys.platform == 'win32' else [])
TIPS = "['mover','camera','falar','selvagem','aparar','esquivar','fome','sede','noite','frio','nivel','mapa','emote']"
rows = []
with sync_playwright() as p:
    b = lancar(p, GPU)
    for rodada in range(RODADAS):
        for q in QUALIDADES:
            ctx = b.new_context(viewport={'width': 1366, 'height': 768})
            pg = ctx.new_page()
            bloom = 'false' if q == 'baixa' else 'true'
            pg.add_init_script(
                f"localStorage.setItem('mer.settings.v1', JSON.stringify({{graphics: {{quality: '{q}', showFps: false, bloom: {bloom}, autoQuality: false}}}}));"
                f"localStorage.setItem('mer.tips.v1', JSON.stringify({TIPS}));"
            )
            pg.goto(URL)
            pg.wait_for_function("window.__mer && window.__mer.state().mode === 'title'", timeout=30000)
            if rodada == 0 and q == QUALIDADES[0]:
                print('renderer:', pg.evaluate("(() => { const gl = document.createElement('canvas').getContext('webgl2'); const d = gl.getExtension('WEBGL_debug_renderer_info'); return d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : '?'; })()"), flush=True)
            pg.click('[data-action=novo-jogo]')
            pg.wait_for_selector('.core-screen:not(.hidden)')
            pg.click('.core-card[data-core=rubro]')
            pg.wait_for_selector('.hatch-screen:not(.hidden)')
            pg.click('[data-action=comecar]')
            pg.wait_for_function("window.__mer.state().mode === 'playing'", timeout=10000)
            pg.evaluate('window.__mer.xp(40000)')
            pg.evaluate('window.__mer.hero(0, {hp: 99999})')

            def measure(name, secs=4.0):
                time.sleep(1.5)
                samples = []
                t0 = time.time()
                while time.time() - t0 < secs:
                    time.sleep(0.5)
                    samples.append(pg.evaluate('(() => { const s = window.__mer.state(); return [s.perf.fps, s.perf.calls, s.perf.triangles]; })()'))
                fps = sorted(x[0] for x in samples)
                row = {'rodada': rodada, 'quality': q, 'scene': name, 'fps_med': fps[len(fps) // 2], 'fps_min': fps[0],
                       'calls': max(x[1] for x in samples), 'tris': max(x[2] for x in samples)}
                rows.append(row)
                print(json.dumps(row), flush=True)

            pg.evaluate('window.__mer.clearWilds(); window.__mer.teleport(2, -8)')
            measure('clareira')
            for qq in ['c1_vale', 'v_abelhas', 'v_flores', 'v_defesa']:
                pg.evaluate(f"window.__mer.setQuest('{qq}', 'entregue')")
            pg.evaluate("window.__mer.village({builds: {vale: ['celeiro', 'moinho', 'festa'], geada: ['forno', 'casas', 'festa'], oasis: ['cisterna', 'toldos', 'festa']}})")
            pg.evaluate('window.__mer.world({hour: 18.5}); window.__mer.clearWilds(); window.__mer.teleport(-78, 8)')
            measure('vale_obras')
            for qq in ['c2_geada', 'g_peixe', 'g_la', 'g_forno']:
                pg.evaluate(f"window.__mer.setQuest('{qq}', 'entregue')")
            pg.evaluate("window.__mer.setQuest('g_defesa', 'ativa'); window.__mer.world({hour: 12}); window.__mer.clearWilds(); window.__mer.teleport(6, -156)")
            time.sleep(4.5)
            measure('defesa')
            pg.evaluate("window.__mer.boss('guardiaoVale')")
            measure('chefe')
            pg.evaluate('window.__mer.boss(null); window.__mer.clearWilds(); window.__mer.teleport(-40, -40)')
            for i in range(8):
                pg.evaluate(f"window.__mer.spawnWild('rasteiro', 10, {3 + i % 4}, false)")
            measure('oito_selvagens')
            ctx.close()
    b.close()
(OUT / 'fps.json').write_text(json.dumps(rows, indent=1), encoding='utf-8')
print('JSON', json.dumps(rows))
