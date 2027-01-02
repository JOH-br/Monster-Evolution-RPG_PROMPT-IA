"""Fase 32 (Combate 2.0) jogado dentro do jogo, no build de teste, pela API window.__mer.

O que ele faz de verdade, com as teclas do jogo:
- aparar (Z) a mordida de um selvagem na hora certa, e esquivar (C) na hora certa (esquiva perfeita + câmera lenta);
- a corrente de golpes leves (1, 1, 1 = Rodopio) e o golpe pesado (X);
- uma reação elemental: o selvagem já tem a marca de água e a ativa de fogo do monstro reage (Vapor);
- os quatro chefes novos com rostos diferentes entre si, e dois selvagens da mesma espécie com rostos diferentes;
- vencer a Brumagoa na Lagoa Turva (arena do MAPA): barra do chefe, vitória anotada e o aviso de vitória.
A janela do aparo é de 160 ms: o toque da tecla sai de dentro da página, no quadro certo (window.dispatchEvent),
pelo mesmo caminho do teclado (onGlobalKey). O Python só espera o resultado.

Uso: python -I smoke32_combate2.py <url do build de teste> <pasta de saída>
"""
import os
import sys
import time
from pathlib import Path

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mer_comum import check, fim, lancar  # noqa: E402  (injeta NOLOCK_JS em toda página)
from playwright.sync_api import sync_playwright  # noqa: E402

# A janela do aparo (160 ms) e a da esquiva perfeita (130 ms) precisam de quadros curtos.
PRECISA_GPU = True

URL = sys.argv[1]
OUT = Path(sys.argv[2])
OUT.mkdir(parents=True, exist_ok=True)

st = lambda page: page.evaluate('window.__mer.state()')
c2 = lambda page: page.evaluate('window.__mer.c2()')

# Aperta `code` quando o selvagem `id` estiver a `ms` do fim do preparo da mordida. Devolve uma promessa.
NA_HORA_JS = """([id, code, ms, limite]) => new Promise((ok) => {
  const t0 = performance.now();
  const olhar = () => {
    const w = window.__mer.c2().selvagens.find((x) => x.id === id);
    if (!w || performance.now() - t0 > limite) return ok(false);
    if (w.mode === 'preparar' && w.windup * 1000 <= ms) {
      window.dispatchEvent(new KeyboardEvent('keydown', { code, key: code.slice(3).toLowerCase(), bubbles: true }));
      window.dispatchEvent(new KeyboardEvent('keyup', { code, key: code.slice(3).toLowerCase(), bubbles: true }));
      return ok(true);
    }
    requestAnimationFrame(olhar);
  };
  olhar();
})"""


def sandbox(page):
    page.goto(URL)
    page.wait_for_function("window.__mer && window.__mer.state().mode === 'title'", timeout=60000)
    page.click('[data-action=sandbox]')
    page.wait_for_selector('.core-screen:not(.hidden)')
    page.click('.core-card[data-core=rubro]')
    page.wait_for_selector('.hatch-screen:not(.hidden)')
    page.click('.base-btn[data-base=bipede]')
    page.click('[data-action=comecar]')
    page.wait_for_function("window.__mer.state().mode === 'playing'", timeout=15000)
    time.sleep(0.5)


def curar(page):
    page.evaluate('(() => { const m = window.__mer.state().monster; window.__mer.hero(0, { hp: m.maxHp }); })()')


def tecla(page, code, vezes=1, pausa=0.12):
    for _ in range(vezes):
        page.keyboard.press(code)
        time.sleep(pausa)


def um_selvagem(page, especie, nivel, dist):
    page.evaluate('window.__mer.clearWilds()')
    time.sleep(0.2)
    wid = page.evaluate(f"window.__mer.spawnWild('{especie}', {nivel}, {dist})")
    time.sleep(0.3)
    return wid


with sync_playwright() as p:
    b = lancar(p)
    ctx = b.new_context(viewport={'width': 1280, 'height': 720})
    page = ctx.new_page()
    erros = []
    page.on('pageerror', lambda e: erros.append(str(e)))
    page.on('console', lambda m: erros.append(m.text) if m.type == 'error' else None)
    sandbox(page)
    check('os botões de toque de aparar e de golpe pesado existem', page.locator('.tc-parry').count() == 1 and page.locator('.tc-heavy').count() == 1)
    barra = page.eval_on_selector_all('.action-bar .ab-key', 'els => els.map(e => e.textContent)')
    check('a barra mostra X (golpe pesado) e Z (aparar)', 'X' in barra and 'Z' in barra, barra)
    page.evaluate('window.__mer.teleport(0, 60)')
    page.evaluate("window.__mer.world({ hour: 12, weather: 'limpo' })")
    time.sleep(0.6)

    # ---- Aparar a mordida
    aparos = 0
    for tentativa in range(4):
        wid = um_selvagem(page, 'geadinho', 3, 2)
        curar(page)
        page.evaluate(NA_HORA_JS, [wid, 'KeyZ', 90, 9000])
        time.sleep(0.5)
        aparos = c2(page)['contagem']['aparos']
        if aparos:
            break
    check('Z na hora certa apara a mordida (sem dano, selvagem tonto)', aparos >= 1, c2(page)['contagem'])
    page.screenshot(path=str(OUT / 'c1_aparo.png'))

    # ---- Esquiva perfeita (e câmera lenta curta)
    perfeitas, lenta = 0, 1
    for tentativa in range(4):
        wid = um_selvagem(page, 'geadinho', 3, 2)
        curar(page)
        time.sleep(0.9)
        page.evaluate(NA_HORA_JS, [wid, 'KeyC', 60, 9000])
        time.sleep(0.12)
        lenta = min(lenta, c2(page)['escala'])
        time.sleep(0.5)
        perfeitas = c2(page)['contagem']['esquivasPerfeitas']
        if perfeitas:
            break
    check('C na hora certa dá esquiva perfeita', perfeitas >= 1, c2(page)['contagem'])
    check('a esquiva perfeita desacelera o mundo por um instante', lenta < 1, lenta)

    # ---- Combo leve e golpe pesado
    page.evaluate('window.__mer.clearWilds()')
    time.sleep(0.6)
    wid = um_selvagem(page, 'rasteiro', 30, 1.8)
    hp0 = next(w['hp'] for w in c2(page)['selvagens'] if w['id'] == wid)
    clipes = set()
    for _ in range(3):
        page.keyboard.press('Digit1')
        # a mesma cadência de antes (cerca de 0,42 s entre os toques), para a corrente não quebrar
        t0 = time.time()
        while time.time() - t0 < 0.38:
            clipes.add(page.evaluate('window.__mer.c2().clipe'))
            time.sleep(0.06)
    time.sleep(0.7)
    tecla(page, 'KeyX', 1)
    time.sleep(0.9)
    # Fase 27 (ARTE): o evento 'golpe' toca o clipe do combo no corpo (combo.L, combo.LL, combo.LLL).
    check('o corpo toca os clipes do combo', any(str(c).startswith('combo.') for c in clipes), clipes)
    k = c2(page)['contagem']['combos']
    w = next((w for w in c2(page)['selvagens'] if w['id'] == wid), None)
    check('1, 1, 1 fecha a corrente leve (Rodopio)', k.get('LLL', 0) >= 1, k)
    check('X é o golpe pesado', k.get('P', 0) + k.get('LP', 0) + k.get('LLP', 0) + k.get('PP', 0) >= 1, k)
    check('os golpes do combo tiram vida', w is not None and w['hp'] < hp0, (hp0, w and w['hp']))
    page.screenshot(path=str(OUT / 'c2_combo.png'))

    # ---- Reação elemental: marca de água no selvagem + ativa de fogo (projétil) = Vapor
    wid = um_selvagem(page, 'rasteiro', 30, 6)
    page.keyboard.press('KeyQ')
    time.sleep(0.3)
    page.evaluate('window.__mer.setEnergy(999)')
    page.evaluate(f"window.__mer.marcar({wid}, 'agua')")
    r0 = c2(page)['contagem']['reacoes']
    tecla(page, 'Digit2', 1)
    for _ in range(20):
        time.sleep(0.15)
        if c2(page)['contagem']['reacoes'] > r0:
            break
    s = st(page)
    cc = c2(page)
    check('a ativa de fogo reage com a marca de água', cc['contagem']['reacoes'] > r0 and cc['ultimaReacao'] is not None, (cc['ultimaReacao'], s['actives']))
    check('a reação entra no diário do mundo', cc['ultimaReacao'] in s['session']['world']['reacoes'], s['session']['world']['reacoes'])
    toasts = page.inner_text('.toasts') if page.locator('.toasts').count() else ''
    check('aviso "Reação descoberta"', 'Reação descoberta' in toasts, toasts[:200])
    page.screenshot(path=str(OUT / 'c3_reacao.png'))
    page.keyboard.press('KeyQ')

    # ---- Rostos: dois selvagens da mesma espécie e os quatro chefes novos
    page.evaluate('window.__mer.clearWilds()')
    time.sleep(0.3)
    page.evaluate("window.__mer.spawnWild('rasteiro', 2, 5)")
    page.evaluate("window.__mer.spawnWild('rasteiro', 2, 7)")
    time.sleep(0.4)
    rs = [r['face'] for r in c2(page)['rostos'] if r['species'] == 'rasteiro']
    check('dois selvagens da mesma espécie têm rostos diferentes', len(rs) >= 2 and rs[0] and rs[0] != rs[1], rs[:2])
    assin = {}
    for cid in ('brumagoa', 'altaneiro', 'grilhao', 'lumiara'):
        page.evaluate('window.__mer.clearWilds()')
        page.evaluate('window.__mer.teleport(0, 60)')
        time.sleep(0.3)
        ok = page.evaluate(f"window.__mer.chefeNovo('{cid}', true)")
        time.sleep(1.2)
        ch = c2(page)['chefe']
        assin[cid] = ch and ch['rosto']
        # Para a foto do rosto: o monstro recua para longe do chefe (ele vem andando de frente para a câmera).
        s = st(page)
        if ch:
            dx, dz = s['player']['x'] - ch['x'], s['player']['z'] - ch['z']
            dd = max(0.1, (dx * dx + dz * dz) ** 0.5)
            page.evaluate(f"window.__mer.teleport({ch['x'] + dx / dd * 15}, {ch['z'] + dz / dd * 15})")
            time.sleep(0.5)
        page.evaluate("document.querySelector('.toasts')?.replaceChildren()")
        page.screenshot(path=str(OUT / f'c4_rosto_{cid}.png'))
        page.evaluate('window.__mer.chefeNovo(null)')
        time.sleep(0.3)
    check('os quatro chefes novos nascem com rosto próprio', all(assin.values()), {k: (v or '')[:40] for k, v in assin.items()})
    check('os quatro rostos são diferentes entre si', len(set(assin.values())) == 4)

    # ---- Vencer a Brumagoa na arena do pântano
    page.evaluate('window.__mer.clearWilds()')
    ok = page.evaluate("window.__mer.chefeNovo('brumagoa')")
    time.sleep(2.5)
    cc = c2(page)
    check('entrar na Lagoa Turva acorda a Brumagoa (arena do MAPA)', ok and cc['chefe'] and cc['chefe']['id'] == 'brumagoa', cc['chefe'] and cc['chefe']['id'])
    s = st(page)
    # A Lagoa Turva é a arena que o MAPA reservou no pântano (420, -142), raio 18.
    d = ((s['player']['x'] - 420) ** 2 + (s['player']['z'] + 142) ** 2) ** 0.5
    check('a luta é na Lagoa Turva (arena do pântano do MAPA)', d < 18, round(d, 1))
    check('barra do chefe no topo', page.locator('.boss-bar:not(.hidden)').count() == 1)
    page.screenshot(path=str(OUT / 'c5_brumagoa.png'))
    aviso_visto = False
    fim_t = time.time() + 60
    while time.time() < fim_t:
        cc = c2(page)
        ch = cc['chefe']
        if not ch:
            break
        curar(page)
        if ch['golpe']:
            aviso_visto = True
        # Primeiro espera um golpe avisado (até 20 s); com a máquina livre, bater logo acabava a luta antes do aviso.
        if ch['alvejavel'] and (aviso_visto or time.time() > fim_t - 40):
            page.evaluate(f"window.__mer.hitWild({ch['wildId']}, {max(1, int(ch['vidaMax'] * 0.2))})")
        time.sleep(0.35)
    s = st(page)
    check('a Brumagoa avisa os golpes (marca no chão)', aviso_visto)
    check('vitória: a luta acaba', c2(page)['chefe'] is None)
    check('vitória anotada no mundo', s['session']['world']['chefes'].get('brumagoa') == 1, s['session']['world']['chefes'])
    toasts = page.inner_text('.toasts') if page.locator('.toasts').count() else ''
    check('aviso de vitória', 'Vitória sobre Brumagoa' in toasts, toasts[:200])
    check('a barra do chefe some', page.locator('.boss-bar:not(.hidden)').count() == 0)
    page.screenshot(path=str(OUT / 'c6_vitoria.png'))

    # ---- Fases 31 e 32: o Grilhão acorda na sala final do Forno Antigo, no chão do espaço (gancho do MAPA).
    page.evaluate('window.__mer.clearWilds()')
    dentro = page.evaluate("window.__mer.mapa31.entrar('masmorra', 'fornoAntigo')")
    check('entra no Forno Antigo', dentro)
    time.sleep(0.5)
    page.evaluate('window.__mer.mapa31.irPara(0, -8)')
    fim_t = time.time() + 6
    while time.time() < fim_t and (c2(page)['chefe'] or {}).get('id') != 'grilhao':
        time.sleep(0.2)
    ch = c2(page)['chefe']
    check('o Grilhão acorda na sala final do Forno Antigo', bool(ch) and ch['id'] == 'grilhao', ch and ch['id'])
    check('sem voar durante a luta do chefe novo (bloqueio do VOO)', c2(page)['vooBloqueado'])
    check('o Grilhão fica dentro da sala (coordenadas do espaço)', bool(ch) and abs(ch['x']) < 8 and abs(ch['z'] + 10) < 8, ch and (ch['x'], ch['z']))
    page.screenshot(path=str(OUT / 'c7_forno.png'))
    page.evaluate('window.__mer.mapa31.sair()')
    fim_t = time.time() + 5
    while time.time() < fim_t and c2(page)['chefe'] is not None:
        time.sleep(0.2)
    check('sair da masmorra encerra a luta', c2(page)['chefe'] is None)
    check('o voo volta a valer depois da luta (bloqueio do chefe solto)', not c2(page)['vooBloqueado'])

    # O som (fase 29) e os efeitos escutam ouvirCombate2: a cena tem de publicar cada momento da luta. A marca
    # elemental aqui é posta pelo depurador (não publica); a regra que a publica está em tests/reacoes.test.ts.
    ev = page.evaluate('window.__mer.eventosC2()')
    faltam = [t for t in ('golpe', 'golpeAtivo', 'hitstop', 'aparoPerfeito', 'esquivaPerfeita', 'cameraLenta', 'reacao', 'aviso', 'chefe') if not ev.get(t)]
    check('a cena publica os eventos do Combate 2.0 (golpe, aparo, esquiva, reação, aviso, chefe)', not faltam, (faltam, ev))
    # Som (fase 29) e efeitos (fase 28) aparecem sozinhos quando a cena publica os eventos.
    pico = page.evaluate('window.__mer.picoEfeitosC2()')
    check('os efeitos da fase 28 aparecem no aparo, na esquiva perfeita e na reação', all(pico.get(t, 0) > 0 for t in ('aparoPerfeito', 'esquivaPerfeita', 'reacao')), pico)
    tocados = page.evaluate('window.__mer.som().motor.tocados')
    check('o som da fase 29 toca o aparo e a esquiva perfeita', tocados.get('combate2:aparoPerfeito', 0) > 0 and tocados.get('combate2:esquivaPerfeita', 0) > 0, {k: v for k, v in tocados.items() if 'apar' in k or 'esquiv' in k})
    check('sem erro na página', not erros, erros[:3])
    b.close()

fim(OUT)
