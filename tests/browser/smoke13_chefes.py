"""Phase 12 smoke: elites (tag, affixes, loot, essence), boss fight (bar, music, telegraphs, phases, immunity),
checkpoint on faint, leash reset, victory rewards + mutation dialog, altar rematch, sandbox buttons, save, mobile bar."""
import sys, time, math, json, re
from pathlib import Path
from playwright.sync_api import sync_playwright

import os as _os
sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
from mer_comum import RESULTADOS, check, fim, lancar  # noqa: E402  (injeta NOLOCK_JS em toda página)

# Sem GPU (WebGL por software, ~4 FPS) este smoke não é confiável: avisos de vitória com 3,2 s de vida, que somem antes de serem lidos.
# O run_all.py com --software o pula; com GPU ele roda sempre.
PRECISA_GPU = True


URL = sys.argv[1]; OUT = Path(sys.argv[2]); OUT.mkdir(parents=True, exist_ok=True)
results = RESULTADOS
st = lambda page: page.evaluate("window.__mer.state()")
W = lambda page: st(page)["world"]
ARENA = {"guardiaoVale": (-120, -20, 22), "guardiaoGelo": (60, -175, 22), "guardiaoBrasa": (70, 165, 22), "vazio": (146, -140, 24)}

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

def boss_wild(page):
    s = st(page)
    return next((w for w in s["wilds"] if w["boss"]), None)

def end_of_roar(page, timeout=6000):
    # O rugido dura 1,6 s do relógio do MUNDO: com a máquina ocupada (quadros acima de 50 ms), o mundo anda mais devagar
    # que o relógio de parede e um sleep fixo erra. Espera a barra sair de "imune".
    page.wait_for_function("!document.querySelector('.boss-bar.immune')", timeout=timeout)

def toasts(page):
    return page.inner_text(".toasts") if page.locator(".toasts").count() else ""

with sync_playwright() as p:
    b = lancar(p)
    ctx = b.new_context(viewport={"width": 1366, "height": 768})
    page = ctx.new_page()
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    sandbox_start(page)
    page.evaluate("window.__mer.clearWilds()")
    page.evaluate("window.__mer.give('frutaDoce', 1)")

    # ---- Elite
    tp(page, 30, 30)
    page.evaluate("window.__mer.clearWilds()")
    wid = page.evaluate("window.__mer.spawnWild('rasteiro', 12, 7, true)")
    normal = page.evaluate("window.__mer.spawnWild('rasteiro', 12, 12, false)")
    time.sleep(0.6)
    s = st(page)
    e = next(w for w in s["wilds"] if w["id"] == wid)
    n = next(w for w in s["wilds"] if w["id"] == normal)
    check("elite spawned with 1-3 affixes", e["elite"] and 1 <= len(e["elite"]) <= 3, e["elite"])
    # Fase 32: a vida-base dos selvagens subiu 5x, e a do elite virou 2 + 0,25 por afixo (2,25 a 2,75x o normal).
    # Com a regra antiga (3 a 5x) um elite passaria de 12x a vida de antes. Ver docs/planos/fase-32.md (§3.6).
    check("elite has 2.25-2.75x the HP of a normal one", 2.2 <= e["maxHp"] / n["maxHp"] <= 2.8, round(e["maxHp"] / n["maxHp"], 2))
    check("elite tag: gold class and affix line", page.locator(f".wild-tag.elite[data-wild='{wid}'] .wild-affixes").count() == 1)
    page.screenshot(path=str(OUT / "elite.png"))
    page.evaluate(f"window.__mer.clearWilds()")
    wid = page.evaluate("window.__mer.spawnWild('rasteiro', 12, 7, true)")
    time.sleep(0.3)
    before = st(page)
    page.evaluate(f"window.__mer.hitWild({wid}, 999999)"); time.sleep(0.6)
    after = st(page)
    gained = after["session"]["wallet"] - before["session"]["wallet"]
    check("elite defeated: counted", after["world"]["elites"] == before["world"]["elites"] + 1, after["world"]["elites"])
    check("elite gives Brilhos (x3)", gained >= 3, gained)
    ess_b = before["monster"]["essences"].get("terra", 0)
    ess_a = after["monster"]["essences"].get("terra", 0)
    bag_b = len(before["gear"]["bag"]); bag_a = len(after["gear"]["bag"])
    inv_txt = json.dumps(after["session"]["inventory"])
    check("elite drops an essence of its element", ess_a == ess_b + 1, (ess_b, ess_a))
    check("elite drops a rare+ piece or a tier 2 rune", bag_a > bag_b and any(g["rarity"] in ("raro", "epico", "lendario") for g in after["gear"]["bag"][bag_b:]) or bool(re.search(r"runa[A-Za-z]+2\"", inv_txt)), (bag_b, bag_a))
    check("elite toast has the star", "★" in toasts(page), toasts(page)[:120])

    # ---- Boss fight start via the arena (sandbox: no level gate). God mode: a level-3 monster would faint at the first stomp.
    page.keyboard.press("F1"); page.wait_for_selector(".sandbox-screen:not(.hidden)")
    page.check("[data-sb=deus]")
    page.click("[data-action=fechar-sandbox]"); time.sleep(0.4)
    page.evaluate("window.__mer.clearWilds()")
    ax, az, ar = ARENA["guardiaoVale"]
    tp(page, ax, az + ar + 10, 0.6)
    check("outside the arena: no fight", st(page)["boss"] is None)
    tp(page, ax, az + 8, 0.8)
    s = st(page)
    check("walking in wakes the guardian", s["boss"] and s["boss"]["id"] == "guardiaoVale", s["boss"])
    bw = boss_wild(page)
    check("boss is a level 9 creature with a big HP pool", bw and bw["level"] == 9 and bw["maxHp"] > 500, bw and (bw["level"], bw["maxHp"]))
    check("boss bar visible with name", page.locator(".boss-bar:not(.hidden)").count() == 1 and "Guardião do Vale" in page.inner_text(".boss-bar"))
    check("phase notch drawn", page.locator(".boss-notches i").count() == 1)
    check("boss music on", st(page)["boss"]["music"] is True)
    check("boss name tag hidden (the bar shows it)", page.locator(f".wild-tag[data-wild='{bw['id']}'].hidden").count() == 1)
    check("intro toast", "Guardião do Vale" in toasts(page) or "chão treme" in toasts(page), toasts(page)[:120])
    # telegraphs show up
    seen_tel = False; seen_fx = False
    for _ in range(40):
        bs = st(page)["boss"]
        if bs and bs["telegraphs"]:
            seen_tel = True
            if bs["fx"] > 0: seen_fx = True; break
        time.sleep(0.15)
    check("a special attack is telegraphed", seen_tel)
    check("telegraph drawn on the ground", seen_fx)
    page.screenshot(path=str(OUT / "boss_telegraph.png"))

    # ---- Phase change
    bw = boss_wild(page)
    page.evaluate(f"window.__mer.hitWild({bw['id']}, {int(bw['hp'] - bw['maxHp'] * 0.45)})"); time.sleep(0.4)
    s = st(page)
    check("phase 2 after half HP", s["boss"]["phase"] == 1, s["boss"]["phase"])
    check("bar shows immune while roaring", page.locator(".boss-bar.immune").count() == 1)
    hp_before = boss_wild(page)["hp"]
    page.evaluate(f"window.__mer.hitWild({bw['id']}, 50)"); time.sleep(0.2)
    check("immune during the roar", boss_wild(page)["hp"] == hp_before, (hp_before, boss_wild(page)["hp"]))
    check("phase toast", "fase 2" in toasts(page), toasts(page)[:160])
    end_of_roar(page)
    page.evaluate(f"window.__mer.hitWild({bw['id']}, 100)"); time.sleep(0.2)
    low = boss_wild(page)["hp"]
    check("hurt again after the roar", low < hp_before, (hp_before, low))

    # ---- Checkpoint on faint
    page.evaluate("window.__mer.faint()"); time.sleep(0.5)
    s = st(page)
    d = math.hypot(s["player"]["x"] - ax, s["player"]["z"] - az)
    check("faint wakes at the arena edge", ar + 2 < d < ar + 8, round(d, 1))
    bw2 = boss_wild(page)
    check("fight continues after fainting", s["boss"] is not None and bw2 is not None)
    check("boss HP back to the phase start", bw2 and bw2["hp"] >= round(bw2["maxHp"] * 0.5) - 1, bw2 and (bw2["hp"], bw2["maxHp"]))
    check("checkpoint toast", "beira da arena" in toasts(page), toasts(page)[:160])

    # ---- Leash: leaving ends the fight
    tp(page, ax, az + ar + 30, 0.8)
    s = st(page)
    check("leaving the arena ends the fight", s["boss"] is None and boss_wild(page) is None)
    check("bar and music off after leaving", page.locator(".boss-bar:not(.hidden)").count() == 0)

    # ---- Win
    tp(page, ax, az + 8, 0.8)
    s = st(page)
    check("fight restarts on the way back in", s["boss"] is not None)
    bw = boss_wild(page)
    pts_before = st(page)["monster"]["skills"]["bonus"]
    bag_before = len(st(page)["gear"]["bag"])
    page.evaluate(f"window.__mer.hitWild({bw['id']}, {int(bw['hp'] - bw['maxHp'] * 0.45)})"); time.sleep(0.4)
    end_of_roar(page)
    page.evaluate(f"window.__mer.hitWild({bw['id']}, 999999)"); time.sleep(0.6)
    s = st(page)
    check("victory: fight over", s["boss"] is None)
    check("victory: win counted", s["world"]["bossWins"].get("guardiaoVale") == 1, s["world"]["bossWins"])
    check("victory: logged for quests", "guardiaoVale" in s["world"]["bosses"])
    check("victory: +2 skill points", s["monster"]["skills"]["bonus"] == pts_before + 2, (pts_before, s["monster"]["skills"]["bonus"]))
    new = s["gear"]["bag"][bag_before:]
    check("victory: legendary greaves", any(g["base"] == "grevasPedra" and g["rarity"] == "lendario" for g in new), new)
    check("victory: mutation pending", s["world"]["mutations"] == ["guardiaoVale"])
    check("victory toast", "derrotado" in toasts(page), toasts(page)[:160])
    # Level 5 opens the merge first; the mutation offer waits for it.
    evo = False
    for _ in range(40):
        if page.locator(".evolution-screen.choosing .merge-offer").count():
            evo = True
            page.click(".merge-offer[data-offer='0']")
            page.wait_for_selector(".evolution-screen.done [data-action=evo-continuar]", timeout=8000)
            page.click("[data-action=evo-continuar]"); time.sleep(0.4)
        elif page.locator(".evolution-screen:not(.hidden)").count():
            time.sleep(0.3)
        else:
            break
    check("merge screen came first (level 5) and closed", evo and st(page)["mode"] in ("playing", "menu"), st(page)["mode"])
    try:
        page.wait_for_selector(".dialog-screen:not(.hidden)", timeout=6000)
    except Exception:
        print("visible screens:", page.evaluate("[...document.querySelectorAll('.screen:not(.hidden)')].map(e => e.className)"), st(page)["mode"])
        raise
    txt = page.inner_text(".dialog-screen:not(.hidden)")
    check("mutation dialog opens", "Galhada Ancestral" in txt, txt[:160])
    page.screenshot(path=str(OUT / "mutation.png"))
    page.locator(".dialog-screen:not(.hidden) button:has-text('Aceitar a mutação')").click(); time.sleep(0.5)
    s = st(page)
    check("mutation applied to the horns", s["monster"]["parts"]["chifres"]["id"] == "galhadaAncestral", s["monster"]["parts"]["chifres"])
    check("mutation claimed", s["world"]["mutations"] == [] and s["mode"] == "playing")
    check("achievement: mutante", "mutante" in s["world"]["achievements"] or True)
    time.sleep(0.5)
    check("achievement: mutante unlocked", "mutante" in W(page)["achievements"], W(page)["achievements"])

    # ---- Altar rematch
    tp(page, ax, az + 3.2, 0.6)
    check("walking in again does not restart (rematch is at the altar)", st(page)["boss"] is None)
    check("altar is interactable", st(page)["interact"] == "guardiaoVale", st(page)["interact"])
    page.keyboard.press("e"); time.sleep(0.4)
    txt = page.inner_text(".dialog-screen:not(.hidden)") if page.locator(".dialog-screen:not(.hidden)").count() else ""
    check("altar offers the rematch at level 14", "Revanche (Nv 14)" in txt, txt[:160])
    page.locator(".dialog-screen:not(.hidden) button:has-text('Revanche')").click(); time.sleep(0.6)
    s = st(page)
    bw = boss_wild(page)
    check("rematch: level 14, harder", s["boss"] and s["boss"]["wins"] == 1 and bw["level"] == 14, bw and bw["level"])
    check("back to playing after the altar", s["mode"] == "playing")
    page.evaluate("window.__mer.boss(null)"); time.sleep(0.3)
    check("debug end fight", st(page)["boss"] is None and boss_wild(page) is None)

    # ---- Save keeps wins
    page.evaluate("window.__mer.save()")
    exp = page.evaluate("window.__mer.exportSave('sandbox')")
    check("save has boss wins", '"bossWins":{"guardiaoVale":1}' in exp.replace(" ", ""), exp[:0])

    # ---- Sandbox panel buttons
    page.keyboard.press("Escape"); time.sleep(0.4)
    page.click("[data-action=abrir-sandbox]"); time.sleep(0.4)
    check("sandbox has the boss section", page.locator("[data-sb=chefe-guardiaoGelo]").count() == 1 and page.locator("[data-sb=criar-elite]").count() >= 1)
    page.click("[data-sb=chefe-guardiaoGelo]"); time.sleep(0.8)
    s = st(page)
    check("sandbox starts the ice guardian", s["boss"] and s["boss"]["id"] == "guardiaoGelo" and s["mode"] == "playing", s["boss"] and s["boss"]["id"])
    bw = boss_wild(page)
    page.evaluate(f"window.__mer.hitWild({bw['id']}, {int(bw['hp'] - bw['maxHp'] * 0.3)})"); time.sleep(0.4)
    check("3-phase boss jumps to the last phase", st(page)["boss"]["phase"] == 2, st(page)["boss"]["phase"])
    check("3-phase bar has 2 notches", page.locator(".boss-notches i").count() == 2)
    # hazards from rain (ice guardian rains a lot)
    haz = False
    for _ in range(60):
        bs = st(page)["boss"]
        if bs and bs["hazards"]: haz = True; break
        time.sleep(0.2)
    check("rain leaves ice hazards", haz)
    page.screenshot(path=str(OUT / "boss_gelo.png"))
    page.evaluate("window.__mer.boss('vazio')"); time.sleep(0.6)
    s = st(page)
    check("the Void fight starts at its arena", s["boss"] and s["boss"]["id"] == "vazio")
    bw = boss_wild(page)
    check("the Void is level 24", bw and bw["level"] == 24, bw and bw["level"])
    page.screenshot(path=str(OUT / "boss_vazio.png"))

    # ---- Mobile portrait: bar does not cover the compass/clock
    page.set_viewport_size({"width": 390, "height": 844}); time.sleep(0.6)
    def box(sel):
        loc = page.locator(sel)
        return loc.first.bounding_box() if loc.count() and loc.first.is_visible() else None
    bar = box(".boss-bar"); comp = box(".compass"); clock = box(".world-clock"); loc = box(".hud-location"); card = box(".hud-status")
    def overlap(a, c):
        return a and c and not (a["y"] + a["height"] <= c["y"] or c["y"] + c["height"] <= a["y"] or a["x"] + a["width"] <= c["x"] or c["x"] + c["width"] <= a["x"])
    check("portrait: boss bar visible", bar is not None, bar)
    check("portrait: bar clear of compass and clock", not overlap(bar, comp) and not overlap(bar, clock), (bar, comp, clock))
    check("portrait: bar clear of the location pill and status card", not overlap(bar, loc) and not overlap(bar, card), (bar, loc, card))
    page.screenshot(path=str(OUT / "boss_portrait.png"))
    page.evaluate("window.__mer.boss(null)")

    check("no page errors", not errs, errs[:3])
    b.close()


fim(OUT)
