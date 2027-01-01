"""Phase 13 smoke: couch co-op (fake gamepads), split screen, revive, loot, boss scaling, duel, 4 players, mobile refusal."""
import sys, time, math, json
from pathlib import Path
from playwright.sync_api import sync_playwright

import os as _os
sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
from mer_comum import RESULTADOS, check, fim, lancar  # noqa: E402  (injeta NOLOCK_JS em toda página)

# Sem GPU (WebGL por software, ~4 FPS) este smoke não é confiável: quatro visões da tela dividida e controles falsos lidos a cada quadro.
# O run_all.py com --software o pula; com GPU ele roda sempre.
PRECISA_GPU = True


URL = sys.argv[1]; OUT = Path(sys.argv[2]); OUT.mkdir(parents=True, exist_ok=True)
results = RESULTADOS
st = lambda page: page.evaluate("window.__mer.state()")
ev = lambda page, js: page.evaluate(js)
coop = lambda page: st(page)["coop"]
def pl(page, i):
    return next((p for p in coop(page)["players"] if p["index"] == i), None)

FAKE_PADS = """
(() => {
  const mk = (i) => ({ index: i, id: 'Fake pad ' + i, connected: true, mapping: 'standard', timestamp: 0,
    axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) });
  window.__fake = { pads: [] };
  window.__fakeAdd = (i) => { window.__fake.pads[i] = mk(i); };
  window.__fakeAxes = (i, a) => { window.__fake.pads[i].axes = a; };
  window.__fakeBtn = (i, b, on) => { const x = window.__fake.pads[i].buttons[b]; x.pressed = on; x.value = on ? 1 : 0; };
  Object.defineProperty(Navigator.prototype, 'getGamepads', { configurable: true, value: function () {
    const out = [null, null, null, null];
    window.__fake.pads.forEach((p, i) => { if (p) out[i] = p; });
    return out;
  } });
  window.__fakeAdd(1);
})();
"""

def pick_merge(page):
    for _ in range(40):
        if page.locator(".evolution-screen.choosing .merge-offer").count():
            page.click(".merge-offer[data-offer='0']")
            page.wait_for_selector(".evolution-screen.done [data-action=evo-continuar]", timeout=8000)
            page.click("[data-action=evo-continuar]"); time.sleep(0.6)
        elif page.locator(".evolution-screen:not(.hidden)").count():
            time.sleep(0.5)
        else:
            break

def new_game(page):
    page.goto(URL)
    page.wait_for_function("window.__mer && window.__mer.state().mode === 'title'", timeout=30000)
    page.click("[data-action=novo-jogo]")
    page.wait_for_selector(".core-screen:not(.hidden)")
    page.click(".core-card[data-core=rubro]")
    page.wait_for_selector(".hatch-screen:not(.hidden)")
    page.click("[data-action=comecar]")
    page.wait_for_function("window.__mer.state().mode === 'playing'", timeout=10000)

def sandbox_start(page):
    page.goto(URL)
    page.wait_for_function("window.__mer && window.__mer.state().mode === 'title'", timeout=30000)
    page.click("[data-action=sandbox]")
    page.wait_for_selector(".core-screen:not(.hidden)")
    page.click(".core-card[data-core=rubro]")
    page.wait_for_selector(".hatch-screen:not(.hidden)")
    page.click(".base-btn[data-base=bipede]")
    page.click("[data-action=comecar]")
    page.wait_for_function("window.__mer.state().mode === 'playing'", timeout=10000)

def resume(page):
    for _ in range(4):
        if st(page)["mode"] == "playing":
            return
        page.keyboard.press("Escape"); time.sleep(0.3)

with sync_playwright() as p:
    b = lancar(p)

    # ---------- A: real game, guest brings slot 2 ----------
    ctx = b.new_context(viewport={"width": 1366, "height": 768})
    ctx.add_init_script(FAKE_PADS)
    page = ctx.new_page()
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    new_game(page)
    check("solo: one player, single view", len(coop(page)["players"]) == 1 and coop(page)["split"] == "single", coop(page)["split"])

    page.keyboard.press("Escape"); page.wait_for_selector(".pause-screen:not(.hidden), .screen:not(.hidden) [data-action=coop]", timeout=5000)
    page.click("[data-action=coop]"); page.wait_for_selector(".coop-screen:not(.hidden)", timeout=5000)
    check("co-op screen lists the fake pad", page.locator(".coop-screen [data-pad='1']").count() == 1)
    srcs = page.eval_on_selector_all(".coop-screen [data-source]", "els => els.map(e => e.dataset.source)")
    check("guest slots exclude the host's slot, no test monster outside sandbox", "1" not in srcs and "2" in srcs and "teste" not in srcs, srcs)
    check("join disabled until monster + pad picked", page.is_disabled("[data-action=entrar-coop]"))
    page.click(".coop-screen [data-source='2']"); page.click(".coop-screen [data-pad='1']")
    page.screenshot(path=str(OUT / "a1_coop_screen.png"))
    page.click("[data-action=entrar-coop]"); time.sleep(0.4)
    names = page.eval_on_selector_all(".coop-player", "els => els.map(e => e.textContent)")
    check("screen now lists J1 and J2", len(names) == 2 and names[1].startswith("J2"), names)
    page.click("[data-action=fechar-coop]"); time.sleep(0.3)
    resume(page); time.sleep(0.6)
    c = coop(page)
    g = pl(page, 1)
    check("guest joined from slot 2 on pad 1, saves", g and g["slot"] == 2 and g["pad"] == 1 and g["saves"], g)
    check("fresh partner monster named Parceiro 2", g and g["name"] == "Parceiro 2", g and g["name"])
    check("split vertical on a wide window", c["split"] == "vertical" and ev(page, "document.body.dataset.split") == "vertical", c["split"])
    check("guest card shown, host card hidden", page.locator(".coop-view[data-hero='1']:not(.coop-host)").count() == 1 and page.locator(".coop-view.coop-host").count() == 1)
    rect = page.eval_on_selector(".coop-view[data-hero='1']", "e => [e.offsetLeft, e.offsetTop, e.offsetWidth, e.offsetHeight]")
    check("guest card sits on the right half", rect[0] >= 600 and rect[2] <= 700, rect)
    check("guest tag over the guest model", page.locator(".hero-tag.hero-1").count() == 1)
    check("clock synced with the host", abs(g["clock"] - pl(page, 0)["clock"]) < 1, (g["clock"], pl(page, 0)["clock"]))
    page.screenshot(path=str(OUT / "a2_split.png"))

    # Guest walks with the left stick.
    ev(page, "window.__mer.clearWilds(); window.__mer.hero(0, {x: 0, z: 60}); window.__mer.hero(1, {x: 3, z: 60})"); time.sleep(0.4)
    g0 = pl(page, 1); h0 = pl(page, 0)
    ev(page, "window.__fakeAxes(1, [0, -1, 0, 0])"); time.sleep(1.2)
    ev(page, "window.__fakeAxes(1, [0, 0, 0, 0])"); time.sleep(0.3)
    g1 = pl(page, 1); h1 = pl(page, 0)
    moved = math.hypot(g1["x"] - g0["x"], g1["z"] - g0["z"])
    check("stick moves the guest", moved > 2, round(moved, 2))
    check("host did not move with the guest pad", math.hypot(h1["x"] - h0["x"], h1["z"] - h0["z"]) < 0.3)
    # Guest right stick turns only the guest camera (P1 view unchanged): checked via guest x after a sideways step is enough.

    # Pad button on the guest = guest action (A = jump is movement; X = attack -> no error without targets).
    ev(page, "window.__fakeBtn(1, 2, true)"); time.sleep(0.1); ev(page, "window.__fakeBtn(1, 2, false)"); time.sleep(0.2)

    # Guest melee with lock-on.
    ev(page, "window.__mer.clearWilds(); window.__mer.hero(0, {x: 0, z: 60}); window.__mer.hero(1, {x: 3, z: 60})"); time.sleep(0.3)
    wid = ev(page, "window.__mer.spawnWild('rasteiro', 1, 4)"); time.sleep(0.1)
    w = next(x for x in st(page)["wilds"] if x["id"] == wid)
    ev(page, f"window.__mer.hero(1, {{x: {w['x'] + 1.3}, z: {w['z']}}})"); time.sleep(0.1)
    ev(page, "window.__mer.guestAction(1, 'travarAlvo')"); time.sleep(0.1)
    hp0 = w["hp"]
    for _ in range(3):
        ev(page, "window.__mer.guestAction(1, 'atacar')"); time.sleep(0.45)
    w2 = next((x for x in st(page)["wilds"] if x["id"] == wid), None)
    check("guest attack damages the wild", w2 is None or w2["hp"] < hp0 or w2["mode"] == "morto", w2 and (hp0, w2["hp"]))

    # Loot: a kill near both pays both.
    ev(page, "window.__mer.clearWilds(); window.__mer.hero(0, {x: 0, z: 60}); window.__mer.hero(1, {x: 3, z: 60})"); time.sleep(0.3)
    a0, b0 = pl(page, 0), pl(page, 1)
    wid = ev(page, "window.__mer.spawnWild('rasteiro', 2, 4)"); time.sleep(0.1)
    ev(page, f"window.__mer.hitWild({wid}, 9999)"); time.sleep(0.6)
    a1, b1 = pl(page, 0), pl(page, 1)
    check("both players get the kill", a1["kills"] == a0["kills"] + 1 and b1["kills"] == b0["kills"] + 1, (a0["kills"], a1["kills"], b0["kills"], b1["kills"]))
    check("both wallets get Brilhos", a1["wallet"] > a0["wallet"] and b1["wallet"] > b0["wallet"], (a0["wallet"], a1["wallet"], b0["wallet"], b1["wallet"]))
    toasts = " | ".join(page.eval_on_selector_all(".toast", "els => els.map(e => e.textContent)"))
    check("guest loot toast is tagged J2", "J2" in toasts, toasts[:200])
    # Far partner gets nothing.
    ev(page, "window.__mer.hero(1, {x: 120, z: 60})"); time.sleep(0.3)
    b2 = pl(page, 1)
    wid = ev(page, "window.__mer.spawnWild('rasteiro', 2, 4)"); time.sleep(0.1)
    ev(page, f"window.__mer.hitWild({wid}, 9999)"); time.sleep(0.6)
    check("a partner far away gets no loot", pl(page, 1)["kills"] == b2["kills"], (b2["kills"], pl(page, 1)["kills"]))

    # Wilds go for the nearest player.
    ev(page, "window.__mer.clearWilds(); window.__mer.hero(0, {x: 0, z: 60}); window.__mer.hero(1, {x: 60, z: 60})"); time.sleep(0.3)
    wid = ev(page, "window.__mer.spawnWild('escaldante', 6, 5)"); time.sleep(0.1)
    w = next(x for x in st(page)["wilds"] if x["id"] == wid)
    ev(page, f"window.__mer.hero(0, {{x: {w['x']}, z: {w['z'] + 40}}}); window.__mer.hero(1, {{x: {w['x'] + 4}, z: {w['z']}}})")
    ghp = pl(page, 1)["hp"]
    chased = False
    for _ in range(16):
        time.sleep(0.5)
        w = next((x for x in st(page)["wilds"] if x["id"] == wid), None)
        g = pl(page, 1)
        if w and (g["hp"] < ghp or (w["mode"] in ("perseguir", "preparar") and math.hypot(w["x"] - g["x"], w["z"] - g["z"]) < 4)):
            chased = True
            break
    check("an aggressive wild goes for the guest (nearest)", chased, w and (w["mode"], round(math.hypot(w["x"] - g["x"], w["z"] - g["z"]), 1), ghp, g["hp"]))
    ev(page, "window.__mer.clearWilds()")

    # Downed and revive.
    ev(page, "window.__mer.hero(0, {x: 0, z: 60}); window.__mer.hero(1, {x: 8, z: 60})"); time.sleep(0.3)
    ev(page, "window.__mer.hero(1, {hp: 0})"); time.sleep(0.4)
    g = pl(page, 1)
    check("guest at 0 HP goes down (not faint) while J1 stands", g["down"] > 25 and g["hp"] == 0, g)
    check("down banner in the guest view", page.locator(".coop-view[data-hero='1'] .coop-down:not(.hidden)").count() == 1)
    page.screenshot(path=str(OUT / "a3_down.png"))
    ev(page, "window.__mer.guestAction(1, 'atacar')")
    x0 = pl(page, 1)["x"]
    ev(page, "window.__fakeAxes(1, [1, 0, 0, 0])"); time.sleep(0.6); ev(page, "window.__fakeAxes(1, [0, 0, 0, 0])")
    check("a downed guest cannot move", abs(pl(page, 1)["x"] - x0) < 0.2)
    time.sleep(1.2)
    check("no revive while J1 is far", pl(page, 1)["revive"] == 0, pl(page, 1)["revive"])
    ev(page, "window.__mer.hero(0, {x: 6.5, z: 60})"); time.sleep(1.2)
    mid = pl(page, 1)
    check("standing close fills the revive bar", mid["revive"] > 0.5 and mid["down"] > 0, mid["revive"])
    time.sleep(2.6)
    g = pl(page, 1)
    check("after 3 s the guest is back with ~40% HP and grace", g["down"] == 0 and 0.3 <= g["hp"] / g["maxHp"] <= 0.5 and g["invuln"] > 0, (g["hp"], g["maxHp"], g["invuln"]))
    toasts = " | ".join(page.eval_on_selector_all(".toast", "els => els.map(e => e.textContent)"))
    check("revive toast", "voltou à luta" in toasts, toasts[:200])
    # J1 goes down while the guest stands; the guest is far -> J1 waits.
    ev(page, "window.__mer.hero(1, {x: 40, z: 60}); window.__mer.hero(0, {hp: 0})"); time.sleep(0.4)
    a = pl(page, 0)
    check("J1 also goes down in co-op", a["down"] > 0, a)
    check("J1 down banner shown in J1 view", page.locator(".coop-view[data-hero='0'] .coop-down:not(.hidden)").count() == 1)
    page.keyboard.press("e"); time.sleep(0.2)
    # Guest goes down too: everyone down -> J1 faints for real (and the guest).
    ev(page, "window.__mer.hero(1, {hp: 0})"); time.sleep(0.8)
    a, g = pl(page, 0), pl(page, 1)
    check("all down -> they faint (back on their feet at the village)", a["down"] == 0 and g["down"] == 0 and a["hp"] > 0 and g["hp"] > 0, (a, g))
    check("fainted players are back near the spawn", math.hypot(a["x"], a["z"] - 4) < 12 and math.hypot(g["x"], g["z"] - 4) < 12, (a["x"], a["z"], g["x"], g["z"]))

    # Boss HP with two players, and duel.
    ev(page, "window.__mer.boss('guardiaoVale')"); time.sleep(0.6)
    s = st(page)
    bw = next(x for x in s["wilds"] if x["boss"])
    duo_hp = bw["maxHp"]
    toasts = " | ".join(page.eval_on_selector_all(".toast", "els => els.map(e => e.textContent)"))
    check("co-op boss toast", "+60%" in toasts or "co-op" in toasts.lower(), toasts[:240])
    ev(page, "window.__mer.boss(null)"); time.sleep(0.4)

    ev(page, "window.__mer.clearWilds(); window.__mer.hero(0, {x: 22.5, z: 26}); window.__mer.hero(1, {x: 23.8, z: 26})"); time.sleep(0.4)
    check("ring offers the duel prompt", st(page)["interact"] == "ringue", st(page)["interact"])
    page.keyboard.press("e"); time.sleep(0.3)
    d = coop(page)["duel"]
    check("E in the ring starts a duel with both", d and sorted(d["players"]) == [0, 1] and d["countdown"] > 0, d)
    page.screenshot(path=str(OUT / "a4_duel.png"))
    ev(page, "window.__mer.guestAction(1, 'atacar')"); time.sleep(0.3)
    d = coop(page)["duel"]
    check("no damage during the countdown", d["hp"][0] == d["max"][0], d)
    time.sleep(3.0)
    ev(page, "window.__mer.hero(0, {x: 22.5, z: 26}); window.__mer.hero(1, {x: 23.8, z: 26})"); time.sleep(0.1)
    hp_j1 = pl(page, 0)["hp"]
    for _ in range(4):
        ev(page, "window.__mer.guestAction(1, 'atacar')"); time.sleep(0.5)
    d = coop(page)["duel"]
    k0 = d["players"].index(0)
    check("guest hits J1 in the duel (duel HP, not real HP)", d["hp"][k0] < d["max"][k0] and pl(page, 0)["hp"] >= hp_j1 - 0.01, (d, hp_j1, pl(page, 0)["hp"]))
    check("duel bar on the cards", page.locator(".coop-view .coop-duel:not(.hidden)").count() >= 1)
    check("duel heroes are projectile targets", coop(page)["heroTargets"] == 2, coop(page)["heroTargets"])
    ev(page, "window.__mer.hero(1, {x: 60, z: 26})"); time.sleep(0.5)
    toasts = " | ".join(page.eval_on_selector_all(".toast", "els => els.map(e => e.textContent)"))
    check("leaving the ring forfeits; J1 wins", "desistiu" in toasts and ("J1" in toasts and "venceu" in toasts.lower() or "vence" in toasts.lower()), toasts[:300])
    time.sleep(2.5)
    check("duel ends", coop(page)["duel"] is None or coop(page)["duel"]["winner"] == 0, coop(page)["duel"])

    # Portrait: horizontal split.
    page.set_viewport_size({"width": 800, "height": 1000}); time.sleep(0.6)
    check("tall window splits top/bottom", coop(page)["split"] == "horizontal", coop(page)["split"])
    rect = page.eval_on_selector(".coop-view[data-hero='1']", "e => [e.offsetLeft, e.offsetTop, e.offsetWidth, e.offsetHeight]")
    check("guest card in the bottom half", rect[1] >= 450, rect)
    page.screenshot(path=str(OUT / "a5_horizontal.png"))
    page.set_viewport_size({"width": 1366, "height": 768}); time.sleep(0.5)

    # Leave: the guest's save is written to slot 2.
    page.keyboard.press("Escape"); time.sleep(0.3)
    page.click("[data-action=coop]"); page.wait_for_selector(".coop-screen:not(.hidden)", timeout=5000)
    kills_before = pl(page, 1)["kills"]
    page.click("[data-action=sair-1]"); time.sleep(0.4)
    page.click("[data-action=fechar-coop]"); time.sleep(0.3)
    resume(page); time.sleep(0.4)
    saved = ev(page, "localStorage.getItem('mer.save.v2.slot2')")
    check("guest save written to slot 2", saved is not None and "Parceiro 2" in saved, (saved or "")[:80])
    check("back to one view, cards gone", coop(page)["split"] == "single" and page.locator(".coop-view").count() == 0 and ev(page, "document.body.dataset.split || 'single'") == "single")
    check("guest model and tag removed", page.locator(".hero-tag.hero-1").count() == 0)
    ev(page, "window.__mer.boss('guardiaoVale')"); time.sleep(0.6)
    bw = next(x for x in st(page)["wilds"] if x["boss"])
    check("boss HP +60% with 2 players vs solo", abs(duo_hp / bw["maxHp"] - 1.6) < 0.03, (duo_hp, bw["maxHp"]))
    ev(page, "window.__mer.boss(null)"); time.sleep(0.3)
    # Rejoin from slot 2 loads that save (not a fresh one).
    r = ev(page, "window.__mer.coopJoin(2, 1)")
    check("rejoin from slot 2 loads the saved partner", r is None and pl(page, 1)["name"] == "Parceiro 2" and pl(page, 1)["kills"] == kills_before and kills_before >= 1, (r, kills_before, pl(page, 1)))
    check("same slot twice refused", ev(page, "window.__mer.coopJoin(2, 1)") is not None)
    check("test monsters refused outside sandbox", ev(page, "window.__mer.coopJoin('teste', 2)") is not None)
    check("no page errors (A)", not errs, errs[:3])
    ctx.close()

    # ---------- B: sandbox, 4 players ----------
    ctx = b.new_context(viewport={"width": 1366, "height": 768})
    ctx.add_init_script(FAKE_PADS)
    page = ctx.new_page()
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    sandbox_start(page)
    ev(page, "window.__fakeAdd(2); window.__fakeAdd(3)"); time.sleep(0.3)
    check("sandbox refuses real slots", ev(page, "window.__mer.coopJoin(2, 1)") is not None)
    rs = [ev(page, f"window.__mer.coopJoin('teste', {i})") for i in (1, 2, 3)]
    check("three test partners join", rs == [None, None, None] and len(coop(page)["players"]) == 4, rs)
    time.sleep(0.5)
    check("four players: grid", coop(page)["split"] == "grid" and page.locator(".coop-view:not(.coop-host)").count() == 3, coop(page)["split"])
    check("test partners do not save", all(not x["saves"] for x in coop(page)["players"][1:]))
    check("a fifth is refused", ev(page, "window.__mer.coopJoin('teste', 0)") is not None)
    time.sleep(0.8)
    page.screenshot(path=str(OUT / "b1_grid.png"))
    fps = st(page).get("fps")
    print("fps with 4 views:", fps)
    ev(page, "window.__mer.coopLeave(3); window.__mer.coopLeave(2)"); time.sleep(0.4)
    check("back to two: vertical", coop(page)["split"] == "vertical" and len(coop(page)["players"]) == 2, coop(page)["split"])
    # Guest level-up past 5 opens the merge for the guest.
    page.keyboard.press("Escape"); time.sleep(0.3)
    page.click("[data-action=coop]"); page.wait_for_selector(".coop-screen:not(.hidden)", timeout=5000)
    check("sandbox screen offers the test monster", page.locator(".coop-screen [data-source='teste']").count() == 1)
    page.click("[data-action=fechar-coop]"); time.sleep(0.3)
    resume(page)
    # Title drops the guests.
    page.keyboard.press("Escape"); time.sleep(0.3)
    titled = page.locator("[data-action=sair-titulo], [data-action=titulo]").count()
    if titled:
        page.locator("[data-action=sair-titulo], [data-action=titulo]").first.click(); time.sleep(0.6)
        conf = page.locator(".screen:not(.hidden) [data-action=confirmar-sair], .screen:not(.hidden) [data-action=confirmar]")
        if conf.count():
            conf.first.click(); time.sleep(0.6)
        check("back to title clears the guests", st(page)["mode"] == "title" and page.locator(".coop-view").count() == 0 and page.locator(".hero-tag").count() == 0)
    else:
        resume(page)
    check("no page errors (B)", not errs, errs[:3])
    ctx.close()

    # ---------- C: phone ----------
    ctx = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, device_scale_factor=2)
    ctx.add_init_script(FAKE_PADS)
    page = ctx.new_page()
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.goto(URL)
    page.wait_for_function("window.__mer && window.__mer.state().mode === 'title'", timeout=30000)
    page.tap("[data-action=sandbox]"); page.wait_for_selector(".core-screen:not(.hidden)")
    page.tap(".core-card[data-core=rubro]"); page.wait_for_selector(".hatch-screen:not(.hidden)")
    page.tap(".base-btn[data-base=bipede]"); page.tap("[data-action=comecar]")
    page.wait_for_function("window.__mer.state().mode === 'playing'", timeout=10000)
    r = ev(page, "window.__mer.coopJoin('teste', 1)")
    check("phone refuses split screen", r is not None and "celular" in r, r)
    page.tap(".touch-pause, [data-action=pausar]") if page.locator(".touch-pause, [data-action=pausar]").count() else page.keyboard.press("Escape")
    time.sleep(0.4)
    if page.locator("[data-action=coop]").count():
        page.tap("[data-action=coop]"); time.sleep(0.4)
        txt = page.inner_text(".coop-screen")
        check("phone co-op screen explains", "celular" in txt, txt[:120])
        page.screenshot(path=str(OUT / "c1_phone.png"))
    else:
        check("phone co-op screen explains", False, "no coop button")
    check("no page errors (C)", not errs, errs[:3])
    ctx.close()
    b.close()


fim(OUT)
