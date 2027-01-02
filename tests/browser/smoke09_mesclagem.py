"""Phase 8 smoke: merges in the sandbox (offers, slot chips, essences), genealogy screen, mobile layout."""
import sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright

import os as _os
sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
from mer_comum import RESULTADOS, check, fim, lancar  # noqa: E402  (injeta NOLOCK_JS em toda página)


URL = sys.argv[1]; OUT = Path(sys.argv[2]); OUT.mkdir(parents=True, exist_ok=True)
results = RESULTADOS
st = lambda page: page.evaluate("window.__mer.state()")

def sandbox_start(page, base="bipede", act=None):
    act = act or page.click
    page.goto(URL)
    page.wait_for_function("window.__mer && window.__mer.state().mode === 'title'", timeout=30000)
    act("[data-action=sandbox]")
    page.wait_for_selector(".core-screen:not(.hidden)")
    act(".core-card[data-core=rubro]")
    page.wait_for_selector(".hatch-screen:not(.hidden)")
    act(f".base-btn[data-base={base}]")
    act("[data-action=comecar]")
    page.wait_for_function("window.__mer.state().mode === 'playing'", timeout=10000)

def force(page, act=None):
    act = act or page.click
    page.keyboard.press("F1") if act == page.click else page.evaluate("window.__mer.openSandbox && window.__mer.openSandbox()")
    page.wait_for_selector(".sandbox-screen:not(.hidden)", timeout=5000)
    act("[data-sb=forcar-evolucao]")
    page.wait_for_selector(".evolution-screen.choosing .merge-offer", timeout=15000)
    time.sleep(0.3)

with sync_playwright() as p:
    b = lancar(p)
    ctx = b.new_context(viewport={"width": 1366, "height": 768})
    page = ctx.new_page()
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    sandbox_start(page)
    # Essence before the first merge
    page.keyboard.press("F1"); page.wait_for_selector(".sandbox-screen:not(.hidden)")
    page.fill("[data-sb=essencia-sombra]", "2"); page.press("[data-sb=essencia-sombra]", "Enter"); time.sleep(0.2)
    check("sandbox sets an essence", st(page)["monster"]["essences"].get("sombra") == 2, st(page)["monster"]["essences"])
    page.click("[data-sb=forcar-evolucao]")
    page.wait_for_selector(".evolution-screen.choosing .merge-offer", timeout=15000)
    time.sleep(0.3)
    n = page.locator(".merge-offer").count()
    slots = page.eval_on_selector_all(".merge-offer .merge-slot-name", "els => els.map(e => e.firstChild.textContent)")
    check("merge 1 shows 3 offers from 3 slots", n == 3 and len(set(slots)) == 3, slots)
    check("title names the new archetype", "vai virar" in page.inner_text(".evo-card"))
    check("monster unchanged while choosing", st(page)["monster"]["merges"] == 0 and st(page)["monster"]["speciesId"] in ("fagulho", "garrito", "lumito", "aurelo", "bolhudo", "marolo", "sombrito", "nocti", "plumi", "brisote", "pedrico", "musgolo"))
    page.screenshot(path=str(OUT / "c1_offers.png"))
    page.click(".merge-slot[data-slot=costas]"); time.sleep(0.3)
    slots = page.eval_on_selector_all(".merge-offer .merge-slot-name", "els => els.map(e => e.firstChild.textContent)")
    check("slot chip: all offers for Costas", len(slots) >= 2 and set(slots) == {"Costas"}, slots)
    page.screenshot(path=str(OUT / "c2_costas.png"))
    part = page.inner_text(".merge-offer[data-offer='0'] .merge-part")
    page.keyboard.press("Escape"); time.sleep(0.2)
    check("Esc does not skip the choice", page.locator(".evolution-screen.choosing").count() == 1)
    page.click(".merge-offer[data-offer='0']")
    page.wait_for_selector(".evolution-screen.done [data-action=evo-continuar]", timeout=5000)
    m = st(page)["monster"]
    check("merge applied: costas changed, 1 merge, history", m["merges"] == 1 and m["parts"]["costas"]["id"] != "lisa" and len(m["history"]) == 1, m["parts"]["costas"])
    check("reveal names the new part", part in page.inner_text(".evo-card"), part)
    page.screenshot(path=str(OUT / "c3_reveal.png"))
    page.click("[data-action=evo-continuar]"); time.sleep(0.3)
    for i in range(3):
        force(page)
        page.click(".merge-offer[data-offer='0']")
        page.wait_for_selector(".evolution-screen.done [data-action=evo-continuar]", timeout=5000)
        page.click("[data-action=evo-continuar]"); time.sleep(0.4)
    m = st(page)["monster"]
    check("4 merges done, level 22", m["merges"] == 4 and m["level"] >= 22 and len(m["history"]) == 4, (m["merges"], m["level"]))
    check("HUD shows the Ancestral archetype", "Ancestral" in page.inner_text(".hud"), "")
    page.keyboard.press("F1"); page.wait_for_selector(".sandbox-screen:not(.hidden)")
    page.click("[data-sb=forcar-evolucao]"); time.sleep(0.3)
    check("sandbox refuses a 5th merge", "4 mesclagens" in page.inner_text(".sandbox-screen"))
    page.click("[data-action=fechar-sandbox]"); time.sleep(0.3)
    time.sleep(0.8)
    page.screenshot(path=str(OUT / "c4_ancestral.png"))
    page.keyboard.press("KeyT")
    page.wait_for_selector(".tree-screen:not(.hidden)")
    time.sleep(0.3)
    check("genealogy: 5 nodes, all done", page.locator(".gen-node").count() == 5 and page.locator(".gen-node.done").count() == 5)
    check("genealogy: 6 parts listed", page.locator(".part-list li").count() == 6)
    check("genealogy: radars present", page.locator(".tree-charts svg").count() >= 2)
    page.screenshot(path=str(OUT / "c5_genealogy.png"), full_page=True)
    page.keyboard.press("KeyT"); time.sleep(0.3)
    # Save/continue keeps everything
    page.evaluate("window.__mer.save()")
    saved = page.evaluate("JSON.parse(localStorage.getItem('mer.save.v2.sandbox')).session.monster")
    check("save keeps parts, merges and history", saved["merges"] == 4 and len(saved["history"]) == 4 and saved["parts"] == m["parts"])
    check("no errors (desktop)", not errs, errs[:3])
    b.close()

    # New game: likely offers on the genealogy of a hatchling
    b = lancar(p)
    page = b.new_page(viewport={"width": 1366, "height": 768})
    sandbox_start(page, "quadrupede")
    page.keyboard.press("KeyT"); page.wait_for_selector(".tree-screen:not(.hidden)"); time.sleep(0.3)
    check("hatchling genealogy: 5 likely offers, next merge at 5", page.locator(".likely-list li").count() == 5 and page.locator(".gen-node.next").count() == 1)
    page.screenshot(path=str(OUT / "c6_likely.png"), full_page=True)
    b.close()

    # Mobile portrait: the offers must be scrollable and tappable
    b = lancar(p)
    ctx = b.new_context(**p.devices["Pixel 7"])
    page = ctx.new_page()
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    sandbox_start(page, "cauda", act=page.tap)
    page.tap(".hud [data-action=pausar], .hud-pause, [aria-label=Pausar]") if False else None
    page.evaluate("window.__mer.setLevelSandbox && 0")
    # Level up to 5 through XP to trigger the merge naturally
    for _ in range(40):
        if st(page)["monster"]["level"] >= 5: break
        page.evaluate("window.__mer.xp(40)")
    page.wait_for_selector(".evolution-screen.choosing .merge-offer", timeout=15000)
    time.sleep(0.4)
    page.screenshot(path=str(OUT / "m_offers.png"))
    last = page.locator(".merge-offer").last
    last.scroll_into_view_if_needed()
    last.tap()
    page.wait_for_selector(".evolution-screen.done [data-action=evo-continuar]", timeout=5000)
    page.tap("[data-action=evo-continuar]")
    time.sleep(0.4)
    check("mobile: merge picked by tap", st(page)["monster"]["merges"] == 1 and st(page)["mode"] == "playing")
    check("no errors (mobile)", not errs, errs[:3])
    b.close()

fim(OUT)
