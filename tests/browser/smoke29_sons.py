"""Fase 29 smoke: sala de som (sons.html) e o jogo com o motor de som novo.

Uso: python -I smoke_sons.py http://localhost:<porta>/ <pasta_saida>
Headless sempre; o script de sem-trava do ponteiro entra antes do primeiro clique.
"""
import sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright

# --- sem trava real do ponteiro: no Windows o Chrome (até headless) prende o cursor do usuário.
_NOLOCK_JS = """(() => {
  let el = null;
  const fire = () => document.dispatchEvent(new Event('pointerlockchange'));
  Object.defineProperty(Document.prototype, 'pointerLockElement', { configurable: true, get() { return el; } });
  Element.prototype.requestPointerLock = function () { el = this; setTimeout(fire, 0); return Promise.resolve(); };
  Document.prototype.exitPointerLock = function () { if (el) { el = null; setTimeout(fire, 0); } };
})();"""

URL = sys.argv[1].rstrip("/") + "/"
OUT = Path(sys.argv[2]); OUT.mkdir(parents=True, exist_ok=True)
sys.stdout.reconfigure(encoding="utf-8")
results = []
def check(name, ok, detail=""):
    results.append((name, bool(ok)))
    print(("PASS " if ok else "FAIL ") + name + (f"  [{detail}]" if detail != "" else ""), flush=True)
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

THEMES = ["verdejante", "gelido", "brasa", "pantano", "planalto", "caverna", "aldeia", "chefe"]
LAYERS = ["base", "baixo", "melodia", "noite", "pulso", "tensao", "combate", "chefe"]
SCAPES = ["verdejante", "gelido", "brasa", "pantano", "planalto", "caverna", "aldeia"]
SURFACES = ["grama", "neve", "areia", "pedra", "madeira", "aguaRasa", "lama"]
CALLS = ["ocioso", "alerta", "ataque", "dor", "desmaio", "feliz"]
NPCS = ["guia", "mercador", "ferreiro", "trigal", "nevasco", "zaira", "moleiro", "colmeia", "bruma", "tecela", "duna", "ferrolho"]
STINGERS = ["perigo", "vitoria", "amanhecer", "anoitecer", "descoberta", "faseChefe"]

with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", headless=True, args=["--autoplay-policy=no-user-gesture-required"])
    ctx = b.new_context(viewport={"width": 1280, "height": 900})
    ctx.add_init_script(_NOLOCK_JS)
    pg = ctx.new_page()
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    S = lambda expr: pg.evaluate(f"window.__sons.{expr}")
    est = lambda: pg.evaluate("window.__sons.estado()")

    pg.goto(URL + "sons.html")
    pg.wait_for_function("!!window.__sons", timeout=20000)
    pg.click("#iniciar")
    ok = wait_until(lambda: est()["estado"] == "running", 5)
    check("AudioContext liga no clique", ok, est()["estado"])
    check("painel da sala de som aparece", wait_until(lambda: pg.locator("#painel button").count() > 50, 3))

    # ---- Música: cada tema toca e cada camada agenda notas ----
    for theme in THEMES:
        S(f"camada(null, '{theme}')")
        playing = wait_until(lambda: est()["mundo"]["temaTocando"] == theme, 9, 0.25)
        check(f"tema {theme} toca", playing, est()["mundo"]["temaTocando"])
    # Cada camada sozinha: só ela com alvo 1, e ela agenda notas.
    S("camada(null, 'verdejante')")
    wait_until(lambda: est()["mundo"]["temaTocando"] == "verdejante", 9, 0.25)
    for layer in LAYERS:
        theme = "chefe" if layer == "chefe" else "verdejante"
        S(f"camada('{layer}', '{theme}')")
        if layer == "chefe":
            wait_until(lambda: est()["mundo"]["temaTocando"] == "chefe", 9, 0.25)
        n0 = est()["mundo"]["notasAgendadas"][layer]
        grew = wait_until(lambda: est()["mundo"]["notasAgendadas"][layer] > n0, 7, 0.2)
        alvos = est()["mundo"]["alvos"]
        only = alvos[layer] == 1 and all(v == 0 for k, v in alvos.items() if k != layer)
        check(f"camada {layer} toca sozinha", grew and only, {k: v for k, v in alvos.items() if v})
    S("camada(null, 'verdejante')")
    time.sleep(1.5)
    lvl = wait_until(lambda: S("nivel()") > 0.0005, 4)
    check("o som sai no analisador da saída", lvl, S("nivel()"))
    pg.screenshot(path=str(OUT / "sons_musica.png"))

    # ---- Diretor: perigo faz a tensão e o combate entrarem, com marcador ----
    S("diretor()"); S("paisagem('verdejante', 12)"); S("perigo(0)")
    time.sleep(1)
    S("perigo(1)")
    comb = wait_until(lambda: est()["mundo"]["alvos"]["combate"] > 0.9, 4)
    check("perigo alto: combate entra", comb, est()["mundo"]["alvos"])
    check("marcador de perigo tocou", "perigo" in est()["mundo"]["marcadores"], est()["mundo"]["marcadores"])
    S("perigo(0)")
    for k in STINGERS:
        S(f"marcador('{k}')"); time.sleep(0.15)

    # ---- Ambiente: cada paisagem rende o leito; camadas de proximidade ----
    for sc in SCAPES:
        S(f"paisagem('{sc}', 12)")
        got = wait_until(lambda: f"leito:{sc}" in est()["mundo"]["leitosEmCache"] and est()["mundo"]["paisagem"] == sc, 4)
        check(f"paisagem {sc} toca o leito gerado", got, est()["mundo"]["leitosEmCache"])
    S("paisagem('verdejante', 23, {agua: 1, fogo: 1, chuva: 1, vento: 1})")
    over = wait_until(lambda: all(f"camada:{o}" in est()["mundo"]["leitosEmCache"] for o in ["agua", "fogo", "chuva", "vento"]), 4)
    check("camadas de água, fogo, chuva e vento", over, est()["mundo"]["leitosEmCache"])
    rl = est()["mundo"]["renderLeitos"]
    check("leitos renderizados no Worker (fora da linha principal)", rl and rl["worker"], rl)
    check("cache de leitos fica no limite", len(est()["mundo"]["leitosEmCache"]) <= 5, est()["mundo"]["leitosEmCache"])
    kinds = pg.evaluate("Object.keys(window.__sons.estado().mundo.disparos).length")
    fired = []
    for k in ["passaro", "grilo", "coruja", "gelo", "rajada", "corvo", "estalo", "areia", "cigarra", "sapo", "bolha", "mosquito", "rapina", "capim", "gota", "pedrinha", "tunel", "martelo", "fogueira", "marola", "trovao"]:
        fired.append(S(f"disparo('{k}')")); time.sleep(0.25)
    check("todo disparo de ambiente toca", sum(1 for f in fired if f) >= len(fired) - 2, fired)
    S("paisagem('caverna', 12)")
    time.sleep(0.5)

    # ---- Passos ----
    steps = []
    for s in SURFACES:
        for peso in (0, 1):
            steps.append(S(f"passo('{s}', {peso})")); time.sleep(0.12)
    check("passo em cada superfície", all(steps), steps)

    # ---- Vozes de criatura ----
    species = pg.evaluate("window.__sons && Array.from(document.querySelectorAll('select')[1].options).map(o => o.value)")
    voices = []
    for i, sp in enumerate(species):
        voices.append(S(f"criatura('{sp}', '{CALLS[i % len(CALLS)]}')")); time.sleep(0.08)
    check(f"voz de cada criatura ({len(species)})", len(species) >= 49 and all(voices), len(species))

    # ---- Balbucio ----
    durs = []
    for npc in NPCS:
        durs.append(S(f"falar('{npc}', 'Bom dia! Tudo bem por aqui?')"))
        time.sleep(0.05)
    check("cada morador fala", all(d > 0.3 for d in durs), durs)
    d = est()
    check("fala abaixa música e ambiente (ducking)", "fala" in d["ducking"], d["ducking"])
    check("vozes ativas respeitam o limite de 6", 0 < d["vozes"] <= 6, d["vozes"])

    # ---- Volumes das Configurações continuam valendo ----
    S("volumes({music: 0})")
    zero = wait_until(lambda: est()["volumes"]["musica"] < 0.01, 3)
    check("volume de música 0 zera a música", zero, est()["volumes"])
    S("volumes({music: 0.5, sfx: 0})")
    cut = wait_until(lambda: est()["volumes"]["efeitos"] < 0.01 and est()["volumes"]["musica"] > 0.3, 3)
    check("volume de efeitos manda nos efeitos", cut, est()["volumes"])
    time.sleep(0.5)
    mute = pg.evaluate("window.__sons.picoEfeito()")
    S("volumes({sfx: 0.8})"); time.sleep(0.3)
    loud = pg.evaluate("window.__sons.picoEfeito()")
    check("efeitos em 0 não soam; em 0,8 soam (medido no sinal)", mute < 0.001 and loud > 0.01, f"mudo {mute:.4f} / alto {loud:.4f}")
    S("volumes({sfx: 0.8, master: 0.8})")
    S("perfil('celular')")
    check("perfil de saída do celular", est()["perfil"] == "celular")
    S("perfil('pc')")

    # ---- Latência do evento até o som ----
    time.sleep(1.5)
    lat = pg.evaluate("window.__sons.medirLatencia(12)")
    motor = lat["motor"]
    check("latência do evento até o som no grafo (motor) até 50 ms", motor and max(motor) <= 50, [round(x, 1) for x in motor])
    print(f"INFO latência do aparelho informada pelo AudioContext: {lat['saida']:.1f} ms; total máx {max(motor) + lat['saida']:.1f} ms (headless usa um dispositivo falso)")
    (OUT / "latencia.txt").write_text(f"motor {' '.join(f'{x:.1f}' for x in motor)}\nsaida {lat['saida']:.1f}\n", encoding="utf-8")
    pg.screenshot(path=str(OUT / "sons_fim.png"))
    check("sala de som sem erros", not errs, errs[:3])

    # ---- O jogo com o motor novo (API antiga ligada à música em camadas) ----
    errs.clear()
    g = ctx.new_page()
    g.on("pageerror", lambda e: errs.append(str(e)))
    g.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    g.goto(URL)
    g.wait_for_function("window.__mer && window.__mer.state().mode === 'title'", timeout=30000)
    g.click("[data-action=novo-jogo]"); g.wait_for_selector(".core-screen:not(.hidden)")
    g.click(".core-card[data-core=rubro]"); g.wait_for_selector(".hatch-screen:not(.hidden)")
    g.click("[data-action=comecar]")
    g.wait_for_function("window.__mer.state().mode === 'playing'", timeout=10000)
    time.sleep(1.5)
    m = g.evaluate("window.__mer.state().music")
    check("jogo: música explora o campo de dia", m["ambience"] == "verdejante-dia", m)
    for i in range(6):
        g.keyboard.down("w"); time.sleep(0.4); g.keyboard.up("w")
    g.evaluate("window.__mer.world({hour: 23})"); time.sleep(0.6)
    check("jogo: noite muda o ambiente", g.evaluate("window.__mer.state().music.ambience").endswith("-noite"))
    check("jogo sem erros com o som novo", not errs, errs[:3])
    g.screenshot(path=str(OUT / "jogo.png"))
    b.close()

n = sum(1 for _, ok in results if ok)
print(f"{n}/{len(results)} passed")
