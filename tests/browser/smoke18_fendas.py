"""Phase 15.3 smoke: Fendas (portal, waves, win, loss) and Novo Jogo+."""
import sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright

import os as _os
sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
from mer_comum import RESULTADOS, SOFTWARE, check, fim, lancar  # noqa: E402  (injeta NOLOCK_JS em toda página)


URL = sys.argv[1]; OUT = Path(sys.argv[2]); OUT.mkdir(parents=True, exist_ok=True)
results = RESULTADOS
st = lambda page: page.evaluate("window.__mer.state()")
eg = lambda page: st(page)["endgame"]
def toasts(page):
    return " | ".join(page.eval_on_selector_all(".toast", "els => els.map(e => e.textContent)"))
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

def open_pause(pg):
    for _ in range(6):
        if pg.locator(".pause-screen:not(.hidden)").count():
            return
        if st(pg)["mode"] == "playing":
            pg.keyboard.press("Escape")
        time.sleep(0.5)
    pg.wait_for_selector(".pause-screen:not(.hidden)", timeout=3000)

def kill_wave(pg):
    ids = eg(pg)["run"]["ids"]
    for i in ids:
        pg.evaluate(f"window.__mer.hitWild({i}, 99999)")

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
    time.sleep(0.6)
    e = eg(pg)
    check("Fenda locked at the start", not e["unlocked"] and not e["portal"], e)
    pg.evaluate("window.__mer.endgame({oneBoss: true})"); time.sleep(0.3)
    # o portal aparece no quadro seguinte: espera por ele (sem GPU um quadro pode levar mais de 0,3 s)
    check("a boss beaten opens the Fenda portal", wait_until(lambda: eg(pg)["unlocked"] and eg(pg)["portal"], 6))
    pg.evaluate("window.__mer.teleport(-38, 36.5)"); time.sleep(0.5)
    # Fases 36 a 38 (CONTEÚDO): o portal abre um menu (a próxima Fenda ou os desafios); o aviso diz "Fenda 1 e desafios".
    wait_until(lambda: "Fenda 1" in pg.inner_text(".hud-prompt"), 6)  # o aviso vem no quadro seguinte
    check("prompt near the portal", "Fenda 1" in pg.inner_text(".hud-prompt"), pg.inner_text(".hud-prompt"))
    pg.screenshot(path=str(OUT / "portal.png"))
    pg.evaluate("window.__mer.setSurvival({hp: 9999})")
    pg.keyboard.press("e")
    pg.wait_for_selector("[data-dialog=fenda]", timeout=4000)
    pg.click("[data-dialog=fenda]"); time.sleep(0.4)
    run = eg(pg)["run"]
    check("E starts tier 1, wave 1", run and run["tier"] == 1 and run["wave"] == 0 and len(run["ids"]) >= 1, run)
    check("timer bar on top", pg.locator(".boss-bar:not(.hidden)").count() == 1 and "Fenda 1" in pg.inner_text(".boss-bar"))
    check("rift foes hunt the player", wait_until(lambda: any(w["mode"] in ("perseguir", "preparar") for w in st(pg)["wilds"]), 4))
    pg.screenshot(path=str(OUT / "wave1.png"))
    left0 = eg(pg)["run"]["left"]; time.sleep(3.0 if SOFTWARE else 1.0)
    check("clock runs", eg(pg)["run"]["left"] < left0 - 0.5)
    kill_wave(pg)
    check("wave 2 after clearing wave 1", wait_until(lambda: eg(pg)["run"]["wave"] == 1, 4), eg(pg)["run"])
    kill_wave(pg)
    check("wave 3", wait_until(lambda: eg(pg)["run"]["wave"] == 2, 4))
    elites = [w for w in st(pg)["wilds"] if w["elite"]]
    wallet = st(pg)["session"]["wallet"]
    kill_wave(pg)
    won = wait_until(lambda: eg(pg)["run"] is None, 4)
    e = eg(pg)
    check("clearing wave 3 wins tier 1", won and e["rift"]["best"] == 1 and e["rift"]["runs"] == 1, e)
    check("reward paid", st(pg)["session"]["wallet"] > wallet and "Fenda 1 vencida" in toasts(pg), toasts(pg)[-200:])
    check("bar gone, natural spawns back", pg.locator(".boss-bar:not(.hidden)").count() == 0)
    check("next prompt is tier 2", wait_until(lambda: "Fenda 2" in pg.inner_text(".hud-prompt"), 3), pg.inner_text(".hud-prompt"))
    # Leaving the circle loses.
    pg.keyboard.press("e")
    pg.wait_for_selector("[data-dialog=fenda]", timeout=4000)
    pg.click("[data-dialog=fenda]"); time.sleep(0.3)
    check("tier 2 starts", eg(pg)["run"] and eg(pg)["run"]["tier"] == 2)
    pg.evaluate("window.__mer.teleport(-38, 90)")
    lost = wait_until(lambda: eg(pg)["run"] is None, 3)
    check("walking away closes the Fenda", lost and eg(pg)["rift"]["best"] == 1 and eg(pg)["rift"]["runs"] == 2 and "afastou" in toasts(pg), eg(pg))
    check("rift wilds removed", len(st(pg)["wilds"]) == 0, len(st(pg)["wilds"]))

    # Novo Jogo+.
    pg.keyboard.press("Escape"); pg.wait_for_selector(".pause-screen:not(.hidden)")
    check("NG+ hidden before the bosses", pg.locator(".pause-screen [data-action=novo-jogo-mais]").is_hidden())
    pg.click(".pause-screen [data-action=retomar]"); time.sleep(0.4)
    pg.evaluate("window.__mer.endgame({bosses: true})"); time.sleep(0.4)
    check("all bosses: NG+ possible", eg(pg)["canNg"])
    open_pause(pg)
    check("NG+ button shows in pause", pg.locator(".pause-screen [data-action=novo-jogo-mais]").is_visible())
    pg.click(".pause-screen [data-action=novo-jogo-mais]"); time.sleep(0.3)
    check("confirm box explains", pg.locator(".confirm-screen:not(.hidden)").count() == 1 and "mantém" in pg.inner_text(".confirm-screen"))
    pg.screenshot(path=str(OUT / "ng_confirm.png"))
    pg.click(".confirm-screen [data-action=cancelar]"); time.sleep(0.3)
    check("cancel keeps the game", eg(pg)["ng"] == 0 and st(pg)["mode"] == "playing")
    lvl = st(pg)["monster"]["level"]; wallet = st(pg)["session"]["wallet"]
    open_pause(pg)
    pg.click(".pause-screen [data-action=novo-jogo-mais]"); time.sleep(0.3)
    pg.click(".confirm-screen [data-action=confirmar]"); time.sleep(0.6)
    s = st(pg); e = s["endgame"]
    check("NG+ 1 started", e["ng"] == 1 and s["mode"] == "playing", e)
    check("monster, Brilhos and Fenda record kept", s["monster"]["level"] == lvl and s["session"]["wallet"] == wallet and e["rift"]["best"] == 1)
    check("bosses and quests start over", s["world"]["bossWins"] == {} and not e["canNg"])
    check("back at the village", abs(s["player"]["x"]) < 3 and abs(s["player"]["z"] - 4) < 3, (s["player"]["x"], s["player"]["z"]))
    check("wilds are stronger", wait_until(lambda: eg(pg)["levelBonus"] == 6, 2), eg(pg)["levelBonus"])
    pg.evaluate("window.__mer.save()"); time.sleep(0.2)
    pg.goto(URL); pg.wait_for_function("window.__mer && window.__mer.state().mode === 'title'", timeout=30000)
    if pg.locator("[data-action=continuar]:visible").count():
        pg.click("[data-action=continuar]:visible"); time.sleep(0.5)
    if st(pg)["mode"] != "playing" and pg.locator("[data-action=jogar-slot]:visible").count():
        pg.locator("[data-action=jogar-slot]:visible").first.click()
    time.sleep(1.5)
    print("DEBUG", st(pg)["mode"], pg.evaluate("[...document.querySelectorAll('.screen:not(.hidden)')].map(e => e.className)"))
    pg.screenshot(path=str(OUT / "reload.png"))
    pg.wait_for_function("window.__mer.state().mode === 'playing'", timeout=10000)
    check("NG+ survives a reload", eg(pg)["ng"] == 1 and eg(pg)["rift"]["best"] == 1, eg(pg))
    # The card carries the cycle and the Fenda record.
    pg.keyboard.press("F2"); time.sleep(0.3); pg.click("[data-action=cartao]"); time.sleep(0.4)
    check("card made in NG+", st(pg)["photo"]["last"]["kind"] == "cartao")
    pg.screenshot(path=str(OUT / "ng_card.png"))
    check("no page errors", not errs, errs[:3])
    b.close()


fim(OUT)
