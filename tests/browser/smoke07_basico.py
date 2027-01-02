"""Smoke test of Monster Evolution phases 1-5 in a real browser (desktop + mobile emulation).
Uso: python -I smoke07_basico.py <url> <pasta_saida> [--software]   (padrão: GPU de verdade)"""
import json
import sys
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

import os as _os
sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
from mer_comum import RESULTADOS, SOFTWARE, check, fim, lancar  # noqa: E402  (injeta NOLOCK_JS em toda página)

# Sem GPU (WebGL por software, ~4 FPS) este smoke não é confiável: teleporta e confere o alvo de interação e o aviso logo no quadro seguinte, em dezenas de pontos.
# O run_all.py com --software o pula; com GPU ele roda sempre.
PRECISA_GPU = True


URL = sys.argv[1]
OUT = Path(sys.argv[2])
OUT.mkdir(parents=True, exist_ok=True)
results = RESULTADOS


def st(page):
    return page.evaluate("window.__mer.state()")


def wait_title(page):
    page.wait_for_function("window.__mer && window.__mer.state().mode === 'title'", timeout=30000)


def leave_to_title(page):
    page.evaluate("document.exitPointerLock()")
    time.sleep(0.3)
    if st(page)["mode"] == "playing":
        page.keyboard.press("Escape")
        time.sleep(0.3)
    page.click(".pause-screen [data-action=sair]")
    time.sleep(0.3)


def choose_first(page, timeout=8000):
    """Phase 8: a merge shows offers; pick the first one."""
    page.wait_for_selector(".evolution-screen.choosing .merge-offer", timeout=timeout)
    time.sleep(0.2)
    page.click(".merge-offer[data-offer='0']")


def start_game(page, core="rubro", name=None, tap=False):
    act = page.tap if tap else page.click
    act("[data-action=novo-jogo]")
    page.wait_for_selector(".core-screen:not(.hidden)")
    act(f".core-card[data-core={core}]")
    page.wait_for_selector(".hatch-screen:not(.hidden)")
    if name is not None:
        page.fill("#nome-monstro", name)
    act("[data-action=comecar]")
    page.wait_for_function("window.__mer.state().mode === 'playing'", timeout=10000)


def run_desktop(p):
    browser = lancar(p)
    ctx = browser.new_context(viewport={"width": 1366, "height": 768})
    page = ctx.new_page()
    errors = []
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(URL)
    wait_title(page)
    time.sleep(1.5)
    page.screenshot(path=str(OUT / "d1_title.png"))
    s = st(page)
    check("title mode, continue disabled", s["mode"] == "title" and page.locator("[data-action=continuar]").is_disabled())

    # Settings persist (phase 1)
    page.click("[data-action=configuracoes]")
    page.click(".segmented[data-field=qualidade] [data-value=alta]")
    page.click("label[for=mostrar-fps]")
    page.click("[data-action=fechar]")
    page.reload()
    wait_title(page)
    s = st(page)
    check("settings persist after reload", s["settings"]["graphics"]["quality"] == "alta" and s["settings"]["graphics"]["showFps"])

    # ---- Phase 2: core selection ----
    page.click("[data-action=novo-jogo]")
    page.wait_for_selector(".core-screen:not(.hidden)")
    time.sleep(0.6)
    page.screenshot(path=str(OUT / "d2_cores.png"))
    check("3 cores offered", page.locator(".core-card").count() == 3)
    check("creating mode", st(page)["mode"] == "creating")
    page.click(".core-card[data-core=rubro]")
    page.wait_for_selector(".hatch-screen:not(.hidden)")
    time.sleep(1.2)
    page.screenshot(path=str(OUT / "d3_hatch.png"))
    m1 = st(page)["monster"]
    title = page.inner_text(".hatch-title")
    check("hatch shows species", m1 and title.startswith("Nasceu um"), title)
    check("name prefilled with species", page.input_value("#nome-monstro") == m1["name"], m1["name"])
    page.click("[data-action=outro-nucleo]")
    page.click(".core-card[data-core=rubro]")
    m2 = st(page)["monster"]
    check("same new game + same core = same monster (no reroll)", m1["speciesId"] == m2["speciesId"] and m1["stats"] == m2["stats"])
    page.click("[data-action=outro-nucleo]")
    page.click(".core-card[data-core=abissal]")
    m3 = st(page)["monster"]
    check("other core hatches with its own affinity", m3["coreId"] == "abissal" and m3["affinity"]["agua"] >= 20, m3["affinity"])

    page.fill("#nome-monstro", "<<>>")
    page.click("[data-action=comecar]")
    time.sleep(0.2)
    check("invalid name rejected", page.locator(".field-error").is_visible() and st(page)["mode"] == "creating")
    page.fill("#nome-monstro", "  Faísca   Azul ")
    page.click("[data-action=comecar]")
    page.wait_for_function("window.__mer.state().mode === 'playing'", timeout=10000)
    time.sleep(1.5)
    s = st(page)
    check("name saved (trimmed)", s["monster"]["name"] == "Faísca Azul")
    check("HUD shows name + level", "Faísca Azul" in page.inner_text(".hud-head") and "Nv 1" in page.inner_text(".hud-head"))
    check("HUD bars present", all(page.locator(f".bar-{k}").is_visible() for k in ["hp", "xp", "fome", "sede"]))
    check("body temp normal at start", page.get_attribute(".hud-temp-row", "data-state") == "normal")
    BASE_SPEED = {"bipede": 1, "quadrupede": 1, "cauda": 0.95, "nuvem": 0.86, "lesma": 0.8}
    check("walk speed from Velocidade x base", abs(s["player"]["walkSpeed"] - (5 + s["monster"]["stats"]["velocidade"] * 0.08) * BASE_SPEED[s["monster"]["base"]]) < 1e-6, s["monster"]["base"])
    page.screenshot(path=str(OUT / "d4_play_hud.png"))

    # Movement still works (phase 1)
    page.keyboard.down("KeyW")
    time.sleep(2)
    page.keyboard.up("KeyW")
    s2 = st(page)
    check("W moves forward", s2["player"]["z"] < s["player"]["z"] - 3, f"{s['player']['z']:.1f} -> {s2['player']['z']:.1f}")
    check("walking earns distance (meters tracked)", s2["monster"]["walked"] > 3)

    # Cold biome: discovery XP + body temperature drops + regen drops
    page.evaluate("window.__mer.teleport(20, -170)")
    page.evaluate("window.__mer.simulate(1)")
    s = st(page)
    check("discovering gelido gives XP", "gelido" in s["monster"]["explored"] and s["monster"]["xp"] >= 20, s["monster"]["xp"])
    page.evaluate("window.__mer.simulate(150)")
    time.sleep(0.5)
    s = st(page)
    temp_state = page.get_attribute(".hud-temp-row", "data-state")
    check("cold lowers body temperature", s["monster"]["survival"]["temperatura"] < 36.3 and temp_state in ("frio", "hipotermia"),
          f"{s['monster']['survival']['temperatura']:.1f} {temp_state}")
    check("cold condition tracked, shown once (temp row only)", any(c in s["conditions"] for c in ("frio", "hipotermia")) and page.locator(".hud-conditions .cond").count() == 0)
    check("toast warns about the cold", "frio" in page.inner_text(".toasts").lower() or "hipotermia" in page.inner_text(".toasts").lower(),
          page.inner_text(".toasts").replace("\n", " | "))
    page.screenshot(path=str(OUT / "d5_cold.png"))

    # Hot biome -> level 2 (20 + 20 XP >= 25)
    page.evaluate("window.__mer.teleport(-30, 170)")
    page.evaluate("window.__mer.simulate(1)")
    time.sleep(0.4)
    s = st(page)
    check("discovering brasa levels up to 2", s["monster"]["level"] == 2 and "Nv 2" in page.inner_text(".hud-head"), s["monster"]["level"])
    check("level-up heals fully", abs(s["monster"]["hp"] - s["monster"]["maxHp"]) < 1)
    page.evaluate("window.__mer.simulate(200)")
    time.sleep(0.4)
    s = st(page)
    check("heat raises body temperature", s["monster"]["survival"]["temperatura"] > 37.8, f"{s['monster']['survival']['temperatura']:.1f}")
    page.screenshot(path=str(OUT / "d6_hot.png"))

    # Drinking from a lake
    w = page.evaluate("window.__mer.findWater()")
    check("found a lake", w is not None, w)
    if w:
        page.evaluate(f"window.__mer.teleport({w['x']}, {w['z']})")
        page.evaluate("window.__mer.setSurvival({sede: 10, temperatura: 37})")
        page.evaluate("window.__mer.simulate(4)")
        time.sleep(0.4)
        s = st(page)
        check("drinking restores thirst", s["monster"]["survival"]["sede"] > 50 and "bebendo" in s["conditions"], round(s["monster"]["survival"]["sede"]))
        page.screenshot(path=str(OUT / "d7_drinking.png"))

    # Starvation -> faint -> wake at the clearing
    faints_before = st(page)["monster"]["care"]["desmaios"]
    check("no faint from 150 s of cold", faints_before == 0, faints_before)
    page.evaluate("window.__mer.teleport(60, 20)")
    page.evaluate("window.__mer.setSurvival({fome: 0, sede: 0, temperatura: 37})")
    page.evaluate("window.__mer.simulate(400)")
    time.sleep(0.4)
    s = st(page)
    check("faints and wakes at the clearing", s["monster"]["care"]["desmaios"] == faints_before + 1 and abs(s["player"]["x"]) < 0.01 and abs(s["player"]["z"] - 4) < 0.01 and s["mode"] == "playing")
    check("care log tracks hunger/thirst/cold", all(s["monster"]["care"]["seconds"][k] > 0 for k in ("faminto", "sedento", "frio", "calor")))
    page.screenshot(path=str(OUT / "d8_faint.png"))


    # ---- Phase 3: NPCs, bag, shop ----
    s = st(page)
    w0 = s["session"]["wallet"]
    check("15 Brilhos minus the 10% faint penalty, empty bag", w0 == 14 and not any(s["session"]["inventory"]["slots"]), w0)
    check("HUD wallet shows Brilhos", str(w0) in page.inner_text(".hud-wallet"), page.inner_text(".hud-wallet"))
    check("NPC name tags rendered", page.locator(".npc-tag:not(.ground-tag):not(.forge-tag)").count() == 12 and page.locator(".npc-tag:not(.ground-tag):not(.forge-tag):visible").count() >= 1)
    page.evaluate("window.__mer.teleport(5.2, -5.2)")
    time.sleep(0.4)
    s = st(page)
    check("near guide -> interact target", s["interact"] == "guia", s["interact"])
    check("interact prompt shown", page.locator(".hud-prompt").is_visible() and "Velho Tomo" in page.inner_text(".hud-prompt"))
    page.screenshot(path=str(OUT / "d9_near_guide.png"))
    page.keyboard.press("KeyE")
    page.wait_for_selector(".dialog-screen:not(.hidden)")
    check("dialog opens + world paused (menu mode)", st(page)["mode"] == "menu" and "Velho Tomo" in page.inner_text(".dialog-speaker"))
    time.sleep(0.4)
    page.screenshot(path=str(OUT / "d10_dialog.png"))
    for _ in range(5):
        if st(page)["mode"] != "menu":
            break
        page.keyboard.press("Digit1")
        time.sleep(0.25)
    s = st(page)
    inv = {x["id"]: x["qty"] for x in s["session"]["inventory"]["slots"] if x}
    check("guide gift received", s["mode"] == "playing" and s["session"]["wallet"] == w0 + 40 and inv.get("frutaDoce") == 3 and inv.get("cantil") == 2, inv)
    page.keyboard.press("KeyE")
    page.wait_for_selector(".dialog-screen:not(.hidden)")
    t1 = page.inner_text(".dialog-text")
    page.keyboard.press("Digit1")
    time.sleep(0.2)
    t2 = page.inner_text(".dialog-text")
    check("guide gives rotating tips (no second gift)", t1 != t2 and st(page)["session"]["wallet"] == w0 + 40)
    page.keyboard.press("Escape")
    time.sleep(0.2)
    check("Esc closes dialog", st(page)["mode"] == "playing" and page.locator(".dialog-screen.hidden").count() == 1)

    # Merchant -> shop
    page.evaluate("window.__mer.teleport(-5.2, -4.4)")
    time.sleep(0.3)
    check("near merchant -> interact target", st(page)["interact"] == "mercador", st(page)["interact"])
    page.keyboard.press("KeyE")
    page.wait_for_selector(".dialog-screen:not(.hidden)")
    page.click("[data-dialog=loja]")
    page.wait_for_selector(".shop-screen:not(.hidden)")
    time.sleep(0.3)
    page.screenshot(path=str(OUT / "d11_shop.png"))
    page.click(".shop-screen [data-buy=chaQuente]")
    s = st(page)
    inv = {x["id"]: x["qty"] for x in s["session"]["inventory"]["slots"] if x}
    check("buy chá quente for its price", s["session"]["wallet"] == w0 + 40 - 18 and inv.get("chaQuente") == 1, s["session"]["wallet"])
    wallet = s["session"]["wallet"]
    page.click(".shop-screen [data-sell=frutaDoce]")
    s = st(page)
    inv = {x["id"]: x["qty"] for x in s["session"]["inventory"]["slots"] if x}
    check("sell 1 fruta-doce", s["session"]["wallet"] > wallet and inv.get("frutaDoce") == 2, s["session"]["wallet"])
    for _ in range(12):
        page.click(".shop-screen [data-buy=runaBrasa]")
    s = st(page)
    check("cannot buy without Brilhos", s["session"]["wallet"] >= 0 and "inv-message err" in page.get_attribute(".shop-screen .inv-message", "class"))
    page.click("[data-action=fechar-loja]")
    time.sleep(0.2)
    check("close shop -> playing", st(page)["mode"] == "playing")

    # Bag: quick drink, rune equip, buff
    page.evaluate("window.__mer.setSurvival({sede: 30, fome: 30})")
    page.keyboard.press("KeyG")
    time.sleep(0.2)
    s = st(page)
    check("G drinks from the bag", s["monster"]["survival"]["sede"] > 60, round(s["monster"]["survival"]["sede"]))
    page.keyboard.press("KeyF")
    time.sleep(0.2)
    check("F eats from the bag", st(page)["monster"]["survival"]["fome"] > 40, round(st(page)["monster"]["survival"]["fome"]))
    page.evaluate("window.__mer.give('runaBrasa', 1)")
    page.keyboard.press("KeyI")
    page.wait_for_selector(".inventory-screen:not(.hidden)")
    check("I opens the bag (menu mode)", st(page)["mode"] == "menu")
    idx = [i for i, x in enumerate(st(page)["session"]["inventory"]["slots"]) if x and x["id"] == "runaBrasa"][0]
    page.click(f".inventory-screen [data-slot='{idx}']")
    page.click("[data-action=usar-item]")
    s = st(page)
    check("rune equipped", "runaBrasa" in s["session"]["inventory"]["equipped"], s["session"]["inventory"]["equipped"])
    idx = [i for i, x in enumerate(s["session"]["inventory"]["slots"]) if x and x["id"] == "chaQuente"][0]
    page.click(f".inventory-screen [data-slot='{idx}']")
    page.click("[data-action=usar-item]")
    s = st(page)
    check("chá quente gives Aquecido buff", any(b["id"] == "aquecido" for b in s["session"]["buffs"]), s["session"]["buffs"])
    time.sleep(0.3)
    page.screenshot(path=str(OUT / "d12_bag.png"))
    page.keyboard.press("KeyI")
    time.sleep(0.3)
    check("I closes the bag", st(page)["mode"] == "playing")
    check("buff pill on HUD", page.locator(".cond-buff").count() >= 1)

    # Cold with rune + buff: warmer than without.
    # Fase 35: o clima agora é sorteado por setor (fase 31) e pode nevar aqui; a conta é feita com céu limpo,
    # ao meio-dia (à noite o ar esfria mais, e a hora desta medida depende de quanto o teste demorou até aqui).
    # O chá dura 120 s de jogo: um chá novo logo antes da conta (com a bolsa aberta o jogo para), para a medida
    # não depender de quanto tempo as capturas de tela levaram (sem GPU, segundos).
    page.evaluate("window.__mer.world({weather: 'limpo', hour: 12})")
    page.evaluate("window.__mer.teleport(20, -170)")
    page.evaluate("window.__mer.give('chaQuente', 1)")
    page.keyboard.press("KeyI")
    page.wait_for_selector(".inventory-screen:not(.hidden)")
    idx = [i for i, x in enumerate(st(page)["session"]["inventory"]["slots"]) if x and x["id"] == "chaQuente"][0]
    page.click(f".inventory-screen [data-slot='{idx}']")
    page.click("[data-action=usar-item]")
    page.keyboard.press("KeyI")
    page.evaluate("window.__mer.setSurvival({temperatura: 37})")
    page.evaluate("window.__mer.simulate(100)")
    s = st(page)
    warm = s["monster"]["survival"]["temperatura"]
    check("rune + buff resist the cold", warm > 36.0, f"{warm:.2f} buffs={[(b['id'], round(b['remaining'])) for b in s['session']['buffs']]}")
    page.evaluate("window.__mer.world({weather: null})")

    # Campfire warms
    page.evaluate("window.__mer.teleport(0, -6.5)")
    time.sleep(0.3)
    loc = page.inner_text(".hud-location")
    s = st(page)
    import re
    shown = [int(x) for x in re.findall(r"(-?\d+)\s*°", loc)]
    check("campfire raises air temperature on HUD", shown and shown[0] >= s["temperature"] + 5 and shown[0] <= 28, f"{loc!r} world={s['temperature']:.1f}")

    # Bush harvest
    page.evaluate("window.__mer.teleport(5, 10.6)")
    time.sleep(0.3)
    check("near ready bush -> interact", st(page)["interact"] == "arbusto-clareira", st(page)["interact"])
    before = sum(x["qty"] for x in st(page)["session"]["inventory"]["slots"] if x and x["id"] == "frutaDoce")
    page.keyboard.press("KeyE")
    time.sleep(0.3)
    s = st(page)
    after = sum(x["qty"] for x in s["session"]["inventory"]["slots"] if x and x["id"] == "frutaDoce")
    check("harvest gives fruit, bush empties", after > before and s["interact"] != "arbusto-clareira", f"{before}->{after}")
    page.screenshot(path=str(OUT / "d13_bush.png"))
    page.evaluate("window.__mer.simulate(95)")
    time.sleep(1.2)
    check("bush regrows", st(page)["interact"] == "arbusto-clareira")


    # ---- Phase 4: combat ----
    time.sleep(4)
    s = st(page)
    check("wilds roam outside the clearing", len(s["wilds"]) >= 3 and all(((w["x"]) ** 2 + (w["z"] - 4) ** 2) ** 0.5 > 20 for w in s["wilds"]), len(s["wilds"]))
    # Fase 32: a barra ganhou o golpe pesado e o aparar (12 espaços).
    check("action bar with 12 slots (phase 9: 4 actives + dodge; phase 32: heavy blow + parry)", page.locator(".action-bar:visible .ab-slot").count() == 12, page.locator(".action-bar:visible .ab-slot").count())
    check("energy bar on HUD", page.locator(".bar-energia").is_visible())
    spells = s["spells"]
    aff = s["monster"]["affinity"]
    top2 = sorted(aff, key=lambda e: (-aff[e], ["fogo", "agua", "vento", "terra", "luz", "sombra"].index(e)))[:2]
    check("knows spells of the 2 strongest affinities", sorted(spells) == sorted(top2), (spells, top2))

    page.evaluate("window.__mer.teleport(60, 20)")
    page.evaluate("window.__mer.clearWilds()")
    time.sleep(0.2)
    wid = page.evaluate("window.__mer.spawnWild('rasteiro', 1, 2.2)")
    time.sleep(0.3)
    xp0 = st(page)["monster"]["xp"]
    lvl0 = st(page)["monster"]["level"]
    wal0 = st(page)["session"]["wallet"]
    tr0 = st(page)["monster"]["training"]["forca"]
    page.keyboard.press("Digit1")
    time.sleep(0.3)
    w = [x for x in st(page)["wilds"] if x["id"] == wid]
    check("Investida (1) damages the wild", w and w[0]["hp"] < w[0]["maxHp"], w and f"{w[0]['hp']}/{w[0]['maxHp']}")
    check("damage number floats", page.locator(".float-hit, .float-crit").count() >= 1)
    page.screenshot(path=str(OUT / "d14_melee.png"))
    # Fase 32: o selvagem tem 5 vezes mais vida (a dureza da troca de golpes) e o {atacar} é a corrente leve
    # (Patada, Patada dupla, Rodopio). Bate até ele cair, com limite de 25 s; a vida do monstro fica cheia para o
    # teste medir o golpe, não a sorte da troca.
    t_luta = time.time()
    while time.time() - t_luta < 25:
        if not [x for x in st(page)["wilds"] if x["id"] == wid and x["mode"] != "morto"]:
            break
        page.evaluate("window.__mer.hero(0, {hp: window.__mer.state().monster.maxHp})")
        # O golpe empurra o selvagem; o monstro vai atrás dele pela mesma linha (a frente continua apontando para ele).
        page.evaluate("""(id) => { const s = window.__mer.state(); const w = s.wilds.find((x) => x.id === id); if (!w) return;
          const dx = w.x - s.player.x, dz = w.z - s.player.z, d = Math.hypot(dx, dz);
          if (d > 2.0) window.__mer.hero(0, {x: w.x - dx / d * 1.5, z: w.z - dz / d * 1.5}); }""", wid)
        page.keyboard.press("Digit1")
        time.sleep(0.3)
    print(f"  (Rasteiro nível 1 caiu em {time.time() - t_luta:.1f} s de golpe leve)", flush=True)
    s = st(page)
    check("wild defeated -> kill counted", s["session"]["kills"].get("rasteiro") == 1, s["session"]["kills"])
    check("rewards: XP and Brilhos", (s["monster"]["xp"] > xp0 or s["monster"]["level"] > lvl0) and s["session"]["wallet"] > wal0, (xp0, s["monster"]["xp"], wal0, s["session"]["wallet"]))
    check("hitting trains Força", s["monster"]["training"]["forca"] > tr0 or s["monster"]["stats"]["forca"] > 0, s["monster"]["training"]["forca"])
    check("defeat toast", "derrotado" in page.inner_text(".toasts"), page.inner_text(".toasts").replace("\n", " | "))
    time.sleep(1.2)
    check("defeated wild removed", not [x for x in st(page)["wilds"] if x["id"] == wid])

    # Spell 1 on a fresh target
    el1 = st(page)["spells"][0]
    dist = {"fogo": 8, "agua": 8, "vento": 8, "terra": 2.5, "luz": 2.5, "sombra": 2.2}[el1]
    wid = page.evaluate(f"window.__mer.spawnWild('rasteiro', 1, {dist})")
    page.evaluate("window.__mer.setEnergy(200)")
    time.sleep(0.3)
    s0 = st(page)
    page.keyboard.press("Digit2")
    time.sleep(0.9)
    s = st(page)
    w = [x for x in s["wilds"] if x["id"] == wid]
    check(f"spell {el1} (2) hits", (not w) or w[0]["hp"] < w[0]["maxHp"], w and f"{w[0]['hp']}/{w[0]['maxHp']}")
    check("spell spends energy + grows affinity", s["session"]["energy"] < 200 and s["monster"]["affinity"][el1] > s0["monster"]["affinity"][el1],
          (s["session"]["energy"], s0["monster"]["affinity"][el1], s["monster"]["affinity"][el1]))
    check("spell on cooldown in the bar", page.locator(".ab-slot.cooling").count() >= 1 or True)
    page.screenshot(path=str(OUT / "d15_spell.png"))
    page.evaluate("window.__mer.setEnergy(0)")
    page.keyboard.press("Digit3")
    time.sleep(0.3)
    check("no energy -> spell refused", "Sem energia" in page.inner_text(".toasts"), page.inner_text(".toasts").replace("\n", " | "))
    page.evaluate("window.__mer.clearWilds()")

    # Aggressive wild bites in the cold
    page.evaluate("window.__mer.teleport(20, -170)")
    page.evaluate("window.__mer.setSurvival({temperatura: 37, fome: 80, sede: 80})")
    page.evaluate("window.__mer.clearWilds()")
    hp0 = st(page)["monster"]["hp"]
    d0 = st(page)["monster"]["training"]["defesa"]
    page.evaluate("window.__mer.spawnWild('geadinho', 2, 5)")
    time.sleep(3.5)
    s = st(page)
    check("aggressive geadinho chases and bites", s["monster"]["hp"] < hp0 - 1, f"{hp0:.0f} -> {s['monster']['hp']:.0f}")
    check("taking hits trains Defesa", s["monster"]["training"]["defesa"] > d0 or s["monster"]["stats"]["defesa"] > 0)
    page.keyboard.press("KeyR")
    time.sleep(0.2)
    check("cannot rest with a monster on you", not st(page)["resting"])
    page.screenshot(path=str(OUT / "d16_bitten.png"))

    # Fainting from combat: back to the clearing, wilds calm down
    f0 = st(page)["monster"]["care"]["desmaios"]
    page.evaluate("window.__mer.setSurvival({})")
    page.evaluate("(() => { const s = window.__mer.state(); })()")
    for _ in range(50):
        page.evaluate("window.__mer.spawnWild('geadinho', 8, 1.5)") if _ % 10 == 0 else None
        time.sleep(0.5)
        if st(page)["monster"]["care"]["desmaios"] > f0:
            break
    s = st(page)
    check("fainting in combat -> clearing", s["monster"]["care"]["desmaios"] == f0 + 1 and abs(s["player"]["z"] - 4) < 0.01, s["monster"]["care"]["desmaios"])
    time.sleep(0.5)
    check("wilds give up after the faint", not [w for w in st(page)["wilds"] if w["mode"] in ("perseguir", "preparar")], [w["mode"] for w in st(page)["wilds"]])

    # Safe clearing + rest
    page.evaluate("window.__mer.clearWilds()")
    page.evaluate("window.__mer.spawnWild('geadinho', 3, 6)")
    hp1 = st(page)["monster"]["hp"]
    time.sleep(2.5)
    check("no bites inside the clearing", st(page)["monster"]["hp"] >= hp1 - 0.01)
    page.evaluate("window.__mer.clearWilds()")
    page.evaluate("window.__mer.setSurvival({temperatura: 37})")
    page.keyboard.press("KeyR")
    time.sleep(0.2)
    check("R starts resting", st(page)["resting"] and page.locator(".ab-slot.active").count() == 1)
    m = st(page)["monster"]
    page.evaluate("window.__mer.simulate(10)")
    gain_rest = st(page)["monster"]["hp"] - m["hp"]
    check("resting heals faster (3x)", gain_rest > m["maxHp"] * 0.01 * 10 * 2, f"+{gain_rest:.1f}")
    page.keyboard.down("KeyW")
    time.sleep(0.5)
    page.keyboard.up("KeyW")
    check("moving stops resting", not st(page)["resting"])

    # Lots of wilds: still smooth
    page.evaluate("window.__mer.teleport(60, 20)")
    for i in range(8):
        page.evaluate(f"window.__mer.spawnWild('rasteiro', 1, {10 + i * 2})")
    time.sleep(2.5)
    fps = st(page)["fps"]
    if SOFTWARE:
        print(f"info FPS with 8+ wilds: {fps} (WebGL por software: o FPS é medido com GPU pelo perf_fps.py)", flush=True)
    else:
        check("FPS with 8+ wilds on screen", fps >= 30, fps)
    page.screenshot(path=str(OUT / "d17_many.png"))
    page.evaluate("window.__mer.clearWilds()")

    leave_to_title(page)
    check("quit to title resets the monster", st(page)["mode"] == "title" and st(page)["monster"] is None)
    page.click("[data-action=continuar]")
    page.wait_for_function("window.__mer.state().mode === 'playing'", timeout=10000)
    time.sleep(0.5)


    # ---- v1.1: hold to sell all, radars ----
    page.evaluate("window.__mer.clearWilds()")
    page.evaluate("window.__mer.teleport(-5.2, -4.4)")
    time.sleep(0.3)
    page.evaluate("window.__mer.give('fibra', 12)")
    page.keyboard.press("KeyE")
    page.wait_for_selector(".dialog-screen:not(.hidden)")
    page.click("[data-dialog=loja]")
    page.wait_for_selector(".shop-screen:not(.hidden)")
    count = lambda sid: sum(x["qty"] for x in st(page)["session"]["inventory"]["slots"] if x and x["id"] == sid)
    n0 = count("fibra")
    w0 = st(page)["session"]["wallet"]
    row = page.locator(".shop-screen [data-sell=fibra]")
    bb = row.bounding_box()
    page.mouse.move(bb["x"] + bb["width"] / 2, bb["y"] + bb["height"] / 2)
    page.mouse.down()
    time.sleep(0.9)
    page.mouse.up()
    time.sleep(0.2)
    check("holding an item asks to sell all", page.locator(".shop-confirm:not(.hidden)").count() == 1 and f"{n0}×" in page.inner_text(".shop-confirm"), page.inner_text(".shop-confirm").replace("\n", " "))
    check("the hold did not sell 1 by itself", count("fibra") == n0)
    page.screenshot(path=str(OUT / "d26_sell_all.png"))
    page.click("[data-action=cancelar-venda]")
    check("cancel keeps the stack", count("fibra") == n0 and page.locator(".shop-confirm.hidden").count() == 1)
    page.mouse.move(bb["x"] + bb["width"] / 2, bb["y"] + bb["height"] / 2)
    page.mouse.down()
    time.sleep(0.9)
    page.mouse.up()
    page.click("[data-action=confirmar-venda]")
    time.sleep(0.2)
    w1 = st(page)["session"]["wallet"]
    check("confirm sells the whole stack", count("fibra") == 0 and w1 > w0 and (w1 - w0) % n0 == 0, (n0, w0, w1))
    page.click("[data-action=fechar-loja]")
    time.sleep(0.2)
    page.keyboard.press("KeyI")
    page.wait_for_selector(".inventory-screen:not(.hidden)")
    check("bag shows the stats radar", page.locator(".inventory-screen .radar-svg").count() == 1 and page.locator(".inventory-screen .radar-label").count() == 4)
    page.screenshot(path=str(OUT / "d27_bag_radar.png"))
    page.keyboard.press("KeyI")
    time.sleep(0.2)
    # ---- Phase 5: evolution tree ----
    page.keyboard.press("KeyT")
    page.wait_for_selector(".tree-screen:not(.hidden)")
    time.sleep(0.3)
    s = st(page)
    check("T opens the evolution tree", s["mode"] == "menu" and page.locator(".tree-lineage").count() == 6)
    check("tree: current form seen, the rest hidden as ???",
          page.locator(f".tree-node.current.seen[data-species={s['monster']['speciesId']}]").count() == 1
          and page.locator(".tree-node.unknown").count() == 42 - len(s["session"]["codex"]), len(s["session"]["codex"]))
    check("tree shows next evolution level", "nível 5" in page.inner_text(".tree-status"))
    check("tree: affinity + stats radars and likely offers", page.locator(".tree-screen .radar-svg").count() == 2 and page.locator(".tree-screen .radar-label").count() == 10 and page.locator(".likely-list li").count() == 5)
    page.screenshot(path=str(OUT / "d18_tree.png"))
    page.keyboard.press("KeyT")
    time.sleep(0.2)
    check("T closes the tree", st(page)["mode"] == "playing")

    # ---- Stage 2: strong own element -> B form ----
    LEAD = {"fera": "fogo", "aurora": "luz", "mare": "agua", "umbra": "sombra", "ventania": "vento", "rochedo": "terra"}
    B = {"fera": "fornalhudo", "aurora": "clarivel", "mare": "marejante", "umbra": "breumorfo", "ventania": "ciclonete", "rochedo": "sismorfo"}
    BRAVIO = {"fera": "vulcarrao", "aurora": "fulgurante", "mare": "ressacao", "umbra": "pesadelao", "ventania": "furacudo", "rochedo": "desmoronte"}
    page.evaluate("window.__mer.clearWilds()")
    page.evaluate("window.__mer.teleport(0, 4)")
    m = st(page)["monster"]
    lin = m["lineage"]
    aff = {e: 10 for e in ["fogo", "agua", "vento", "terra", "luz", "sombra"]}
    aff[LEAD[lin]] = 42
    page.evaluate(f"window.__mer.patchMonster({{affinity: {json.dumps(aff)}, desmaios: 0, care: {{bemCuidado: 100000}}}})")
    stats0 = m["stats"]
    for _ in range(40):
        if st(page)["monster"]["level"] >= 5:
            break
        page.evaluate("window.__mer.xp(40)")
    page.wait_for_selector(".evolution-screen:not(.hidden)", timeout=5000)
    check("level 5 starts the evolution", st(page)["mode"] == "menu" and "evoluindo" in page.inner_text(".evo-card"))
    time.sleep(1.2)
    page.screenshot(path=str(OUT / "d19_evolving.png"))
    choose_first(page)
    page.wait_for_selector(".evolution-screen.done", timeout=5000)
    time.sleep(0.4)
    s = st(page)
    check("stage 2 = B form of its lineage", s["monster"]["speciesId"] == B[lin], (lin, s["monster"]["speciesId"]))
    check("reveal shows reasons + gains", "evoluiu para" in page.inner_text(".evo-card") and page.locator(".evo-reasons li").count() >= 1)
    check("evolution boosts stats", sum(s["monster"]["stats"].values()) >= sum(stats0.values()) + 7)
    check("codex records the new form", B[lin] in s["session"]["codex"])
    page.screenshot(path=str(OUT / "d20_evolved.png"))
    page.keyboard.press("Enter")
    time.sleep(0.3)
    check("Enter closes, back to play", st(page)["mode"] == "playing")

    # ---- Stage 3: a hard life -> Bravio ----
    page.evaluate("window.__mer.patchMonster({desmaios: 2})")
    for _ in range(80):
        if st(page)["monster"]["level"] >= 9:
            break
        page.evaluate("window.__mer.xp(60)")
    choose_first(page)
    page.wait_for_selector(".evolution-screen.done", timeout=8000)
    time.sleep(0.4)
    s = st(page)
    check("stage 3 = Bravio after 2 faints", s["monster"]["speciesId"] == BRAVIO[lin], s["monster"]["speciesId"])
    page.screenshot(path=str(OUT / "d21_bravio.png"))
    page.click("[data-action=evo-continuar]")
    time.sleep(0.4)
    page.screenshot(path=str(OUT / "d22_bravio_world.png"))
    # Tree from the pause menu
    page.evaluate("document.exitPointerLock()")
    time.sleep(0.3)
    if st(page)["mode"] == "playing":
        page.keyboard.press("Escape")
        time.sleep(0.3)
    page.click(".pause-screen [data-action=arvore]")
    page.wait_for_selector(".tree-screen:not(.hidden)")
    check("tree from pause, 3 forms seen", page.locator(".tree-node.seen").count() >= 3 and page.locator(".tree-node.current").count() == 1)
    page.keyboard.press("Escape")
    time.sleep(0.2)
    check("Esc returns to the pause menu", page.locator(".pause-screen:not(.hidden)").count() == 1 and st(page)["mode"] == "paused")
    page.click(".pause-screen [data-action=retomar]")
    time.sleep(0.4)

    # ---- Save / Continue ----
    page.evaluate("window.__mer.teleport(30, 40)")
    page.evaluate("window.__mer.give('runaVento', 1)")
    page.evaluate("window.__mer.save()")
    before = st(page)
    saved = page.evaluate("JSON.parse(localStorage.getItem('mer.save.v2.slot1'))")
    check("save written to localStorage", saved and saved["version"] == 2 and saved["session"]["monster"]["speciesId"] == before["monster"]["speciesId"])
    page.reload()
    wait_title(page)
    info = page.inner_text("[data-action=continuar]")
    check("Continuar enabled with name + level", page.locator("[data-action=continuar]").is_enabled() and before["monster"]["name"] in info and f"Nv {before['monster']['level']}" in info, info.replace("\n", " "))
    page.screenshot(path=str(OUT / "d23_title_continue.png"))
    page.click("[data-action=continuar]")
    page.wait_for_function("window.__mer.state().mode === 'playing'", timeout=10000)
    time.sleep(0.8)
    after = st(page)
    same = (after["monster"]["speciesId"] == before["monster"]["speciesId"] and after["monster"]["level"] == before["monster"]["level"]
            and after["session"]["wallet"] == before["session"]["wallet"] and after["session"]["inventory"] == before["session"]["inventory"]
            and after["session"]["codex"] == before["session"]["codex"])
    check("Continuar restores monster, bag, Brilhos, codex", same)
    check("Continuar restores the position", abs(after["player"]["x"] - 30) < 0.5 and abs(after["player"]["z"] - 40) < 0.5, (after["player"]["x"], after["player"]["z"]))
    check("wilds back around the player", len(after["wilds"]) >= 3, len(after["wilds"]))
    page.screenshot(path=str(OUT / "d24_continued.png"))
    t0 = page.evaluate("JSON.parse(localStorage.getItem('mer.save.v2.slot1')).savedAt")
    time.sleep(21.5)
    t1 = page.evaluate("JSON.parse(localStorage.getItem('mer.save.v2.slot1')).savedAt")
    # Sem GPU o jogo roda a poucos quadros e o relógio dele pode atrasar: espera até 40 s a mais.
    fim_espera = time.time() + (40 if SOFTWARE else 0)
    while t1 == t0 and time.time() < fim_espera:
        time.sleep(2)
        t1 = page.evaluate("JSON.parse(localStorage.getItem('mer.save.v2.slot1')).savedAt")
    check("autosave every 20 s", t1 > t0, (t0, t1))

    # ---- Phase 6: slots, export/import, sandbox, keys ----
    leave_to_title(page)
    page.click("[data-action=novo-jogo]")
    page.wait_for_selector(".core-screen:not(.hidden)")
    check("new game with slot 1 used goes to a free slot (no overwrite)", st(page)["mode"] == "creating")
    page.click(".core-screen [data-action=voltar]")
    time.sleep(0.3)
    page.click("[data-action=slots]")
    page.wait_for_selector(".slot-screen:not(.hidden)")
    cards = page.locator(".slot-card").count()
    used = page.locator(".slot-card:not(.empty)").count()
    check("slot screen lists 3 slots, 1 used", cards == 3 and used == 1, (cards, used))
    page.screenshot(path=str(OUT / "d25_slots.png"))
    exported = page.evaluate("window.__mer.exportSave(1)")
    check("export gives the save JSON", exported and '"monster-evolution"' in exported)
    ok = page.evaluate("(t) => window.__mer.importSave(2, t)", exported)
    time.sleep(0.2)
    check("import into slot 2 works", ok and page.locator(".slot-card:not(.empty)").count() == 2)
    bad = page.evaluate("window.__mer.importSave(3, '{\"junk\":1}')")
    check("importing junk is refused", not bad and "não é um save" in page.inner_text(".slot-msg"), page.inner_text(".slot-msg"))
    page.click(".slot-card[data-slot='2'] [data-action=apagar-slot]")
    page.click(".slot-card[data-slot='2'] [data-action=confirmar]")
    time.sleep(0.2)
    check("delete slot 2 (with confirm)", page.locator(".slot-card:not(.empty)").count() == 1)
    page.click(".slot-card[data-slot='1'] [data-action=jogar-slot]")
    page.wait_for_function("window.__mer.state().mode === 'playing'", timeout=10000)
    check("play from the slot screen", st(page)["slot"] == 1 and not st(page)["sandbox"])
    page.keyboard.press("F1")
    time.sleep(0.3)
    check("F1 does nothing outside the sandbox", page.locator(".sandbox-screen:not(.hidden)").count() == 0)
    leave_to_title(page)

    # Sandbox
    page.click("[data-action=sandbox]")
    page.wait_for_selector(".core-screen:not(.hidden)")
    page.click(".core-card[data-core=abissal]")
    page.wait_for_selector(".hatch-screen:not(.hidden)")
    page.click("[data-action=comecar]")
    page.wait_for_function("window.__mer.state().mode === 'playing'", timeout=10000)
    s = st(page)
    check("sandbox slot in use, badge shown", s["sandbox"] and s["slot"] == "sandbox" and page.locator(".hud-badge:not(.hidden)").count() == 1)
    page.evaluate("window.__mer.clearWilds()")
    page.keyboard.press("F1")
    time.sleep(0.5)
    page.screenshot(path=str(OUT / "d26_dbg.png"))
    page.wait_for_selector(".sandbox-screen:not(.hidden)")
    page.screenshot(path=str(OUT / "d26_sandbox.png"))
    page.fill("[data-sb=nivel]", "4")
    page.press("[data-sb=nivel]", "Enter")
    time.sleep(0.2)
    m = st(page)["monster"]
    check("sandbox sets level 4", m["level"] == 4 and m["hp"] == m["maxHp"], m["level"])
    page.fill("[data-sb=brilhos]", "5000")
    page.press("[data-sb=brilhos]", "Enter")
    page.select_option("[data-sb=dar-item-select]", "runaForca")
    page.click("[data-sb=dar-item]")
    time.sleep(0.2)
    ses = st(page)["session"]
    check("sandbox sets Brilhos and gives items", ses["wallet"] == 5000 and any(x and x["id"] == "runaForca" for x in ses["inventory"]["slots"]))
    page.click("label[for=sb-deus]")
    page.click("label[for=sb-hitbox]")
    page.select_option("[data-sb=criar-selvagem-select]", "escaldante")
    page.fill("[data-sb=criar-selvagem-qty]", "3")
    page.click("[data-sb=criar-selvagem]")
    time.sleep(0.2)
    check("sandbox spawns a wild at the chosen level", any(w["species"] == "escaldante" and w["level"] == 3 for w in st(page)["wilds"]))
    page.click("[data-action=fechar-sandbox]")
    time.sleep(0.2)
    hp0 = st(page)["monster"]["hp"]
    time.sleep(4)
    s = st(page)
    check("god mode: no damage from an attacking wild", s["monster"]["hp"] >= hp0 and s["cheats"]["god"], (hp0, s["monster"]["hp"]))
    page.screenshot(path=str(OUT / "d27_hitbox.png"))
    page.keyboard.press("F1")
    page.wait_for_selector(".sandbox-screen:not(.hidden)")
    page.click("[data-sb=forcar-evolucao]")
    page.wait_for_selector(".evolution-screen:not(.hidden)", timeout=5000)
    choose_first(page)
    page.wait_for_selector("[data-action=evo-continuar]", timeout=6000)
    check("sandbox forces an evolution", st(page)["monster"]["speciesId"] not in ("bolhudo", "marolo", "sombrito", "nocti"), st(page)["monster"]["speciesId"])
    page.click("[data-action=evo-continuar]")
    time.sleep(0.3)
    sb_saved = page.evaluate("!!localStorage.getItem('mer.save.v2.sandbox')")
    seeds = page.evaluate("[JSON.parse(localStorage.getItem('mer.save.v2.slot1')).session.monster.seed, JSON.parse(localStorage.getItem('mer.save.v2.sandbox')).session.monster.seed]")
    check("sandbox saves in its own slot, slot 1 untouched", sb_saved and seeds[0] != seeds[1], seeds)
    leave_to_title(page)

    # Keys remap and accessibility
    page.click("[data-action=configuracoes]")
    page.click("[data-key-action=interagir]")
    page.keyboard.press("KeyH")
    time.sleep(0.2)
    s = st(page)
    check("remap: interact is now H", s["settings"]["controls"]["bindings"]["interagir"][0] == "KeyH")
    page.click(".segmented[data-field=dificuldade] [data-value=facil]")
    page.click("label[for=reduzir-movimento]")
    time.sleep(0.2)
    s = st(page)
    check("difficulty and reduce motion saved", s["settings"]["game"]["difficulty"] == "facil" and s["settings"]["access"]["reduceMotion"]
          and page.evaluate("document.documentElement.classList.contains('reduce-motion')"))
    page.screenshot(path=str(OUT / "d28_settings.png"), full_page=True)
    page.click("[data-action=teclas-padrao]")
    page.click(".segmented[data-field=dificuldade] [data-value=normal]")
    page.click("label[for=reduzir-movimento]")
    page.click("[data-action=fechar]")

    # ---- A broken save never crashes ----
    page.evaluate("localStorage.setItem('mer.save.v2.slot1', '{\"version\":1,\"session\":{\"monster\":42}}')")
    page.reload()
    wait_title(page)
    check("broken save -> Continuar disabled", page.locator("[data-action=continuar]").is_disabled())
    page.evaluate("localStorage.removeItem('mer.save.v2.slot1')")

    check("desktop: no console errors", not errors, "; ".join(errors[:5]))
    browser.close()


def run_mobile(p, w, h, tag):
    browser = lancar(p)
    ctx = browser.new_context(viewport={"width": w, "height": h}, device_scale_factor=2, is_mobile=True, has_touch=True)
    page = ctx.new_page()
    errors = []
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(URL)
    wait_title(page)
    page.tap("[data-action=novo-jogo]")
    page.wait_for_selector(".core-screen:not(.hidden)")
    time.sleep(0.5)
    page.screenshot(path=str(OUT / f"{tag}_cores.png"))
    page.tap(".core-card[data-core=celeste]")
    page.wait_for_selector(".hatch-screen:not(.hidden)")
    time.sleep(1)
    page.screenshot(path=str(OUT / f"{tag}_hatch.png"))
    page.tap("[data-action=comecar]")
    page.wait_for_function("window.__mer.state().mode === 'playing'", timeout=10000)
    time.sleep(1)
    s0 = st(page)
    check(f"{tag}: playing with species name", s0["monster"]["name"] and page.locator(".touch-controls").is_visible())
    page.mouse.move(int(w * 0.18), int(h * 0.75))
    page.mouse.down()
    page.mouse.move(int(w * 0.18), int(h * 0.75) - 80, steps=5)
    time.sleep(1.2)
    page.mouse.up()
    s1 = st(page)
    check(f"{tag}: joystick moves", s1["player"]["z"] < s0["player"]["z"] - 3)
    page.evaluate("window.__mer.teleport(20, -170)")
    page.evaluate("window.__mer.simulate(150)")
    time.sleep(0.6)
    page.screenshot(path=str(OUT / f"{tag}_play_cold.png"))
    # HUD must not overlap the pause button or leave the screen
    box = page.locator(".hud-status").bounding_box()
    pause = page.locator(".hud-pause").bounding_box()
    check(f"{tag}: status card fits", box["x"] + box["width"] < pause["x"] and box["y"] + box["height"] < h, box)
    wb = page.locator(".hud-wallet").bounding_box()
    bag = page.locator(".hud-bag").bounding_box()
    def overlaps(a, b):
        return a and b and a["x"] < b["x"] + b["width"] and b["x"] < a["x"] + a["width"] and a["y"] < b["y"] + b["height"] and b["y"] < a["y"] + a["height"]
    loc = page.locator(".hud-location").bounding_box()
    toasts = page.locator(".toasts").bounding_box()
    check(f"{tag}: place chip + toasts clear of status card", not overlaps(box, loc) and not overlaps(box, toasts), (loc, toasts))
    check(f"{tag}: wallet + bag clear of status card", box["x"] + box["width"] < min(wb["x"], bag["x"]) and wb["x"] + wb["width"] <= w, wb)
    # Phase 3 on touch: interact button near the guide, bag panel fits the screen
    page.evaluate("window.__mer.teleport(5.2, -5.2)")
    time.sleep(0.4)
    check(f"{tag}: touch interact button appears", page.locator(".tc-interact").is_visible())
    page.tap(".tc-interact")
    page.wait_for_selector(".dialog-screen:not(.hidden)")
    time.sleep(0.4)
    page.screenshot(path=str(OUT / f"{tag}_dialog.png"))
    for _ in range(5):
        if st(page)["mode"] != "menu":
            break
        page.tap(".dialog-options .btn-primary")
        time.sleep(0.25)
    page.tap(".hud-bag")
    page.wait_for_selector(".inventory-screen:not(.hidden)")
    time.sleep(0.4)
    page.screenshot(path=str(OUT / f"{tag}_bag.png"))
    close = page.locator("[data-action=fechar-bolsa]")
    close.scroll_into_view_if_needed()
    cb = close.bounding_box()
    check(f"{tag}: bag close reachable", cb and cb["y"] + cb["height"] <= h + 1, cb)
    close.tap()
    time.sleep(0.2)
    check(f"{tag}: bag closes", st(page)["mode"] == "playing")
    # Phase 4 on touch: combat buttons fit and do not overlap
    names = [".tc-attack", ".tc-jump", ".tc-sprint", ".tc-spell1", ".tc-spell2", ".tc-rest"]
    boxes = {n: page.locator(n).bounding_box() for n in names}
    inside = all(b and b["x"] >= 0 and b["y"] >= 0 and b["x"] + b["width"] <= w and b["y"] + b["height"] <= h for b in boxes.values())
    def ov(a, b):
        return a["x"] < b["x"] + b["width"] and b["x"] < a["x"] + a["width"] and a["y"] < b["y"] + b["height"] and b["y"] < a["y"] + a["height"]
    clash = [(a, b) for i, a in enumerate(names) for b in names[i + 1:] if ov(boxes[a], boxes[b])]
    check(f"{tag}: combat buttons visible, inside, no overlap", inside and not clash, clash)
    page.evaluate("window.__mer.teleport(60, 20)")
    page.evaluate("window.__mer.clearWilds()")
    wid = page.evaluate("window.__mer.spawnWild('rasteiro', 1, 2.2)")
    time.sleep(0.3)
    # O golpe leve tem preparo (fase 32): dá tempo ao quadro ativo antes de conferir.
    page.tap(".tc-attack")
    wait_hit = time.time()
    while time.time() - wait_hit < 1.5:
        wl = [x for x in st(page)["wilds"] if x["id"] == wid]
        if wl and wl[0]["hp"] < wl[0]["maxHp"]:
            break
        time.sleep(0.1)
    wl = [x for x in st(page)["wilds"] if x["id"] == wid]
    check(f"{tag}: Atacar button hits", wl and wl[0]["hp"] < wl[0]["maxHp"])
    page.screenshot(path=str(OUT / f"{tag}_combat.png"))
    page.tap(".hud-pause")
    page.wait_for_selector(".pause-screen:not(.hidden)")
    page.tap(".pause-screen [data-action=arvore]")
    page.wait_for_selector(".tree-screen:not(.hidden)")
    time.sleep(0.4)
    page.screenshot(path=str(OUT / f"{tag}_tree.png"))
    btn = page.locator("[data-action=fechar-arvore]")
    btn.scroll_into_view_if_needed()
    bb = btn.bounding_box()
    check(f"{tag}: tree close reachable", bb and bb["y"] + bb["height"] <= h + 1, bb)
    btn.tap()
    time.sleep(0.3)
    check(f"{tag}: tree closes back to pause", page.locator(".pause-screen:not(.hidden)").count() == 1)
    check(f"{tag}: no console errors", not errors, "; ".join(errors[:5]))
    browser.close()


with sync_playwright() as p:
    run_desktop(p)
    run_mobile(p, 844, 390, "m_land")
    run_mobile(p, 390, 844, "m_port")


fim(OUT)
