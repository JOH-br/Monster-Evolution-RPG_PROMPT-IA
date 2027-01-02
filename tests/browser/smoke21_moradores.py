"""Phase 19 smoke: sculpted villagers, Pipo, elites and bosses with aura, scenery."""
import sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright

import os as _os
sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
from mer_comum import RESULTADOS, check, fim, lancar  # noqa: E402  (injeta NOLOCK_JS em toda página)


URL = sys.argv[1]; OUT = Path(sys.argv[2]); OUT.mkdir(parents=True, exist_ok=True)
results = RESULTADOS
st = lambda page: page.evaluate("window.__mer.state()")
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
    s = st(pg)
    v = s["villagers"]
    check("6 sculpted villagers", len(v) >= 6 and all(x["tris"] > 300 and x["bones"] >= 8 for x in v), v)
    check("pipo sculpted", s["pipoModel"]["tris"] > 300, s["pipoModel"])
    pg.evaluate("window.__mer.teleport(0, -3)"); time.sleep(1.2)
    pg.screenshot(path=str(OUT / "village.png"))
    pg.evaluate("window.__mer.teleport(-6, -11)"); time.sleep(1.0)
    pg.screenshot(path=str(OUT / "village2.png"))
    pg.evaluate("window.__mer.clearWilds()")
    pg.evaluate("window.__mer.spawnWild('rasteiro', 12, 6, true)"); time.sleep(1.2)
    w = st(pg)["wilds"]
    check("elite spawned", len(w) >= 1, w[:1])
    pg.screenshot(path=str(OUT / "elite.png"))
    pg.evaluate("window.__mer.clearWilds()")
    ok = pg.evaluate("window.__mer.boss('guardiaoVale')"); time.sleep(2.0)
    check("boss fight starts", ok)
    pg.screenshot(path=str(OUT / "boss.png"))
    pg.evaluate("window.__mer.boss(null)"); time.sleep(0.5)
    pg.evaluate("window.__mer.teleport(40, 30)"); time.sleep(1.2)
    pg.screenshot(path=str(OUT / "scenery.png"))
    check("no page errors", not errs, errs[:3])
    b.close()

fim(OUT)
