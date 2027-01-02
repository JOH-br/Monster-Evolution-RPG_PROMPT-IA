"""Fase 28: animação de habilidades e efeitos visuais, na página de teste efeitos.html.

Confere, com a GPU da máquina:
- todo o catálogo (30 magias, 5 ramos de corpo, 15 reações, combate, avisos por defesa, ações dos 4 chefes)
  dispara sem erro de página e desenha alguma coisa;
- nada novo depois da primeira volta: programas de shader, geometrias, texturas e materiais do motor ficam
  iguais na segunda volta pelo catálogo (pool, nenhum material por quadro);
- "8 selvagens em volta" com a tempestade de efeitos: Média a 60 FPS (mediana ≥ 55, pior segundo ≥ 45) e
  Baixa nunca abaixo de 30 no pior segundo;
- na Média o pós-processamento fica em render + bloom + saída (as ondas de calor são só da Alta);
- "Reduzir movimento": a esquiva perfeita sem vinheta, clarão ≤ 0,25 e um fantasma só;
- fotos dos efeitos principais na pasta de saída.

Sem GPU (--software / MER_SOFTWARE=1) as verificações de FPS viram informação; o resto vale igual.

Uso: python -I smoke28_efeitos.py <url> <pasta_saida> [--software]
"""
import json
import sys
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

import os as _os
sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
from mer_comum import SOFTWARE, check, fim, lancar  # noqa: E402  (injeta NOLOCK_JS em toda página)

URL = sys.argv[1].rstrip('/') + '/'
OUT = Path(sys.argv[2])
OUT.mkdir(parents=True, exist_ok=True)
GPU = [] if SOFTWARE else ['--enable-gpu', '--ignore-gpu-blocklist'] + (['--use-angle=d3d11'] if sys.platform == 'win32' else [])

FOTOS = [
    'magia:fogo:golpe',
    'magia:agua:area',
    'magia:vento:golpe',
    'magia:terra:investida',
    'magia:luz:buff',
    'magia:sombra:projetil',
    'reacao:vapor',
    'reacao:cristal',
    'reacao:tempestade',
    'combate:aparoPerfeito',
    'combate:esquivaPerfeita',
    'combate:posturaQuebrada',
    'aviso:aparavel',
    'aviso:esquivavel',
    'aviso:area',
    'chefe:brumagoa:escondeu',
    'chefe:altaneiro:cravou',
    'chefe:lumiara:escudo',
    'chefe:lumiara:espelhos',
    'chefe:grilhao:guardaQuebrada',
]
SOMA_VIVOS = '(() => { const v = window.__efeitos.motor.vivos; return v.formas + v.particulas + v.fumaca + v.fitas + v.pendentes + v.fantasmas + v.emissores; })()'


def abrir(b, consulta):
    pg = b.new_page(viewport={'width': 1280, 'height': 720})
    erros = []
    pg.on('pageerror', lambda e: erros.append(str(e)))
    pg.on('console', lambda m: erros.append(m.text) if m.type == 'error' else None)
    pg.goto(URL + 'efeitos.html' + consulta)
    pg.wait_for_function('window.__efeitos && window.__efeitos.pronto', timeout=60000)
    time.sleep(3)
    pg.evaluate('window.__efeitos.foto(true)')
    return pg, erros


def recursos(pg):
    m = pg.evaluate('window.__efeitos.medidas()')
    return {k: m[k] for k in ('programas', 'geometrias', 'texturas', 'materiaisMotor')}


def volta(pg, nomes, fotos=None):
    """Dispara cada efeito e espera o quadro dele; devolve os que não desenharam nada."""
    mudos = []
    for n in nomes:
        pg.evaluate('window.__efeitos.limpar()')
        ms = pg.evaluate(f'window.__efeitos.disparar({json.dumps(n)})')
        # Conta o que ficou vivo enquanto espera o quadro do efeito (um raio dura só 0,2 s).
        fim_ms = time.time() + max(0, ms or 0) / 1000
        vivo = 0
        while True:
            vivo = max(vivo, pg.evaluate(SOMA_VIVOS))
            if time.time() >= fim_ms:
                break
            time.sleep(0.02)
        if vivo <= 0:
            mudos.append(n)
        if fotos is not None and n in fotos:
            pg.screenshot(path=str(OUT / (n.replace(':', '_') + '.png')))
        time.sleep(0.15)
    return mudos


def tempestade(pg, segundos):
    pg.evaluate('window.__efeitos.limpar()')
    pg.evaluate("window.__efeitos.camera('geral')")
    pg.evaluate('window.__efeitos.tempestade(true)')
    time.sleep(1.5)
    pg.evaluate('window.__efeitos.zerar()')
    time.sleep(segundos)
    m = pg.evaluate('window.__efeitos.medidas()')
    pg.evaluate('window.__efeitos.tempestade(false)')
    return m


with sync_playwright() as p:
    b = lancar(p, GPU)

    # ---------- Média: catálogo, recursos estáveis, fotos e tempestade ----------
    pg, erros = abrir(b, '?q=media')
    nomes = pg.evaluate('window.__efeitos.lista()')
    print('gpu', pg.evaluate('window.__efeitos.medidas().gpu'), flush=True)
    check('catálogo completo (30 magias, 5 de corpo, 15 reações, combate, avisos, chefes)',
          sum(n.startswith('magia:') for n in nomes) == 30 and sum(n.startswith('corpo:') for n in nomes) == 5
          and sum(n.startswith('reacao:') for n in nomes) == 15 and sum(n.startswith('aviso:') for n in nomes) >= 3
          and sum(n.startswith('chefe:') for n in nomes) >= 14 and sum(n.startswith('combate:') for n in nomes) >= 6, len(nomes))
    mudos = volta(pg, nomes, FOTOS)
    check('todo efeito desenha alguma coisa', not mudos, mudos[:8])
    # Recursos do motor: as voltas pelo que não troca o modelo do chefe (trocar o chefe esculpe um monstro
    # novo, e isso é da escultura, não dos efeitos). A primeira volta já foi feita acima.
    so_motor = [n for n in nomes if not n.startswith('chefe:') and not n.startswith('aviso:')]
    volta(pg, so_motor)
    r1 = recursos(pg)
    volta(pg, so_motor)
    r2 = recursos(pg)
    check('nova volta sem programa, geometria, textura ou material novo', r1 == r2, f'{r1} -> {r2}')
    pg.evaluate('window.__efeitos.limpar()')
    time.sleep(0.5)
    base = pg.evaluate('window.__efeitos.medidas()')
    m = tempestade(pg, 8)
    print('media', json.dumps({k: m[k] for k in ('fpsMediana', 'fpsMinimo', 'piorQuadro', 'chamadas', 'picoChamadas', 'picoVivos', 'passes')}), flush=True)
    pg.screenshot(path=str(OUT / 'tempestade_media.png'))
    check('Média: passes render + bloom + saída (sem calor)', m['passes'] == ['render', 'bloom', 'saida'], m['passes'])
    check('tempestade teve efeitos vivos', m['picoVivos'] > 20, m['picoVivos'])
    extra = m['picoChamadas'] - base['chamadas']
    check('Média: efeitos custam poucas chamadas de desenho (≤ 60 a mais no pico)', extra <= 60, f"base {base['chamadas']} pico {m['picoChamadas']}")
    fps_ok = m['fpsMediana'] >= 55 and m['fpsMinimo'] >= 45
    check('Média: 8 selvagens + tempestade a 60 FPS (mediana ≥ 55, pior segundo ≥ 45)', fps_ok or SOFTWARE,
          f"mediana {m['fpsMediana']:.1f} pior {m['fpsMinimo']:.1f}" + (' (sem GPU: só informação)' if SOFTWARE else ''))
    check('Média: sem erro de página', not erros, erros[:5])
    pg.close()

    # ---------- Baixa ----------
    pg, erros = abrir(b, '?q=baixa')
    m = tempestade(pg, 8)
    print('baixa', json.dumps({k: m[k] for k in ('fpsMediana', 'fpsMinimo', 'piorQuadro', 'chamadas', 'picoChamadas', 'passes')}), flush=True)
    check('Baixa: nunca abaixo de 30 FPS (pior segundo)', m['fpsMinimo'] >= 30 or SOFTWARE,
          f"mediana {m['fpsMediana']:.1f} pior {m['fpsMinimo']:.1f}" + (' (sem GPU: só informação)' if SOFTWARE else ''))
    check('Baixa: sem bloom nem pós-processamento', m['passes'] == [] or 'bloom' not in m['passes'] or not m['bloom'], m['passes'])
    check('Baixa: sem erro de página', not erros, erros[:5])
    pg.close()

    # ---------- Alta: ondas de calor ----------
    pg, erros = abrir(b, '?q=alta')
    passes = pg.evaluate('window.__efeitos.medidas().passes')
    check('Alta: ondas de calor no pós-processamento', 'calor' in passes, passes)
    volta(pg, ['reacao:labareda', 'chefe:grilhao:furia'])
    check('Alta: sem erro de página', not erros, erros[:5])
    pg.close()

    # ---------- Reduzir movimento ----------
    pg, erros = abrir(b, '?q=media&reduzir=1')
    pg.evaluate('window.__efeitos.limpar()')
    ms = pg.evaluate("window.__efeitos.disparar('combate:esquivaPerfeita')")
    pior = {'vinheta': 0, 'clarao': 0, 'fantasmas': 0}
    t0 = time.time()
    while time.time() - t0 < 1.2:
        e = pg.evaluate('({ ...window.__efeitos.motor.tela.estado, fantasmas: window.__efeitos.motor.vivos.fantasmas })')
        for k in pior:
            pior[k] = max(pior[k], e[k])
        time.sleep(0.03)
    pg.screenshot(path=str(OUT / 'esquiva_reduzir.png'))
    check('Reduzir movimento: sem vinheta, clarão ≤ 0,25, um fantasma', pior['vinheta'] == 0 and pior['clarao'] <= 0.25 + 1e-6 and pior['fantasmas'] <= 1, pior)
    check('Reduzir movimento: sem erro de página', not erros, erros[:5])
    pg.close()
    b.close()

fim(OUT)
