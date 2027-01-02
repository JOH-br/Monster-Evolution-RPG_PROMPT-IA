"""Fase 29 (integração): o som dentro do jogo, pelo sistema de áudio.

Confere, jogando de verdade (build de teste, window.__mer):
- os volumes novos (ambiente, vozes, interface) e a saída na tela de Configurações, e que valem depois de recarregar;
- a música muda de camada ao entrar em combate e volta quando a luta acaba;
- vozes de criatura (alerta, dor, desmaio) e passos por superfície (grama, lama, pedra);
- o ambiente troca ao entrar no pântano e numa masmorra (e volta ao sair);
- os eventos do Combate 2.0 (golpe, aparo perfeito, esquiva perfeita, reação, aviso) tocam e abaixam a música;
- a luta de chefe: tema do chefe, marcador de fase e de vitória; a fala de morador (audio.voz.say).

Uso: python -I tests/browser/smoke29_som_jogo.py http://localhost:<porta>/ <pasta_saida>
Headless sempre; o mer_comum injeta o sem-trava do ponteiro antes do primeiro clique.
"""
import os, sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mer_comum import check, fim, lancar  # noqa: E402  (injeta NOLOCK_JS em toda página)

URL = sys.argv[1].rstrip("/") + "/"
OUT = Path(sys.argv[2]); OUT.mkdir(parents=True, exist_ok=True)

TRIM = {"ambiente": 0.6, "vozes": 0.9, "interface": 0.7}


def esperar(fn, timeout=8.0, passo=0.2):
    fim_t = time.time() + timeout
    v = None
    while time.time() < fim_t:
        try:
            v = fn()
            if v:
                return v
        except Exception:
            pass
        time.sleep(passo)
    return v


som = lambda pg: pg.evaluate("window.__mer.som()")
st = lambda pg: pg.evaluate("window.__mer.state()")
tocados = lambda pg: som(pg)["motor"]["tocados"]


def tp(pg, x, z, wait=0.5):
    pg.evaluate(f"window.__mer.teleport({x}, {z})"); time.sleep(wait)


def andar(pg, segundos=2.0, tecla="w"):
    pg.keyboard.down(tecla); time.sleep(segundos); pg.keyboard.up(tecla)


def pôr_range(pg, id_, valor):
    pg.evaluate(
        """([id, v]) => { const i = document.getElementById(id); i.value = String(v); i.dispatchEvent(new Event('input', { bubbles: true })); }""",
        [id_, valor],
    )


def começar_sandbox(pg):
    pg.click("[data-action=sandbox]")
    pg.wait_for_selector(".core-screen:not(.hidden)")
    pg.click(".core-card[data-core=rubro]")
    pg.wait_for_selector(".hatch-screen:not(.hidden)")
    pg.click(".base-btn[data-base=bipede]")
    pg.click("[data-action=comecar]")
    pg.wait_for_function("window.__mer.state().mode === 'playing'", timeout=15000)


with sync_playwright() as p:
    b = lancar(p, ["--autoplay-policy=no-user-gesture-required"])
    ctx = b.new_context(viewport={"width": 1366, "height": 768})
    pg = ctx.new_page()
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    pg.goto(URL)
    pg.wait_for_function("window.__mer && window.__mer.state().mode === 'title'", timeout=30000)

    # ---------- Configurações: os volumes novos e a saída, salvos ----------
    pg.click("[data-action=configuracoes]")
    pg.wait_for_selector("#vol-ambiente")
    check("Configurações têm Ambiente, Vozes, Interface e Saída",
          all(pg.locator(s).count() == 1 for s in ["#vol-ambiente", "#vol-vozes", "#vol-interface", ".segmented[data-field=saida-som]"]))
    pôr_range(pg, "vol-ambiente", 0.2)
    pôr_range(pg, "vol-vozes", 0.4)
    pôr_range(pg, "vol-interface", 0.6)
    pg.click(".segmented[data-field=saida-som] [data-value=celular]")
    time.sleep(0.2)
    pg.screenshot(path=str(OUT / "a_configuracoes.png"))
    pg.click("[data-action=fechar]")
    pg.reload()
    pg.wait_for_function("window.__mer && window.__mer.state().mode === 'title'", timeout=30000)
    a = st(pg)["settings"]["audio"]
    check("volumes e saída valem depois de recarregar",
          abs(a["ambience"] - 0.2) < 1e-6 and abs(a["voice"] - 0.4) < 1e-6 and abs(a["ui"] - 0.6) < 1e-6 and a["saida"] == "celular", a)
    check("saída celular aplicada ao motor ao abrir", som(pg)["perfil"] == "celular", som(pg)["perfil"])

    # ---------- Jogo: o som liga no primeiro gesto ----------
    começar_sandbox(pg)
    m = esperar(lambda: (lambda s: s if s["motor"]["estado"] == "running" and s["motor"]["volumes"] else None)(som(pg)), 8)
    check("contexto de áudio rodando no jogo", m and m["motor"]["estado"] == "running", m and m["motor"]["estado"])
    vol = m["motor"]["volumes"] if m else {}
    check("volumes salvos valem no motor (ambiente, vozes, interface)",
          vol and abs(vol["ambiente"] - 0.2 * TRIM["ambiente"]) < 0.01 and abs(vol["vozes"] - 0.4 * TRIM["vozes"]) < 0.01 and abs(vol["interface"] - 0.6 * TRIM["interface"]) < 0.01, vol)
    check("motor no perfil celular", m and m["perfil"] == "celular")
    # Volta ao perfil automático pela tela (aplica na hora, sem recarregar).
    pg.keyboard.press("Escape"); pg.wait_for_selector(".pause-screen:not(.hidden)")
    pg.click(".pause-screen [data-action=configuracoes]"); pg.wait_for_selector("#vol-ambiente")
    pg.click(".segmented[data-field=saida-som] [data-value=pc]"); time.sleep(0.2)
    check("trocar a saída na pausa aplica na hora", som(pg)["perfil"] == "pc", som(pg)["perfil"])
    pôr_range(pg, "vol-ambiente", 0.8); time.sleep(0.2)
    check("mexer no Ambiente muda só a categoria ambiente",
          abs(som(pg)["motor"]["volumes"]["ambiente"] - 0.8 * TRIM["ambiente"]) < 0.01 and abs(som(pg)["motor"]["volumes"]["vozes"] - 0.4 * TRIM["vozes"]) < 0.01)
    pg.click("[data-action=fechar]"); time.sleep(0.2)
    if pg.locator(".pause-screen:not(.hidden)").count():
        pg.keyboard.press("Escape"); time.sleep(0.3)
    pg.wait_for_function("window.__mer.state().mode === 'playing'", timeout=5000)

    # Modo deus: a luta não pode desmaiar o monstro no meio da medição.
    pg.keyboard.press("F1"); pg.wait_for_selector(".sandbox-screen:not(.hidden)")
    pg.check("[data-sb=deus]")
    pg.click("[data-action=fechar-sandbox]"); time.sleep(0.4)
    pg.evaluate("window.__mer.clearWilds()")
    pg.evaluate("window.__mer.world({hour: 12, weather: 'limpo'})")

    # ---------- Campo aberto, calmo ----------
    tp(pg, 30, 30, 0.5)
    calmo = esperar(lambda: (lambda s: s if s["motor"]["mundo"]["alvos"] and s["motor"]["mundo"]["alvos"]["combate"] < 0.05 else None)(som(pg)), 8)
    s0 = som(pg)
    check("sistema de áudio ligado (entrada moderna, lugar aberto)", s0["motor"]["mundo"]["moderno"] and s0["sistema"]["lugar"] == "aberto", s0["sistema"])
    check("campo: paisagem verdejante e música sem camada de combate",
          s0["motor"]["mundo"]["paisagem"] == "verdejante" and s0["motor"]["mundo"]["alvos"]["combate"] < 0.05, (s0["motor"]["mundo"]["paisagem"], s0["motor"]["mundo"]["alvos"]))
    melodia_calma = s0["motor"]["mundo"]["alvos"]["melodia"]
    antes = tocados(pg)
    andar(pg, 2.2)
    dep = tocados(pg)
    check("passos na grama tocam ao andar", dep.get("passo:grama", 0) > antes.get("passo:grama", 0), {k: v for k, v in dep.items() if k.startswith("passo")})

    # ---------- Combate: a música ganha tensão e combate, e volta ----------
    ids = [pg.evaluate("window.__mer.spawnWild('rasteiro', 8, 6)") for _ in range(3)]
    for i in ids:
        pg.evaluate(f"window.__mer.hitWild({i}, 1)")
    luta = esperar(lambda: (lambda s: s if s["motor"]["mundo"]["alvos"]["combate"] > 0.3 else None)(som(pg)), 10)
    s1 = som(pg)
    check("entrar em combate sobe o perigo e liga a camada de combate",
          luta is not None and s1["sistema"]["perigo"] >= 0.55 and s1["motor"]["mundo"]["alvos"]["combate"] > 0.3 and s1["motor"]["mundo"]["alvos"]["tensao"] > 0.5,
          (s1["sistema"]["perigo"], s1["motor"]["mundo"]["alvos"]))
    check("em combate a melodia calma recua", s1["motor"]["mundo"]["alvos"]["melodia"] < melodia_calma, (melodia_calma, s1["motor"]["mundo"]["alvos"]["melodia"]))
    t1 = tocados(pg)
    check("selvagens chamam ao ser atacados (dor ou alerta)", t1.get("criatura:dor", 0) + t1.get("criatura:alerta", 0) + t1.get("criatura:ataque", 0) > 0,
          {k: v for k, v in t1.items() if k.startswith("criatura")})
    pg.screenshot(path=str(OUT / "b_combate.png"))
    for i in ids:
        pg.evaluate(f"window.__mer.hitWild({i}, 999999)")
    time.sleep(0.8)
    t2 = tocados(pg)
    check("selvagem que cai dá o chamado de desmaio", t2.get("criatura:desmaio", 0) > t1.get("criatura:desmaio", 0), t2.get("criatura:desmaio", 0))
    pg.evaluate("window.__mer.clearWilds()")
    volta = esperar(lambda: (lambda s: s if s["motor"]["mundo"]["alvos"]["combate"] < 0.05 and s["motor"]["mundo"]["alvos"]["tensao"] < 0.1 else None)(som(pg)), 20, 0.5)
    s2 = som(pg)
    check("fim da luta: combate e tensão saem e a melodia volta",
          volta is not None and s2["motor"]["mundo"]["alvos"]["melodia"] > 0.5, (s2["sistema"]["perigo"], s2["motor"]["mundo"]["alvos"]))
    camadas = s2["motor"]["mundo"]["camadas"]
    check("as camadas tocando seguem os alvos (combate em silêncio de novo)", camadas and camadas["combate"] < 0.15, camadas)

    # ---------- Pântano: ambiente, música e passo na lama ----------
    # Longe da arena da Brumagoa (420, -142): andar até ela acorda a chefe e o tema vira o do chefe.
    tp(pg, 420, -95, 0.6)
    pant = esperar(lambda: (lambda s: s if s["motor"]["mundo"]["paisagem"] == "pantano" and s["motor"]["mundo"]["tema"] == "pantano" else None)(som(pg)), 8)
    s3 = som(pg)
    check("entrar no pântano troca o ambiente e o tema", pant is not None, (s3["motor"]["mundo"]["paisagem"], s3["motor"]["mundo"]["tema"], s3["motor"]["mundo"]["estado"]["bioma"]))
    leito = esperar(lambda: any(k.replace("leito:", "").startswith("pantano") for k in som(pg)["motor"]["mundo"]["leitosEmCache"]), 8)
    check("leito de ambiente do pântano renderizado", leito, som(pg)["motor"]["mundo"]["leitosEmCache"])
    check("vento do pântano quase ausente", s3["sistema"]["vento"] < 0.35, s3["sistema"]["vento"])
    antes = tocados(pg)
    andar(pg, 2.2)
    dep = tocados(pg)
    lama = dep.get("passo:lama", 0) - antes.get("passo:lama", 0)
    agua = dep.get("passo:aguaRasa", 0) - antes.get("passo:aguaRasa", 0)
    check("passos no pântano soam em lama (ou água rasa)", lama + agua > 0, {k: v for k, v in dep.items() if k.startswith("passo")})
    pg.screenshot(path=str(OUT / "c_pantano.png"))

    # ---------- Chuva no pântano ----------
    pg.evaluate("window.__mer.world({weather: 'chuva'})"); time.sleep(0.6)
    check("chuva liga a camada de chuva", som(pg)["sistema"]["chuva"] == 1, som(pg)["sistema"])

    # ---------- Masmorra: caverna, passo em pedra e descoberta ----------
    # O MAPA liga a entrada real das masmorras; aqui o espaço é posto direto no estado que o som lê (jogo.espacoAtual).
    marc0 = len(som(pg)["sistema"]["marcadores"])
    pg.evaluate("window.__mer.espacoSom({tipo: 'masmorra', id: 'fornoAntigo'})")
    cav = esperar(lambda: (lambda s: s if s["motor"]["mundo"]["paisagem"] == "caverna" and s["motor"]["mundo"]["tema"] == "caverna" else None)(som(pg)), 8)
    s4 = som(pg)
    check("entrar numa masmorra troca para o ambiente e o tema de caverna", cav is not None and s4["sistema"]["lugar"] == "masmorra", (s4["motor"]["mundo"]["paisagem"], s4["motor"]["mundo"]["tema"]))
    check("dentro da masmorra não chove nem venta", s4["sistema"]["chuva"] == 0 and s4["sistema"]["vento"] == 0, s4["sistema"])
    check("entrar na masmorra dá o marcador de descoberta", "descoberta" in s4["sistema"]["marcadores"][marc0:], s4["sistema"]["marcadores"])
    antes = tocados(pg)
    andar(pg, 1.6)
    check("passos de pedra na masmorra", tocados(pg).get("passo:pedra", 0) > antes.get("passo:pedra", 0))
    pg.evaluate("window.__mer.espacoSom({tipo: 'casa', id: 'vale-0'})"); time.sleep(0.5)
    check("dentro de casa o lugar é interior", som(pg)["sistema"]["lugar"] == "interior")
    pg.evaluate("window.__mer.espacoSom(null)")
    fora = esperar(lambda: som(pg)["motor"]["mundo"]["paisagem"] == "pantano", 6)
    check("sair do espaço devolve o ambiente do pântano", fora, som(pg)["motor"]["mundo"]["paisagem"])
    pg.evaluate("window.__mer.world({weather: 'limpo'})")

    # ---------- Combate 2.0 ----------
    wid = pg.evaluate("window.__mer.spawnWild('rasteiro', 8, 5)"); time.sleep(0.4)
    ev0 = som(pg)["sistema"]["eventos"]
    pg.evaluate(f"""window.__mer.combate2([
      {{ tipo: 'golpe', ator: {{ lado: 'heroi', id: 0 }}, corrente: 'leve', nome: 'Corte', pesado: false, fim: false }},
      {{ tipo: 'aviso', origem: {{ lado: 'selvagem', id: {wid} }}, golpe: 'mordida', ms: 600, defesa: 'aparavel' }},
    ])""")
    time.sleep(0.25)
    pg.evaluate(f"""window.__mer.combate2([
      {{ tipo: 'aparoPerfeito', defensor: {{ lado: 'heroi', id: 0 }}, atacante: {{ lado: 'selvagem', id: {wid} }} }},
      {{ tipo: 'cameraLenta', fator: 0.3, ms: 500 }},
    ])""")
    time.sleep(0.1)
    duck = som(pg)["motor"]["ducking"]
    time.sleep(0.25)
    pg.evaluate(f"""window.__mer.combate2([
      {{ tipo: 'esquivaPerfeita', defensor: {{ lado: 'heroi', id: 0 }}, atacante: {{ lado: 'selvagem', id: {wid} }} }},
      {{ tipo: 'golpe', ator: {{ lado: 'heroi', id: 0 }}, corrente: 'pesado', nome: 'Pancada', pesado: true, fim: true }},
      {{ tipo: 'reacao', reacao: 'vapor', alvo: {{ lado: 'selvagem', id: {wid} }}, x: 0, z: 0, raio: 3 }},
    ])""")
    time.sleep(0.4)
    t3 = tocados(pg)
    s5 = som(pg)
    nomes = ["combate2:golpeLeve", "combate2:avisoAparavel", "combate2:aparoPerfeito", "combate2:esquivaPerfeita", "combate2:golpePesado", "combate2:reacao"]
    check("Combate 2.0: golpe, aviso, aparo perfeito, esquiva perfeita e reação tocam", all(t3.get(n, 0) > 0 for n in nomes), {n: t3.get(n, 0) for n in nomes})
    check("reação toca os timbres dos dois elementos (fogo e água)", t3.get("elemento:fogo", 0) > 0 and t3.get("elemento:agua", 0) > 0)
    check("aparo perfeito e câmera lenta abaixam a música", "golpePesado" in duck, duck)
    check("o sistema contou os eventos do Combate 2.0", s5["sistema"]["eventos"] - ev0 >= 7, s5["sistema"]["eventos"] - ev0)
    pg.evaluate("window.__mer.clearWilds()")

    # ---------- Fala de morador (API do CONTEÚDO) ----------
    f = pg.evaluate("window.__mer.falar('moleiro', 'Bom dia! Quer farinha fresca?')")
    time.sleep(0.15)
    check("audio.voz.say fala no jogo (sílabas, duração, audível)", f["audivel"] and len(f["silabas"]) >= 5 and 0.3 < f["duracao"] <= 4, f)
    check("a fala abaixa música e ambiente", "fala" in som(pg)["motor"]["ducking"], som(pg)["motor"]["ducking"])

    # ---------- Chefe: tema, fase e vitória ----------
    pg.evaluate("window.__mer.boss('guardiaoVale', 0)"); time.sleep(1.0)
    chefe = esperar(lambda: (lambda s: s if s["motor"]["mundo"]["tema"] == "chefe" else None)(som(pg)), 6)
    s6 = som(pg)
    check("luta de chefe: tema do chefe e camada chefe", chefe is not None and s6["motor"]["mundo"]["alvos"]["chefe"] > 0.9, (s6["motor"]["mundo"]["tema"], s6["motor"]["mundo"]["alvos"]))
    pg.screenshot(path=str(OUT / "d_chefe.png"))
    bw = next((w for w in st(pg)["wilds"] if w["boss"]), None)
    if bw:
        pg.evaluate(f"window.__mer.hitWild({bw['id']}, {int(bw['maxHp'] * 0.55)})"); time.sleep(1.2)
    fase = esperar(lambda: "faseChefe" in som(pg)["sistema"]["marcadores"], 5)
    check("mudar de fase do chefe dá o marcador de fase", fase, som(pg)["sistema"]["marcadores"])
    # O chefe fica imune enquanto ruge na troca de fase (uns 2 s): bate de novo até cair.
    def golpe_final():
        bw = next((w for w in st(pg)["wilds"] if w["boss"]), None)
        if bw:
            pg.evaluate(f"window.__mer.hitWild({bw['id']}, 999999)")
        return "vitoria" in som(pg)["sistema"]["marcadores"]
    esperar(golpe_final, 8, 0.5)
    vit = esperar(lambda: "vitoria" in som(pg)["sistema"]["marcadores"], 6)
    check("vencer o chefe dá o marcador de vitória", vit, som(pg)["sistema"]["marcadores"])
    volta = esperar(lambda: som(pg)["motor"]["mundo"]["tema"] != "chefe", 8)
    check("depois da vitória o tema do lugar volta", volta, som(pg)["motor"]["mundo"]["tema"])
    pg.screenshot(path=str(OUT / "e_vitoria.png"))

    # ---------- Orçamento e erros ----------
    s7 = som(pg)["motor"]
    check("vozes e efeitos dentro do limite", s7["vozes"] <= 8 and s7["efeitos"] <= 24, (s7["vozes"], s7["efeitos"]))
    check("nenhum sistema desligado por erro", pg.evaluate("window.__mer.state().mode") == "playing" and not [e for e in errs if "Sistema" in e], errs[:3])
    check("jogo sem erros de página com o som ligado", not errs, errs[:3])
    b.close()

fim(OUT)
