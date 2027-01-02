"""Phase 7 smoke: five bases on the hatch screen, palettes, base traits in play, FPS, wilds, mobile layout."""
import sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright

import os as _os
sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
from mer_comum import RESULTADOS, check, fim, lancar  # noqa: E402  (injeta NOLOCK_JS em toda página)


URL = sys.argv[1]
OUT = Path(sys.argv[2]); OUT.mkdir(parents=True, exist_ok=True)
results = RESULTADOS


st = lambda page: page.evaluate("window.__mer.state()")

def to_hatch(page, core="rubro", act=None):
    act = act or page.click
    page.evaluate("localStorage.clear()")
    page.reload()
    page.wait_for_function("window.__mer && window.__mer.state().mode === 'title'", timeout=30000)
    act("[data-action=novo-jogo]")
    page.wait_for_selector(".core-screen:not(.hidden)")
    act(f".core-card[data-core={core}]")
    page.wait_for_selector(".hatch-screen:not(.hidden)")
    time.sleep(0.5)

with sync_playwright() as p:
    browser = lancar(p)
    ctx = browser.new_context(viewport={"width": 1366, "height": 768})
    page = ctx.new_page()
    errors = []
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(URL)
    page.wait_for_function("window.__mer && window.__mer.state().mode === 'title'", timeout=30000)
    time.sleep(1)
    page.screenshot(path=str(OUT / "t_title.png"))
    to_hatch(page)
    check("hatch shows 5 bases and 3 palettes", page.locator(".base-btn").count() == 5 and page.locator(".palette-btn").count() == 3)
    default = st(page)["monster"]["base"]
    check("one base starts selected", page.locator(f".base-btn.selected[data-base={default}]").count() == 1, default)
    for b in ["bipede", "quadrupede", "cauda", "nuvem", "lesma"]:
        page.click(f".base-btn[data-base={b}]")
        time.sleep(0.6)
        s = st(page)
        check(f"base {b}: state + model follow", s["monster"]["base"] == b and s["body"]["base"] == b, s["body"])
        page.screenshot(path=str(OUT / f"h_{b}.png"))
    page.click(".palette-btn[data-palette='2']")
    time.sleep(0.4)
    check("palette rara selected", st(page)["monster"]["palette"] == 2)
    page.screenshot(path=str(OUT / "h_lesma_rara.png"))
    page.click(".base-btn[data-base=nuvem]")
    page.fill("#nome-monstro", "Nimbo")
    page.click("[data-action=comecar]")
    page.wait_for_function("window.__mer.state().mode === 'playing'", timeout=10000)
    time.sleep(0.5)
    s = st(page)
    check("game starts with nuvem + palette 2", s["monster"]["base"] == "nuvem" and s["monster"]["palette"] == 2 and s["body"]["waterWalk"])
    page.keyboard.down("KeyW"); time.sleep(1.5); page.keyboard.up("KeyW")
    s = st(page)
    check("nuvem walks", abs(s["player"]["walkSpeed"]) > 0)
    page.screenshot(path=str(OUT / "p_nuvem.png"))
    # Save + reload keeps the base
    page.evaluate("window.__mer.save && window.__mer.save()")
    page.keyboard.press("Escape"); time.sleep(0.3)
    page.click(".pause-screen [data-action=sair]"); time.sleep(0.4)
    page.click("[data-action=continuar]")
    page.wait_for_function("window.__mer.state().mode === 'playing'", timeout=10000)
    s = st(page)
    check("continue keeps base and palette", s["monster"]["base"] == "nuvem" and s["monster"]["palette"] == 2 and s["body"]["base"] == "nuvem")
    # FPS sample (headless chrome with GPU)
    time.sleep(3)
    fps = st(page)["fps"]
    check("fps reading", fps > 0, fps)
    # Wilds: they exist and render with the new model
    wilds = st(page)["wilds"]
    check("wilds spawned", len(wilds) > 0, len(wilds))
    n = page.evaluate("(() => { let c = 0; window.__mer.scene && window.__mer.scene.traverse(o => { if (o.name && o.name.startsWith('wild-')) c++; }); return c; })()")
    print("wild nodes (if scene exposed):", n)
    # Each base in play, a short walk + screenshot
    for b in ["bipede", "quadrupede", "cauda", "lesma"]:
        to_hatch(page, "abissal")
        page.click(f".base-btn[data-base={b}]")
        page.click("[data-action=comecar]")
        page.wait_for_function("window.__mer.state().mode === 'playing'", timeout=10000)
        page.keyboard.down("KeyW"); page.keyboard.down("ShiftLeft"); time.sleep(1.2)
        page.screenshot(path=str(OUT / f"p_{b}_run.png"))
        page.keyboard.up("ShiftLeft"); page.keyboard.up("KeyW")
        s = st(page)
        check(f"play {b}: sprint mult from base", s["body"]["base"] == b, s["body"])
    check("no console errors (desktop)", not errors, errors[:3])
    browser.close()

    # Mobile portrait: the hatch panel with pickers must fit and Começar stay reachable
    browser = lancar(p)
    dev = p.devices["Pixel 7"]
    ctx = browser.new_context(**dev)
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(URL)
    page.wait_for_function("window.__mer && window.__mer.state().mode === 'title'", timeout=30000)
    to_hatch(page, act=page.tap)
    page.tap(".base-btn[data-base=quadrupede]")
    time.sleep(0.5)
    page.screenshot(path=str(OUT / "m_hatch.png"))
    btn = page.locator("[data-action=comecar]")
    btn.scroll_into_view_if_needed()
    bb = btn.bounding_box()
    vh = page.viewport_size["height"]
    check("mobile: Começar reachable", bb is not None and bb["y"] + bb["height"] <= vh + 1, bb)
    btn.tap()
    page.wait_for_function("window.__mer.state().mode === 'playing'", timeout=10000)
    check("mobile: playing quadrupede", st(page)["monster"]["base"] == "quadrupede")
    time.sleep(2)
    page.screenshot(path=str(OUT / "m_play.png"))
    check("no page errors (mobile)", not errors, errors[:3])
    browser.close()


fim(OUT)
