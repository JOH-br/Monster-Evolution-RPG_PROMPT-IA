"""Phase 10 smoke: forge (recipes, fuse, salvage), smith dialog, veins, equipment screen (compare, radar, equip, sockets, runeword), gear on the model, mobile."""
import sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright

import os as _os
sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
from mer_comum import RESULTADOS, check, fim, lancar  # noqa: E402  (injeta NOLOCK_JS em toda página)

# Sem GPU (WebGL por software, ~4 FPS) este smoke não é confiável: anda até o ferreiro e confere o aviso de conversa logo no quadro seguinte.
# O run_all.py com --software o pula; com GPU ele roda sempre.
PRECISA_GPU = True


URL = sys.argv[1]; OUT = Path(sys.argv[2]); OUT.mkdir(parents=True, exist_ok=True)
results = RESULTADOS
st = lambda page: page.evaluate("window.__mer.state()")
FORGE = (-5.4, -15.4)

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

def sb_open(page):
    page.keyboard.press("F1"); page.wait_for_selector(".sandbox-screen:not(.hidden)")

def sb_close(page):
    page.click("[data-action=fechar-sandbox]"); time.sleep(0.3)

def give_piece(page, value, level=10):
    page.select_option("[data-sb=dar-peca-select]", value)
    page.fill("[data-sb=dar-peca-qty]", str(level))
    page.click("[data-sb=dar-peca]"); time.sleep(0.15)

def count(page, item):
    inv = st(page)["session"]["inventory"]["slots"]
    return sum(s["qty"] for s in inv if s and s["id"] == item)

with sync_playwright() as p:
    b = lancar(p)
    ctx = b.new_context(viewport={"width": 1366, "height": 768})
    page = ctx.new_page()
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    sandbox_start(page)
    g = st(page)["gear"]
    check("new game: no gear, 6 starter patterns", not g["bag"] and not g["equipped"] and len(g["recipes"]) == 6, g)

    page.keyboard.press("u"); page.wait_for_selector(".equip-screen:not(.hidden)", timeout=5000)
    check("U opens equipment with 6 slots", page.locator(".gear-slot").count() == 6)
    check("empty bag explains where gear comes from", "Malho" in page.inner_text(".gear-bag"))
    page.keyboard.press("u"); time.sleep(0.3)
    check("U again closes", st(page)["mode"] == "playing")

    # Smith dialog
    page.evaluate("window.__mer.teleport(-8, -11.4)"); time.sleep(0.4)
    check("near the smith: talk prompt", st(page)["interact"] == "ferreiro", st(page)["interact"])
    page.keyboard.press("e"); time.sleep(0.3)
    check("smith greets with forge option", "Malho" in page.inner_text(".dialog-box, #ui") and page.locator("text=Usar a forja").count() >= 1)
    page.screenshot(path=str(OUT / "f1_smith.png"))
    page.click("text=Usar a forja"); time.sleep(0.3)
    check("dialog opens the forge", page.locator(".forge-screen:not(.hidden)").count() == 1)
    page.click("[data-action=fechar-forja]"); time.sleep(0.3)

    # Forge at the anvil
    page.evaluate(f"window.__mer.teleport({FORGE[0] + 1.5}, {FORGE[1] + 1.5})"); time.sleep(0.4)
    check("near the anvil: forge prompt", st(page)["interact"] == "forja", st(page)["interact"])
    page.keyboard.press("e"); page.wait_for_selector(".forge-screen:not(.hidden)", timeout=3000)
    rec = page.locator(".recipe").count(); unknown = page.locator(".recipe.unknown").count()
    check("forge lists 18 pieces, 12 still unknown", rec == 18 and unknown == 12, (rec, unknown))
    check("sandbox forges for free", "grátis" in page.inner_text(".forge-wallet"))
    page.screenshot(path=str(OUT / "f2_forge.png"))
    page.click("[data-forge=elmoCouro]"); time.sleep(0.3)
    g = st(page)["gear"]
    check("forging adds a helmet to the bag", len(g["bag"]) == 1 and g["bag"][0]["base"] == "elmoCouro", g["bag"])
    check("forge note names the piece", "Forjou" in page.inner_text(".forge-note"))
    page.evaluate("window.__mer.give('runaMente', 3)")
    page.click("[data-tab=runas]"); time.sleep(0.2)
    page.click("[data-fuse=runaMente]"); time.sleep(0.2)
    check("3 runes fuse into tier II", count(page, "runaMente2") == 1 and count(page, "runaMente") == 0, (count(page, "runaMente2"), count(page, "runaMente")))
    check("runeword list shown", page.locator(".runeword-list li").count() == 6)
    page.click("[data-tab=desmontar]"); time.sleep(0.2)
    uid = g["bag"][0]["uid"]
    page.click(f"[data-salvage='{uid}']"); time.sleep(0.15)
    check("salvage asks to confirm", page.inner_text(f"[data-salvage='{uid}']") == "Confirmar")
    page.click(f"[data-salvage='{uid}']"); time.sleep(0.2)
    check("salvage gives materials back", len(st(page)["gear"]["bag"]) == 0 and count(page, "couro") >= 1)
    page.click("[data-action=fechar-forja]"); time.sleep(0.3)

    # Vein
    page.evaluate("window.__mer.teleport(-13.6, -14)"); time.sleep(0.4)
    check("clearing vein: mine prompt", st(page)["interact"] == "veio-clareira", st(page)["interact"])
    before = count(page, "pedraFerro")
    page.keyboard.press("e"); time.sleep(0.3)
    check("mining gives pedra-ferro", count(page, "pedraFerro") > before, (before, count(page, "pedraFerro")))
    check("vein is spent after mining", st(page)["interact"] != "veio-clareira")

    # Sandbox gear
    sb_open(page)
    give_piece(page, "garraPedra:lendario", 12)
    give_piece(page, "garraPedra:raro", 12)
    give_piece(page, "elmoCouro:raro")
    give_piece(page, "couracaCouro:epico")
    give_piece(page, "grevasCouro:comum")
    give_piece(page, "botasCouro:incomum")
    page.click("[data-sb=todos-moldes]"); time.sleep(0.1)
    sb_close(page)
    g = st(page)["gear"]
    check("sandbox gives pieces and all patterns", len(g["bag"]) == 6 and len(g["recipes"]) == 18, (len(g["bag"]), len(g["recipes"])))
    stats0 = st(page)["monster"]["stats"]
    page.evaluate("window.__mer.give('runaCasca', 2); window.__mer.give('runaForca', 1)")
    page.keyboard.press("u"); page.wait_for_selector(".equip-screen:not(.hidden)")
    legend_uid = [x for x in g["bag"] if x["rarity"] == "lendario"][0]["uid"]
    page.click(f".gear-item[data-uid='{legend_uid}']"); time.sleep(0.2)
    check("details: legendary card with 3 sockets", page.locator(".gear-card.rar-lendario").count() == 1 and page.locator(".socket").count() == 3)
    up = page.locator(".compare-list li.up[data-stat=forca]").count()
    check("comparison: Força goes up (green ▲)", up == 1 and "▲" in page.inner_text(".compare-list li[data-stat=forca]"))
    check("radar preview with dashed shape + legend", page.locator(".gear-compare .radar-compare").count() == 1 and "com a peça" in page.inner_text(".gear-compare .radar-legend"))
    page.screenshot(path=str(OUT / "f3_compare.png"))
    page.click("[data-equip-slot=arma1]"); time.sleep(0.3)
    g = st(page)["gear"]
    check("equipped in Arma 1", g["equipped"].get("arma1", {}).get("uid") == legend_uid, g["equipped"])
    # Sockets -> Muralha (casca, casca, forca)
    for i, rune in enumerate(["runaCasca", "runaCasca", "runaForca"]):
        page.click(f"[data-socket-pick='{i}']"); time.sleep(0.15)
        page.click(f"[data-rune-pick='{rune}']"); time.sleep(0.2)
    g = st(page)["gear"]
    check("3 runes socketed", g["equipped"]["arma1"]["sockets"] == ["runaCasca", "runaCasca", "runaForca"], g["equipped"]["arma1"]["sockets"])
    check("runeword Muralha active", page.locator(".runeword.on").count() == 1 and "Muralha" in page.inner_text(".runeword.on"))
    check("runeword bonus reaches combat mods", g["mods"]["defense"] >= 0.2 - 1e-6, g["mods"])
    page.screenshot(path=str(OUT / "f4_runeword.png"))
    page.click("[data-unsocket='2']"); time.sleep(0.2)
    check("unsocket (free in sandbox) returns the rune", count(page, "runaForca") == 1 and st(page)["gear"]["equipped"]["arma1"]["sockets"][2] is None)
    # Equip the rest
    for x in st(page)["gear"]["bag"]:
        page.click(f".gear-item[data-uid='{x['uid']}']"); time.sleep(0.12)
        btn = page.locator("[data-equip-slot]").last
        btn.click(); time.sleep(0.15)
    g = st(page)["gear"]
    check("all 6 slots filled", sorted(g["equipped"].keys()) == sorted(["arma1", "arma2", "cabeca", "tronco", "pernas", "pes"]), list(g["equipped"].keys()))
    check("biped dual-weapon note", "Duas armas" in page.inner_text(".gear-summary"))
    page.screenshot(path=str(OUT / "f5_full.png"))
    page.click("[data-action=fechar-equipamento]"); time.sleep(0.4)
    s = st(page)
    check("gear meshes on the model", s["gear"]["meshes"] >= 8, s["gear"]["meshes"])
    # Camera close for a look at the gear
    page.evaluate("window.__mer.teleport(2, 8)"); time.sleep(0.6)
    page.mouse.wheel(0, -1200); time.sleep(0.6)
    page.screenshot(path=str(OUT / "f6_model.png"))
    # Unequip -> fewer meshes
    page.keyboard.press("u"); page.wait_for_selector(".equip-screen:not(.hidden)")
    page.click(".gear-slot[data-slot=cabeca]"); time.sleep(0.15)
    page.click("[data-action=guardar-peca]"); time.sleep(0.3)
    page.click("[data-action=fechar-equipamento]"); time.sleep(0.4)
    s2 = st(page)
    check("unequip removes it from the model", s2["gear"]["meshes"] < s["gear"]["meshes"] and "cabeca" not in s2["gear"]["equipped"], (s["gear"]["meshes"], s2["gear"]["meshes"]))
    # Pause -> Equipamento
    page.keyboard.press("Escape"); time.sleep(0.3)
    page.click("[data-action=equipamento]"); time.sleep(0.3)
    check("pause menu opens equipment", page.locator(".equip-screen:not(.hidden)").count() == 1)
    page.click("[data-action=fechar-equipamento]"); time.sleep(0.3)
    check("closing returns to pause", page.locator(".pause-screen:not(.hidden), .pause:not(.hidden)").count() >= 1 or st(page)["mode"] == "paused", st(page)["mode"])
    page.keyboard.press("Escape"); time.sleep(0.3)
    check("no console errors", not errs, errs[:3])
    b.close()

    # Other bases wear gear too (quadruped: back plate, hands on head/back)
    for base in ["quadrupede", "cauda", "nuvem", "lesma"]:
        b = lancar(p)
        page = b.new_page(viewport={"width": 1100, "height": 700})
        errs = []
        page.on("pageerror", lambda e: errs.append(str(e)))
        sandbox_start(page, base)
        sb_open(page)
        for v in ["laminaGelo:epico", "escudoCouro:raro", "tiaraCristal:raro", "peitoralEscama:lendario", "faixasVento:raro", "sandaliasAreia:raro"]:
            give_piece(page, v, 12)
        sb_close(page)
        page.keyboard.press("u"); page.wait_for_selector(".equip-screen:not(.hidden)")
        for x in st(page)["gear"]["bag"]:
            page.click(f".gear-item[data-uid='{x['uid']}']"); time.sleep(0.1)
            worn = st(page)["gear"]["equipped"].keys()
            slots = page.eval_on_selector_all("[data-equip-slot]", "els => els.map(e => e.dataset.equipSlot)")
            pick = next((sl for sl in slots if sl not in worn), slots[-1])
            page.click(f"[data-equip-slot={pick}]"); time.sleep(0.12)
        page.click("[data-action=fechar-equipamento]"); time.sleep(0.4)
        page.mouse.wheel(0, -1200); time.sleep(0.6)
        s = st(page)
        check(f"{base}: wears 6 pieces, no errors", len(s["gear"]["equipped"]) == 6 and s["gear"]["meshes"] >= 6 and not errs, (len(s["gear"]["equipped"]), s["gear"]["meshes"], errs[:2]))
        page.screenshot(path=str(OUT / f"f7_{base}.png"))
        b.close()

    # Mobile
    b = lancar(p)
    ctx = b.new_context(viewport={"width": 844, "height": 390}, is_mobile=True, has_touch=True, device_scale_factor=2)
    page = ctx.new_page()
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.goto(URL)
    page.wait_for_function("window.__mer && window.__mer.state().mode === 'title'", timeout=30000)
    page.tap("[data-action=sandbox]")
    page.wait_for_selector(".core-screen:not(.hidden)"); page.tap(".core-card[data-core=rubro]")
    page.wait_for_selector(".hatch-screen:not(.hidden)"); page.tap("[data-action=comecar]")
    page.wait_for_function("window.__mer.state().mode === 'playing'", timeout=10000)
    page.evaluate("window.__mer.teleport(-3.9, -13.9)"); time.sleep(0.5)
    check("touch: forge button", page.locator(".tc-interact:visible, [data-touch=interagir]:visible").count() >= 1 or "Forja" in page.inner_text("#ui"))
    page.tap(".hud-pause, [data-action=pausar]"); time.sleep(0.3)
    page.tap("[data-action=equipamento]"); time.sleep(0.4)
    check("mobile: equipment opens from pause", page.locator(".equip-screen:not(.hidden)").count() == 1)
    page.screenshot(path=str(OUT / "f8_mobile_equip.png"))
    check("mobile: no errors", not errs, errs[:3])
    b.close()


fim(OUT)
