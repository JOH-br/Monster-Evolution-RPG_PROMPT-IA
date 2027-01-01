"""Smoke da arte (rostos únicos e modelos GLB das 5 bases) na galeria, com navegador sem janela.

Uso (com o servidor do Vite rodando):
    python -I tools/smokes/smoke_arte.py [URL] [--capturas PASTA]
URL padrão: http://localhost:5173/gallery.html

Confere:
1. os 10 GLB carregam (5 bases × 2 níveis) e as 5 bases aparecem com a malha do GLB;
2. a grade de rostos: 24 monstros sorteados com assinaturas diferentes (no mínimo 23) e os 13 moradores + 4 chefes
   todos diferentes;
3. quadros por segundo na vista das 5 bases (GLB) e na do esculpido, lado a lado;
4. nenhum erro de página.
Sai com código 1 se algo falhar. Roda sempre sem janela (headless) e sem travar o ponteiro.
"""
import argparse
import json
import sys
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

NOLOCK_JS = """(() => { let el = null; const fire = () => document.dispatchEvent(new Event('pointerlockchange'));
  Object.defineProperty(Document.prototype, 'pointerLockElement', { configurable: true, get() { return el; } });
  Element.prototype.requestPointerLock = function () { el = this; setTimeout(fire, 0); return Promise.resolve(); };
  Document.prototype.exitPointerLock = function () { if (el) { el = null; setTimeout(fire, 0); } }; })();"""

FPS_JS = """() => new Promise((ok) => { let n = 0; const t0 = performance.now();
  const f = () => { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else ok(n / ((performance.now() - t0) / 1000)); };
  requestAnimationFrame(f); })"""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("url", nargs="?", default="http://localhost:5173/gallery.html")
    ap.add_argument("--capturas")
    a = ap.parse_args()
    falhas = []
    pasta = Path(a.capturas) if a.capturas else None
    if pasta:
        pasta.mkdir(parents=True, exist_ok=True)

    def foto(pg, nome):
        if pasta:
            pg.screenshot(path=str(pasta / f"{nome}.png"))

    with sync_playwright() as p:
        args = ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11"]
        try:  # o Chrome instalado (com GPU); sem ele, o Chromium do Playwright
            b = p.chromium.launch(channel="chrome", headless=True, args=args)
        except Exception:
            b = p.chromium.launch(headless=True, args=args)
        ctx = b.new_context(viewport={"width": 1280, "height": 800})
        ctx.add_init_script(NOLOCK_JS)
        pg = ctx.new_page()
        erros = []
        pg.on("pageerror", lambda e: erros.append(str(e)))
        pg.goto(a.url)
        pg.wait_for_function("window.__gallery", timeout=60000)
        # 1. GLB
        try:
            pg.wait_for_function(
                "(() => { const m = window.__gallery.state().modelos; return Object.keys(m).length >= 10 && Object.values(m).every((v) => v !== 'carregando'); })()",
                timeout=60000,
            )
        except Exception:
            falhas.append("os GLB não terminaram de carregar em 60 s")
        est = pg.evaluate("window.__gallery.state().modelos")
        ruins = [k for k, v in est.items() if v != "pronto"]
        if ruins:
            falhas.append(f"GLB sem carregar: {ruins}")
        pg.evaluate("window.__gallery.set({ view: 'glb', painel: false, anim: true })")
        time.sleep(2)
        s = pg.evaluate("window.__gallery.state()")
        frente = s["sources"][0::2]
        if frente != ["glb"] * 5:
            falhas.append(f"as 5 bases deviam vir do GLB: {frente}")
        fps_glb = pg.evaluate(FPS_JS)
        foto(pg, "smoke_glb_5bases")
        pg.evaluate("window.__gallery.set({ silhueta: true })")
        time.sleep(1)
        foto(pg, "smoke_glb_silhueta")
        pg.evaluate("window.__gallery.set({ silhueta: false, view: 'todas' })")
        time.sleep(2)
        fps_todas = pg.evaluate(FPS_JS)
        # 2. Rostos
        pg.evaluate("window.__gallery.set({ view: 'rostos', facePage: 0, painel: false })")
        time.sleep(2)
        s = pg.evaluate("window.__gallery.state()")
        unicas = len(set(s["signatures"]))
        if s["count"] != 24 or unicas < 23:
            falhas.append(f"rostos sorteados: {s['count']} monstros, {unicas} assinaturas")
        foto(pg, "smoke_rostos")
        pg.evaluate("window.__gallery.set({ view: 'rostos', facePage: 1 })")
        time.sleep(2)
        s = pg.evaluate("window.__gallery.state()")
        if s["count"] != 17 or len(set(s["signatures"])) != 17:
            falhas.append(f"moradores e chefes: {s['count']} rostos, {len(set(s['signatures']))} assinaturas")
        foto(pg, "smoke_moradores")
        b.close()
    if erros:
        falhas.append(f"erros de página: {erros[:5]}")
    print(json.dumps({"glb": est, "fps_glb": round(fps_glb, 1), "fps_todas_as_bases": round(fps_todas, 1), "rostos_unicos": unicas}, ensure_ascii=False))
    for f in falhas:
        print("FALHA:", f)
    print("OK" if not falhas else "REPROVADO")
    return 1 if falhas else 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.exit(main())
