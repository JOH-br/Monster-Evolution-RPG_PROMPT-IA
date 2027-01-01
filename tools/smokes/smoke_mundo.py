"""Fase 31, smoke do mapa em blocos: voa pelo mundo (mundo.html) e mede o streaming; roda a solução das
seis masmorras; abre casas e a Toca; no jogo, confere as chamadas de desenho nos biomas novos.
Uso: python -I smoke_mundo.py http://localhost:PORTA/ pasta_saida [--gpu]
Sempre headless; a trava do ponteiro é trocada por uma falsa antes do primeiro clique.
"""
import json, sys, time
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
def _nolock_patch():
    from playwright.sync_api import Browser as _B
    if getattr(_B, '_nolock', False):
        return
    _np, _nc = _B.new_page, _B.new_context
    def new_context(self, *a, **k):
        c = _nc(self, *a, **k); c.add_init_script(_NOLOCK_JS); return c
    def new_page(self, *a, **k):
        p = _np(self, *a, **k); p.add_init_script(_NOLOCK_JS); return p
    _B.new_context, _B.new_page, _B._nolock = new_context, new_page, True
_nolock_patch()
# --- fim

URL = sys.argv[1].rstrip('/') + '/'
OUT = Path(sys.argv[2]); OUT.mkdir(parents=True, exist_ok=True)
GPU = '--gpu' in sys.argv
sys.stdout.reconfigure(encoding="utf-8")
results = []
def check(name, ok, detail=""):
    results.append((name, bool(ok)))
    print(("PASS " if ok else "FAIL ") + name + (f"  [{str(detail)[:300]}]" if detail != "" else ""), flush=True)

ARGS = ["--autoplay-policy=no-user-gesture-required"]
if GPU:
    ARGS += ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11"]

with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", headless=True, args=ARGS)
    pg = b.new_page(viewport={"width": 1366, "height": 768})
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)

    # 1) Voo pelo mapa a 30 m/s (três vezes a corrida): muitas trocas de bloco.
    pg.goto(URL + "mundo.html?v=30&q=media")
    pg.wait_for_function("window.__mundo && window.__mundo.medidas().pronto", timeout=30000)
    gpu = pg.evaluate("window.__mundo.medidas().gpu")
    print("GPU:", gpu)
    time.sleep(4)
    pg.evaluate("window.__mundo.zerar()")
    voo = 75
    fotos = {"inicio": 3, "meio": 35, "fim": 70}
    t0 = time.time()
    tiradas = set()
    while time.time() - t0 < voo:
        for nome, seg in fotos.items():
            if nome not in tiradas and time.time() - t0 > seg:
                pg.screenshot(path=str(OUT / f"voo_{nome}.png")); tiradas.add(nome)
        time.sleep(0.5)
    m = pg.evaluate("window.__mundo.medidas()")
    (OUT / "medidas_voo.json").write_text(json.dumps(m, indent=2), encoding="utf-8")
    print(json.dumps(m))
    check("o voo cruzou muitos blocos", m["trocas"] >= 25, m["trocas"])
    check("malhas de terreno no pico até 120", m["terrenoMax"] <= 120, m["terrenoMax"])
    check("chamadas de desenho do mundo até 600", m["chamadasMax"] <= 600, m["chamadasMax"])
    check("custo do streaming por quadro abaixo de 50 ms", m["piorStreaming"] < 50, round(m["piorStreaming"], 1))
    if "SwiftShader" not in gpu:
        check("nenhuma travada acima de 50 ms ao cruzar um bloco", m["travadas"] == 0 and m["piorQuadroTroca"] < 50,
              f'{m["travadas"]} travadas, pior {round(m["piorQuadroTroca"], 1)} ms')
    else:
        print("INFO GPU por software: o tempo de quadro não mede a travada; vale o custo do streaming.")

    # 2) Masmorras: a solução do resolvedor roda na página e chega à saída.
    for mid in ["grutaMusgo", "cavernaCristal", "fornoAntigo", "cisternaBrejo", "fendaVentos", "observatorio"]:
        pg.goto(URL + f"mundo.html?espaco=masmorra:{mid}")
        pg.wait_for_function("window.__mundo && window.__mundo.medidas().pronto", timeout=30000)
        ok = False
        for _ in range(80):
            s = pg.evaluate("window.__mundo.masmorraPasso()")
            if s and s["total"] > 0 and s["k"] >= s["total"]:
                ok = True; break
            time.sleep(0.5)
        time.sleep(0.6)
        pg.screenshot(path=str(OUT / f"masmorra_{mid}.png"))
        s = pg.evaluate("window.__mundo.masmorraPasso()")
        check(f"masmorra {mid}: a solução roda até a saída", ok and s["chegou"], s)

    # 3) Casas e Toca.
    for esp in ["casa:geada-1", "casa:oasis-2", "toca"]:
        pg.goto(URL + f"mundo.html?espaco={esp}")
        pg.wait_for_function("window.__mundo && window.__mundo.medidas().pronto", timeout=20000)
        time.sleep(1.0)
        pg.screenshot(path=str(OUT / f"espaco_{esp.replace(':', '_')}.png"))
        calls = pg.evaluate("window.__mundo.medidas().chamadasMax")
        check(f"{esp}: desenha com poucas chamadas", 0 < calls <= 150, calls)

    check("sem erros na página de teste", not errs, errs[:3])
    errs.clear()

    # 4) O jogo de verdade nos biomas novos: chamadas de desenho na qualidade padrão.
    pg.goto(URL)
    pg.wait_for_function("window.__mer && window.__mer.state().mode === 'title'", timeout=30000)
    pg.click("[data-action=novo-jogo]"); pg.wait_for_selector(".core-screen:not(.hidden)")
    pg.click(".core-card[data-core=rubro]"); pg.wait_for_selector(".hatch-screen:not(.hidden)")
    pg.click("[data-action=comecar]")
    pg.wait_for_function("window.__mer.state().mode === 'playing'", timeout=10000)
    time.sleep(1.0)
    for nome, (x, z) in {"pantano": (405, -40), "planalto": (-380, -100), "anel_norte": (0, -380)}.items():
        pg.evaluate(f"window.__mer.teleport({x}, {z})")
        time.sleep(5)
        st = pg.evaluate("window.__mer.state()")
        perf = st.get("perf", {})
        pg.screenshot(path=str(OUT / f"jogo_{nome}.png"))
        check(f"jogo em {nome}: chamadas de desenho até 600", perf.get("calls", 9999) <= 600,
              f'{perf.get("calls")} chamadas, {perf.get("triangles")} triângulos, fps {perf.get("fps")}')
    check("sem erros no jogo", not errs, errs[:3])
    b.close()

ok = sum(1 for _, v in results if v)
print(f"{ok}/{len(results)} passed")
