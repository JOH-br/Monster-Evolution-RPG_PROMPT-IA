"""Smoke das telas das fases 36 a 38 (aparência, receitas, lore, moradores, companheiro, desafios e placar).

Uso: python -I smoke_conteudo.py <endereço do servidor de desenvolvimento> <pasta das capturas>
A página de teste é telas-v4.html (só existe no servidor de desenvolvimento: npx vite --port 5206 --strictPort).
Chrome sempre headless e sem trava real do ponteiro.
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
def _nolock_patch():
    from playwright.sync_api import Browser as _B, BrowserContext as _C
    if getattr(_B, '_nolock', False):
        return
    _np, _nc, _cp = _B.new_page, _B.new_context, _C.new_page
    def new_context(self, *a, **k):
        c = _nc(self, *a, **k); c.add_init_script(_NOLOCK_JS); return c
    def new_page(self, *a, **k):
        p = _np(self, *a, **k); p.add_init_script(_NOLOCK_JS); return p
    _B.new_context, _B.new_page, _B._nolock = new_context, new_page, True
_nolock_patch()
# --- fim

BASE = sys.argv[1].rstrip('/'); OUT = Path(sys.argv[2]); OUT.mkdir(parents=True, exist_ok=True)
URL = BASE + '/telas-v4.html'
sys.stdout.reconfigure(encoding="utf-8")
results = []
def check(name, ok, detail=""):
    results.append((name, bool(ok)))
    print(("PASS " if ok else "FAIL ") + name + (f"  [{str(detail)[:300]}]" if detail != "" else ""), flush=True)

def est(pg):
    return pg.evaluate("window.__telas.estado()")

def abrir(pg, k):
    pg.evaluate(f"window.__telas.abrir('{k}')")
    time.sleep(0.2)

with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", headless=True)
    pg = b.new_page(viewport={"width": 1280, "height": 800})
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    pg.goto(URL)
    pg.wait_for_function("!!window.__telas", timeout=30000)

    # ---------- Aparência ----------
    abrir(pg, 'aparencia')
    check("editor de aparência abre", pg.is_visible(".aparencia-screen"))
    pg.click("[data-zona=cabeca]"); pg.click(".ap-swatch >> nth=3")
    pix = pg.evaluate("""(() => { const c = document.querySelector('.ap-preview'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++; return n; })()""")
    check("prévia 2D desenhada", pix > 5000, pix)
    pg.click("[data-tab=padrao]")
    check("padrão preso por conquista fica travado (degradê)", pg.is_disabled("[data-padrao=degrade]"))
    pg.click("[data-padrao=escamas]")
    pg.click("[data-tab=acessorios]")
    pg.click("[data-acessorio=coroaFolhas]")
    check("acessório sem a conquista fica travado", pg.locator(".ap-slot button[disabled]").count() > 5, pg.locator(".ap-slot button[disabled]").count())
    pg.screenshot(path=str(OUT / "c1_aparencia.png"))
    pg.click("[data-action=salvar-aparencia]")
    ap = est(pg)["aparencia"]
    check("salvar guarda cor, padrão e acessório", ap and ap["padrao"] == "escamas" and ap["acessorios"].get("cabeca") == "coroaFolhas" and "cabeca" in ap["cores"], ap)
    pg.click("[data-action=restaurar-aparencia]"); pg.click("[data-action=salvar-aparencia]")
    check("restaurar e salvar volta ao original (null)", est(pg)["aparencia"] is None)

    # ---------- Receitas ----------
    pg.evaluate("window.__telas.estacao('fogueira')")
    abrir(pg, 'receitas')
    check("livro de receitas abre na fogueira", pg.is_visible(".receitas-screen") and "Fogueira" in pg.inner_text(".rec-station"))
    check("receita desconhecida mostra onde aprender", pg.locator(".v4-card.locked[data-receita]").count() > 0)
    pg.click("[data-receita-cozinhar=espetoFruta]")
    e = est(pg)
    check("cozinhar de verdade (espetinho)", e["cozinhados"] == 1 and "pronto" in pg.inner_text(".receitas-screen .v4-msg"), e["cozinhados"])
    pg.click("[data-tab=caldeirao]")
    check("no caldeirão, longe dele, o botão fica travado", pg.is_disabled("[data-receita-cozinhar=pocaoBrasa]") if pg.locator("[data-receita-cozinhar=pocaoBrasa]").count() else False)
    pg.screenshot(path=str(OUT / "c2_receitas.png"))

    # ---------- Lore ----------
    abrir(pg, 'lore')
    abertas = pg.locator(".lore-page:not(.locked)").count()
    check("diário mostra páginas abertas", abertas >= 1, abertas)
    pg.click("[data-capitulo=masmorras]")
    check("página de masmorra aberta pelo evento", pg.locator(".lore-page[data-lore='masmorra:porta']:not(.locked)").count() == 1)
    check("páginas fechadas mostram pista", pg.locator(".lore-page.locked").count() >= 1)
    pg.screenshot(path=str(OUT / "c3_lore.png"))

    # ---------- Moradores ----------
    pg.evaluate("window.__telas.perto('guia')")
    abrir(pg, 'moradores')
    check("histórias abertas pelos corações", pg.locator(".mor-story:not(.locked)").count() == 2, pg.locator(".mor-story:not(.locked)").count())
    antes = est(pg)["afinidade"].get("guia", 0)
    pg.click("[data-presente=frutaDoce]")
    depois = est(pg)["afinidade"].get("guia", 0)
    check("presente muda a afinidade", depois != antes, (antes, depois))
    check("um presente por dia", pg.locator("[data-presente]").count() == 0)
    pg.screenshot(path=str(OUT / "c4_moradores.png"))

    # ---------- Companheiro ----------
    abrir(pg, 'companheiro')
    check("companheiro atual aparece", pg.locator("[data-companheiro]").count() == 1)
    pg.fill("[data-action=nome-companheiro]", "Tufo"); pg.click("[data-action=renomear]")
    check("renomear", est(pg)["companheiro"]["nome"] == "Tufo")
    pg.click("[data-action=dispensar]")
    check("mandar para casa", est(pg)["companheiro"] is None and est(pg)["ajudados"] == 2)
    pg.click("[data-ajudado] [data-action=convidar] >> nth=0")
    check("chamar de novo (só um por vez)", est(pg)["companheiro"] is not None and est(pg)["ajudados"] == 1)
    pg.screenshot(path=str(OUT / "c5_companheiro.png"))

    # ---------- Desafios ----------
    abrir(pg, 'fim')
    check("desafio da semana com regra e ondas", pg.locator(".fim-rule").count() == 3 and pg.locator(".fim-waves > div").count() == 5)
    pg.click("[data-action=iniciar-desafio]")
    check("segunda tentativa é treino", any(x.endswith(":treino") for x in est(pg)["log"]), est(pg)["log"])
    check("placar da semana lista os recordes", pg.locator(".fim-screen .placar-list li").count() == 3)
    pg.screenshot(path=str(OUT / "c6_semana.png"))
    pg.click("[data-tab=chefes]")
    check("corrida de chefes travada até vencer todos", pg.is_disabled("[data-action=iniciar-corrida]"))
    pg.click("[data-tab=semFim]")
    check("Fenda sem fim mostra o recorde", "andar 13" in pg.inner_text(".fim-screen .v4-body"))
    pg.click("[data-tab=bestiario]")
    w0 = est(pg)["wallet"]
    n = pg.locator("[data-action=resgatar-marco]").count()
    pg.click("[data-action=resgatar-marco] >> nth=0")
    check("resgatar marco do bestiário paga", est(pg)["wallet"] > w0 and pg.locator("[data-action=resgatar-marco]").count() <= n, (w0, est(pg)["wallet"]))
    pg.screenshot(path=str(OUT / "c7_bestiario.png"))

    # ---------- Placar ----------
    abrir(pg, 'placar')
    pg.click(".placar-screen [data-tab=chefes]")
    check("placar local da corrida", pg.locator(".placar-screen .placar-list li").count() == 1)
    pg.screenshot(path=str(OUT / "c8_placar.png"))

    # ---------- Celular ----------
    pg.set_viewport_size({"width": 390, "height": 844})
    for k in ["aparencia", "fim", "moradores"]:
        abrir(pg, k)
        sw = pg.evaluate("document.documentElement.scrollWidth")
        check(f"{k} cabe no celular", sw <= 392, sw)
        pg.screenshot(path=str(OUT / f"c9_celular_{k}.png"))

    check("sem erros no console", not errs, errs[:3])
    b.close()

bad = [n for n, ok in results if not ok]
print(f"\n{len(results) - len(bad)}/{len(results)} PASS")
sys.exit(1 if bad else 0)
