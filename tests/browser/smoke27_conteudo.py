"""Fases 36 a 38 no jogo de verdade: telas novas na pausa, cozinha com efeito, aparência no herói,
companheiro no campo, missão nova, presente com afinidade e voz, final da campanha com cena e epílogo,
e o desafio da semana com placar. Usa window.__mer (build de teste) só para encurtar caminhos."""
import sys, time, json
from pathlib import Path
from playwright.sync_api import sync_playwright

import os as _os
sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
from mer_comum import RESULTADOS, check, fim, lancar  # noqa: E402  (injeta NOLOCK_JS em toda página)

URL = sys.argv[1]; OUT = Path(sys.argv[2]); OUT.mkdir(parents=True, exist_ok=True)
st = lambda pg: pg.evaluate("window.__mer.state()")
ct = lambda pg: pg.evaluate("window.__mer.conteudo.estado()")
ev = lambda pg, js: pg.evaluate(js)


def esperar(pg, js, t=8.0):
    fim_t = time.time() + t
    while time.time() < fim_t:
        if pg.evaluate(js):
            return True
        time.sleep(0.15)
    return False


def quests(pg):
    return st(pg)["session"]["world"]["quests"]


def tem_item(pg, item):
    return item in json.dumps(st(pg)["session"]["inventory"])


def clicar_dialogo(pg, texto=None):
    """Clica uma opção do diálogo (a principal, ou a que contém o texto)."""
    sel = ".dialog-options button" + (f":has-text('{texto}')" if texto else ".btn-primary")
    pg.locator(sel).first.click()
    time.sleep(0.3)


with sync_playwright() as p:
    b = lancar(p)
    pg = b.new_page(viewport={"width": 1280, "height": 720})
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    pg.goto(URL)
    pg.wait_for_function("window.__mer && window.__mer.state().mode === 'title'", timeout=30000)
    pg.click("[data-action=novo-jogo]"); pg.wait_for_selector(".core-screen:not(.hidden)")
    pg.click(".core-card[data-core=rubro]"); pg.wait_for_selector(".hatch-screen:not(.hidden)")
    pg.click("[data-action=comecar]")
    pg.wait_for_function("window.__mer.state().mode === 'playing'", timeout=10000)
    time.sleep(1.0)
    ev(pg, "window.__mer.clearWilds()")

    # ---------- Pausa: o bloco com as 7 telas ----------
    pg.keyboard.press("Escape")
    esperar(pg, "window.__mer.state().mode === 'paused'", 3)
    n = pg.locator(".pausa-v4 button").count()
    check("pausa tem as 7 telas novas", n == 7, n)
    pg.screenshot(path=str(OUT / "01_pausa.png"))
    pg.click("[data-action=abrir-lore]")
    check("lore abre da pausa", esperar(pg, "window.__mer.conteudo.estado().tela === 'lore'", 3), ct(pg)["tela"])
    pg.screenshot(path=str(OUT / "02_lore.png"))
    pg.keyboard.press("Escape")
    esperar(pg, "window.__mer.state().mode === 'playing'", 3)
    abertas = []
    for t in ["placar", "moradores", "companheiro", "desafios", "receitas"]:
        ev(pg, f"window.__mer.conteudo.abrir('{t}')"); time.sleep(0.35)
        if ct(pg)["tela"] == t:
            abertas.append(t)
        pg.screenshot(path=str(OUT / f"03_tela_{t}.png"))
        pg.keyboard.press("Escape"); time.sleep(0.25)
    check("as telas abrem no jogo e fecham com Esc", len(abertas) == 5 and st(pg)["mode"] == "playing", abertas)
    pg.keyboard.press("o"); time.sleep(0.3)
    check("atalho O abre o livro de receitas", ct(pg)["tela"] == "receitas", ct(pg)["tela"])
    pg.keyboard.press("o"); time.sleep(0.3)
    check("a mesma tecla fecha", st(pg)["mode"] == "playing", st(pg)["mode"])

    # ---------- Cozinha: duas receitas na fogueira, missão nova e efeito ----------
    ev(pg, "window.__mer.setQuest('l_cozinha', 'ativa')")
    ev(pg, "window.__mer.give('frutaDoce', 6)")
    ev(pg, "window.__mer.conteudo.irEstacao('fogueira')"); time.sleep(0.6)
    check("a fogueira é interagível", st(pg).get("interact") == "fogueira", st(pg).get("interact"))
    pg.keyboard.press("e"); time.sleep(0.4)
    check("E na fogueira abre as receitas", ct(pg)["tela"] == "receitas" and ct(pg)["estacao"] == "fogueira", ct(pg))
    pg.click("[data-receita-cozinhar=espetoFruta]"); time.sleep(0.3)
    pg.click("[data-receita-cozinhar=espetoFruta]"); time.sleep(0.3)
    pg.screenshot(path=str(OUT / "04_cozinha.png"))
    c = ct(pg)
    check("cozinhou dois espetinhos", c["cozinhados"] >= 2 and tem_item(pg, "espetoFruta"), c["cozinhados"])
    pg.keyboard.press("Escape"); time.sleep(0.3)
    check("missão nova concluída ao cozinhar", quests(pg).get("l_cozinha", {}).get("state") == "concluida", quests(pg).get("l_cozinha"))
    # Efeito: a fome cai mais devagar com o espetinho (Fartura).
    ev(pg, "window.__mer.setSurvival({ fome: 90 })"); ev(pg, "window.__mer.simulate(60)")
    sem = 90 - st(pg)["monster"]["survival"]["fome"]
    ev(pg, "window.__mer.setSurvival({ fome: 30 })")
    pg.keyboard.press("f"); time.sleep(0.4)
    buffs = [x["id"] for x in ct(pg)["buffs"]]
    check("comer o espetinho dá Fartura", "fartura" in buffs, buffs)
    ev(pg, "window.__mer.setSurvival({ fome: 90 })"); ev(pg, "window.__mer.simulate(60)")
    com = 90 - st(pg)["monster"]["survival"]["fome"]
    check("com Fartura a fome cai bem mais devagar", sem > 0 and com < sem * 0.8, {"sem": round(sem, 2), "com": round(com, 2)})

    # ---------- Entregar a missão nova (Dona Fivela) ----------
    ev(pg, "window.__mer.teleport(-7, -4.4)"); time.sleep(0.6)
    pg.keyboard.press("e"); time.sleep(0.5)
    pg.screenshot(path=str(OUT / "05_entrega.png"))
    q = quests(pg).get("l_cozinha", {}).get("state")
    check("missão nova entregue (Cozinha de campo)", q == "entregue", q)
    check("a recompensa ensina uma receita", "carnePimenta" in ct(pg)["receitas"], ct(pg)["receitas"])
    check("a mercadora fala (voz com a boca)", ct(pg)["fala"] == "mercador", ct(pg)["fala"])
    if pg.locator(".dialog-options button").count():
        clicar_dialogo(pg)
    pg.keyboard.press("Escape"); time.sleep(0.3)

    # ---------- Aparência: cores, padrão e acessório no herói (prévia 3D) ----------
    ev(pg, "window.__mer.conteudo.liberarAparencia()")
    ev(pg, "window.__mer.teleport(2, 4)"); time.sleep(0.5)
    ev(pg, "window.__mer.conteudo.abrir('aparencia')"); time.sleep(0.4)
    check("editor de aparência aberto", ct(pg)["tela"] == "aparencia", ct(pg)["tela"])
    pg.click("[data-zona=corpo]"); time.sleep(0.15)
    pg.locator("[data-cor]").nth(5).click(); time.sleep(0.15)
    pg.click("[data-tab=padrao]"); time.sleep(0.15)
    pg.click("[data-padrao=listras]"); time.sleep(0.15)
    pg.click("[data-tab=acessorios]"); time.sleep(0.15)
    pg.locator("[data-acessorio]:not([data-acessorio$=':nenhum'])").first.click(); time.sleep(0.8)
    check("prévia 3D: o acessório já aparece no herói", len(ct(pg)["acessorios"]) >= 1, ct(pg)["acessorios"])
    pg.screenshot(path=str(OUT / "06_aparencia_previa3d.png"))
    pg.click("[data-action=salvar-aparencia]"); time.sleep(0.3)
    pg.keyboard.press("Escape"); time.sleep(0.6)
    c = ct(pg)
    check("aparência salva fica no herói", c["aparencia"] is not None and c["aparencia"]["padrao"] == "listras" and len(c["acessorios"]) >= 1, {"ap": c["aparencia"], "acc": c["acessorios"]})
    pg.screenshot(path=str(OUT / "07_heroi_aparencia.png"))

    # ---------- Companheiro: ajudar um selvagem, ele segue e luta ----------
    # Longe da clareira: a aldeia empurra os selvagens para fora.
    ev(pg, "window.__mer.teleport(40, 30)"); time.sleep(1.0)
    ev(pg, "window.__mer.clearWilds()")
    ev(pg, "window.__mer.setQuest('l_amigo', 'ativa')")
    nec = ev(pg, "window.__mer.conteudo.necessitado('rasteiro')")
    check("achou um selvagem precisando de ajuda", nec is not None, nec)
    if nec:
        ev(pg, f"window.__mer.give('{nec['item']}', 2)"); time.sleep(0.8)
        pg.screenshot(path=str(OUT / "08_necessitado.png"))
        # Chega ao lado dele (ele anda devagar, mas anda).
        ev(pg, f"(() => {{ const w = window.__mer.state().wilds.find(x => x.id === {nec['id']}); if (w) window.__mer.teleport(w.x + 1.2, w.z); }})()")
        alvo = esperar(pg, f"window.__mer.state().interact === {nec['id']}", 3)
        check("o selvagem necessitado é interagível", alvo, st(pg).get("interact"))
        pg.keyboard.press("e"); time.sleep(0.6)
    c = ct(pg)["companheiro"]
    check("o ajudado vira companheiro, com modelo no mundo", c is not None and c["modelo"], c)
    check("ajudar conta para a missão", quests(pg).get("l_amigo", {}).get("state") == "concluida", quests(pg).get("l_amigo"))
    check("HUD do companheiro aparece", pg.locator(".comp-hud:not(.hidden)").count() == 1)
    ev(pg, "window.__mer.teleport(56, 44)")
    segue = esperar(pg, "(() => { const c = window.__mer.conteudo.estado().companheiro; const p = window.__mer.state().player; return !!c && Math.hypot(c.x - p.x, c.z - p.z) < 5; })()", 8)
    check("o companheiro segue o jogador", segue, {"comp": ct(pg)["companheiro"], "player": st(pg)["player"]})
    time.sleep(0.6)
    pg.screenshot(path=str(OUT / "09_companheiro.png"))
    ev(pg, "window.__mer.clearWilds()")
    wid = ev(pg, "window.__mer.spawnWild('escaldante', 1, 4)")
    bateu = esperar(pg, f"(() => {{ const w = window.__mer.state().wilds.find(x => x.id === {wid}); return !w || w.hp < w.maxHp; }})()", 12)
    pg.screenshot(path=str(OUT / "10_companheiro_luta.png"))
    check("o companheiro luta (o selvagem hostil apanha)", bateu, ct(pg)["companheiro"])
    ev(pg, "window.__mer.clearWilds()")

    # ---------- Presente e afinidade (Mestra Trigal), com a voz ----------
    ev(pg, "window.__mer.give('mel', 2)"); ev(pg, "window.__mer.give('frutaDoce', 2)")
    ev(pg, "window.__mer.teleport(-81, 21.4)"); time.sleep(1.0)
    antes = ct(pg)["afinidade"].get("trigal", 0)
    pg.keyboard.press("e"); time.sleep(0.5)
    check("conversar conta afinidade", ct(pg)["afinidade"].get("trigal", 0) > antes, ct(pg)["afinidade"])
    check("a chefe fala com voz", ct(pg)["fala"] == "trigal", ct(pg)["fala"])
    boca = esperar(pg, "window.__mer.conteudo.estado().falaAbertura > 0", 3)
    check("a boca da chefe abre com as sílabas", boca, ct(pg)["falaAbertura"])
    check("primeira fala tem a opção Amizade", pg.locator(".dialog-options button:has-text('Amizade')").count() == 1)
    pg.screenshot(path=str(OUT / "11_amizade_opcao.png"))
    clicar_dialogo(pg, "Amizade")
    check("Amizade abre a tela de moradores", ct(pg)["tela"] == "moradores", ct(pg)["tela"])
    a1 = ct(pg)["afinidade"].get("trigal", 0)
    if pg.locator("[data-presente]").count():
        pg.locator("[data-presente]").first.click(); time.sleep(0.4)
    a2 = ct(pg)["afinidade"].get("trigal", 0)
    pg.screenshot(path=str(OUT / "12_presente.png"))
    check("dar presente muda a afinidade", a2 != a1, {"antes": a1, "depois": a2})
    pg.keyboard.press("Escape"); time.sleep(0.3)

    # ---------- Final da campanha: escolha com opções fechadas, cena e epílogo ----------
    ev(pg, "window.__mer.setQuest('c5_coracao', 'concluida')")
    ev(pg, "window.__mer.teleport(7, -5.2)"); time.sleep(0.8)
    pg.keyboard.press("e"); time.sleep(0.5)
    # O Tomo também recebe a "Um amigo selvagem": a entrega dela vem antes ("Tenho mais uma").
    for _ in range(3):
        if pg.locator(".dialog-options button:has-text('🔒')").count() or not pg.locator(".dialog-options button:has-text('Tenho mais uma')").count():
            break
        clicar_dialogo(pg, "Tenho mais uma")
    fechadas = pg.locator(".dialog-options button:has-text('🔒')").count()
    check("opções com condição fechada aparecem trancadas", fechadas >= 1, fechadas)
    pg.screenshot(path=str(OUT / "13_escolha_final.png"))
    clicar_dialogo(pg, "Deixar o Tomo selar")
    check("a campanha foi entregue", quests(pg).get("c5_coracao", {}).get("state") == "entregue", quests(pg).get("c5_coracao"))
    clicar_dialogo(pg)
    em_cena = esperar(pg, "!!window.__mer.conteudo.estado().cena", 3)
    check("a cena do final começa", em_cena, ct(pg)["cena"])
    time.sleep(2.0)
    pg.screenshot(path=str(OUT / "14_cena_final.png"))
    time.sleep(2.5)
    pg.screenshot(path=str(OUT / "15_cena_final_2.png"))
    if pg.locator("[data-action=pular-cena]").is_visible():
        pg.click("[data-action=pular-cena]"); time.sleep(0.4)
    vistas = 0
    for _ in range(10):
        time.sleep(0.2)
        if st(pg)["mode"] == "playing" or not pg.locator(".dialog-options button").first.is_visible():
            break
        if vistas == 0:
            pg.screenshot(path=str(OUT / "16_epilogo.png"))
        vistas += 1
        clicar_dialogo(pg)
    h = ct(pg)["historia"]
    check("epílogo mostrado e o final registrado", vistas >= 2 and h and h.get("final") == "vigilia", {"vistas": vistas, "historia": h})
    time.sleep(0.6)
    pg.screenshot(path=str(OUT / "16b_depois_do_final.png"))
    # O prêmio do final pode abrir a evolução (muito XP de uma vez): vale também.
    livre = esperar(pg, "window.__mer.state().mode === 'playing' || !!document.querySelector('.evolution-screen:not(.hidden)')", 3)
    check("cena e epílogo fecham e o jogo segue", livre and ct(pg)["cena"] is None and not pg.locator(".dialog-options button").first.is_visible(), st(pg)["mode"])
    if st(pg)["mode"] != "playing":
        for _ in range(40):
            if st(pg)["mode"] == "playing":
                break
            pg.keyboard.press("Enter"); time.sleep(0.5)

    # ---------- Desafio da semana com placar ----------
    ev(pg, "window.__mer.conteudo.abrir('desafios')"); time.sleep(0.4)
    pg.screenshot(path=str(OUT / "17_desafios.png"))
    pg.click("[data-action=iniciar-desafio]"); time.sleep(1.0)
    c = ct(pg)
    check("desafio da semana começa na Fenda", c["modoFenda"] is not None and c["modoFenda"]["tipo"] == "semana" and c["rift"] is not None, c["modoFenda"])
    pg.screenshot(path=str(OUT / "18_desafio_onda.png"))
    for _ in range(12):
        if ct(pg)["rift"] is None:
            break
        ev(pg, "window.__mer.clearWilds()"); time.sleep(0.5)
    u = ct(pg)["ultimo"]
    check("desafio termina com pontos", u is not None and u["tipo"] == "semana" and u["pontos"] > 0, u)
    check("o recorde vai para o placar", any(k.startswith("semana") and len(v) >= 1 for k, v in ct(pg)["placar"].items()), ct(pg)["placar"])
    ev(pg, "window.__mer.conteudo.abrir('placar')"); time.sleep(0.4)
    pg.screenshot(path=str(OUT / "19_placar.png"))
    pg.keyboard.press("Escape"); time.sleep(0.3)

    # ---------- Fenda sem fim e corrida de chefes (liberadas pelo atalho de depuração) ----------
    ev(pg, "window.__mer.endgame({ best: 10, bosses: true, level: 30 })")
    ev(pg, "window.__mer.conteudo.abrir('desafios')"); time.sleep(0.3)
    pg.click("[data-tab=semFim]"); time.sleep(0.2)
    pg.click("[data-action=iniciar-semfim]"); time.sleep(0.8)
    c = ct(pg)
    check("Fenda sem fim começa no andar 1", c["modoFenda"] is not None and c["modoFenda"]["tipo"] == "semFim" and c["modoFenda"]["andar"] == 1, c["modoFenda"])
    for _ in range(8):
        if ct(pg)["rift"] is None:
            break
        ev(pg, "window.__mer.clearWilds()"); time.sleep(0.5)
    desceu = esperar(pg, "(() => { const m = window.__mer.conteudo.estado().modoFenda; return !!m && m.andar === 2; })()", 6)
    check("vencer o andar desce para o próximo", desceu, ct(pg)["modoFenda"])
    pg.screenshot(path=str(OUT / "20_sem_fim_andar2.png"))
    ev(pg, "window.__mer.teleport(-38, 90)"); time.sleep(0.8)
    u = ct(pg)["ultimo"]
    check("sair da Fenda fecha a corrida sem fim com recorde", u is not None and u["tipo"] == "semFim" and u["pontos"] == 1, u)
    ev(pg, "window.__mer.conteudo.abrir('desafios')"); time.sleep(0.3)
    pg.click("[data-tab=chefes]"); time.sleep(0.2)
    pg.click("[data-action=iniciar-corrida]"); time.sleep(1.2)
    c = ct(pg)
    check("corrida de chefes acorda o primeiro chefe", c["corrida"] is not None and c["corrida"]["lutando"] is not None and st(pg).get("boss") is not None, c["corrida"])
    pg.screenshot(path=str(OUT / "21_corrida_chefes.png"))
    ev(pg, "window.__mer.boss(null)"); time.sleep(0.6)
    u = ct(pg)["ultimo"]
    check("perder uma luta encerra a corrida (sem recorde)", ct(pg)["corrida"] is None and u is not None and u["tipo"] == "chefes", u)

    check("no page errors", not errs, errs[:3])
    b.close()

fim(OUT)
