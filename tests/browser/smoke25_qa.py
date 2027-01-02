"""Phase 23 QA smoke: sound cues fire (oscillators counted), achievements screen on a phone, NG+ keeps builds."""
import sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright

import os as _os
sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
from mer_comum import RESULTADOS, check, fim, lancar  # noqa: E402  (injeta NOLOCK_JS em toda página)


URL = sys.argv[1]; OUT = Path(sys.argv[2]); OUT.mkdir(parents=True, exist_ok=True)
results = RESULTADOS
SPY = """
window.__osc = 0;
const P = (window.AudioContext || window.webkitAudioContext).prototype;
const orig = P.createOscillator;
P.createOscillator = function () { window.__osc++; return orig.call(this); };
localStorage.setItem('mer.tips.v1', JSON.stringify(['mover','camera','falar','selvagem','aparar','esquivar','fome','sede','noite','frio','nivel','mapa','emote']));
"""
def start(pg):
    pg.wait_for_function("window.__mer && window.__mer.state().mode === 'title'", timeout=30000)
    pg.click("[data-action=novo-jogo]"); pg.wait_for_selector(".core-screen:not(.hidden)")
    pg.click(".core-card[data-core=rubro]"); pg.wait_for_selector(".hatch-screen:not(.hidden)")
    pg.click("[data-action=comecar]")
    pg.wait_for_function("window.__mer.state().mode === 'playing'", timeout=10000)
    time.sleep(1.0)
with sync_playwright() as p:
    b = lancar(p, ["--autoplay-policy=no-user-gesture-required"])
    pg = b.new_page(viewport={"width": 1280, "height": 720})
    pg.add_init_script(SPY)
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    pg.goto(URL)
    start(pg)
    osc = lambda: pg.evaluate("window.__osc")
    pg.evaluate("window.__mer.clearWilds()")
    time.sleep(0.5)
    o0 = osc(); pg.evaluate("window.__mer.xp(200)"); time.sleep(0.6)
    check("level up plays an arpeggio (4+ notes)", osc() - o0 >= 4, osc() - o0)
    o0 = osc(); pg.evaluate("window.__mer.emote('acenar')"); time.sleep(1.8)
    check("bronze achievement plays its chime", osc() - o0 >= 4, osc() - o0)
    pg.evaluate("window.__mer.give('frutaDoce', 2); window.__mer.setSurvival({fome: 40})")
    o0 = osc(); pg.keyboard.press("f"); time.sleep(0.5)
    check("eating plays two gulps", osc() - o0 >= 2, osc() - o0)
    o0 = osc(); pg.keyboard.press("j"); time.sleep(0.3)
    check("opening a menu plays a soft note", osc() - o0 >= 1, osc() - o0)
    pg.keyboard.press("Escape"); time.sleep(0.3)
    # Defense horn
    for q in ["c1_vale", "v_abelhas", "v_flores"]:
        pg.evaluate(f"window.__mer.setQuest('{q}', 'entregue')")
    pg.evaluate("window.__mer.setQuest('v_defesa', 'ativa')")
    o0 = osc(); pg.evaluate("window.__mer.teleport(-78, 22)"); time.sleep(1.5)
    check("village attack sounds a horn", osc() - o0 >= 2 and pg.evaluate("window.__mer.state().village.wave") is not None, osc() - o0)
    # NG+ keeps the builds
    pg.evaluate("window.__mer.village({builds: {vale: ['celeiro', 'festa']}})")
    pg.evaluate("window.__mer.teleport(2, -8)"); time.sleep(0.5)
    pg.evaluate("window.__mer.endgame({bosses: true})"); time.sleep(0.4)
    print("canNg", pg.evaluate("window.__mer.state().endgame"))
    pg.keyboard.press("Escape"); pg.wait_for_selector(".pause-screen:not(.hidden)")
    pg.click(".pause-screen [data-action=novo-jogo-mais]"); time.sleep(0.3)
    pg.click(".confirm-screen [data-action=confirmar]"); time.sleep(0.8)
    s = pg.evaluate("window.__mer.state()")
    check("NG+ started and the village builds stayed", s["endgame"]["ng"] == 1 and "vale:festa" in s["village"]["upgrades"], (s["endgame"]["ng"], s["village"]["upgrades"]))
    check("no page errors (desktop)", not errs, errs[:3])

    # Phone
    ctx = b.new_context(viewport={"width": 412, "height": 915}, has_touch=True, is_mobile=True, device_scale_factor=2)
    ph = ctx.new_page()
    ph.add_init_script(SPY)
    perrs = []
    ph.on("pageerror", lambda e: perrs.append(str(e)))
    ph.goto(URL)
    start(ph)
    ph.evaluate("window.__mer.emote('acenar')"); time.sleep(1.6)
    ph.click(".hud-pause, [data-action=pausa]", timeout=4000) if ph.locator(".hud-pause:visible, [data-action=pausa]:visible").count() else ph.keyboard.press("Escape")
    ph.wait_for_selector("[data-action=conquistas]:visible", timeout=4000)
    ph.click("[data-action=conquistas]"); ph.wait_for_selector(".achievements-screen:not(.hidden)")
    box = ph.locator(".achievements-screen .panel").bounding_box()
    check("phone: achievements panel fits the screen width", box and box["x"] >= 0 and box["x"] + box["width"] <= 412.5, box)
    over = ph.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1")
    check("phone: no sideways scroll", over)
    close = ph.locator("[data-action=fechar-conquistas]").bounding_box()
    check("phone: Fechar reachable on screen", close and close["y"] + close["height"] <= 915, close)
    ph.screenshot(path=str(OUT / "phone_achievements.png"))
    ph.click("[data-tab=recompensas]"); time.sleep(0.2)
    ph.screenshot(path=str(OUT / "phone_rewards.png"))
    ph.click("[data-tab=linha]"); time.sleep(0.2)
    check("phone: timeline shows the first unlock", ph.locator(".ach-timeline li").count() >= 1)
    check("no page errors (phone)", not perrs, perrs[:3])
    b.close()

fim(OUT)
