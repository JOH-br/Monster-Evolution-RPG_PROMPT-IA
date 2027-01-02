"""Fase 30, smoke do voo: dirige a página voo.html (terreno do Planalto dos Ventos, pilares e um monstro
com asas) e mede no navegador subida, teto, fôlego, recuperação, velocidade no ar, corrente de ar,
bloqueios, pouso suave, câmera, botão do toque e FPS.
Uso: python -I smoke_voo.py http://localhost:PORTA/ pasta_saida [--gpu]
Sempre headless; a trava do ponteiro é trocada por uma falsa antes do primeiro clique.
As medidas são em tempo de simulação (passos fixos de 1/60 s), então valem sem GPU; o FPS só é
cobrado com --gpu.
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

    V = lambda js: pg.evaluate("window.__voo." + js)
    est = lambda: V("estado()")
    med = lambda: V("medidas()")

    def esperar_sim(seg, ate=None, limite=90):
        """Espera `seg` segundos de simulação (ou até `ate(estado)` ser verdade)."""
        t0 = med()["simT"]; r0 = time.time()
        while time.time() - r0 < limite:
            s = est()
            if ate and ate(s):
                return s
            if not ate and med()["simT"] - t0 >= seg:
                return s
            time.sleep(0.05)
        return est()

    def soltar():
        V("entrada({x: 0, y: 0, correr: false, segurar: false})")

    def pousar():
        soltar()
        return esperar_sim(0, ate=lambda s: s["grounded"] and s["estado"] == "chao", limite=60)

    pg.goto(URL + "voo.html?q=media")
    pg.wait_for_function("window.__voo && window.__voo.medidas().pronto", timeout=30000)
    gpu = V("medidas()")["gpu"]
    print("GPU:", gpu)
    time.sleep(3)
    s = est()
    check("a página abre no planalto com o monstro de asas", s["pode"]["pode"] and s["grounded"], s["pode"])
    check("o modelo tem rosto próprio (gerado do genoma)", s["modelo"]["rosto"], s["modelo"])
    pg.screenshot(path=str(OUT / "voo_inicio.png"))

    # 1) Fôlego: Velocidade 0 = 4 s de voo, longe de corrente.
    V("config({velocidade: 0, combate: false, reduzir: false})")
    pil = V("pilar()")
    V(f"ir({pil['x'] + 30}, {pil['z'] + 30})")
    esperar_sim(0.5)
    check("longe do pilar não há corrente", est()["corrente"] == 0, est()["corrente"])
    V("zerar()")
    V("entrada({segurar: true, pular: true})")
    s = esperar_sim(0, ate=lambda s: s["estado"] in ("planando", "pousando", "chao") and s["folego"] <= 0, limite=60)
    m = med()
    dur = m["zerouEm"] - m["decolouEm"]
    check("o fôlego (Velocidade 0) zera em 4 s de voo", abs(dur - 4) < 0.15, round(dur, 3))
    check("subida no ar nunca passa de 3 m/s", m["maxSubida"] <= 3.0001, round(m["maxSubida"], 3))
    check("o teto de 10 m não é passado", m["maxAltura"] <= 10.05, round(m["maxAltura"], 3))
    check("decolou subindo acima de 8 m", m["maxAltura"] > 8, round(m["maxAltura"], 2))
    pg.screenshot(path=str(OUT / "voo_no_teto_sem_folego.png"))
    s = pousar()
    m = med()
    check("sem fôlego desce e pousa suave (sem o baque do pulo)", m["eventos"].get("pousou", 0) == 1 and m["impactoVz"] > -2.6, round(m["impactoVz"], 2))
    t_pouso = m["simT"]
    s = esperar_sim(0, ate=lambda s: s["folego"] >= s["capacidade"] - 1e-6, limite=30)
    dur_rec = med()["simT"] - t_pouso
    check("no chão o fôlego recupera do zero ao cheio em 2 s (2× o gasto)", abs(dur_rec - 2) < 0.2, round(dur_rec, 3))

    # 2) Velocidade no máximo: 12 s de fôlego, horizontal até 8 m/s mesmo correndo.
    V("config({velocidade: 200})")
    V(f"ir({pil['x'] + 30}, {pil['z'] + 30})")
    esperar_sim(0.3)
    V("zerar()")
    V("entrada({y: 1, correr: true, segurar: true, pular: true})")
    esperar_sim(3)
    s = est()
    check("com Velocidade no máximo o fôlego vai a 12 s", abs(s["capacidade"] - 12) < 1e-6, s["capacidade"])
    cam = s["camera"]
    check("câmera de voo: afasta e abre o campo de visão com a velocidade", cam["distanciaExtra"] > 2.5 and cam["fovExtra"] > 3, cam)
    check("toque: o botão vira Subir com o anel de fôlego no voo", s["toque"]["rotulo"] == "Subir" and s["toque"]["anel"], s["toque"])
    pg.screenshot(path=str(OUT / "voo_rapido.png"))
    V("config({reduzir: true})")
    esperar_sim(0.2)
    cam = est()["camera"]
    check("Reduzir movimento: sem campo de visão extra e sem inclinação", cam["fovExtra"] == 0 and cam["rolagem"] == 0 and abs(cam["fov"] - 60) < 0.05, cam)
    V("config({reduzir: false})")
    V("entrada({x: 0.7, y: 1, correr: true, segurar: true})")
    esperar_sim(2)
    m = med()
    check("horizontal no ar nunca passa de 8 m/s, nem correndo com Velocidade no máximo", 6 < m["maxHorizontalNoAr"] <= 8.001, round(m["maxHorizontalNoAr"], 3))
    check("subida nunca passa de 3 m/s com Velocidade no máximo", m["maxSubida"] <= 3.0001, round(m["maxSubida"], 3))
    check("teto de 10 m com Velocidade no máximo", m["maxAltura"] <= 10.05, round(m["maxAltura"], 3))
    pousar()
    V("config({velocidade: 0})")

    # 3) Corrente do pilar: planando na coluna sobe sozinho e não gasta fôlego fora de combate.
    V(f"ir({pil['x'] + 2.6}, {pil['z']})")
    esperar_sim(2.5)
    V("zerar()")
    V("entrada({segurar: true, pular: true})")
    esperar_sim(1.0)
    soltar()
    esperar_sim(12)
    s = est(); m = med()
    check("na corrente: entra e fica dentro", s["naCorrente"] and m["eventos"].get("entrouNaCorrente", 0) >= 1, {"corrente": round(s["corrente"], 2), "ev": m["eventos"]})
    check("planando na corrente o monstro se acomoda entre 8 e 10 m", 8 < s["altitude"] <= 10.05 and s["estado"] == "planando", round(s["altitude"], 2))
    check("na corrente, fora de combate, o fôlego não cai", m["maxFolegoNaCorrente"] - m["minFolegoNaCorrente"] < 0.02, (m["minFolegoNaCorrente"], m["maxFolegoNaCorrente"]))
    pg.screenshot(path=str(OUT / "voo_corrente.png"))
    f0 = est()["folego"]
    V("config({combate: true})")
    esperar_sim(1.0)
    f1 = est()["folego"]
    check("na corrente em combate o fôlego cai normalmente (1 s por s)", 0.8 < f0 - f1 < 1.2, round(f0 - f1, 3))
    V("config({combate: false})")
    pousar()

    # 4) Bloqueios: luta de chefe, Fenda, ringue, caído e sem asas.
    V(f"ir({pil['x'] + 12}, {pil['z']})")
    esperar_sim(2.5)
    for nome, cfg, texto in [
        ("luta de chefe", "{contexto: {luta: true}}", "chefe"),
        ("Fenda", "{contexto: {fenda: true}}", "Fenda"),
        ("ringue", "{contexto: {ringue: true}}", "ringue"),
        ("desmaiado", "{contexto: {caido: true}}", "Caído"),
        ("sem asas", "{asas: false}", None),
    ]:
        V(f"config({cfg})")
        V("zerar()")
        V("entrada({segurar: true, pular: true})")
        esperar_sim(1.2)
        soltar()
        esperar_sim(0.6)
        m = med()
        aviso = pg.inner_text("#aviso")
        ok = m["eventos"].get("decolou", 0) == 0 and m["maxAltura"] < 1.7 and m["eventos"].get("bloqueado", 0) == 1
        if texto:
            ok = ok and texto in aviso
        check(f"o voo não começa: {nome}", ok, {"alt": round(m["maxAltura"], 2), "ev": m["eventos"], "aviso": aviso})
        if nome == "luta de chefe":
            pg.screenshot(path=str(OUT / "voo_bloqueado.png"))
        V("config({asas: true, contexto: {}})")
        pousar()

    # 5) Regressão: pulo de 1,5 m e corrida (andar × 1,7), com asas.
    V("zerar()")
    V("entrada({pular: true})")
    esperar_sim(1.2)
    m = med()
    check("um toque no pulo sobe 1,5 m e não decola", 1.35 < m["maxAltura"] < 1.65 and m["eventos"].get("decolou", 0) == 0, round(m["maxAltura"], 3))
    V(f"ir({pil['x'] + 30}, {pil['z'] + 30})")
    V("entrada({y: 1, correr: true})")
    esperar_sim(1.5)
    s = est()
    check("a corrida continua andar × 1,7", abs(s["speed"] - s["walkSpeed"] * 1.7) < 0.35 and s["grounded"], (round(s["speed"], 2), round(s["walkSpeed"] * 1.7, 2)))
    soltar()

    # 6) Beira do terraço: sai voando, plana até voltar abaixo do teto e pousa.
    ter = V("irTerraco()")
    esperar_sim(1.5)
    V("zerar()")
    V("entrada({y: 1, segurar: true, pular: true})")
    esperar_sim(2.5)
    pg.screenshot(path=str(OUT / "voo_terraco.png"))
    V("entrada({y: 1, segurar: false})")
    s = esperar_sim(0, ate=lambda s: s["grounded"], limite=60)
    m = med()
    check("do terraço: a queda é alta (beira de pelo menos 8 m)", ter and ter["queda"] > 8, ter)
    check("do terraço: subida nunca passa de 3 m/s e o pouso é suave", m["maxSubida"] <= 3.0001 and m["impactoVz"] > -2.6, (round(m["maxSubida"], 3), round(m["impactoVz"], 2)))
    soltar()

    # 7) Toque: rótulos no chão.
    s = est()
    check("toque: no chão o botão volta a Pular", s["toque"]["rotulo"] == "Pular", s["toque"])

    # 8) FPS: voo em círculo pelo planalto.
    V(f"ir({pil['x'] + 20}, {pil['z']})")
    esperar_sim(1)
    V("zerar()")
    V("entrada({x: 0.5, y: 1, segurar: true, pular: true})")
    time.sleep(8)
    m = med()
    soltar()
    (OUT / "medidas_voo.json").write_text(json.dumps(m, indent=2), encoding="utf-8")
    print("FPS:", round(m["fps"], 1), "chamadas:", m["chamadasMax"])
    check("chamadas de desenho até 600", 0 < m["chamadasMax"] <= 600, m["chamadasMax"])
    if GPU and "SwiftShader" not in gpu:
        check("60 FPS na Média (média ≥ 55)", m["fps"] >= 55, round(m["fps"], 1))
    else:
        print("INFO sem GPU: o FPS não é cobrado (as medidas são em tempo de simulação).")

    # 9) Página com os controles de toque visíveis.
    pg2 = b.new_page(viewport={"width": 900, "height": 420}, has_touch=True, is_mobile=True)
    pg2.on("pageerror", lambda e: errs.append(str(e)))
    pg2.goto(URL + "voo.html?q=baixa&toque=1")
    pg2.wait_for_function("window.__voo && window.__voo.medidas().pronto", timeout=30000)
    time.sleep(2)
    vis = pg2.evaluate("!document.querySelector('.touch-controls').classList.contains('hidden')")
    check("toque: os controles aparecem no celular", vis)
    box = pg2.locator(".tc-jump").bounding_box()
    # Segura o botão Pular com um toque de verdade (CDP), 1,4 s de simulação: decola.
    cdp = pg2.context.new_cdp_session(pg2)
    cx, cy = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
    t_sim = pg2.evaluate("window.__voo.medidas().simT")
    cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": cx, "y": cy, "id": 1}]})
    t0 = time.time()
    while time.time() - t0 < 30 and pg2.evaluate("window.__voo.medidas().simT") < t_sim + 1.4:
        time.sleep(0.1)
    rot = pg2.evaluate("window.__voo.estado()")
    pg2.screenshot(path=str(OUT / "voo_toque.png"))
    cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    check("toque: segurar Pular decola e o botão vira Subir", rot["estado"] in ("decolagem", "voo") and rot["toque"]["rotulo"] == "Subir", (rot["estado"], rot["toque"], box))

    check("sem erros na página de voo", not errs, errs[:3])
    b.close()

ok = sum(1 for _, r in results if r)
print(f"\n{ok}/{len(results)} passed")
(OUT / "results.json").write_text(json.dumps(results, ensure_ascii=False, indent=1), encoding="utf-8")
sys.exit(0 if ok == len(results) else 1)
