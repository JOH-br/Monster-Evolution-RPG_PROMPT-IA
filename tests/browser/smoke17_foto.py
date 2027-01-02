"""Phase 15.2 smoke: photo mode, PNG photo and monster card, accessibility options."""
import sys, time, base64
from pathlib import Path
from playwright.sync_api import sync_playwright

import os as _os
sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
from mer_comum import RESULTADOS, check, fim, lancar  # noqa: E402  (injeta NOLOCK_JS em toda página)

# Sem GPU (WebGL por software, ~4 FPS) este smoke não é confiável: modo foto e avisos de tela lidos em tempo real.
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
    time.sleep(0.8)

    # F2 opens photo mode: HUD gone, world frozen.
    pg.keyboard.press("F2"); time.sleep(0.4)
    s = st(pg)
    check("F2 opens photo mode", s["photo"]["open"] and s["mode"] == "menu", s["photo"])
    check("HUD hidden in photo mode", pg.locator(".hud-status").is_hidden() and pg.locator(".photo-panel").is_visible())
    clock0 = st(pg)["session"]["clock"]; time.sleep(0.6)
    check("world frozen while posing", abs(st(pg)["session"]["clock"] - clock0) < 0.01)
    yaw0 = st(pg)["camera"]["yaw"]
    box = pg.locator("#game").bounding_box()
    pg.mouse.move(box["width"] / 2, box["height"] / 3); pg.mouse.down(); pg.mouse.move(box["width"] / 2 + 160, box["height"] / 3, steps=6); pg.mouse.up()
    time.sleep(0.2)
    check("drag turns the camera", abs(st(pg)["camera"]["yaw"] - yaw0) > 0.3, (yaw0, st(pg)["camera"]["yaw"]))
    pg.click("[data-filter=sepia]"); time.sleep(0.2)
    check("filter applies on screen", "sepia" in pg.evaluate("document.getElementById('game').style.filter") and st(pg)["photo"]["filter"] == "sepia")
    pg.screenshot(path=str(OUT / "photo_mode.png"))
    pg.click("[data-action=salvar-foto]"); time.sleep(0.4)
    last = st(pg)["photo"]["last"]
    check("photo saved as PNG at screen size", last and last["kind"] == "foto" and last["width"] >= 1280 and last["name"].endswith(".png"), last)
    src = pg.get_attribute(".photo-preview-img", "src")
    check("preview shows the picture with a download", src and src.startswith("data:image/png") and pg.get_attribute("[data-action=baixar-imagem]", "download") == last["name"])
    # The saved photo is not blank: decode and look at its pixels.
    raw = base64.b64decode(src.split(",", 1)[1]); (OUT / "photo.png").write_bytes(raw)
    var = pg.evaluate("""async (u) => { const i = new Image(); i.src = u; await i.decode(); const c = document.createElement('canvas'); c.width = 64; c.height = 36; const g = c.getContext('2d'); g.drawImage(i, 0, 0, 64, 36); const d = g.getImageData(0, 0, 64, 36).data; let mn = 255, mx = 0; for (let k = 0; k < d.length; k += 4) { const v = (d[k] + d[k+1] + d[k+2]) / 3; mn = Math.min(mn, v); mx = Math.max(mx, v); } return mx - mn; }""", src)
    check("photo has the world in it (not blank)", var > 40, var)
    pg.click("[data-action=fechar-previa]")
    pg.click("[data-filter=normal]")
    pg.click("[data-action=cartao]"); time.sleep(0.4)
    last = st(pg)["photo"]["last"]
    check("monster card PNG 720x1000", last and last["kind"] == "cartao" and last["width"] == 720 and last["height"] == 1000, last)
    src = pg.get_attribute(".photo-preview-img", "src")
    (OUT / "card.png").write_bytes(base64.b64decode(src.split(",", 1)[1]))
    pg.click("[data-action=fechar-previa]")
    pg.keyboard.press("Escape"); time.sleep(0.3)
    s = st(pg)
    check("Esc leaves photo mode", not s["photo"]["open"] and s["mode"] == "playing", s["mode"])
    check("HUD back and filter cleared", pg.locator(".hud-status").is_visible() and pg.evaluate("document.getElementById('game').style.filter") == "")

    # From the pause menu.
    pg.keyboard.press("Escape"); pg.wait_for_selector(".pause-screen:not(.hidden)")
    pg.click(".pause-screen [data-action=foto]"); time.sleep(0.3)
    check("pause menu opens photo mode", st(pg)["photo"]["open"])
    pg.click("[data-action=sair-foto]"); time.sleep(0.3)
    check("Sair button leaves", st(pg)["mode"] == "playing")

    # Accessibility: high contrast, hold-to-lock, hold-repeat.
    pg.evaluate("""() => { const s = JSON.parse(localStorage.getItem('mer.settings.v1')); s.access.highContrast = true; s.controls.lockHold = true; s.controls.holdRepeat = true; s.access.textScale = 1.75; localStorage.setItem('mer.settings.v1', JSON.stringify(s)); }""")
    pg.keyboard.press("Escape"); pg.wait_for_selector(".pause-screen:not(.hidden)")
    pg.click("[data-action=sair]"); pg.wait_for_function("window.__mer.state().mode === 'title'")
    pg.goto(URL); pg.wait_for_function("window.__mer && window.__mer.state().mode === 'title'", timeout=30000)
    check("high contrast class on", pg.evaluate("document.documentElement.classList.contains('high-contrast')"))
    check("text at 175%", pg.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--ui-scale').trim()") == "1.75")
    pg.click("[data-action=continuar]") if pg.locator("[data-action=continuar]").count() else None
    if st(pg)["mode"] != "playing":
        pg.locator(".slot-screen [data-slot='1'], [data-slot='1']").first.click()
    pg.wait_for_function("window.__mer.state().mode === 'playing'", timeout=10000)
    pg.screenshot(path=str(OUT / "high_contrast.png"))
    pg.evaluate("window.__mer.teleport(0, 60)"); time.sleep(0.3)
    pg.evaluate("window.__mer.spawnWild('rasteiro', 1, 4)"); time.sleep(0.3)
    pg.keyboard.down("q"); time.sleep(0.3)
    check("holding Q locks", st(pg)["combat"]["lock"] is not None, st(pg)["combat"])
    pg.keyboard.up("q"); time.sleep(0.2)
    check("releasing Q unlocks (hold mode)", st(pg)["combat"]["lock"] is None)
    pg.evaluate("window.__mer.setEnergy(999)")
    e0 = st(pg)["session"]["energy"]
    pg.keyboard.down("2"); time.sleep(1.6); pg.keyboard.up("2")
    used = e0 - st(pg)["session"]["energy"]
    check("holding an active repeats it", used > 0, (e0, used))
    check("no page errors", not errs, errs[:3])
    b.close()


fim(OUT)
