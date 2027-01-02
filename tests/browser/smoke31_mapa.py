"""Fase 31 jogada de verdade (no jogo, não na página isolada): entra no pântano e no planalto (nome no HUD
e névoa), resolve duas masmorras inteiras andando com o corpo do jogador (colisão, empurrão de bloco,
alavancas, fontes de elemento), sai pela porta, decora a Toca pela tela, salva, recarrega e confere a
decoração; um meteoro deixa Minério Estelar que dá para minerar; ninho e casa por perto.
"""
import sys, time, json
from pathlib import Path
from playwright.sync_api import sync_playwright

import os as _os
sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
from mer_comum import RESULTADOS, check, fim, lancar  # noqa: E402  (injeta NOLOCK_JS em toda página)

PRECISA_GPU = False
URL = sys.argv[1]; OUT = Path(sys.argv[2]); OUT.mkdir(parents=True, exist_ok=True)
DICAS = "localStorage.setItem('mer.tips.v1', JSON.stringify(['mover','camera','falar','selvagem','esquivar','fome','sede','noite','frio','nivel','mapa','emote']))"
M = "window.__mer.mapa31"


def esperar(pg, expr, seg=15.0):
    t0 = time.time()
    while time.time() - t0 < seg:
        if pg.evaluate(expr):
            return True
        time.sleep(0.25)
    return False


with sync_playwright() as p:
    b = lancar(p)
    pg = b.new_page(viewport={"width": 1280, "height": 720})
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    pg.goto(URL)
    pg.wait_for_function("window.__mer && window.__mer.state().mode === 'title'", timeout=60000)
    pg.evaluate(DICAS)
    pg.click("[data-action=novo-jogo]"); pg.wait_for_selector(".core-screen:not(.hidden)")
    pg.click(".core-card[data-core=rubro]"); pg.wait_for_selector(".hatch-screen:not(.hidden)")
    pg.click("[data-action=comecar]")
    pg.wait_for_function("window.__mer.state().mode === 'playing'", timeout=20000)
    time.sleep(1.0)
    est = lambda: pg.evaluate(f"{M}.estado()")

    # 1) Biomas novos: nome no HUD e névoa.
    pg.evaluate("window.__mer.teleport(405, -40)")
    ok = esperar(pg, "document.querySelector('.hud-biome-name')?.textContent === 'Brejo das Brumas'", 20)
    esperar(pg, f"{M}.estado().nevoa.nevoa > 0.5", 20)
    e = est()
    pg.screenshot(path=str(OUT / "pantano.png"))
    check("pântano: o HUD diz Brejo das Brumas", ok, pg.evaluate("document.querySelector('.hud-biome-name')?.textContent"))
    check("pântano: a névoa fecha a vista", e["nevoa"]["nevoa"] > 0.5 and e["nevoa"]["far"] < 140, e["nevoa"])
    pg.evaluate("window.__mer.teleport(-380, -100)")
    ok = esperar(pg, "document.querySelector('.hud-biome-name')?.textContent === 'Planalto dos Ventos'", 20)
    esperar(pg, f"{M}.estado().nevoa.nevoa < 0.05", 20)
    e = est()
    pg.screenshot(path=str(OUT / "planalto.png"))
    check("planalto: o HUD diz Planalto dos Ventos", ok, pg.evaluate("document.querySelector('.hud-biome-name')?.textContent"))
    check("planalto: sem névoa, vista longa", e["nevoa"]["nevoa"] < 0.05 and e["nevoa"]["far"] > 180, e["nevoa"])

    # 2) Masmorras: a solução do resolvedor, jogada com o corpo do jogador.
    for mid in ["grutaMusgo", "fornoAntigo"]:
        entrou = pg.evaluate(f"{M}.entrar('masmorra', '{mid}')")
        time.sleep(1.2)
        e = est()
        check(f"{mid}: entra, sem céu nem neblina, com o nome no HUD", entrou and e["interior"] and e["dentro"] == {"tipo": "masmorra", "id": mid}, e["hud"])
        pg.screenshot(path=str(OUT / f"{mid}_entrada.png"))
        sol = pg.evaluate(f"{M}.solucao('{mid}')")
        erro = None
        for k, ps in enumerate(sol or []):
            if ps["tipo"] == "andar":
                antes = est()["masmorra"]["jogador"]
                r = pg.evaluate(f"{M}.andar('{ps['dir']}')")
                if r == antes:
                    erro = (k, ps, "não andou")
                    break
            else:
                r = pg.evaluate(f"{M}.usar({ps['alvo']})")
                if r is None:
                    erro = (k, ps, "nada para usar")
                    break
            if k == len(sol) // 2:
                pg.screenshot(path=str(OUT / f"{mid}_meio.png"))
        time.sleep(0.8)
        e = est()
        pg.screenshot(path=str(OUT / f"{mid}_final.png"))
        check(f"{mid}: {len(sol or [])} passos jogados até o final", sol and erro is None and e["masmorra"]["chegou"], erro or e["masmorra"])
        check(f"{mid}: fica concluída no save", e["mundo"]["masmorras"].get(mid, {}).get("feita") is True, e["mundo"]["masmorras"])
        if mid == "grutaMusgo":
            check("grutaMusgo: o salão das raízes abre a página de lore", "masmorra:raiz" in e["lore"], e["lore"])
        pg.evaluate(f"{M}.sair()")
        time.sleep(0.8)
        e = est()
        check(f"{mid}: sai pela porta, com o mundo de volta", e["dentro"] is None and not e["interior"], e["hud"])

    # 2b) Caverna Cristalina: três passos ao norte levam ao poço de cristal (página de lore da fase 37).
    pg.evaluate(f"{M}.entrar('masmorra', 'cavernaCristal')")
    time.sleep(1.0)
    sem_pagina = "masmorra:cristal" not in est()["lore"]
    for _ in range(3):
        pg.evaluate(f"{M}.andar('n')")
    e = est()
    pg.screenshot(path=str(OUT / "cavernaCristal_poco.png"))
    check("cavernaCristal: o poço de cristal abre a página de lore", sem_pagina and "masmorra:cristal" in e["lore"], (e["masmorra"]["jogador"], e["lore"]))
    pg.evaluate(f"{M}.sair()")
    time.sleep(0.8)

    # 3) Toca: entra, abre a tela pela tecla de interagir, põe duas peças, salva, recarrega.
    pg.evaluate("window.__mer.give('fibra', 10)")
    pg.evaluate("window.__mer.give('erva', 10)")
    pg.evaluate(f"{M}.entrar('toca', 'toca')")
    time.sleep(1.0)
    pg.evaluate(f"{M}.irPara(0, 0)")
    time.sleep(0.6)
    rot = est()["interagir"]
    check("Toca: dentro, o jogo oferece Decorar a Toca", rot == "Decorar a Toca", rot)
    pg.keyboard.press("KeyE")
    aberta = esperar(pg, f"{M}.tocaVisivel()", 5)
    check("Toca: a tecla de interagir abre a tela de decoração", aberta)
    antes = len(est()["mundo"]["toca"]["pecas"])
    pg.click("[data-peca=tapeteFibra]"); pg.click("[data-cel='5,4']")
    pg.click("[data-peca=vasoErvas]"); pg.click("[data-cel='10,1']")
    time.sleep(0.3)
    pg.screenshot(path=str(OUT / "toca_tela.png"))
    pecas = est()["mundo"]["toca"]["pecas"]
    check("Toca: duas peças postas pela tela", len(pecas) == antes + 2 and {x["peca"] for x in pecas} >= {"tapeteFibra", "vasoErvas"}, pecas)
    # Na porta não pode: a tela diz o motivo e nada muda.
    pg.click("[data-peca=vasoErvas]"); pg.click("[data-cel='6,9']")
    aviso = pg.inner_text(".toca-aviso")
    check("Toca: peça na porta é recusada com o motivo", "porta" in aviso and len(est()["mundo"]["toca"]["pecas"]) == len(pecas), aviso)
    pg.click("[data-peca=vasoErvas]")
    pg.click("[data-action=fechar-toca]")
    time.sleep(0.8)
    pg.screenshot(path=str(OUT / "toca_sala.png"))
    pg.evaluate(f"{M}.sair()")
    time.sleep(0.5)
    pg.evaluate("window.__mer.save()")
    pg.reload()
    pg.wait_for_function("window.__mer && window.__mer.state().mode === 'title'", timeout=60000)
    pg.click("[data-action=continuar]")
    pg.wait_for_function("window.__mer.state().mode === 'playing'", timeout=20000)
    time.sleep(1.0)
    depois = est()["mundo"]["toca"]["pecas"]
    check("Toca: a decoração volta igual depois de recarregar", sorted(json.dumps(x, sort_keys=True) for x in depois) == sorted(json.dumps(x, sort_keys=True) for x in pecas), depois)
    check("masmorras concluídas continuam no save", all(est()["mundo"]["masmorras"].get(m, {}).get("feita") for m in ["grutaMusgo", "fornoAntigo"]))

    # 4) Meteoro: a noite da chuva deixa um veio de Minério Estelar que dá para minerar.
    met = pg.evaluate(f"{M}.meteoro()")
    check("há uma chuva de meteoros nos próximos dias", met is not None, met)
    if met:
        pg.evaluate(f"window.__mer.world({{clock: {met['clock']}}})")
        pg.evaluate(f"window.__mer.teleport({met['x'] + 1.2}, {met['z']})")
        ok = esperar(pg, f"({M}.estado().cena || {{}}).veios > 0", 15)
        pg.screenshot(path=str(OUT / "meteoro.png"))
        check("o veio de meteoro aparece no chão", ok, est()["cena"])
        veios_antes = est()["cena"]["veios"]
        antes = pg.evaluate(f"{M}.bolsa('minerioEstelar')")
        usado = pg.evaluate(f"{M}.interagir()")
        depois = pg.evaluate(f"{M}.bolsa('minerioEstelar')")
        check("minerar o veio dá Minério Estelar", usado == "vein" and depois > antes, (usado, antes, depois))
        time.sleep(1.5)
        check("o veio minerado some da cena", est()["cena"]["veios"] == veios_antes - 1, (veios_antes, est()["cena"]))

    # 5) Ninho: o guardião aparece perto, e com ele longe o ovo sai uma vez.
    pg.evaluate("window.__mer.world({clock: 7 * 1200 + 100})")
    time.sleep(1.5)
    ninhos = pg.evaluate(f"{M}.ninhos()")
    check("há ninhos com ovo", len(ninhos) > 0, ninhos)
    if ninhos:
        n = ninhos[0]
        pg.evaluate(f"window.__mer.teleport({n['x'] + 12}, {n['z']})")
        ok = esperar(pg, f"window.__mer.state().wilds.some(w => w.species === '{n['guardiao']}' && Math.hypot(w.x - {n['x']}, w.z - {n['z']}) < 8)", 10)
        pg.screenshot(path=str(OUT / "ninho.png"))
        check("o guardião do ninho aparece quando o jogador chega perto", ok, n)
        pg.evaluate("window.__mer.clearWilds()")
        pg.evaluate(f"window.__mer.teleport({n['x'] + 1}, {n['z']})")
        time.sleep(0.6)
        antes = est()["mundo"]["ovos"]
        usado = pg.evaluate(f"{M}.interagir()")
        time.sleep(1.5)
        check("pegar o ovo soma um ovo e o ninho fica vazio no ciclo", usado == "Pegar o ovo do ninho" and est()["mundo"]["ovos"] == antes + 1 and all(x["id"] != n["id"] for x in pg.evaluate(f"{M}.ninhos()")), usado)

    # 6) Uma casa da aldeia: entra e sai.
    entrou = pg.evaluate(f"{M}.entrar('casa', 'vale-0')")
    time.sleep(1.0)
    pg.screenshot(path=str(OUT / "casa.png"))
    check("casa da aldeia: entra no interior", entrou and est()["dentro"] == {"tipo": "casa", "id": "vale-0"})
    pg.evaluate(f"{M}.sair()")
    time.sleep(0.5)
    check("casa da aldeia: sai de volta para o mundo", est()["dentro"] is None)

    check("sem erros na página", not errs, errs[:3])
    b.close()

fim(OUT)
