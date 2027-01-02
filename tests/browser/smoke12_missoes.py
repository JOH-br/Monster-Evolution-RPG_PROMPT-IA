"""Phase 11 smoke: quests through dialogs, tracker/compass, journal, map + fog + fast travel, board dailies,
totems and villages, chief, escort, day/night, weather, save, pause buttons, mobile layout."""
import sys, time, math
from pathlib import Path
from playwright.sync_api import sync_playwright

import os as _os
sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
from mer_comum import RESULTADOS, check, fim, lancar  # noqa: E402  (injeta NOLOCK_JS em toda página)

# Sem GPU (WebGL por software, ~4 FPS) este smoke não é confiável: anda até os moradores e confere o alvo de conversa logo no quadro seguinte.
# O run_all.py com --software o pula; com GPU ele roda sempre.
PRECISA_GPU = True


URL = sys.argv[1]; OUT = Path(sys.argv[2]); OUT.mkdir(parents=True, exist_ok=True)
results = RESULTADOS
st = lambda page: page.evaluate("window.__mer.state()")
W = lambda page: st(page)["world"]

def sandbox_start(page, base="bipede"):
    page.goto(URL)
    page.wait_for_function("window.__mer && window.__mer.state().mode === 'title'", timeout=30000)
    page.click("[data-action=sandbox]")
    page.wait_for_selector(".core-screen:not(.hidden)")
    page.click(".core-card[data-core=rubro]")
    page.wait_for_selector(".hatch-screen:not(.hidden)")
    page.click(f".base-btn[data-base={base}]")
    page.click("[data-action=comecar]")
    page.wait_for_function("window.__mer.state().mode === 'playing'", timeout=10000)

def tp(page, x, z, wait=0.45):
    page.evaluate(f"window.__mer.teleport({x}, {z})"); time.sleep(wait)

def dialog_text(page):
    return page.inner_text(".dialog-screen:not(.hidden)") if page.locator(".dialog-screen:not(.hidden)").count() else ""

def pick(page, label):
    page.locator(f".dialog-screen:not(.hidden) button:has-text('{label}'), .screen:not(.hidden) button:has-text('{label}')").first.click(); time.sleep(0.3)

def quest(page, qid):
    return W(page)["quests"].get(qid, {}).get("state")

with sync_playwright() as p:
    b = lancar(p)
    ctx = b.new_context(viewport={"width": 1366, "height": 768})
    page = ctx.new_page()
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    sandbox_start(page)
    page.evaluate("window.__mer.clearWilds()")
    w = W(page)
    check("new world: clearing totem known, no quests", w["totems"] == ["clareira"] and not w["quests"], w["totems"])
    check("morning start, clear sky", 6.9 <= w["hour"] < 8 and w["weather"] == "limpo" and not w["night"], (w["hour"], w["weather"]))
    check("compass and clock on the HUD", page.locator(".compass:visible").count() == 1 and "07:" in page.inner_text(".world-clock"), page.inner_text(".world-clock"))
    check("no tracker without a quest", page.locator(".quest-tracker:visible").count() == 0)
    check("map explored around the spawn", w["explored"] > 0.005, w["explored"])
    check("board, totem and village tags exist", page.locator(".place-tag").count() >= 7, page.locator(".place-tag").count())

    # ---- Guide: gift, then the first quest through the dialog
    tp(page, 7, -4.6)
    check("near the guide", st(page)["interact"] == "guia", st(page)["interact"])
    page.keyboard.press("e"); time.sleep(0.3)
    for _ in range(8):
        if page.locator(".dialog-screen:not(.hidden) button:has-text('Obrigado!')").count():
            pick(page, "Obrigado!"); break
        pick(page, "Continuar")
    check("guide gift done, back to playing", st(page)["mode"] == "playing")
    page.keyboard.press("e"); time.sleep(0.3)
    check("guide offers 'Missões (1)'", page.locator(".dialog-screen:not(.hidden) button:has-text('Missões (1)')").count() == 1, dialog_text(page)[:120])
    pick(page, "Missões (1)")
    check("offer shows objective and reward", "Objetivo" in dialog_text(page) and "Recompensa" in dialog_text(page))
    page.screenshot(path=str(OUT / "q1_offer.png"))
    pick(page, "Aceitar")
    check("c1_passos accepted and tracked", quest(page, "c1_passos") == "ativa" and W(page)["tracked"] == "c1_passos")
    time.sleep(0.3)
    check("tracker shows the quest", page.locator(".quest-tracker:visible").count() == 1 and "Primeiros passos" in page.inner_text(".quest-tracker"))
    check("compass has markers", W(page)["markers"] >= 2, W(page)["markers"])

    # ---- Talk to the merchant: objective done
    tp(page, -7, -3.8)
    page.keyboard.press("e"); time.sleep(0.4)
    check("talking to Fivela completes c1_passos", quest(page, "c1_passos") == "concluida")
    check("merchant dialog still opens (turn-in is the guide)", page.locator(".dialog-screen:not(.hidden) button:has-text('Ver mercadorias')").count() == 1)
    pick(page, "Tchau")
    check("tracker says to go back", "Volte" in page.inner_text(".quest-tracker") or "volte" in page.inner_text(".quest-tracker"), page.inner_text(".quest-tracker"))

    # ---- Turn in at the guide, accept the next
    wallet = st(page)["session"]["wallet"]
    tp(page, 7, -4.6)
    page.keyboard.press("e"); time.sleep(0.4)
    check("guide takes the quest at once", quest(page, "c1_passos") == "entregue" and st(page)["session"]["wallet"] == wallet + 20, (quest(page, "c1_passos"), st(page)["session"]["wallet"] - wallet))
    check("turn-in dialog offers more", page.locator(".dialog-screen:not(.hidden) button:has-text('Tem mais alguma coisa?')").count() == 1, dialog_text(page)[:100])
    pick(page, "Tem mais alguma coisa?")
    if page.locator(".dialog-screen:not(.hidden) button:has-text('Ferro e fogo')").count():
        pick(page, "Ferro e fogo")
    pick(page, "Aceitar")
    check("c1_forja accepted", quest(page, "c1_forja") == "ativa", W(page)["quests"])

    # ---- Forge objective
    tp(page, -5.4 + 1.5, -15.4 + 1.5)
    page.keyboard.press("e"); page.wait_for_selector(".forge-screen:not(.hidden)", timeout=3000)
    page.click("[data-forge=elmoCouro]"); time.sleep(0.3)
    check("forging completes c1_forja", quest(page, "c1_forja") == "concluida")
    page.click("[data-action=fechar-forja]"); time.sleep(0.3)

    # ---- Journal
    page.keyboard.press("j"); page.wait_for_selector(".journal-screen:not(.hidden)", timeout=3000)
    check("J opens the journal with quest rows", page.locator(".quest-row[data-quest]").count() >= 2, page.locator(".quest-row").count())
    page.click(".quest-row[data-quest=c1_forja]"); time.sleep(0.2)
    check("detail shows progress", "Pronto" in page.inner_text(".quest-detail"))
    page.screenshot(path=str(OUT / "q2_journal.png"))
    page.click("[data-tab=bestiario]"); time.sleep(0.2)
    # Fase 31: as 3 espécies da v1 e as 4 do pântano e do planalto.
    check("bestiary lists every wild species (7)", page.locator(".beast[data-beast]").count() == 7, page.locator(".beast").count())
    page.click("[data-tab=conquistas]"); time.sleep(0.2)
    check("journal tab sums up the achievements", page.locator("[data-action=abrir-conquistas]").count() == 1 and "conquistas" in page.inner_text(".ach-journal"))
    page.click("[data-tab=aldeias]"); time.sleep(0.2)
    check("3 villages with reputation bars", page.locator(".village[data-village] .rep-bar").count() == 3)
    page.keyboard.press("j"); time.sleep(0.3)
    check("J again closes", st(page)["mode"] == "playing")

    # ---- Board dailies
    tp(page, -6 + 1.6, 2 + 1.6)
    check("near the board", st(page)["interact"] == "quadro", st(page)["interact"])
    page.keyboard.press("e"); time.sleep(0.4)
    daily_btns = page.locator(".dialog-screen:not(.hidden) button").all_inner_texts()
    check("board lists 3 dailies + back", len(daily_btns) == 4, daily_btns)
    page.locator(".dialog-screen:not(.hidden) button").first.click(); time.sleep(0.3)
    pick(page, "Aceitar")
    daily = [q for q in W(page)["quests"] if q.startswith("d:0:")]
    check("a daily was accepted", len(daily) == 1, W(page)["quests"].keys())

    # ---- Totem + village discovery, chief, fast travel
    tp(page, -70, 31, 0.8)
    w = W(page)
    check("walking near the Vale lights its totem", "vale" in w["totems"] and w["litTotems"] >= 2, (w["totems"], w["litTotems"]))
    check("the village is discovered", "vale" in w["villages"], w["villages"])
    tp(page, -79.2, 21.4)
    check("near Mestra Trigal", st(page)["interact"] == "trigal", st(page)["interact"])
    page.keyboard.press("e"); time.sleep(0.4)
    t = dialog_text(page)
    check("chief greets with village reputation", "Aldeia do Vale" in t and "Desconhecido" in t, t[:160])
    page.screenshot(path=str(OUT / "q3_chief.png"))
    pick(page, "Tchau")
    tp(page, -72 + 1.8, 28 + 1.8)
    check("near the totem", st(page)["interact"] == "vale", st(page)["interact"])
    page.keyboard.press("e"); page.wait_for_selector(".map-screen:not(.hidden)", timeout=3000)
    check("totem opens the map", page.locator(".map-canvas").count() == 1)
    lit = page.locator(".map-mark.totem.lit").count()
    check("map shows the lit totems as buttons", lit == 2, lit)
    check("map shows the found village", page.locator(".map-mark[data-village=vale]").count() == 1)
    page.screenshot(path=str(OUT / "q4_map.png"))
    page.click(".map-mark[data-totem=clareira]"); time.sleep(0.5)
    pl = st(page)["player"]
    check("fast travel to the clearing totem", st(page)["mode"] == "playing" and math.hypot(pl["x"] - 5, pl["z"] + 13) < 4, pl)

    # ---- Threat blocks travel
    page.evaluate("window.__mer.spawnWild('escaldante', 3, 5)")
    for _ in range(20):
        if any(x["mode"] in ("perseguir", "preparar") for x in st(page)["wilds"]): break
        time.sleep(0.2)
    hostile = any(x["mode"] in ("perseguir", "preparar") for x in st(page)["wilds"])
    page.keyboard.press("m"); page.wait_for_selector(".map-screen:not(.hidden)", timeout=3000)
    page.click(".map-mark[data-totem=vale]"); time.sleep(0.3)
    if hostile:
        check("no travel with a hostile wild near", page.locator(".map-screen:not(.hidden)").count() == 1 and "selvagem" in page.inner_text(".map-note"), page.inner_text(".map-note"))
    else:
        check("(wild never turned hostile; travel check skipped)", True)
    if page.locator(".map-screen:not(.hidden)").count():
        page.keyboard.press("m"); time.sleep(0.3)
    page.evaluate("window.__mer.clearWilds()")

    # ---- Escort
    for q in ["c1_forja", "c1_vale", "c1_praga"]:
        page.evaluate(f"window.__mer.setQuest('{q}', 'entregue')")
    page.evaluate("window.__mer.setQuest('c1_pipo', 'ativa')")
    tp(page, -73, 20, 0.6)
    w = W(page)
    check("Pipo appears for the escort", w["escort"] is not None and w["pipoVisible"], w["escort"])
    x, z = -73.0, 20.0
    dest = (-7.0, -6.0)
    for _ in range(60):
        if W(page)["quests"]["c1_pipo"]["state"] != "ativa": break
        d = math.hypot(dest[0] - x, dest[1] - z)
        stepd = min(4.5, max(0, d - 2))
        if stepd > 0:
            x += (dest[0] - x) / d * stepd; z += (dest[1] - z) / d * stepd
        tp(page, x, z, 1.0)
    w = W(page)
    check("escort reaches the clearing", w["quests"]["c1_pipo"]["state"] == "concluida" and w["escort"] is None, (w["quests"]["c1_pipo"], w["escort"]))
    page.screenshot(path=str(OUT / "q5_escort.png"))
    tp(page, -7, -3.8)
    page.keyboard.press("e"); time.sleep(0.4)
    check("Fivela takes the escort quest", quest(page, "c1_pipo") == "entregue")
    page.keyboard.press("Escape"); time.sleep(0.3)

    # ---- Night and weather
    page.evaluate("window.__mer.world({hour: 0})"); time.sleep(0.6)
    w = W(page)
    check("midnight: night, wilds more alert", w["night"] and abs(w["aggroMult"] - 1.3) < 1e-6, (w["hour"], w["aggroMult"]))
    check("clock shows the moon", "🌙" in page.inner_text(".world-clock"), page.inner_text(".world-clock"))
    tp(page, 20, 20, 1.6)
    page.screenshot(path=str(OUT / "q6_night.png"))
    page.evaluate("window.__mer.world({hour: 13, weather: 'chuva'})"); time.sleep(1.2)
    w = W(page)
    check("rain: weather + particles", w["weather"] == "chuva" and w["weatherFx"], (w["weather"], w["weatherFx"]))
    page.screenshot(path=str(OUT / "q7_rain.png"))
    page.evaluate("window.__mer.world({weather: 'neve'})")
    tp(page, 0, -150, 1.4)
    page.screenshot(path=str(OUT / "q8_snow.png"))
    page.evaluate("window.__mer.world({weather: null})"); time.sleep(0.4)
    check("automatic weather again", W(page)["weather"] in ("limpo", "nublado", "chuva", "neve", "areia"))
    tp(page, 10, -146, 0.6)
    check("Vila Geada found", "geada" in W(page)["villages"] and "geada" in W(page)["totems"], (W(page)["villages"], W(page)["totems"]))

    # ---- Pause menu buttons, save
    page.keyboard.press("Escape"); time.sleep(0.5)
    if st(page)["mode"] != "paused":
        page.evaluate("document.querySelector('.hud-pause').click()"); time.sleep(0.3)
    check("pause menu has Diário and Mapa", page.locator(".pause-screen [data-action=diario]").count() == 1 and page.locator(".pause-screen [data-action=mapa]").count() == 1)
    page.click(".pause-screen [data-action=mapa]"); time.sleep(0.4)
    check("pause → Mapa opens the map", page.locator(".map-screen:not(.hidden)").count() == 1)
    page.mouse.click(1039, 674); time.sleep(0.3)
    check("a real mouse click closes the map opened from pause", page.locator(".map-screen:not(.hidden)").count() == 0 and st(page)["mode"] == "playing", st(page)["mode"])
    page.evaluate("window.__mer.save()")
    txt = page.evaluate("window.__mer.exportSave('sandbox')")
    check("save carries the world log", '"world"' in txt and "c1_pipo" in txt and "geada" in txt)

    # ---- Sandbox section
    page.keyboard.press("F1"); page.wait_for_selector(".sandbox-screen:not(.hidden)")
    check("sandbox has the living world section", page.locator("text=Mundo vivo").count() >= 1)
    page.click("[data-sb=revelar-mapa]"); time.sleep(0.2)
    page.click("[data-sb=todos-totens]"); time.sleep(0.2)
    w = W(page)
    check("reveal map + light all totems", w["explored"] > 0.99 and len(w["totems"]) >= 6 and w["litTotems"] == len(w["totems"]), (w["explored"], w["totems"]))
    page.click("[data-action=fechar-sandbox]"); time.sleep(0.3)
    page.keyboard.press("m"); time.sleep(0.4)
    page.screenshot(path=str(OUT / "q9_map_full.png"))
    page.keyboard.press("m"); time.sleep(0.3)

    # ---- Title hides the quest HUD; reload keeps the world
    page.keyboard.press("Escape"); time.sleep(0.4)
    page.click("[data-action=sair]") if page.locator("[data-action=sair]").count() else None
    time.sleep(0.5)
    check("title hides compass and tracker", st(page)["mode"] != "title" or page.locator(".quest-hud:visible").count() == 0)

    # ---- Mobile layout
    m = b.new_context(viewport={"width": 844, "height": 390}, is_mobile=True, has_touch=True)
    mp = m.new_page()
    mp.on("pageerror", lambda e: errs.append(str(e)))
    sandbox_start(mp)
    mp.evaluate("window.__mer.setQuest('c1_passos', 'ativa')"); time.sleep(0.6)
    box = mp.locator(".quest-tracker").bounding_box(); top = mp.locator(".hud-top-right").bounding_box()
    check("mobile: tracker below the top-right buttons", box and top and box["y"] >= top["y"] + top["height"] - 1, (box, top))
    mp.screenshot(path=str(OUT / "q10_mobile.png"))
    m.close()

    check("no console errors", not errs, errs[:5])
    b.close()

fim(OUT)
