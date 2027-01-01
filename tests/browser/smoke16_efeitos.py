"""Phase 15.1 smoke: bloom, particles, evolution/level fx, shake, dynamic music, prop LOD, auto quality."""
import sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright

import os as _os
sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
from mer_comum import RESULTADOS, check, fim, lancar  # noqa: E402  (injeta NOLOCK_JS em toda página)

# Sem GPU (WebGL por software, ~4 FPS) este smoke não é confiável: selvagens caçando em tempo real (música de combate, tremor da câmera).
# O run_all.py com --software o pula; com GPU ele roda sempre.
PRECISA_GPU = True


URL = sys.argv[1]; OUT = Path(sys.argv[2]); OUT.mkdir(parents=True, exist_ok=True)
results = RESULTADOS
st = lambda page: page.evaluate("window.__mer.state()")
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
    time.sleep(1)
    s = st(pg)
    perf = s["perf"]
    check("bloom on by default on desktop", perf["bloom"] and perf["glow"] > 1, perf)
    check("props split near/far", perf["props"]["near"] > 0 and perf["props"]["far"] > 0, perf["props"])
    check("draw calls reported (all bloom passes)", perf["calls"] > 20, perf["calls"])
    check("music explores the meadow by day", s["music"]["mood"] == "explorar" and s["music"]["ambience"] == "verdejante-dia", s["music"])

    # Combat: a hunting wild brings the combat layer; a hit makes sparks and shakes the camera.
    pg.evaluate("window.__mer.teleport(0, 60)"); time.sleep(0.5)
    pg.evaluate("window.__mer.setSurvival({hp: 999})")
    wid = pg.evaluate("window.__mer.spawnWild('rasteiro', 3, 3)")
    pg.keyboard.press("q"); time.sleep(0.1)
    pg.keyboard.press("2"); time.sleep(0.25)
    sparks = wait_until(lambda: st(pg)["perf"]["particles"] > 0, 2, 0.05)
    check("spell hit makes particles", sparks, st(pg)["perf"]["particles"])
    mood = wait_until(lambda: st(pg)["music"]["mood"] == "combate", 6)
    check("a hunting wild starts the combat music", mood, st(pg)["music"])
    check("combat layer on", st(pg)["music"]["combat"])
    shook = wait_until(lambda: st(pg)["shake"] > 0, 10, 0.05)
    check("a bite shakes the camera", shook, st(pg)["shake"])
    pg.screenshot(path=str(OUT / "spell_bloom.png"))
    pg.evaluate("window.__mer.clearWilds()")
    left = wait_until(lambda: st(pg)["music"]["mood"] == "explorar", 9)
    check("combat music leaves after a calm moment", left, st(pg)["music"])

    # Level up: golden spiral.
    pg.evaluate("window.__mer.clearWilds()"); time.sleep(1.2)
    pg.evaluate("window.__mer.xp(30)"); time.sleep(0.15)
    check("level up makes a spiral of sparks", st(pg)["perf"]["particles"] >= 20, st(pg)["perf"]["particles"])
    pg.screenshot(path=str(OUT / "levelup.png"))

    # Night and another biome change the ambience.
    pg.evaluate("window.__mer.world({hour: 23})"); time.sleep(0.4)
    check("night ambience", st(pg)["music"]["ambience"].endswith("-noite"), st(pg)["music"])
    w = pg.evaluate("window.__mer.state().world.hour")
    pg.evaluate("window.__mer.world({hour: 10})")
    for x, z in [(-150, -150), (150, 150), (150, -150), (-150, 150), (0, -180), (0, 180)]:
        pg.evaluate(f"window.__mer.teleport({x}, {z})"); time.sleep(0.4)
        amb = st(pg)["music"]["ambience"]
        if not amb.startswith("verdejante"):
            break
    check("another biome has its own ambience", not amb.startswith("verdejante"), amb)
    pr = st(pg)["perf"]["props"]
    check("props follow the player", pr["near"] + pr["far"] > 0, pr)

    # Settings: bloom off, auto quality toggle, reduced motion stops the shake.
    pg.keyboard.press("Escape"); pg.wait_for_selector(".pause-screen:not(.hidden)")
    pg.click(".pause-screen [data-action=configuracoes]"); time.sleep(0.4)
    check("auto quality toggle in settings", pg.locator("[data-setting=qualidade-auto], [data-toggle=qualidade-auto], #qualidade-auto, [name=qualidade-auto]").count() >= 1 or "Qualidade automática" in pg.inner_text("body"))
    pg.evaluate("""() => { const s = JSON.parse(localStorage.getItem('mer.settings.v1')); s.graphics.bloom = false; localStorage.setItem('mer.settings.v1', JSON.stringify(s)); }""")
    pg.screenshot(path=str(OUT / "settings.png"))
    check("no page errors", not errs, errs[:3])

    # Reload with bloom off.
    pg.goto(URL)
    pg.wait_for_function("window.__mer && window.__mer.state().mode === 'title'", timeout=30000)
    check("bloom off after the setting", not st(pg)["perf"]["bloom"] and st(pg)["perf"]["glow"] == 1, st(pg)["perf"])
    check("no page errors after reload", not errs, errs[:3])
    b.close()


fim(OUT)
