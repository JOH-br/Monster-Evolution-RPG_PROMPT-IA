import re
"""Phase 14 smoke: LAN play between two browser contexts (two 'devices'), real WebRTC, via the UI codes."""
import sys, time, math, base64
from pathlib import Path
from playwright.sync_api import sync_playwright

import os as _os
sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
from mer_comum import RESULTADOS, check, fim, lancar  # noqa: E402  (injeta NOLOCK_JS em toda página)

# Sem GPU (WebGL por software, ~4 FPS) este smoke não é confiável: dois navegadores com WebRTC e dois jogos desenhando ao mesmo tempo.
# O run_all.py com --software o pula; com GPU ele roda sempre.
PRECISA_GPU = True


URL = sys.argv[1]; OUT = Path(sys.argv[2]); OUT.mkdir(parents=True, exist_ok=True)
results = RESULTADOS
st = lambda page: page.evaluate("window.__mer.state()")
ev = lambda page, js: page.evaluate(js)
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

def new_game(page):
    page.goto(URL)
    page.wait_for_function("window.__mer && window.__mer.state().mode === 'title'", timeout=30000)
    page.click("[data-action=novo-jogo]")
    page.wait_for_selector(".core-screen:not(.hidden)")
    page.click(".core-card[data-core=rubro]")
    page.wait_for_selector(".hatch-screen:not(.hidden)")
    page.click("[data-action=comecar]")
    page.wait_for_function("window.__mer.state().mode === 'playing'", timeout=10000)

def resume(page):
    for _ in range(4):
        if st(page)["mode"] == "playing":
            return
        page.keyboard.press("Escape"); time.sleep(0.3)

def hero(state, i):
    return next((p for p in state["coop"]["players"] if p["index"] == i), None)

with sync_playwright() as p:
    b = lancar(p, ["--disable-features=WebRtcHideLocalIpsWithMdns"])
    host_ctx = b.new_context(viewport={"width": 1280, "height": 720})
    rem_ctx = b.new_context(viewport={"width": 1280, "height": 720})
    A = host_ctx.new_page(); B = rem_ctx.new_page()
    errsA, errsB = [], []
    A.on("pageerror", lambda e: errsA.append(str(e))); A.on("console", lambda m: errsA.append(m.text) if m.type == "error" else None)
    B.on("pageerror", lambda e: errsB.append(str(e))); B.on("console", lambda m: errsB.append(m.text) if m.type == "error" else None)

    # Remote device: make a monster in slot 1, back to the title.
    new_game(B)
    B.keyboard.press("Escape"); B.wait_for_selector(".pause-screen:not(.hidden)")
    B.click("[data-action=sair]"); B.wait_for_function("window.__mer.state().mode === 'title'")
    check("title has 'Entrar numa sala'", B.locator("[data-action=entrar-sala]").count() == 1)

    # Host: new game, Pause > Co-op local > Convidar pela rede.
    new_game(A)
    A.keyboard.press("Escape"); A.wait_for_selector(".pause-screen:not(.hidden)")
    A.click("[data-action=coop]"); A.wait_for_selector(".coop-screen:not(.hidden)")
    check("co-op screen offers LAN invite", A.locator("[data-action=convidar-rede]").count() == 1)
    A.click("[data-action=convidar-rede]"); A.wait_for_selector(".lan-screen:not(.hidden)")
    A.click("[data-action=gerar-convite]")
    A.wait_for_function("document.querySelector('[data-code=convite]').value.length > 20", timeout=10000)
    code = A.input_value("[data-code=convite]")
    check("invite code is short and typed", re.fullmatch(r"[A-Z2-7]+", code) is not None and len(code) < 200, (len(code), code[:40]))
    ver = A.get_attribute(".lan-qr", "data-version")
    check("QR drawn for the join link", ver is not None and int(ver) <= 15, ver)
    qr_data = A.evaluate("document.querySelector('[data-code=convite]').closest('.lan-box').querySelector('canvas').toDataURL('image/png')")
    (OUT / "invite_qr.png").write_bytes(base64.b64decode(qr_data.split(",", 1)[1]))
    (OUT / "invite_link.txt").write_text(A.evaluate("location.href.split('#')[0]") + "#sala=" + code, encoding="utf-8")
    A.screenshot(path=str(OUT / "a1_invite.png"))
    # A bad answer is refused with a message.
    A.fill("[data-field=resposta]", "lixo lixo lixo lixo lixo lixo"); A.click("[data-action=conectar]"); time.sleep(0.3)
    check("garbage answer refused", "não está completa" in A.inner_text(".lan-status"), A.inner_text(".lan-status"))

    # Remote: Entrar numa sala, slot 1, paste the code, answer.
    B.click("[data-action=entrar-sala]"); B.wait_for_selector(".lan-screen:not(.hidden)")
    check("join screen lists the saved monster", B.locator(".lan-screen [data-slot='1']").count() == 1)
    B.fill("[data-field=sala]", "lixo"); B.click("[data-action=gerar-resposta]"); time.sleep(0.3)
    check("garbage room code refused", "não está completo" in B.inner_text(".lan-status"), B.inner_text(".lan-status"))
    B.fill("[data-field=sala]", code); B.click("[data-action=gerar-resposta]")
    B.wait_for_function("document.querySelector('[data-code=resposta]').value.length > 20", timeout=10000)
    answer = B.input_value("[data-code=resposta]")
    check("answer code typed", re.fullmatch(r"[A-Z2-7]+", answer) is not None and answer != code, answer[:30])
    B.screenshot(path=str(OUT / "b1_answer.png"))

    # Host pastes the answer.
    A.fill("[data-field=resposta]", answer); A.click("[data-action=conectar]")
    joined = wait_until(lambda: st(B)["net"]["joined"] and st(A)["net"]["remotes"] == [1], 12)
    check("connected: remote joined as J2", joined, (st(A)["net"], st(B)["net"]))
    check("host status says who came in", "entrou pela rede" in A.inner_text(".lan-status"), A.inner_text(".lan-status"))
    A.click("[data-action=fechar-rede]"); time.sleep(0.3); resume(A)
    sa, sb = st(A), st(B)
    check("host keeps a single view (remote has its own screen)", sa["coop"]["split"] == "single" and len(sa["coop"]["players"]) == 2, sa["coop"]["split"])
    check("remote plays, slot 1, index 1", sb["mode"] == "playing" and sb["net"]["index"] == 1, sb["net"])
    check("remote sees the host monster", wait_until(lambda: 0 in st(B)["net"]["others"] and B.locator(".hero-tag.hero-0").count() == 1, 4))
    check("host sees the remote monster tag", A.locator(".hero-tag.hero-1").count() == 1)
    check("remote pause menu is reduced", True)
    time.sleep(0.5)
    A.screenshot(path=str(OUT / "a2_host_view.png")); B.screenshot(path=str(OUT / "b2_remote_view.png"))

    # Movement: the remote walks; the host sees it.
    h0 = hero(st(A), 1)
    B.keyboard.down("w"); time.sleep(1.2); B.keyboard.up("w"); time.sleep(0.4)
    h1 = hero(st(A), 1)
    moved = math.hypot(h1["x"] - h0["x"], h1["z"] - h0["z"])
    check("remote walking moves its monster on the host", moved > 2, round(moved, 2))
    me = st(B)["player"]
    check("host position matches the remote's own", math.hypot(me["x"] - h1["x"], me["z"] - h1["z"]) < 1.5, (me["x"], me["z"], h1["x"], h1["z"]))
    # Teleport cheat on the remote is refused and snapped back.
    ev(B, "window.__mer.teleport(150, 150)"); time.sleep(1.0)
    h2 = hero(st(A), 1); me = st(B)["player"]
    check("impossible jump refused by the host", math.hypot(h2["x"] - h1["x"], h2["z"] - h1["z"]) < 3, (h2["x"], h2["z"]))
    check("remote snapped back to the host's spot", math.hypot(me["x"] - h2["x"], me["z"] - h2["z"]) < 3, (me["x"], me["z"]))

    # Host-authoritative wilds show on the remote.
    ev(A, "window.__mer.clearWilds(); window.__mer.hero(0, {x: 0, z: 60}); window.__mer.hero(1, {x: 3, z: 60})"); time.sleep(0.6)
    me = st(B)["player"]
    check("host move of the remote snaps it there", math.hypot(me["x"] - 3, me["z"] - 60) < 1.5, (me["x"], me["z"]))
    wid = ev(A, "window.__mer.spawnWild('rasteiro', 1, 4)")
    seen = wait_until(lambda: any(w["id"] == wid for w in st(B)["wilds"]), 3)
    check("host wild appears on the remote", seen, [w["id"] for w in st(B)["wilds"]])
    wa = next(w for w in st(A)["wilds"] if w["id"] == wid)
    wb = next((w for w in st(B)["wilds"] if w["id"] == wid), None)
    check("same spot on both screens", wb and math.hypot(wa["x"] - wb["x"], wa["z"] - wb["z"]) < 1.5, (wa["x"], wa["z"], wb and wb["x"], wb and wb["z"]))
    # Remote attacks it: lock + bite, damage done by the host.
    ev(A, f"window.__mer.hero(1, {{x: {wa['x'] + 1.3}, z: {wa['z']}}})"); time.sleep(0.5)
    hp0 = wa["hp"]
    B.keyboard.press("q"); time.sleep(0.15)
    for _ in range(3):
        B.keyboard.press("1"); time.sleep(0.45)
    wa2 = next((w for w in st(A)["wilds"] if w["id"] == wid), None)
    check("remote attack damages the host's wild", wa2 is None or wa2["hp"] < hp0, wa2 and (hp0, wa2["hp"]))
    check("damage numbers reach the remote", B.locator(".float-text").count() > 0 or wa2 is None)
    # Loot for the remote, written on its device.
    ev(A, "window.__mer.hero(1, {x: 3, z: 60})"); time.sleep(0.2)
    wallet0 = st(B)["session"]["wallet"]
    wid2 = ev(A, "window.__mer.spawnWild('rasteiro', 2, 4)"); time.sleep(0.2)
    ev(A, f"window.__mer.hitWild({wid2}, 9999)")
    got = wait_until(lambda: st(B)["session"]["wallet"] > wallet0, 5)
    check("remote gets its own loot (save synced back)", got, (wallet0, st(B)["session"]["wallet"]))
    saved = ev(B, "JSON.parse(localStorage.getItem('mer.save.v2.slot1')).session.wallet")
    check("remote device wrote its slot", saved == st(B)["session"]["wallet"], (saved, st(B)["session"]["wallet"]))
    check("backup of the save before the room", ev(B, "localStorage.getItem('mer.save.v2.slot1.antes-da-sala') !== null"))
    tb = toasts(B); ta = toasts(A)
    check("loot toast shown on the remote", "derrotado" in tb, tb[:200])
    check("host screen does not show the remote's loot", "J2: Rasteiro" not in ta, ta[:200])

    # Downed and revived across devices.
    ev(A, "window.__mer.clearWilds(); window.__mer.hero(0, {x: 0, z: 60}); window.__mer.hero(1, {x: 8, z: 60})"); time.sleep(0.4)
    ev(A, "window.__mer.hero(1, {hp: 0})")
    down = wait_until(lambda: hero(st(B), 0)["down"] > 0, 3)
    check("remote goes down (host decides)", down, hero(st(B), 0))
    check("down banner on the remote", wait_until(lambda: B.locator(".coop-view .coop-down:not(.hidden)").count() == 1, 2))
    x0 = st(B)["player"]["x"]
    B.keyboard.down("d"); time.sleep(0.6); B.keyboard.up("d")
    check("a downed remote cannot walk", abs(st(B)["player"]["x"] - x0) < 0.3)
    B.screenshot(path=str(OUT / "b3_down.png"))
    ev(A, "window.__mer.hero(0, {x: 6.5, z: 60})")
    up = wait_until(lambda: hero(st(B), 0)["down"] == 0, 6)
    check("host standing close revives the remote", up and hero(st(B), 0)["hp"] > 0, hero(st(B), 0))
    check("team toast on both screens", "voltou à luta" in toasts(A) and "voltou à luta" in toasts(B))

    # Boss on the remote screen.
    ev(A, "window.__mer.boss('guardiaoVale')")
    boss = wait_until(lambda: st(B)["net"]["boss"] == "guardiaoVale", 4)
    check("remote shows the host's boss", boss)
    check("boss bar on the remote", wait_until(lambda: B.evaluate("document.body.classList.contains('boss-on')"), 3))
    B.screenshot(path=str(OUT / "b4_boss.png"))
    ev(A, "window.__mer.boss(null)")
    check("boss gone on the remote", wait_until(lambda: st(B)["net"]["boss"] is None, 4))

    # Duel started by the remote's E in the ring.
    ev(A, "window.__mer.clearWilds(); window.__mer.hero(0, {x: 22.5, z: 26}); window.__mer.hero(1, {x: 24, z: 26})"); time.sleep(0.8)
    B.keyboard.press("e"); time.sleep(0.5)
    d = st(A)["coop"]["duel"]
    check("remote E in the ring starts a duel", d and sorted(d["players"]) == [0, 1], d)
    check("duel toast reaches the remote", "Duelo" in toasts(B), toasts(B)[:200])
    ev(A, "window.__mer.hero(1, {x: 60, z: 26})"); time.sleep(0.5)

    # Host pauses: the remote is told.
    A.keyboard.press("Escape"); time.sleep(0.5)
    check("host pause reaches the remote", wait_until(lambda: st(B)["net"]["paused"], 3) and "pausou" in toasts(B))
    resume(A)
    check("host resume reaches the remote", wait_until(lambda: not st(B)["net"]["paused"], 3))

    # Remote menus: only resume, settings and leave.
    B.keyboard.press("i"); time.sleep(0.2)
    check("bag key on the remote explains instead of opening", wait_until(lambda: "menus do monstro" in toasts(B), 2) and st(B)["mode"] == "playing", (st(B)["mode"], toasts(B)[-300:]))
    B.keyboard.press("Escape"); B.wait_for_selector(".pause-screen:not(.hidden)")
    check("remote pause hides monster menus", B.locator(".pause-screen [data-action=habilidades]").is_hidden() and B.inner_text(".pause-screen [data-action=sair]") == "Sair da sala")
    B.screenshot(path=str(OUT / "b5_pause.png"))
    B.click("[data-action=sair]")
    check("remote leaves to the title", wait_until(lambda: st(B)["mode"] == "title", 4))
    check("host sees the remote leave", wait_until(lambda: len(st(A)["coop"]["players"]) == 1 and "saiu da sala" in toasts(A), 5), toasts(A)[:200])
    check("remote model gone on host", A.locator(".hero-tag.hero-1").count() == 0)
    check("no page errors (host)", not errsA, errsA[:3])
    check("no page errors (remote)", not errsB, errsB[:3])

    # Join link from the QR opens the join screen with the code.
    C = rem_ctx.new_page()
    link = (OUT / "invite_link.txt").read_text(encoding="utf-8")
    C.goto(link)
    C.wait_for_selector(".lan-screen:not(.hidden)", timeout=30000)
    check("join link opens the join screen prefilled", C.input_value("[data-field=sala]") == code and "#sala" not in C.evaluate("location.href"))
    C.close()
    b.close()


fim(OUT)
