"""Phase 20 smoke: device-aware prompts, tips, controls screen, HUD modes, pad menu navigation, touch emote."""
import sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright

import os as _os
sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
from mer_comum import RESULTADOS, check, fim, lancar  # noqa: E402  (injeta NOLOCK_JS em toda página)

# Sem GPU (WebGL por software, ~4 FPS) este smoke não é confiável: navegação de menu por controle, lida a cada quadro.
# O run_all.py com --software o pula; com GPU ele roda sempre.
PRECISA_GPU = True


URL = sys.argv[1]; OUT = Path(sys.argv[2]); OUT.mkdir(parents=True, exist_ok=True)
results = RESULTADOS
st = lambda page: page.evaluate("window.__mer.state()")
ui = lambda page: st(page)["ui"]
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
FAKE = """
window.__pad = { index: 0, id: 'fake', connected: true, mapping: 'standard', axes: [0,0,0,0],
  buttons: Array.from({length: 17}, () => ({ pressed: false, value: 0, touched: false })) };
window.__padOn = false;
const real = navigator.getGamepads ? navigator.getGamepads.bind(navigator) : () => [];
navigator.getGamepads = () => window.__padOn ? [window.__pad] : real();
"""
def tap(pg, b):
    pg.evaluate(f"window.__pad.buttons[{b}].pressed = true; window.__pad.buttons[{b}].value = 1")
    time.sleep(0.12)
    pg.evaluate(f"window.__pad.buttons[{b}].pressed = false; window.__pad.buttons[{b}].value = 0")
    time.sleep(0.12)
focus = lambda pg: pg.evaluate("document.activeElement && (document.activeElement.dataset.action || document.activeElement.dataset.device || document.activeElement.textContent)")
with sync_playwright() as p:
    b = lancar(p)
    pg = b.new_page(viewport={"width": 1280, "height": 720})
    pg.add_init_script(FAKE)
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    pg.goto(URL)
    pg.wait_for_function("window.__mer && window.__mer.state().mode === 'title'", timeout=30000)
    check("title has a Controles button", pg.locator("[data-action=controles]:visible").count() == 1)
    pg.click("[data-action=controles]:visible"); time.sleep(0.3)
    check("controls screen opens from the title", pg.locator(".controls-screen:not(.hidden) .controls-row").count() > 15)
    pg.screenshot(path=str(OUT / "controls_title.png"))
    pg.keyboard.press("Escape"); time.sleep(0.3)
    check("Esc goes back to the title", pg.locator(".title-screen:not(.hidden), .screen.title:not(.hidden)").count() >= 1 or st(pg)["mode"] == "title")
    pg.click("[data-action=novo-jogo]"); pg.wait_for_selector(".core-screen:not(.hidden)")
    pg.click(".core-card[data-core=rubro]"); pg.wait_for_selector(".hatch-screen:not(.hidden)")
    pg.click("[data-action=comecar]")
    pg.wait_for_function("window.__mer.state().mode === 'playing'", timeout=10000)
    time.sleep(0.5)
    check("keyboard is the starting device", ui(pg)["input"] == "teclado", ui(pg))
    keys = pg.eval_on_selector_all(".action-bar .ab-key", "els => els.map(e => e.textContent)")
    check("action bar shows keyboard keys", keys[0] == "1" and "2" in keys and "3" in keys and "X" in keys, keys)
    check("first tip (walking) shows", wait_until(lambda: ui(pg)["tip"] == "mover", 5), ui(pg))
    check("tip has key caps", pg.locator(".tip-box:not(.hidden) .kc").count() >= 4)
    pg.screenshot(path=str(OUT / "tip_keyboard.png"))
    pg.evaluate("window.__mer.inputDevice('controle')"); time.sleep(0.2)
    keys = pg.eval_on_selector_all(".action-bar .ab-key", "els => els.map(e => e.textContent)")
    # Fase 32: golpe pesado (Y) e aparar (B) são de contexto no controle: a barra mostra só o botão colorido.
    check("action bar switches to pad buttons", keys[0] == "X" and "LB" in keys and keys.count("Y") >= 1 and all(len(k) <= 6 for k in keys), keys)
    check("tip redraws with the stick once", pg.locator(".tip-box .kc-route").count() == 1, pg.inner_text(".tip-box"))
    pg.evaluate("window.__mer.teleport(5.5, -5.5)"); time.sleep(0.8)
    check("interact prompt uses the pad Y", wait_until(lambda: pg.locator(".hud-prompt .kc-pad-3").count() == 1 and "Velho Tomo" in pg.inner_text(".hud-prompt"), 3), pg.inner_text(".hud-prompt"))
    pg.screenshot(path=str(OUT / "prompt_pad.png"))
    # Real (fake) pad: Start pauses, d-pad moves focus, A presses, B backs out.
    pg.evaluate("window.__padOn = true"); time.sleep(0.3)
    tap(pg, 9); time.sleep(0.3)
    check("Start pauses", st(pg)["mode"] == "paused")
    f0 = focus(pg)
    tap(pg, 13)
    f1 = focus(pg)
    check("d-pad down moves the focus", f0 != f1, (f0, f1))
    # Walk the focus down to Controles.
    for _ in range(16):
        if focus(pg) == "controles": break
        tap(pg, 13)
    check("focus reaches Controles", focus(pg) == "controles", focus(pg))
    tap(pg, 0); time.sleep(0.3)
    check("A opens the controls screen", pg.locator(".controls-screen:not(.hidden)").count() == 1)
    act = pg.evaluate("document.querySelector('.controls-tabs .tab.active').dataset.device")
    check("controls open on the device in use", act == "controle", act)
    tap(pg, 5); time.sleep(0.2)
    act2 = pg.evaluate("document.querySelector('.controls-tabs .tab.active').dataset.device")
    check("RB switches the tab", act2 == "toque", act2)
    pg.screenshot(path=str(OUT / "controls_pad.png"))
    tap(pg, 1); time.sleep(0.3)
    check("B returns to the pause menu", pg.locator(".pause-screen:not(.hidden)").count() == 1 and pg.locator(".controls-screen:not(.hidden)").count() == 0)
    # Settings: minimal HUD via pad navigation to Configurações then click (mouse) the option.
    pg.evaluate("window.__padOn = false")
    pg.click("[data-action=configuracoes]:visible"); time.sleep(0.2)
    pg.click("[data-field=hud] [data-value=minimo]"); time.sleep(0.2)
    check("HUD mode saved", ui(pg)["hud"] == "minimo" and pg.evaluate("document.documentElement.dataset.hud") == "minimo")
    pg.click(".settings-screen [data-action=fechar]"); time.sleep(0.2)
    pg.click("[data-action=retomar]"); time.sleep(0.3)
    pg.evaluate("window.__mer.teleport(30, 30)")
    check("quiet time fades the action bar", wait_until(lambda: ui(pg)["calm"] == "1", 8), ui(pg))
    op = pg.evaluate("getComputedStyle(document.querySelector('.action-bar')).opacity")
    time.sleep(0.5)
    op = pg.evaluate("getComputedStyle(document.querySelector('.action-bar')).opacity")
    check("action bar hidden when calm", float(op) < 0.2, op)
    pg.screenshot(path=str(OUT / "hud_minimo.png"))
    pg.keyboard.press("1"); time.sleep(0.3)
    check("acting wakes the HUD", ui(pg)["calm"] == "0", ui(pg))
    check("touch emote button exists", pg.locator(".tc-emote").count() == 1)
    pg.evaluate("window.__mer.playSeconds(300)")
    check("time-based tips keep coming", wait_until(lambda: len(ui(pg)["tipsSeen"]) >= 2, 25), ui(pg)["tipsSeen"])
    # Fechar menus sem rolar: o ✕ fixo no canto, o toque fora do painel e a mesma tecla de novo.
    fechados = []
    for tecla, tela in (("KeyI", ".inventory-screen"), ("KeyJ", ".journal-screen"), ("KeyU", ".equip-screen")):
        pg.keyboard.press(tecla); time.sleep(0.3)
        aberto = st(pg)["mode"] == "menu"
        x = pg.locator(".screen:not(.hidden) > .menu-fechar")
        vis = x.count() == 1 and x.is_visible()
        box = x.bounding_box() if vis else None
        dentro = bool(box) and box["y"] >= 0 and box["y"] + box["height"] <= 800
        if vis:
            x.click(); time.sleep(0.3)
        fechados.append((tecla, aberto, vis, dentro, st(pg)["mode"]))
    check("menus close with the fixed ✕ (no scrolling)", all(a and v and d and m == "playing" for _, a, v, d, m in fechados), fechados)
    pg.keyboard.press("KeyI"); time.sleep(0.3)
    pg.mouse.click(5, 400); time.sleep(0.3)
    check("click outside the bag panel closes it", st(pg)["mode"] == "playing", st(pg)["mode"])
    pg.keyboard.press("KeyI"); time.sleep(0.3); pg.keyboard.press("KeyI"); time.sleep(0.3)
    check("the same key closes the bag", st(pg)["mode"] == "playing", st(pg)["mode"])
    check("no page errors", not errs, errs[:3])
    b.close()

fim(OUT)
