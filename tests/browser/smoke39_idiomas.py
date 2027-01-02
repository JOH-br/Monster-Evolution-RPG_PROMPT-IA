"""Fase 39 (mais gente jogando) dentro do jogo, no build de teste, pela API window.__mer.

O que ele confere:
- primeira vez com o navegador em espanhol: o jogo abre em espanhol (língua do sistema);
- trocar o idioma nas Configurações muda a tela na hora, sem recarregar (título, Configurações,
  eclosão, pausa, tela de slots), em inglês e espanhol; a escolha fica salva depois de recarregar;
- modo de daltonismo muda as cores das barras (variáveis --cor-*);
- legenda de som: um aviso de golpe do Combate 2.0 toca no motor de som e a legenda aparece;
- aviso de versão sem rede (o aparelho tinha aberto uma versão mais velha);
- exportar o save para um arquivo .json e importar de volta em outro slot; um arquivo ruim mostra
  o motivo; importar em cima de um slot ocupado pergunta antes;
- celular em pé (390 px): textos longos em inglês e espanhol não saem da tela; os botões de toque
  são arrastados e o lugar fica salvo;
- PWA: com o service worker ligado (?sw=1), o jogo abre de novo SEM rede (context.set_offline).

Uso: python -I smoke39_idiomas.py <url do build de teste> <pasta de saída>
"""
import json
import os
import sys
import time
from pathlib import Path

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mer_comum import check, fim, lancar  # noqa: E402  (injeta NOLOCK_JS em toda página)
from playwright.sync_api import sync_playwright  # noqa: E402

URL = sys.argv[1]
OUT = Path(sys.argv[2])
OUT.mkdir(parents=True, exist_ok=True)
I18N = Path(__file__).resolve().parents[2] / 'src' / 'i18n'

_cache = {}


def tx(lang, chave, **params):
    """O texto de uma chave direto do arquivo de tradução (o que a tela TEM de mostrar)."""
    area, *resto = chave.split('.')
    if (lang, area) not in _cache:
        _cache[(lang, area)] = json.loads((I18N / lang / f'{area}.json').read_text(encoding='utf-8'))
    v = _cache[(lang, area)]
    for p in resto:
        v = v[p]
    for k, x in params.items():
        v = v.replace('{' + k + '}', str(x))
    return v


def estado(page):
    return page.evaluate('window.__mer.acesso.estado()')


def esperar(cond, segundos=6.0):
    fim_ = time.time() + segundos
    while time.time() < fim_:
        try:
            if cond():
                return True
        except Exception:
            pass
        time.sleep(0.1)
    return False


def titulo(page, url=URL):
    page.goto(url)
    page.wait_for_function("window.__mer && window.__mer.state().mode === 'title'", timeout=60000)
    time.sleep(0.3)


def texto(page, sel):
    return page.inner_text(sel).strip()


def novo_jogo(page):
    page.click('[data-action=novo-jogo]')
    page.wait_for_selector('.core-screen:not(.hidden)')
    page.click('.core-card[data-core=rubro]')
    page.wait_for_selector('.hatch-screen:not(.hidden)')


def comecar(page):
    page.click('[data-action=comecar]')
    page.wait_for_function("window.__mer.state().mode === 'playing'", timeout=15000)
    time.sleep(0.5)


def pausar(page):
    page.evaluate('document.exitPointerLock()')
    time.sleep(0.2)
    if page.evaluate('window.__mer.state().mode') == 'playing':
        page.keyboard.press('Escape')
    page.wait_for_selector('.pause-screen:not(.hidden)', timeout=5000)


def sem_estouro(page):
    """Elementos visíveis com texto que passa da largura da tela ou é cortado dentro do botão."""
    return page.evaluate("""() => {
      const W = document.documentElement.clientWidth;
      const ruins = [];
      for (const e of document.querySelectorAll('button, .field-label, h2, h3, .hint, .btn, .legenda, .slot-msg, .toast')) {
        const r = e.getBoundingClientRect();
        if (!r.width || getComputedStyle(e).visibility === 'hidden') continue;
        if (r.right > W + 1 || r.left < -1) ruins.push(['fora', e.textContent.trim().slice(0, 40), Math.round(r.left), Math.round(r.right)]);
        else if (e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflowX !== 'auto') ruins.push(['cortado', e.textContent.trim().slice(0, 40), e.scrollWidth, e.clientWidth]);
      }
      return ruins;
    }""")


def desktop(p):
    browser = lancar(p)
    # Navegador em espanhol e um aparelho que já tinha aberto a versão 3 do jogo.
    ctx = browser.new_context(viewport={'width': 1280, 'height': 720}, locale='es-ES', accept_downloads=True)
    ctx.add_init_script("if (!sessionStorage.getItem('s39')) { sessionStorage.setItem('s39', '1'); localStorage.setItem('mer.versao.vista', '3.0.0'); }")
    page = ctx.new_page()
    erros = []
    page.on('pageerror', lambda e: erros.append(str(e)))
    titulo(page)

    # ---------- língua do sistema na primeira vez ----------
    e = estado(page)
    check('primeira vez: abre na língua do navegador (es)', e['idioma'] == 'es' and e['lang'] == 'es', e)
    check('título em espanhol', texto(page, '[data-action=novo-jogo]') == tx('es', 'interface.titleScreen.fixo.novo_jogo'), texto(page, '[data-action=novo-jogo]'))
    versao = e['versao']
    aviso = esperar(lambda: tx('es', 'interface.pwa.atualizado', versao=versao) in page.inner_text('#ui'), 5)
    check('aviso de versão nova sem rede (versão do pacote vs. a última aberta)', aviso, versao)
    page.screenshot(path=str(OUT / 'a1_titulo_es.png'))

    # ---------- troca ao vivo nas Configurações ----------
    page.click('[data-action=configuracoes]')
    page.wait_for_selector('.settings-screen:not(.hidden)')
    check('Configurações em espanhol', texto(page, '#settings-title') == tx('es', 'interface.settingsPanel.fixo.configuracoes'))
    nomes = page.eval_on_selector_all('[data-field=idioma] button', 'bs => bs.map((b) => b.textContent)')
    check('seletor de idioma com o nome de cada língua nela mesma', nomes == ['Português (Brasil)', 'English', 'Español'], nomes)
    page.click('[data-field=idioma] button[data-value=en]')
    trocou = esperar(lambda: texto(page, '#settings-title') == tx('en', 'interface.settingsPanel.fixo.configuracoes'), 5)
    e = estado(page)
    check('inglês na hora, sem recarregar (título do painel e rótulos)', trocou and e['idioma'] == 'en' and e['trocasDeIdioma'] >= 1, e)
    rot = page.inner_text('.settings-screen')
    check('rótulos das opções redesenhados em inglês', tx('en', 'interface.settingsPanel.acesso.daltonismo') in rot and tx('en', 'interface.settingsPanel.acesso.legendas') in rot)
    check('o atributo lang da página acompanha', page.evaluate('document.documentElement.lang') == 'en')

    # ---------- daltonismo ----------
    cor_normal = estado(page)['corVida']
    page.click('[data-field=daltonismo] button[data-value=deuteranopia]')
    time.sleep(0.2)
    e = estado(page)
    check('deuteranopia troca as cores das barras (--cor-vida)', e['daltonismo'] == 'deuteranopia' and e['corVida'] and e['corVida'] != cor_normal, (cor_normal, e['corVida']))
    check('o modo fica marcado na página', page.evaluate('document.documentElement.dataset.daltonismo') == 'deuteranopia')
    page.click('label[for=legendas]')
    time.sleep(0.1)
    check('legendas ligadas pela chave das Configurações', estado(page)['legendasLigadas'] is True)
    page.screenshot(path=str(OUT / 'a2_config_en.png'), full_page=True)
    page.click('.settings-screen [data-action=fechar]')
    time.sleep(0.2)
    check('título já em inglês ao voltar', texto(page, '[data-action=novo-jogo]') == tx('en', 'interface.titleScreen.fixo.novo_jogo'))

    # ---------- jogo em inglês: eclosão, HUD, legenda ----------
    novo_jogo(page)
    check('eclosão em inglês', texto(page, '[data-action=comecar]') == tx('en', 'interface.hatchScreen.fixo.comecar'), texto(page, '[data-action=comecar]'))
    comecar(page)
    wid = page.evaluate("window.__mer.spawnWild('rasteiro', 3, 6)")
    time.sleep(0.4)
    page.evaluate(f"""window.__mer.combate2([
      {{ tipo: 'aviso', origem: {{ lado: 'selvagem', id: {wid} }}, golpe: 'mordida', ms: 600, defesa: 'aparavel' }},
    ])""")
    viu = esperar(lambda: any(tx('en', 'interface.legendas.avisoAparavel') in x for x in estado(page)['legendas']), 3)
    e = estado(page)
    check('legenda do aviso de golpe aparece quando o som toca (barramento do motor de som)', viu, e['legendas'])
    page.screenshot(path=str(OUT / 'a3_legenda_en.png'))
    papeis = lambda: page.evaluate("[...document.querySelectorAll('.npc-tag small')].map((e) => e.textContent).join('|')")
    check('placas dos moradores no mundo em inglês (montadas quando o jogo abriu em espanhol)', tx('en', 'moradores.npcs.ferreiro.role') in papeis(), papeis()[:120])
    page.evaluate("window.__mer.acesso.som({ tipo: 'marcador', kind: 'vitoria' })")
    esperar(lambda: len(estado(page)['legendas']) >= 2, 2)
    check('legenda de vitória junto, no máximo três', 2 <= len(estado(page)['legendas']) <= 3, estado(page)['legendas'])
    check('a vibração registrou o aviso (controle/celular)', 'aviso' in e['vibracoes'], e['vibracoes'])
    page.evaluate('window.__mer.clearWilds()')

    # ---------- espanhol no meio do jogo ----------
    pausar(page)
    check('pausa em inglês', texto(page, '.pause-screen [data-action=retomar]') == tx('en', 'interface.pauseMenu.fixo.retomar'))
    page.evaluate("window.__mer.acesso.som({ tipo: 'marcador', kind: 'descoberta' })")
    time.sleep(0.3)
    check('na pausa a legenda não cobre o menu', estado(page)['legendas'] == [], estado(page)['legendas'])
    page.evaluate("window.__mer.acesso.idioma('es')")
    mudou = esperar(lambda: texto(page, '.pause-screen [data-action=retomar]') == tx('es', 'interface.pauseMenu.fixo.retomar'), 5)
    check('pausa vira espanhol na hora (menu aberto)', mudou, texto(page, '.pause-screen [data-action=retomar]'))
    nv = tx('es', 'interface.hud.setMonster.nv', level='').strip()
    nivel = lambda: page.evaluate("document.querySelector('.hud-level')?.textContent ?? ''")
    check('HUD em espanhol (nível), mesmo com o jogo pausado', esperar(lambda: nivel().startswith(nv), 3), nivel())
    check('placas dos moradores viram espanhol na troca', esperar(lambda: tx('es', 'moradores.npcs.ferreiro.role') in papeis(), 3), papeis()[:120])
    page.screenshot(path=str(OUT / 'a4_pausa_es.png'))
    page.evaluate('window.__mer.save()')
    page.click('.pause-screen [data-action=sair]')
    page.wait_for_function("window.__mer.state().mode === 'title'")
    time.sleep(0.3)

    # ---------- exportar e importar o save por arquivo ----------
    page.click('[data-action=slots]')
    page.wait_for_selector('.slot-screen:not(.hidden)')
    check('tela de slots em espanhol', texto(page, '#slot-title') == tx('es', 'interface.slotScreen.fixo.slots_save'))
    with page.expect_download() as dl:
        page.click('.slot-card[data-slot="1"] [data-action=exportar-slot]')
    arq = OUT / 'save_slot1.json'
    dl.value.save_as(str(arq))
    dados = json.loads(arq.read_text(encoding='utf-8'))
    check('save exportado para um arquivo .json', dl.value.suggested_filename.endswith('.json') and dados.get('game') == 'monster-evolution', dl.value.suggested_filename)

    def importar(slot, caminho):
        with page.expect_file_chooser() as fc:
            page.click(f'.slot-card[data-slot="{slot}"] [data-action=importar-slot]')
        fc.value.set_files(str(caminho))
        time.sleep(0.5)

    importar(2, arq)
    check('importado no slot 2 pelo arquivo', texto(page, '.slot-msg') == tx('es', 'interface.slotScreen.finishImport.save_importado_slot', importTarget=2), texto(page, '.slot-msg'))
    check('slot 2 agora tem o monstro', page.locator('.slot-card[data-slot="2"] [data-action=jogar-slot]').count() == 1)
    ruim = OUT / 'nao_e_save.json'
    ruim.write_text('{"lista": [1, 2, 3]}', encoding='utf-8')
    importar(3, ruim)
    check('arquivo de outro programa: motivo claro', texto(page, '.slot-msg') == tx('es', 'interface.slotScreen.importar.outroJogo'), texto(page, '.slot-msg'))
    check('mensagem de erro com destaque', page.locator('.slot-msg.slot-erro').count() == 1)
    quebrado = OUT / 'quebrado.json'
    quebrado.write_text('{"game": "monster-evolution", "version": 2, ', encoding='utf-8')
    importar(3, quebrado)
    check('JSON quebrado: motivo claro', texto(page, '.slot-msg') == tx('es', 'interface.slotScreen.importar.naoJson'), texto(page, '.slot-msg'))
    futuro = dict(dados, version=99)
    fut = OUT / 'futuro.json'
    fut.write_text(json.dumps(futuro), encoding='utf-8')
    importar(3, fut)
    check('save de versão mais nova: pede para atualizar', texto(page, '.slot-msg') == tx('es', 'interface.slotScreen.importar.versaoNova'), texto(page, '.slot-msg'))
    check('slot 3 continua vazio depois dos arquivos ruins', page.locator('.slot-card[data-slot="3"] [data-action=jogar-slot]').count() == 0)
    importar(1, arq)
    pergunta = page.locator('[data-action=confirmar-importacao]').count() == 1
    check('slot ocupado: pergunta antes de trocar', pergunta, texto(page, '.slot-msg'))
    page.screenshot(path=str(OUT / 'a5_slots_es.png'))
    if pergunta:
        page.click('[data-action=confirmar-importacao]')
        time.sleep(0.3)
        check('confirmado: importado no slot 1', texto(page, '.slot-msg') == tx('es', 'interface.slotScreen.finishImport.save_importado_slot', importTarget=1))

    # ---------- a escolha fica salva ----------
    page.reload()
    page.wait_for_function("window.__mer && window.__mer.state().mode === 'title'", timeout=60000)
    e = estado(page)
    check('depois de recarregar: espanhol e deuteranopia continuam', e['idioma'] == 'es' and e['daltonismo'] == 'deuteranopia', e)
    check('aviso de versão só uma vez', tx('es', 'interface.pwa.atualizado', versao=versao) not in page.inner_text('#ui'))
    check('sem erros na página', not erros, erros[:3])
    ctx.close()
    browser.close()


def celular(p):
    browser = lancar(p)
    for lang, loc in (('en', 'en-US'), ('es', 'es-MX')):
        ctx = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True, locale=loc)
        page = ctx.new_page()
        titulo(page)
        check(f'390px {lang}: abre na língua do celular', estado(page)['idioma'] == lang)
        page.screenshot(path=str(OUT / f'b1_titulo_390_{lang}.png'))
        ruins = sem_estouro(page)
        check(f'390px {lang}: título sem texto cortado ou fora da tela', not ruins, ruins[:4])
        page.tap('[data-action=configuracoes]')
        page.wait_for_selector('.settings-screen:not(.hidden)')
        time.sleep(0.3)
        # O painel rola por dentro: uma foto por trecho (áudio, interface, acessibilidade, toque).
        for i, sel in enumerate(('[data-field=saida-som]', '[data-field=idioma]', '[data-field=daltonismo]', '[data-action=organizar-toque]')):
            page.eval_on_selector(sel, 'e => e.scrollIntoView({ block: "center" })')
            time.sleep(0.15)
            page.screenshot(path=str(OUT / f'b2_config_390_{lang}_{i}.png'))
        ruins = sem_estouro(page)
        check(f'390px {lang}: Configurações sem texto cortado ou fora da tela', not ruins, ruins[:4])
        # Tela de slots: as mensagens mais longas (erro de importação).
        page.tap('.settings-screen [data-action=fechar]')
        page.tap('[data-action=slots]')
        page.wait_for_selector('.slot-screen:not(.hidden)')
        page.evaluate("window.__mer.importSave(3, '{\"game\":\"monster-evolution\",\"version\":99,\"session\":{}}')")
        time.sleep(0.2)
        page.screenshot(path=str(OUT / f'b3_slots_390_{lang}.png'), full_page=True)
        ruins = sem_estouro(page)
        check(f'390px {lang}: slots e mensagem de erro cabem', not ruins and tx(lang, 'interface.slotScreen.importar.versaoNova') == texto(page, '.slot-msg'), ruins[:4])
        page.tap('[data-action=voltar-slots]')
        if lang == 'es':
            ctx.close()
            continue

        # ---------- botões de toque arrastáveis (no jogo, em pé) ----------
        novo_jogo(page)
        page.tap('[data-action=comecar]')
        page.wait_for_function("window.__mer.state().mode === 'playing'", timeout=15000)
        time.sleep(0.6)
        page.screenshot(path=str(OUT / 'b4_jogo_390_en.png'))
        antes = page.eval_on_selector('.tc-jump', 'b => { const r = b.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }')
        page.evaluate("window.__mer.acesso.arrumarToque()")
        page.wait_for_selector('.touch-controls.tc-arranjo .tc-arranjo-barra')
        check('modo de arrumar: barra com Pronto/Cancelar/Padrão', page.locator('.tc-arranjo-barra [data-action=toque-pronto]').count() == 1)
        # Arrasta o botão de pular para o meio da tela (ponteiro de verdade, pelo CDP do Chrome).
        alvo = (195, 520)
        page.mouse.move(antes[0], antes[1])
        page.mouse.down()
        for i in range(1, 9):
            page.mouse.move(antes[0] + (alvo[0] - antes[0]) * i / 8, antes[1] + (alvo[1] - antes[1]) * i / 8)
            time.sleep(0.03)
        page.mouse.up()
        time.sleep(0.2)
        page.screenshot(path=str(OUT / 'b5_arrumar_390_en.png'))
        ruins = sem_estouro(page)
        check('390px: barra de arrumar cabe na tela', not ruins, ruins[:4])
        page.click('[data-action=toque-pronto]')
        time.sleep(0.3)
        e = estado(page)
        pos = e['touchLayout'].get('tc-jump')
        check('arrastar salvou o lugar do botão de pular', pos and abs(pos['x'] - 0.5) < 0.06 and abs(pos['y'] - 520 / 844) < 0.06, e['touchLayout'])
        depois = page.eval_on_selector('.tc-jump', 'b => { const r = b.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }')
        check('o botão ficou onde foi solto', abs(depois[0] - alvo[0]) < 25 and abs(depois[1] - alvo[1]) < 25, (antes, depois))
        page.reload()
        page.wait_for_function("window.__mer && window.__mer.state().mode === 'title'", timeout=60000)
        check('o layout de toque continua depois de recarregar', 'tc-jump' in estado(page)['touchLayout'])
        ctx.close()
    browser.close()


def pwa(p):
    browser = lancar(p)
    ctx = browser.new_context(viewport={'width': 1024, 'height': 640})
    page = ctx.new_page()
    # Sem ?sw=1 o build de teste não registra (os outros smokes não ganham cache).
    titulo(page)
    regs = page.evaluate('navigator.serviceWorker.getRegistrations().then((r) => r.length)')
    check('build de teste sem pedido: nenhum service worker', regs == 0 and not estado(page)['pwa']['registrado'], regs)
    titulo(page, URL + '?sw=1')
    pronto = page.evaluate("""() => new Promise((ok) => {
      navigator.serviceWorker.ready.then(() => {
        if (navigator.serviceWorker.controller) return ok(true);
        navigator.serviceWorker.addEventListener('controllerchange', () => ok(true));
        setTimeout(() => ok(!!navigator.serviceWorker.controller), 15000);
      });
    })""")
    e = estado(page)
    check('service worker ativo e no controle da página', pronto and e['pwa']['registrado'], e['pwa'])
    cache = page.evaluate("caches.keys()")
    check('cache com o nome da versão', any(k.startswith('mer-' + e['versao']) for k in cache), cache)
    man = page.evaluate("fetch('manifest.webmanifest').then((r) => r.json())")
    check('manifesto instalável (nome, ícones 192 e 512, início)', man.get('start_url') and {'192x192', '512x512'} <= {i['sizes'] for i in man.get('icons', [])}, man.get('icons'))
    ctx.set_offline(True)
    page.reload()
    ok = True
    try:
        page.wait_for_function("window.__mer && window.__mer.state().mode === 'title'", timeout=30000)
    except Exception:
        ok = False
    check('SEM REDE: o jogo abre de novo (tudo do cache)', ok)
    if ok:
        page.click('[data-action=sandbox]')
        page.wait_for_selector('.core-screen:not(.hidden)')
        page.click('.core-card[data-core=rubro]')
        page.wait_for_selector('.hatch-screen:not(.hidden)')
        comecar(page)
        check('SEM REDE: dá para jogar (mundo carregado)', page.evaluate('window.__mer.state().mode') == 'playing')
        page.screenshot(path=str(OUT / 'c1_offline.png'))
    ctx.set_offline(False)
    ctx.close()
    browser.close()


with sync_playwright() as p:
    for etapa in (desktop, celular, pwa):
        try:
            etapa(p)
        except Exception as err:  # uma etapa quebrada não esconde as outras
            check(f'etapa {etapa.__name__} rodou até o fim', False, repr(err)[:300])

fim(OUT)
