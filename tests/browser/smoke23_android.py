"""Phase 21 smoke: icons in the page, photo save/share through a stand-in Android bridge, version 3."""
import json, sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright

import os as _os
sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
from mer_comum import RESULTADOS, check, fim, lancar  # noqa: E402  (injeta NOLOCK_JS em toda página)


URL = sys.argv[1]; OUT = Path(sys.argv[2]); OUT.mkdir(parents=True, exist_ok=True)
results = RESULTADOS
STUB = """
window.__saved = []; window.__shared = [];
window.MerAndroid = {
  saveImage: (b64, name) => { window.__saved.push([b64.length, name]); return ''; },
  shareImage: (b64, name) => { window.__shared.push([b64.length, name]); return ''; },
};
"""
with sync_playwright() as p:
    b = lancar(p)
    pg = b.new_page(viewport={"width": 1280, "height": 720})
    pg.add_init_script(STUB)
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    pg.goto(URL)
    pg.wait_for_function("window.__mer && window.__mer.state().mode === 'title'", timeout=30000)
    fav = pg.evaluate("fetch('favicon.png').then(r => r.status + ' ' + r.headers.get('content-type'))")
    check("favicon is served", fav.startswith("200") and "png" in fav, fav)
    version = json.loads((Path(__file__).resolve().parents[2] / "package.json").read_text(encoding="utf-8"))["version"]
    check("title shows the package version", "v" + ".".join(version.split(".")[:2]) in pg.inner_text("body"), version)
    pg.click("[data-action=novo-jogo]"); pg.wait_for_selector(".core-screen:not(.hidden)")
    pg.click(".core-card[data-core=abissal]"); pg.wait_for_selector(".hatch-screen:not(.hidden)")
    pg.click("[data-action=comecar]")
    pg.wait_for_function("window.__mer.state().mode === 'playing'", timeout=10000)
    time.sleep(1.0)
    pg.keyboard.press("F2"); time.sleep(0.4)
    pg.click("[data-action=salvar-foto]"); time.sleep(0.5)
    label = pg.inner_text("[data-action=baixar-imagem]")
    check("Android build offers 'Salvar na galeria'", label == "Salvar na galeria", label)
    pg.click("[data-action=baixar-imagem]"); time.sleep(0.3)
    saved = pg.evaluate("window.__saved")
    check("save goes through the bridge", len(saved) == 1 and saved[0][0] > 1000 and saved[0][1].endswith(".png"), saved)
    check("save note shows", "galeria" in pg.inner_text(".photo-note"), pg.inner_text(".photo-note"))
    check("share button visible", pg.locator("[data-action=compartilhar-imagem]:visible").count() == 1)
    pg.click("[data-action=compartilhar-imagem]"); time.sleep(0.3)
    check("share goes through the bridge", len(pg.evaluate("window.__shared")) == 1)
    pg.screenshot(path=str(OUT / "photo_android.png"))
    pg.click("[data-action=fechar-previa]")
    pg.click("[data-action=cartao]"); time.sleep(0.5)
    pg.click("[data-action=baixar-imagem]"); time.sleep(0.3)
    check("card saved too", len(pg.evaluate("window.__saved")) == 2)
    check("no page errors", not errs, errs[:3])
    b.close()

fim(OUT)
