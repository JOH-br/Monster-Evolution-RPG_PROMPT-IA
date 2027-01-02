"""Fase 31, voo pelo mapa em blocos (página mundo.html do build de teste): mede o streaming (trocas de
bloco, malhas de terreno, chamadas de desenho e a pior travada ao cruzar um bloco), roda a solução das seis
masmorras na página e abre casas e a Toca. O jogo de verdade nos biomas novos está em smoke31_mapa.py.
Sem GPU (--software) o tempo de quadro vira informação: vale o custo de CPU do streaming.
"""
import json, sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright

import os as _os
sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
from mer_comum import SOFTWARE, check, fim, lancar  # noqa: E402  (injeta NOLOCK_JS em toda página)

PRECISA_GPU = False
URL = sys.argv[1].rstrip('/') + '/'
OUT = Path(sys.argv[2]); OUT.mkdir(parents=True, exist_ok=True)
GPU = [] if SOFTWARE else ['--enable-gpu', '--ignore-gpu-blocklist'] + (['--use-angle=d3d11'] if sys.platform == 'win32' else [])

with sync_playwright() as p:
    b = lancar(p, GPU)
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
    if "SwiftShader" not in gpu and not SOFTWARE:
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

    b.close()

fim(OUT)
