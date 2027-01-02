"""Phase 22 smoke: achievement profile, achievements screen, villagers with routines, village boards,
build quest with a building, defense waves, dialogue choice, quest marks, frame/title rewards."""
import sys, time, json
from pathlib import Path
from playwright.sync_api import sync_playwright

import os as _os
sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
from mer_comum import RESULTADOS, check, fim, lancar  # noqa: E402  (injeta NOLOCK_JS em toda página)


URL = sys.argv[1]; OUT = Path(sys.argv[2]); OUT.mkdir(parents=True, exist_ok=True)
results = RESULTADOS
VALE = (-78, 22); GEADA = (6, -156)
with sync_playwright() as p:
    b = lancar(p)
    pg = b.new_page(viewport={"width": 1280, "height": 720})
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    pg.goto(URL)
    pg.wait_for_function("window.__mer && window.__mer.state().mode === 'title'", timeout=30000)
    pg.evaluate("localStorage.setItem('mer.tips.v1', JSON.stringify(['mover','camera','falar','selvagem','aparar','esquivar','fome','sede','noite','frio','nivel','mapa','emote']))")
    pg.click("[data-action=novo-jogo]"); pg.wait_for_selector(".core-screen:not(.hidden)")
    pg.click(".core-card[data-core=rubro]"); pg.wait_for_selector(".hatch-screen:not(.hidden)")
    pg.click("[data-action=comecar]")
    pg.wait_for_function("window.__mer.state().mode === 'playing'", timeout=10000)
    time.sleep(1.0)
    st = lambda: pg.evaluate("window.__mer.state()")
    s = st()
    vill = {v["id"]: v for v in s["villagers"]}
    new = ["moleiro", "colmeia", "bruma", "tecela", "duna", "ferrolho"]
    check("six new villagers are sculpted", all(vill.get(i, {}).get("tris", 0) > 1500 and vill[i]["bones"] > 10 for i in new), {i: vill.get(i) for i in new})
    check("hatching counts in the profile", s["profile"]["counters"].get("chocados") == 1 and s["profile"]["sets"].get("nucleos") == ["rubro"], s["profile"])
    pg.evaluate("window.__mer.emote('acenar')"); time.sleep(1.6)
    s = st()
    check("emote counted and 'Oi!' unlocked", s["profile"]["counters"].get("emotes", 0) >= 1 and s["profile"]["unlocked"] >= 1, s["profile"])
    prof = pg.evaluate("localStorage.getItem('mer.profile.v1')")
    check("profile kept on disk", prof and '"emote1"' in prof)

    # Routines
    pg.evaluate("window.__mer.world({hour: 23})"); pg.evaluate(f"window.__mer.teleport({VALE[0]}, {VALE[1] - 3})"); time.sleep(1.2)
    s = st()
    check("night: villagers go home", s["npcSpots"]["moleiro"]["act"] == "casa" and s["npcSpots"]["colmeia"]["act"] == "casa", s["npcSpots"]["moleiro"])
    pg.evaluate("window.__mer.world({hour: 18.5})"); time.sleep(1.0)
    a = st()["npcSpots"]["moleiro"]; time.sleep(1.0); b2 = st()["npcSpots"]["moleiro"]
    check("evening: the miller walks to the square", a["act"] == "praca" and (a["walking"] or b2["walking"] or (abs(b2["x"] - a["x"]) + abs(b2["z"] - a["z"]) > 0.3) or abs(b2["x"] - (-76.5)) < 0.5), (a, b2))
    pg.screenshot(path=str(OUT / "vale_evening.png"))

    # Village board
    pg.evaluate("window.__mer.world({hour: 10})")
    pg.evaluate(f"window.__mer.clearWilds(); window.__mer.teleport({VALE[0] + 2}, {VALE[1] + 9.2})"); time.sleep(1.4)
    s = st()
    check("board is the interactable", (s.get("interact") or "") in ("quadroVale", "vboard", "quadroVale"), s.get("interact"))
    check("board shows a '!' mark", s["village"]["boardMarks"].get("vale") == "❗", s["village"]["boardMarks"])
    pg.keyboard.press("e"); time.sleep(0.4)
    txt = pg.inner_text(".dialog-box") if pg.locator(".dialog-box:visible").count() else ""
    check("board dialog lists the village requests", "Quadro de Aldeia do Vale" in txt and ("Ronda" in txt or "Encomenda" in txt), txt[:200])
    pg.screenshot(path=str(OUT / "board.png"))
    pg.keyboard.press("Escape"); time.sleep(0.3)

    # Build quest
    for q in ["c1_vale", "v_abelhas", "v_flores", "v_defesa"]:
        pg.evaluate(f"window.__mer.setQuest('{q}', 'entregue')")
    pg.evaluate("window.__mer.setQuest('v_celeiro', 'ativa')")
    for it, n in [("fibra", 8), ("couro", 4), ("pedraFerro", 3)]:
        pg.evaluate(f"window.__mer.give('{it}', {n})")
    time.sleep(1.5)
    mol = st()["npcSpots"]["moleiro"]
    pg.evaluate(f"window.__mer.teleport({mol['x'] + 1.2}, {mol['z']})"); time.sleep(1.3)
    s = st()
    check("miller shows a '?' mark when the build is ready", s["village"]["marks"].get("moleiro") == "❔", s["village"]["marks"])
    pg.keyboard.press("e"); time.sleep(0.6)
    s = st()
    check("barn built and shown", "celeiro" in (s["village"]["builds"].get("vale") or []) and "vale:celeiro" in s["village"]["upgrades"], s["village"])
    pg.keyboard.press("Escape"); time.sleep(0.3)
    pg.evaluate(f"window.__mer.teleport({VALE[0] - 2}, {VALE[1] - 8})"); time.sleep(0.8)
    pg.screenshot(path=str(OUT / "barn.png"))

    # Choice
    pg.evaluate("window.__mer.setQuest('v_flores', 'concluida')"); pg.evaluate("window.__mer.give('frutaDoce', 6)")
    time.sleep(1.2)
    col = st()["npcSpots"]["colmeia"]
    pg.evaluate(f"window.__mer.teleport({col['x'] + 1.2}, {col['z']})"); time.sleep(1.0)
    pg.keyboard.press("e"); time.sleep(0.5)
    txt = pg.inner_text(".dialog-box")
    opts = pg.locator(".dialog-options [data-dialog^='c:']").count()
    check("delivery asks a question with options", opts == 2 and "mel" in txt.lower(), txt[:200])
    pg.screenshot(path=str(OUT / "choice.png"))
    pg.click(".dialog-options [data-dialog='c:1']"); time.sleep(0.5)
    s = st()
    check("choice remembered and counted", s["village"]["choices"].get("v_flores") == 1 and s["profile"]["counters"].get("escolhas") == 1, s["village"]["choices"])
    pg.keyboard.press("Escape"); time.sleep(0.3)

    # Defense
    for q in ["c2_geada", "g_peixe", "g_la", "g_forno"]:
        pg.evaluate(f"window.__mer.setQuest('{q}', 'entregue')")
    pg.evaluate("window.__mer.setQuest('g_defesa', 'ativa')")
    pg.evaluate(f"window.__mer.hero(0, {{hp: 9999}}); window.__mer.clearWilds(); window.__mer.teleport({GEADA[0]}, {GEADA[1]})"); time.sleep(1.5)
    w = st()["village"]["wave"]
    check("entering the village starts the defense", w and w["village"] == "geada", w)
    time.sleep(3.0)
    w = st()["village"]["wave"]
    check("a wave of wilds comes in", w and w["alive"] >= 3, w)
    pg.screenshot(path=str(OUT / "wave.png"))
    waves = 0
    for _ in range(3):
        pg.evaluate("window.__mer.clearWilds()"); time.sleep(1.5)
        waves += 1
        if st()["village"]["wave"] is None: break
        time.sleep(5.2)
    q = pg.evaluate("window.__mer.state().quests") if "quests" in st() else None
    s = st()
    check("three waves complete the defense quest", s["village"]["wave"] is None and waves == 3, (waves, s["village"]["wave"]))

    # Achievements screen
    pg.keyboard.press("Escape"); pg.wait_for_selector(".pause-screen:not(.hidden), [data-action=conquistas]:visible", timeout=4000)
    pg.click("[data-action=conquistas]"); pg.wait_for_selector(".achievements-screen:not(.hidden)")
    cards = pg.locator(".achievements-screen .ach").count()
    check("achievements screen lists all of them", cards >= 80, cards)
    check("summary shows count and points", "pontos" in pg.inner_text(".ach-summary"))
    check("secret ones show as ???", pg.locator(".ach.secret strong", has_text="???").count() >= 1)
    check("progress bars on counting ones", pg.locator(".ach-progress").count() >= 10)
    pg.screenshot(path=str(OUT / "achievements.png"))
    pg.click("[data-filter=estilo]"); time.sleep(0.2)
    n_style = pg.locator(".achievements-screen .ach").count()
    check("category filter narrows the list", 0 < n_style < cards, n_style)
    pg.click("[data-tab=linha]"); time.sleep(0.2)
    check("timeline lists unlocks", pg.locator(".ach-timeline li").count() >= 2)
    pg.screenshot(path=str(OUT / "timeline.png"))
    pg.click("[data-tab=recompensas]"); time.sleep(0.2)
    check("locked rewards cannot be picked", pg.locator("[data-reward='moldura:dourada']").is_disabled())
    pg.screenshot(path=str(OUT / "rewards.png"))
    pg.click("[data-action=fechar-conquistas]"); time.sleep(0.3)

    # Photo earns a frame; choose it
    pg.keyboard.press("F2"); time.sleep(0.4)
    pg.click("[data-action=salvar-foto]"); time.sleep(0.5)
    pg.click("[data-action=fechar-previa]"); time.sleep(0.2)
    pg.keyboard.press("Escape"); time.sleep(1.6)
    s = st()
    check("photo counted", s["profile"]["counters"].get("fotos") == 1, s["profile"]["counters"])
    pg.keyboard.press("Escape"); time.sleep(0.3)
    pg.click("[data-action=conquistas]"); pg.wait_for_selector(".achievements-screen:not(.hidden)")
    pg.click("[data-tab=recompensas]"); time.sleep(0.2)
    pg.click("[data-reward='moldura:simples']"); time.sleep(0.2)
    s = st()
    check("earned frame is chosen", s["profile"]["frame"] == "simples", s["profile"])
    pg.click("[data-action=fechar-conquistas]"); time.sleep(0.3)
    pg.keyboard.press("F2"); time.sleep(0.4)
    pg.click("[data-action=cartao]"); time.sleep(0.6)
    pg.screenshot(path=str(OUT / "card_frame.png"))
    pg.click("[data-action=fechar-previa]")
    check("no page errors", not errs, errs[:3])
    b.close()

fim(OUT)
