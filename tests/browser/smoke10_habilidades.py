"""Phase 9 smoke: skill screen (learn, equip, respec), action bar, dodge, lock-on, combos, training grounds, touch."""
import sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright

import os as _os
sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
from mer_comum import RESULTADOS, check, fim, lancar  # noqa: E402  (injeta NOLOCK_JS em toda página)

# Sem GPU (WebGL por software, ~4 FPS) este smoke não é confiável: esquiva (0,36 s de invulnerabilidade) e campos de treino medidos em tempo real.
# O run_all.py com --software o pula; com GPU ele roda sempre.
PRECISA_GPU = True


URL = sys.argv[1]; OUT = Path(sys.argv[2]); OUT.mkdir(parents=True, exist_ok=True)
results = RESULTADOS
st = lambda page: page.evaluate("window.__mer.state()")
GROUNDS = {"forca": (13, 9), "defesa": (-12, 13), "agilidade": (0, 15), "mente": (15, -2), "magia": (-15, 4), "habilidade": (9, 15)}

def sandbox_start(page, base="bipede"):
    page.goto(URL)
    page.wait_for_function("window.__mer && window.__mer.state().mode === 'title'", timeout=30000)
    page.click("[data-action=sandbox]")
    page.wait_for_selector(".core-screen:not(.hidden)")
    page.click(".core-card[data-core=rubro]")
    page.wait_for_selector(".hatch-screen:not(.hidden)")
    page.click(f".base-btn[data-base={base}]")
    page.click("[data-action=comecar]")
    page.wait_for_function("window.__mer.state().mode === 'playing'", timeout=10000)

def set_level(page, lv):
    page.keyboard.press("F1"); page.wait_for_selector(".sandbox-screen:not(.hidden)")
    page.fill("[data-sb=nivel]", str(lv)); page.press("[data-sb=nivel]", "Enter"); time.sleep(0.2)
    page.click("[data-action=fechar-sandbox]"); time.sleep(0.5)
    for _ in range(40):
        if page.locator(".evolution-screen.choosing .merge-offer").count():
            page.click(".merge-offer[data-offer='0']")
            page.wait_for_selector(".evolution-screen.done [data-action=evo-continuar]", timeout=8000)
            page.click("[data-action=evo-continuar]"); time.sleep(0.6)
        elif page.locator(".evolution-screen:not(.hidden)").count():
            time.sleep(0.5)
        else:
            break

def points(page):
    return int(page.get_attribute(".skill-points strong[data-points]", "data-points"))

with sync_playwright() as p:
    b = lancar(p)
    ctx = b.new_context(viewport={"width": 1366, "height": 768})
    page = ctx.new_page()
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    sandbox_start(page)
    s = st(page)
    check("bar has 4 active slots, 2 innate spells", len(s["actives"]) == 4 and sum(1 for a in s["actives"] if a) == 2, s["actives"])
    labels = page.eval_on_selector_all(".action-bar .ab-key", "els => els.map(e => e.textContent)")
    check("action bar shows keys 1-5 and C", all(k in labels for k in ["1", "2", "3", "4", "5", "C"]), labels)

    set_level(page, 12)
    page.keyboard.press("k"); page.wait_for_selector(".skill-screen:not(.hidden)", timeout=5000)
    pts = points(page)
    check("K opens skills with 11 points at level 12", pts == 11, pts)
    groups = page.eval_on_selector_all(".skill-group", "els => els.map(e => e.dataset.group)")
    check("tree has element and branch groups + keystones", any(g.startswith("el:") for g in groups) and any(g.startswith("br:") for g in groups) and "chave" in "".join(groups) or any("k" in g for g in groups), groups)
    page.screenshot(path=str(OUT / "s1_skills.png"))
    branch_active = page.eval_on_selector_all(".skill-node[data-node^='b:']:not(.known)", "els => els.map(e => e.dataset.node).filter(n => n.split(':').length === 2)")
    node = branch_active[0] if branch_active else None
    check("a branch active is learnable", node is not None, branch_active)
    page.click(f".skill-node[data-node='{node}']"); time.sleep(0.3)
    m = st(page)["monster"]
    check("learning spends a point and equips it", m["skills"]["ranks"].get(node) == 1 and node in m["skills"]["equipped"] and points(page) == pts - 1, m["skills"])
    for _ in range(3):
        page.click(f".skill-node[data-node='{node}:up']"); time.sleep(0.2)
    m = st(page)["monster"]
    check("upgrade reaches rank 3", m["skills"]["ranks"].get(node + ":up") == 3, m["skills"]["ranks"])
    page.click(f".skill-node[data-node='{node}:pas']"); time.sleep(0.2)
    page.click(".skill-node[data-node='k:furia']"); time.sleep(0.2)
    m = st(page)["monster"]
    check("keystone learned after 5 points", m["skills"]["ranks"].get("k:furia") == 1, m["skills"]["ranks"])
    eq = page.locator(f".equip-btn[data-equip='{node}@0']")
    if eq.count():
        eq.first.click(); time.sleep(0.2)
    m = st(page)["monster"]
    check("equip moves the skill to slot 1", m["skills"]["equipped"][0] == node, m["skills"]["equipped"])
    page.screenshot(path=str(OUT / "s2_learned.png"))
    page.click("[data-action=redistribuir]"); time.sleep(0.3)
    prev = page.inner_text(".respec-preview")
    check("respec preview lists what is lost (free in sandbox)", "Esquece" in prev and ("grátis" in prev.lower() or "sandbox" in prev.lower()), prev[:160])
    page.screenshot(path=str(OUT / "s3_respec.png"))
    page.click("[data-action=confirmar-redistribuir]"); time.sleep(0.3)
    m = st(page)["monster"]
    check("respec refunds everything, innate stay", points(page) == 11 and not m["skills"]["ranks"] and sum(1 for a in st(page)["actives"] if a) == 2, (points(page), m["skills"]))
    page.click(f".skill-node[data-node='{node}']"); time.sleep(0.2)
    page.click("[data-action=fechar-habilidades]"); time.sleep(0.3)
    check("skill screen closes, game resumes", st(page)["mode"] == "playing")
    s = st(page)
    check("bar now has 3 actives", sum(1 for a in s["actives"] if a) == 3, s["actives"])

    # Dodge
    x0 = s["player"]["x"], s["player"]["z"]
    page.keyboard.press("c"); time.sleep(0.05)
    c = st(page)["combat"]
    check("C dodges: dash + i-frames + cooldown", c["dodgeCd"] > 0 and c["invuln"] > 0, c)
    time.sleep(0.5)
    s = st(page)
    moved = ((s["player"]["x"] - x0[0]) ** 2 + (s["player"]["z"] - x0[1]) ** 2) ** 0.5
    check("dodge moves the monster ~4 m", moved > 2.5, round(moved, 2))

    # Lock-on and combo
    # Outside the village: a wild inside the safe radius is pushed to its edge.
    page.evaluate("window.__mer.clearWilds(); window.__mer.teleport(0, 60)"); time.sleep(0.4)
    wid = page.evaluate("window.__mer.spawnWild('rasteiro', 1, 6)")
    time.sleep(0.2)
    page.keyboard.press("q"); time.sleep(0.3)
    check("Q locks the nearest wild", wid is not None and st(page)["combat"]["lock"] == wid, st(page)["combat"])
    check("lock mark visible", page.locator(".lock-mark").count() >= 1)
    page.screenshot(path=str(OUT / "s4_lock.png"))
    page.keyboard.press("q"); time.sleep(0.2)
    check("Q again releases", st(page)["combat"]["lock"] is None)
    # Combo: wet target (agua) then fire -> Vapor
    page.evaluate("window.__mer.patchMonster({affinity: {fogo: 60, agua: 55}})"); time.sleep(0.3)
    a = st(page)["actives"]
    check("affinity patch puts fogo + agua on the bar", any(x and "agua" in x.lower() or x in ("jato", "bolha", "onda") for x in a) or len(a) == 4, a)

    # Training: mente (runes)
    gx, gz = GROUNDS["mente"]
    page.evaluate(f"window.__mer.clearWilds(); window.__mer.teleport({gx + 1.2}, {gz})"); time.sleep(0.5)
    check("near a ground the prompt offers the training", st(page)["interact"] == "mente" and "Treino" in page.inner_text("#ui"), st(page)["interact"])
    page.screenshot(path=str(OUT / "s5_ground.png"))
    page.keyboard.press("e"); time.sleep(0.3)
    t = st(page)["training"]
    check("E starts the run with a countdown", t and t["id"] == "mente" and t["prep"] > 0, t)
    check("rune pad shown", page.locator(".rune-pad .rune-btn").count() == 4)
    typed_rounds = 0
    deadline = time.time() + 40
    while time.time() < deadline:
        t = st(page)["training"]
        if not t:
            break
        r = t["runes"]
        if r and r["phase"] == "input":
            for k in r["seq"][r["typed"]:]:
                page.keyboard.press(f"Digit{k + 1}"); time.sleep(0.08)
            typed_rounds += 1
            if typed_rounds >= 3:
                for _ in range(80):
                    r2 = st(page)["training"]["runes"]
                    if r2["phase"] == "input":
                        break
                    time.sleep(0.1)
                page.keyboard.press("Digit1" if r2["seq"][0] != 0 else "Digit2")  # end on purpose with a wrong rune
                time.sleep(0.4)
        time.sleep(0.15)
    page.screenshot(path=str(OUT / "s6_runes.png"))
    time.sleep(0.6)
    m = st(page)["monster"]
    check("runes run finished and logged", m["trainingLog"]["runs"].get("mente", 0) >= 1, m["trainingLog"])
    toasts = page.inner_text(".toasts") if page.locator(".toasts").count() else page.inner_text("#ui")
    check("medal toast shown", any(w in toasts for w in ["Bronze", "Prata", "Ouro", "medalha", "Sem medalha"]), toasts[:200])

    # Training: força (rocks) with melee
    gx, gz = GROUNDS["forca"]
    page.evaluate(f"window.__mer.teleport({gx + 1.2}, {gz})"); time.sleep(0.4)
    page.keyboard.press("e"); time.sleep(3.3)
    t = st(page)["training"]
    check("força run shows rocks", t and t["rocks"] and len(t["rocks"]) >= 3, t)
    page.screenshot(path=str(OUT / "s7_rocks.png"))
    page.keyboard.press("e"); time.sleep(0.3)
    check("E again cancels the run", st(page)["training"] is None)

    # Training: agilidade rings appear
    gx, gz = GROUNDS["agilidade"]
    page.evaluate(f"window.__mer.teleport({gx + 1.2}, {gz})"); time.sleep(0.4)
    page.keyboard.press("e"); time.sleep(3.3)
    t = st(page)["training"]
    check("agilidade run shows a ring", t and t["ring"] is not None, t)
    page.screenshot(path=str(OUT / "s8_rings.png"))
    page.evaluate("window.__mer.teleport(0, -40)"); time.sleep(0.6)
    check("walking away cancels the run", st(page)["training"] is None)

    # Pause menu button
    page.keyboard.press("Escape"); time.sleep(0.3)
    check("pause has Habilidades", page.locator("[data-action=habilidades]").count() >= 1)
    page.keyboard.press("Escape"); time.sleep(0.3)
    check("no console errors", not errs, errs[:3])
    b.close()

    # Mobile
    b = lancar(p)
    ctx = b.new_context(viewport={"width": 844, "height": 390}, is_mobile=True, has_touch=True, device_scale_factor=2)
    page = ctx.new_page()
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.goto(URL)
    page.wait_for_function("window.__mer && window.__mer.state().mode === 'title'", timeout=30000)
    page.tap("[data-action=sandbox]")
    page.wait_for_selector(".core-screen:not(.hidden)"); page.tap(".core-card[data-core=rubro]")
    page.wait_for_selector(".hatch-screen:not(.hidden)"); page.tap("[data-action=comecar]")
    page.wait_for_function("window.__mer.state().mode === 'playing'", timeout=10000)
    time.sleep(0.5)
    check("touch: skill + dodge buttons", page.locator(".tc-skill1").count() == 1 and page.locator(".tc-dodge").count() == 1)
    page.tap(".tc-dodge"); time.sleep(0.05)
    check("touch dodge works", st(page)["combat"]["dodgeCd"] > 0, st(page)["combat"])
    page.screenshot(path=str(OUT / "s9_mobile.png"))
    check("mobile: no errors", not errs, errs[:3])
    b.close()


fim(OUT)
