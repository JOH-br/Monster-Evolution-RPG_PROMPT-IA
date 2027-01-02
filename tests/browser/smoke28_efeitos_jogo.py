"""Fase 28 dentro do jogo: os efeitos aparecem na luta de verdade e não vazam.

Joga na caixa de areia (qualidade Média, bloom ligado):
- o sistema de efeitos está ligado (qualidade e acessibilidade vindas das configurações);
- lança a primeira magia num selvagem: preparo e impacto saem no motor (formas e partículas vivas);
- publica eventos do Combate 2.0 como a regra publica (reação vapor no selvagem, aparo perfeito, esquiva perfeita
  com câmera lenta, aviso de golpe): cada um desenha o seu efeito, a esquiva solta fantasmas e a vinheta;
- repete tudo 6 vezes e espera: o motor volta a zero, os materiais e os programas de shader não crescem;
- fotos de cada momento na pasta de saída.

Os eventos do Combate 2.0 entram por `__mer.combate2` porque a regra (aparar, reações) é ligada ao jogo pelo
RPG em paralelo; o caminho até a tela (barramento → motor → cena) é o mesmo.

Uso: python -I smoke28_efeitos_jogo.py <url> <pasta_saida> [--software]
"""
import json
import sys
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

import os as _os
sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
from mer_comum import SOFTWARE, check, fim, lancar  # noqa: E402  (injeta NOLOCK_JS em toda página)

URL = sys.argv[1]
OUT = Path(sys.argv[2])
OUT.mkdir(parents=True, exist_ok=True)
GPU = [] if SOFTWARE else ['--enable-gpu', '--ignore-gpu-blocklist'] + (['--use-angle=d3d11'] if sys.platform == 'win32' else [])

SETUP_JS = """localStorage.setItem('mer.settings.v1', JSON.stringify({graphics: {quality: 'media', showFps: false, bloom: true, autoQuality: false}}));
localStorage.setItem('mer.tips.v1', JSON.stringify(['mover','camera','falar','selvagem','esquivar','fome','sede','noite','frio','nivel','mapa','emote']));"""

SOMA = "(() => { const v = window.__mer.efeitos().vivos; return v.formas + v.particulas + v.fumaca + v.fitas + v.pendentes + v.fantasmas + v.emissores; })()"


def fx(pg):
    return pg.evaluate('window.__mer.efeitos()')


def esperar(pg, expr, segundos=2.0):
    """Maior valor de `expr` (JS) enquanto espera."""
    fim_t = time.time() + segundos
    maior = 0
    while time.time() < fim_t:
        maior = max(maior, pg.evaluate(expr) or 0)
        time.sleep(0.03)
    return maior


def combate2(pg, evs):
    pg.evaluate(f'window.__mer.combate2({json.dumps(evs)})')


with sync_playwright() as p:
    b = lancar(p, GPU)
    ctx = b.new_context(viewport={'width': 1280, 'height': 720})
    ctx.add_init_script(SETUP_JS)
    pg = ctx.new_page()
    erros = []
    pg.on('pageerror', lambda e: erros.append(str(e)))
    pg.goto(URL)
    pg.wait_for_function("window.__mer && window.__mer.state().mode === 'title'", timeout=60000)
    pg.click('[data-action=sandbox]')
    pg.wait_for_selector('.core-screen:not(.hidden)')
    pg.click('.core-card[data-core=rubro]')
    pg.wait_for_selector('.hatch-screen:not(.hidden)')
    pg.click('.base-btn[data-base=bipede]')
    pg.click('[data-action=comecar]')
    pg.wait_for_function("window.__mer.state().mode === 'playing'", timeout=15000)
    time.sleep(1.5)

    e0 = fx(pg)
    check('sistema de efeitos ligado (controle pelas configurações)', e0['controleExterno'] is True, e0)
    check('qualidade do motor = configuração (Média)', e0['qualidade'] == 'media', e0['qualidade'])
    check('Média: pós-processamento sem calor', 'calor' not in e0['passes'], e0['passes'])

    # Longe da aldeia, um selvagem a 6 m, afinidade de fogo para a primeira magia.
    pg.evaluate("window.__mer.clearWilds(); window.__mer.teleport(0, 60)")
    time.sleep(0.6)
    pg.evaluate("window.__mer.patchMonster({affinity: {fogo: 70}})")
    time.sleep(0.3)
    wid = pg.evaluate("window.__mer.spawnWild('rasteiro', 1, 6)")
    time.sleep(0.5)
    pg.keyboard.press('q')  # trava no selvagem: a magia vai nele
    time.sleep(0.3)
    ativas = pg.evaluate('window.__mer.state().actives')
    print('ativas', ativas, 'selvagem', wid, flush=True)

    def selvagem():
        s = pg.evaluate('window.__mer.state()')
        w = next((w for w in s['wilds'] if w['id'] == wid), None)
        return (w['x'], w['z']) if w else (s['player']['x'], s['player']['z'] + 5)

    materiais0 = None
    programas = []
    for volta in range(6):
        # A magia pode derrotar o selvagem: se ele caiu, outro entra no lugar.
        vivos = [w['id'] for w in pg.evaluate('window.__mer.state().wilds') if w.get('hp', 1) > 0 and w.get('mode') != 'morto']
        if wid not in vivos:
            wid = pg.evaluate("window.__mer.spawnWild('rasteiro', 1, 6)")
            time.sleep(0.4)
        pg.evaluate('window.__mer.setEnergy(100)')
        # ---- Magia (tecla da Ativa 1): preparo e impacto pelos quadros do clipe.
        pg.keyboard.press('Digit2')
        formas = esperar(pg, 'window.__mer.efeitos().vivos.formas', 1.4)
        if volta == 0:
            pg.screenshot(path=str(OUT / 'j1_magia.png'))
            check('magia: formas do impacto na cena', formas > 0, formas)
        wx, wz = selvagem()
        # ---- Reação vapor no selvagem.
        combate2(pg, [{'tipo': 'reacao', 'reacao': 'vapor', 'alvo': {'lado': 'selvagem', 'id': wid}, 'x': wx, 'z': wz, 'raio': 2.5}])
        fum = esperar(pg, 'window.__mer.efeitos().vivos.fumaca', 0.6)
        if volta == 0:
            pg.screenshot(path=str(OUT / 'j2_vapor.png'))
            check('reação vapor: nuvem de vapor no selvagem', fum > 0, fum)
        # ---- Aparo perfeito.
        combate2(pg, [{'tipo': 'aparoPerfeito', 'defensor': {'lado': 'heroi', 'id': 0}, 'atacante': {'lado': 'selvagem', 'id': wid}}])
        ap = esperar(pg, 'window.__mer.efeitos().vivos.formas', 0.25)
        if volta == 0:
            pg.screenshot(path=str(OUT / 'j3_aparo.png'))
            check('aparo perfeito: faísca e anel', ap > 0, ap)
        # ---- Esquiva perfeita com câmera lenta.
        combate2(pg, [{'tipo': 'esquivaPerfeita', 'defensor': {'lado': 'heroi', 'id': 0}, 'atacante': {'lado': 'selvagem', 'id': wid}},
                      {'tipo': 'cameraLenta', 'fator': 0.3, 'ms': 600}])
        fan = esperar(pg, 'window.__mer.efeitos().vivos.fantasmas', 0.3)
        vin = pg.evaluate('window.__mer.efeitos().tela.vinheta')
        if volta == 0:
            pg.screenshot(path=str(OUT / 'j4_esquiva.png'))
            check('esquiva perfeita: fantasmas do monstro', fan > 0, fan)
            check('câmera lenta: vinheta na tela', vin > 0, vin)
        # ---- Aviso de golpe aparável vindo do selvagem.
        combate2(pg, [{'tipo': 'aviso', 'origem': {'lado': 'selvagem', 'id': wid}, 'golpe': 'teste', 'ms': 900, 'defesa': 'aparavel'}])
        av = esperar(pg, 'window.__mer.efeitos().vivos.formas', 0.3)
        if volta == 0:
            pg.screenshot(path=str(OUT / 'j5_aviso.png'))
            check('aviso aparável: anel que fecha no alvo', av > 0, av)
        time.sleep(0.8)
        if volta == 0:
            materiais0 = fx(pg)['materiais']
        programas.append(pg.evaluate('window.__mer.render().programs'))

    time.sleep(6)
    e1 = fx(pg)
    soma = pg.evaluate(SOMA)
    print('fim', json.dumps(e1), 'programas', programas, flush=True)
    check('depois de 6 voltas e 6 s o motor volta a zero', soma == 0, e1['vivos'])
    check('materiais do motor fixos depois da primeira volta', e1['materiais'] == materiais0, (materiais0, e1['materiais']))
    check('programas de shader sem crescer a cada volta', max(programas[1:]) == programas[1], programas)
    check('sem erro de página', not erros, erros[:5])
    b.close()

fim(OUT)
