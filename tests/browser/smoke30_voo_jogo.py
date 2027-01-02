"""Fase 30, voo DENTRO DO JOGO (não na página voo.html): um jogo novo, um monstro que ganha asas,
decola no Planalto dos Ventos, sobe numa corrente de pilar, respeita o teto de 10 m, não alcança com o
golpe quem está no chão lá embaixo, pousa suave, e não voa sem asas, em luta de chefe nem na Fenda.
Confere também o que o sistema de voo liga no jogo: câmera de voo, inclinação, HUD do fôlego com o selo
da corrente, botão do toque, vento do voo para o som, e que o sistema não foi desligado por erro.
Uso: python -I tests/browser/run_all.py --only 30   (ou direto: smoke30_voo_jogo.py URL pasta [--software])
Sempre headless; a trava do ponteiro é trocada por uma falsa antes do primeiro clique.
"""
import sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright

import os as _os
sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
from mer_comum import SOFTWARE, check, fim, lancar  # noqa: E402  (injeta NOLOCK_JS em toda página)

URL = sys.argv[1]
OUT = Path(sys.argv[2]); OUT.mkdir(parents=True, exist_ok=True)
PLANALTO = (-380, -100)
FENDA = (-38, 36.5)
# Sem GPU o jogo anda a poucos quadros por segundo: os prazos são maiores.
K = 3 if SOFTWARE else 1


def esperar(fn, limite=6.0, passo=0.1):
    fim_t = time.time() + limite * K
    while time.time() < fim_t:
        try:
            v = fn()
            if v:
                return v
        except Exception:
            pass
        time.sleep(passo)
    return None


with sync_playwright() as p:
    b = lancar(p)
    pg = b.new_page(viewport={"width": 1280, "height": 720})
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    M = lambda js: pg.evaluate("window.__mer." + js)
    voo = lambda: M("voo()")

    def toasts():
        return " | ".join(pg.eval_on_selector_all(".toast", "els => els.map(e => e.textContent)"))

    def segurar_pulo(seg):
        """Segura Espaço (pular e voar) por `seg` segundos e amostra o voo nesse tempo."""
        amostras = []
        pg.keyboard.down("Space")
        t0 = time.time()
        while time.time() - t0 < seg * K:
            amostras.append(voo())
            time.sleep(0.08)
        pg.keyboard.up("Space")
        return amostras

    def amostrar(seg):
        out = []
        t0 = time.time()
        while time.time() - t0 < seg * K:
            out.append(voo())
            time.sleep(0.08)
        return out

    def no_chao():
        return esperar(lambda: (lambda v: v if v["grounded"] and v["estado"] == "chao" else None)(voo()), 40)

    pg.goto(URL)
    pg.wait_for_function("window.__mer && window.__mer.state().mode === 'title'", timeout=30000)
    pg.click("[data-action=novo-jogo]"); pg.wait_for_selector(".core-screen:not(.hidden)")
    pg.click(".core-card[data-core=rubro]"); pg.wait_for_selector(".hatch-screen:not(.hidden)")
    pg.click("[data-action=comecar]")
    pg.wait_for_function("window.__mer.state().mode === 'playing'", timeout=10000)
    time.sleep(0.8)
    M("setSurvival({hp: 9999})")
    v = voo()
    check("o sistema de voo está ligado no jogo", "voo" in v["sistemas"]["ativos"] and not v["sistemas"]["desligados"], v["sistemas"])

    # 1) Sem asas: no planalto, segurar o pulo só pula.
    check("o corpo aceita a troca de base", M("corpo({base: 'bipede', costas: 'espinhos'})"))
    M(f"teleport({PLANALTO[0]}, {PLANALTO[1]})")
    pilares = esperar(lambda: M("pilares(90)"), 12)
    check("o planalto tem pilares de vento carregados em volta", pilares and len(pilares) >= 1, len(pilares or []))
    pil = min(pilares or [{"x": PLANALTO[0], "z": PLANALTO[1], "y": 0, "scale": 1}],
              key=lambda q: (q["x"] - PLANALTO[0]) ** 2 + (q["z"] - PLANALTO[1]) ** 2)
    M(f"teleport({pil['x'] + 14}, {pil['z']})"); M("clearWilds()")
    esperar(lambda: voo()["grounded"], 5); time.sleep(0.4 * K)
    v = voo()
    check("sem asas o voo não é permitido (e não há aviso)", not v["pode"] and v["motivo"] is None, (v["pode"], v["motivo"]))
    am = segurar_pulo(1.4)
    no_chao()
    check("sem asas: segurar o pulo não decola (no máximo o pulo de 1,5 m)",
          all(a["estado"] in ("chao", "salto") for a in am) and max(a["altitude"] for a in am) < 1.8,
          (sorted({a["estado"] for a in am}), round(max(a["altitude"] for a in am), 2)))
    check("sem asas: a barra de fôlego fica escondida", not voo()["hudFolego"]["visivel"], voo()["hudFolego"])

    # 2) Com asas: decola no planalto.
    check("as asas entram pelo caminho da mutação", M("corpo({costas: 'asas'})"))
    time.sleep(0.5 * K)
    v = voo()
    check("com asas no planalto o voo é permitido", v["pode"] and v["motivo"] is None, (v["pode"], v["motivo"]))
    check("com asas a barra de fôlego aparece", v["hudFolego"]["visivel"], v["hudFolego"])
    f_cheio = v["capacidade"]
    am = segurar_pulo(1.6)
    estados = {a["estado"] for a in am}
    check("decola: segurar o pulo passa de salto a decolagem e voo", estados & {"decolagem", "voo"}, sorted(estados))
    check("voando o fôlego cai", min(a["folego"] for a in am) < f_cheio - 0.3, (round(min(a["folego"] for a in am), 2), f_cheio))
    voando = [a for a in am if a["estado"] in ("decolagem", "voo")]
    check("câmera de voo: afasta e abaixa o olhar no ar", any(a["camera"]["distanciaExtra"] > 1 for a in voando), [round(a["camera"]["distanciaExtra"], 2) for a in voando[-3:]])
    check("toque: no ar o botão vira Subir", any(a["toque"] and a["toque"]["rotulo"] == "Subir" and a["toque"]["voo"] for a in voando), voando[-1]["toque"] if voando else None)
    # No estado "salto" ainda vale o impulso do pulo (8,5 m/s); o limite de 3 m/s é do voo.
    vys = [a["vy"] for a in am if a["estado"] == "voo"]
    check("voando, a subida nunca passa de 3 m/s", vys and max(vys) <= 3.001, round(max(vys or [0]), 3))
    check("pose: subindo, o modelo toca o clipe de voar (asas batendo)", any(a["clipe"] == "voar" for a in voando), sorted({a["clipe"] for a in am}))
    pg.screenshot(path=str(OUT / "jogo_decolou.png"))
    no_chao()

    # 3) Corrente do pilar: decola dentro da coluna, solta o botão e a corrente sobe sozinha até o teto.
    M(f"teleport({pil['x'] + 2.6}, {pil['z']})"); M("clearWilds()")
    esperar(lambda: voo()["grounded"], 5); time.sleep(0.4 * K)
    esperar(lambda: voo()["folego"] >= voo()["capacidade"] - 1e-6, 10)
    v = voo()
    check("ao lado do pilar há corrente subindo", v["corrente"] > 0.5, round(v["corrente"], 2))
    am = segurar_pulo(1.0)
    am += amostrar(10)
    na = [a for a in am if a["naCorrente"]]
    fim_c = am[-1]
    check("na corrente: entra e fica dentro", len(na) > 10 and fim_c["naCorrente"], (len(na), fim_c["naCorrente"]))
    check("na corrente: sobe sozinho e se acomoda entre 8 e 10 m, planando", 8 < fim_c["altitude"] <= 10.05 and fim_c["estado"] == "planando",
          (round(fim_c["altitude"], 2), fim_c["estado"]))
    subindo = [a["altitude"] for a in am if a["vy"] > 0.05]
    check("teto: subindo, nunca passa de 10 m sobre o chão", max(subindo or [0]) <= 10.05, round(max(subindo or [0]), 3))
    check("teto: a altura nunca passa de 10,3 m", max(a["altitude"] for a in am) <= 10.3, round(max(a["altitude"] for a in am), 3))
    fora_combate = [a["folego"] for a in na if not a["emCombate"] and a["estado"] == "planando"]
    check("na corrente, fora de combate, o fôlego não cai", fora_combate and max(fora_combate) - min(fora_combate) < 0.05,
          (round(min(fora_combate or [0]), 2), round(max(fora_combate or [0]), 2)))
    check("HUD: a barra de fôlego ganha o selo da corrente", any(a["hudFolego"]["corrente"] for a in na), fim_c["hudFolego"])
    check("toque: na corrente o botão mostra o selo", any(a["toque"]["corrente"] for a in na), fim_c["toque"])
    check("pose: planando na corrente, o modelo toca o clipe de planar (asas abertas)", fim_c["clipe"] == "planar", fim_c["clipe"])
    pg.screenshot(path=str(OUT / "jogo_corrente_teto.png"))

    # 4) Lá em cima: um selvagem no chão caça o monstro (em combate), e o golpe não o alcança.
    wid = M("spawnWild('geadinho', 2, 0.5)")
    emc = esperar(lambda: voo()["emCombate"], 8)
    check("selvagem caçando por perto: o voo fica em combate", emc, voo()["emCombate"])
    if emc:
        f0 = voo()["folego"]; time.sleep(1.0 * K); f1 = voo()["folego"]
        check("na corrente em combate o fôlego cai", f1 < f0 - 0.3, (round(f0, 2), round(f1, 2)))
    hp0 = next((w["hp"] for w in M("state()")["wilds"] if w["id"] == wid), None)
    alt = voo()["altitude"]
    pg.keyboard.press("Digit1"); time.sleep(0.6 * K)
    hp1 = next((w["hp"] for w in M("state()")["wilds"] if w["id"] == wid), None)
    check("a mais de 3 m do chão o golpe não alcança o selvagem lá embaixo", alt > 3 and hp0 is not None and hp1 == hp0, (round(alt, 2), hp0, hp1))
    M("clearWilds()")

    # 5) Pouso: sai da coluna para a frente e plana até o chão, suave.
    pg.keyboard.down("KeyW"); time.sleep(1.5 * K); pg.keyboard.up("KeyW")
    am = amostrar(1.5)
    check("voando em frente o modelo inclina na curva ou segue reto sem tombar", all(abs(a["inclinacao"]) <= 0.36 for a in am), round(max(abs(a["inclinacao"]) for a in am), 3))
    check("vento do voo para o som (0 a 1)", all(0 <= a["ventoDoVoo"] <= 1 for a in am), [round(a["ventoDoVoo"], 2) for a in am[-3:]])
    v = no_chao()
    check("pousa no chão", v is not None, voo()["estado"])
    v = voo()
    check("o pouso planando é suave (sem o baque do pulo)", v["impactoVz"] > -2.6, round(v["impactoVz"], 2))
    esperar(lambda: voo()["camera"]["distanciaExtra"] < 0.1, 4)
    v = voo()
    check("no chão a câmera volta ao normal", v["camera"]["distanciaExtra"] < 0.1 and abs(v["camera"]["fov"] - 60) < 0.2, v["camera"])
    check("toque: no chão o botão volta a Pular", v["toque"]["rotulo"] == "Pular", v["toque"])
    check("no chão o fôlego recupera", esperar(lambda: voo()["folego"] >= voo()["capacidade"] - 1e-6, 10), round(voo()["folego"], 2))
    pg.screenshot(path=str(OUT / "jogo_pousou.png"))

    # 6) Luta de chefe: sem voo e com aviso.
    check("a luta de chefe começa", M("boss('guardiaoVale')"))
    M("setSurvival({hp: 9999})")
    time.sleep(0.5 * K)
    v = voo()
    check("luta de chefe: o voo é proibido com o motivo", not v["pode"] and v["lutaDeChefe"] and "chefe" in (v["motivo"] or ""), (v["pode"], v["motivo"]))
    am = segurar_pulo(1.2)
    check("luta de chefe: segurar o pulo não decola", all(a["estado"] in ("chao", "salto") for a in am), sorted({a["estado"] for a in am}))
    check("luta de chefe: aparece o aviso", esperar(lambda: "Sem voo em luta de chefe" in toasts(), 3), toasts()[-200:])
    pg.screenshot(path=str(OUT / "jogo_chefe_bloqueado.png"))
    M("boss(null)"); M("clearWilds()")
    check("fim da luta: o voo volta", esperar(lambda: voo()["pode"], 4), voo()["motivo"])

    # 7) Lugar fechado (fase 31): dentro da Toca não se voa.
    entrou = M("mapa31.entrar('toca', 'toca')")
    check("entra na Toca", entrou, entrou)
    time.sleep(0.4 * K)
    v = voo()
    check("lugar fechado: o voo é proibido com o motivo", not v["pode"] and "fechado" in (v["motivo"] or ""), (v["pode"], v["motivo"]))
    am = segurar_pulo(1.2)
    check("lugar fechado: segurar o pulo não decola", all(a["estado"] in ("chao", "salto") for a in am), sorted({a["estado"] for a in am}))
    check("lugar fechado: aparece o aviso", esperar(lambda: "Sem voo em lugar fechado" in toasts(), 3), toasts()[-200:])
    M("mapa31.sair()")
    check("fora da Toca o voo volta", esperar(lambda: voo()["pode"], 4), voo()["motivo"])

    # 8) Fenda: sem voo lá dentro.
    M("endgame({oneBoss: true})")
    esperar(lambda: M("state()")["endgame"]["portal"], 6)
    M(f"teleport({FENDA[0]}, {FENDA[1]})")
    esperar(lambda: "Fenda" in pg.inner_text(".hud-prompt"), 6)
    M("setSurvival({hp: 9999})")
    # E abre o totem da Fenda (a Fenda de sempre ou os desafios): escolhe "Entrar na Fenda 1".
    pg.keyboard.press("e")
    opcao = ".dialog-options button:has-text('Entrar na Fenda')"
    if esperar(lambda: pg.locator(opcao).count(), 4):
        pg.locator(opcao).first.click()
    dentro = esperar(lambda: voo()["fenda"], 4)
    check("a Fenda começa", dentro, M("state()")["endgame"]["run"])
    time.sleep(0.3 * K)
    v = voo()
    check("Fenda: o voo é proibido com o motivo", not v["pode"] and "Fenda" in (v["motivo"] or ""), (v["pode"], v["motivo"]))
    am = segurar_pulo(1.2)
    check("Fenda: segurar o pulo não decola", all(a["estado"] in ("chao", "salto") for a in am), sorted({a["estado"] for a in am}))
    check("Fenda: aparece o aviso", esperar(lambda: "Sem voo na Fenda" in toasts(), 3), toasts()[-200:])
    pg.screenshot(path=str(OUT / "jogo_fenda_bloqueado.png"))

    v = voo()
    check("o sistema de voo seguiu ligado o tempo todo", not v["sistemas"]["desligados"], v["sistemas"])
    check("sem erros na página", not errs, errs[:3])
    b.close()

fim(OUT)
