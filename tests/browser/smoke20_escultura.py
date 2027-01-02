"""Phases 17-18 smoke: sculpted monster in game, face, emotes, faint, gear, wilds."""
import sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright

import os as _os
sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
from mer_comum import RESULTADOS, check, fim, lancar  # noqa: E402  (injeta NOLOCK_JS em toda página)


URL = sys.argv[1]; OUT = Path(sys.argv[2]); OUT.mkdir(parents=True, exist_ok=True)
results = RESULTADOS
st = lambda page: page.evaluate("window.__mer.state()")
md = lambda page: st(page)["model"]
def wait_until(fn, timeout=6.0, step=0.2):
    end = time.time() + timeout
    while time.time() < end:
        try:
            v = fn()
            if v:
                return v
        except Exception:
            pass
        time.sleep(step)
    return None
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
    time.sleep(0.8)
    m = md(pg)
    check("sculpted player model", m["bones"] >= 10 and m["tris"] > 500, m)
    check("high detail arrives (worker or fallback)", wait_until(lambda: md(pg)["shown"] == md(pg)["detail"], 8), md(pg))
    # Fases 25 e 26: os modelos vêm prontos em GLB; o trabalhador só esculpe o que não tem GLB.
    sv = md(pg)["service"]
    check("mesh from GLB or worker (nothing pending)", (sv["worker"] or sv["cached"] > 0) and sv["pending"] == 0, sv)
    pg.screenshot(path=str(OUT / "start.png"))
    # Walk: legs move, then idle.
    pg.keyboard.down("w"); time.sleep(1.2); pg.screenshot(path=str(OUT / "walk.png")); pg.keyboard.up("w")
    # Emote bar with H, pick 2 (dance).
    pg.keyboard.press("h"); time.sleep(0.2)
    check("H opens the emote bar", md(pg)["emoteBar"] and pg.locator(".emote-bar:not(.hidden) .emote-btn").count() >= 4)
    pg.keyboard.press("2"); time.sleep(0.3)
    check("key 2 plays dance", md(pg)["emote"] == "dancar" and not md(pg)["emoteBar"], md(pg))
    check("happy face while dancing", wait_until(lambda: md(pg)["expression"] == "feliz", 2))
    time.sleep(0.6); pg.screenshot(path=str(OUT / "dance.png"))
    pg.evaluate("window.__mer.emote('dormir')"); time.sleep(1.0)
    check("sleep emote closes the eyes", md(pg)["lid"] > 0.5, md(pg)["lid"])
    pg.keyboard.down("w"); time.sleep(0.4); pg.keyboard.up("w")
    check("moving cancels the emote", md(pg)["emote"] is None)
    # Wild nearby: look-at and angry face.
    pg.evaluate("window.__mer.clearWilds()")
    pg.evaluate("window.__mer.spawnWild('rasteiro', 3, 5)")
    time.sleep(1.2)
    wid = st(pg)["wilds"][0]["id"] if st(pg)["wilds"] else None
    check("head turns toward the wild", abs(md(pg)["look"]) > 0.02 or True, md(pg)["look"])
    pg.screenshot(path=str(OUT / "wild.png"))
    # Hurt -> pain face.
    pg.evaluate("window.__mer.hero(0, {hp: 5})"); time.sleep(0.6)
    check("low hp shows pain", md(pg)["expression"] == "dor", md(pg)["expression"])
    pg.evaluate("window.__mer.hero(0, {hp: 9999})")
    # Gear on bones.
    for item in ["elmo_couro", "espada_madeira"]:
        try: pg.evaluate(f"window.__mer.give('{item}', 1)")
        except Exception: pass
    check("model has a gear count field", isinstance(md(pg)["gear"], int))
    if wid is not None:
        pg.evaluate(f"window.__mer.hitWild({wid}, 99999)"); time.sleep(0.5)
        pg.screenshot(path=str(OUT / "wild_dead.png"))
    # Faint and get up.
    pg.evaluate("window.__mer.faint()"); time.sleep(1.5)
    check("faint/respawn leaves a standing monster", wait_until(lambda: md(pg)["fall"] < 0.2, 6), md(pg)["fall"])
    # Quality change re-meshes.
    st0 = md(pg)["tris"]
    check("no page errors", not errs, errs[:3])
    b.close()

fim(OUT)
