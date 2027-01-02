# Fase 39: mais gente jogando

Agente: IDIOMAS (branch `v4/idiomas`). Inglês e espanhol, acessibilidade (daltonismo, legendas, toque
reorganizável, vibração), save em arquivo e versão instalável pelo navegador (PWA).

## 1. Referências pesquisadas (só ideias e boas práticas, nada copiado)

| Fonte | O que aproveitei |
| --- | --- |
| Game Accessibility Guidelines (guia público de acessibilidade em jogos) | Legenda só para som que dá informação, com direção de quem fez o som; no máximo três ao mesmo tempo; não depender só de cor; vibração desligável. |
| Xbox Accessibility Guidelines (guia público de acessibilidade em jogos de console) | Texto de legenda com fundo escuro opaco e contraste alto; botões de toque remapeáveis; "reduzir movimento" vale para tudo o que é novo. |
| WCAG 2.x (diretriz de acessibilidade da web) | Fórmula de luminância relativa e razão de contraste; 3:1 para elementos gráficos (barras, marcas do mapa). |
| Modelo fisiológico de visão de cores publicado na IEEE TVCG em 2009 | Matrizes de simulação de protanopia, deuteranopia e tritanopia (severidade 1,0), aplicadas em RGB linear. |
| Regras de plural do Unicode CLDR e a documentação da MDN sobre `Intl` | `Intl.PluralRules` para "1 monstro / 2 monstros", `Intl.NumberFormat` (1.234,5 / 1,234.5) e `Intl.ListFormat` ("fogo, água e vento" / "fire, water, and wind"). |
| MDN: Vibration API, Gamepad API e Service Worker API | `navigator.vibrate`, efeito "dual-rumble" do controle e cache versionado com troca de versão pedida pelo jogador. |
| Guias de localização de jogos de empresas de tradução | Texto em inglês e espanhol ocupa 20 a 40% a mais: a interface quebra linha em vez de cortar; chave com contexto; nunca montar frase juntando pedaços. |

## 2. Textos fora do código

- `src/i18n/<idioma>/<área>.json`, com 12 áreas: interface, jogo, sistemas, mundo, combate, conquistas,
  moradores, historia, criaturas, itens, missoes e lore. 3415 textos em cada língua (cerca de 17 mil palavras).
- A chave diz de onde o texto vem: `área.arquivo.contexto.slug` (ex.: `interface.slotScreen.importar.vazio`).
  Nas tabelas de dados: `área.tabela.<id>.<campo>` (ex.: `criaturas.lineages.rochedo.name`).
- `t(chave, params)` lê na hora (textos montados a cada quadro ou a cada tela). `L(chave)` deixa uma
  marca que vira texto vivo: nas tabelas de dados, `ativarTextos(...)` troca a marca por um getter;
  em `el()`, vira um nó de texto que é reescrito na troca de idioma. Resultado: trocar o idioma nas
  Configurações muda a tela na hora, sem recarregar.
- Placas que ficam no mundo (moradores, forja, totens, altares, campos de treino, selvagens) usam
  `textoDe(() => ...)`, que refaz o texto na troca. Cópias de tabela usam `comTextos()`, que mantém os getters.
- Plurais: objeto `{ one, other }` com o parâmetro `n`. Números nos parâmetros saem no formato da língua.
- O pt-BR vai no pacote principal (é o recuo de qualquer chave). Inglês e espanhol são pedaços separados
  (cerca de 30 KB cada, a maior área), baixados só quando escolhidos; o service worker guarda os três.
- Primeira vez: a língua do sistema (`navigator.languages`). pt-PT e qualquer pt ficam com pt-BR; uma
  língua que o jogo não tem fica com pt-BR. Depois, a escolha das Configurações (salva).
- O nome de cada idioma aparece nele mesmo (Português (Brasil), English, Español).
- Ferramentas: `tools/i18n/extrair.mjs` (extração feita uma vez, com o analisador do próprio Vite),
  `tools/i18n/analise.mjs` (o detector usado pelo teste) e `tools/i18n/conferir.mjs` (mesmas chaves,
  mesmos `{parâmetros}`, plurais e espaços nas pontas).

### Nomes próprios (decisão)

- Nomes inventados de criaturas, moradores, chefes e linhagens ficam iguais nas três línguas (Rochedo,
  Brumagoa, Tomo). Títulos e profissões são traduzidos ("Velho Tomo" → "Old Tomo" / "Viejo Tomo";
  Ferreiro → Blacksmith / Herrero).
- Lugares com nome descritivo são traduzidos (Campos de Verdelume → Verdelume Fields / Campos de Verdelume;
  Ermos Gélidos → Frozen Wilds / Páramos Helados).
- Termos do jogo com tradução fixa: Brilhos = Glimmers / Brillos; Fenda = Rift / Grieta; Toca = Den /
  Madriguera; parceiro de co-op = Partner / Aliado; Aparar = Parry / Parar. "Monster Evolution" não muda.
- O glossário usado pelos tradutores ficou fora do repositório; as decisões acima são as que valem.

### Exceções (texto que fica no código, com motivo)

Listadas e justificadas em `tests/i18n.test.ts`; nenhuma em `src/ui` nem `src/jogo`:
- páginas de ferramenta fora do jogo e fora do PWA (galeria de arte, bancadas de sons, efeitos, mundo e voo):
  ficam em pt-BR de propósito;
- erros de validação para quem desenvolve (manifesto de sons, notas), shaders, CSS, protocolo de conexão,
  alfabeto do QR e cabeçalho WAV;
- nomes de teclas do teclado (vêm do próprio navegador) e siglas (HUD, FPS, XP).

## 3. Acessibilidade

- **Daltonismo** (`src/core/daltonismo.ts`): Normal, Protanopia, Deuteranopia e Tritanopia. Cada modo
  tem uma paleta para as 22 cores de sentido do jogo (barras, condições, avisos, golpes de chefe, elementos
  e mapa). O teste simula a visão de cada tipo e exige: contraste de 3:1 contra o painel e cores de um
  mesmo grupo bem diferentes entre si depois da simulação (ΔE). A paleta normal reprova nessa simulação,
  o que prova que o teste enxerga o problema. Na página, variáveis `--cor-*`; no 3D, `trocarCor()` nos
  avisos de golpe, marcas de elemento, orbes e efeitos.
- **Legendas** (`src/systems/legendas.ts` + sistema do jogo): escutam o barramento do motor de som
  (`src/audio/barramento.ts`), então só aparecem quando o som toca de verdade, mesmo com o volume no zero.
  Aviso de golpe (aparável, esquivável, em área), chefe, fase do chefe, perigo, vitória, descoberta e
  inimigo fora da tela (com seta de direção). Máximo de 3, por prioridade; somem na pausa e nos menus.
- **Toque**: "Organizar botões de toque" nas Configurações; arrastar cada botão; Pronto, Cancelar ou Padrão.
  O lugar fica salvo nas configurações (fração da tela, vale em qualquer tamanho).
- **Vibração**: dano, dano forte, desmaio, aviso de golpe, aparo e esquiva perfeitos, chefe e vitória.
  "dual-rumble" no controle e `navigator.vibrate` no celular, no máximo uma a cada 120 ms. Desligável.
- **Reduzir movimento**: continua valendo (nada novo anima; as legendas e a barra de arrumar são fixas).
- Números e datas no formato da língua (fôlego, temperatura, placar, slots).

## 4. Save em arquivo

- Exportar já existia; importar agora diz o motivo quando não dá: vazio, grande demais (2 MB), não é JSON,
  é de outro programa, veio de uma versão mais nova do jogo, ou está sem o monstro.
- Importar em cima de um slot com monstro pergunta antes de trocar.
- Nuvem e Play Store ficam de fora (seção 9 e decisão do dono).

## 5. PWA e aviso de versão

- `public/manifest.webmanifest` (ícones 192 e 512, tela cheia). `tools/pwa/pluginSw.ts` gera no build o
  `sw.js` com a lista exata dos arquivos e um cache com o nome da versão (package.json + resumo da lista),
  e o `versao.json`.
- O service worker só registra no navegador e em produção: nunca no `vite dev`, no .exe (file://), no
  Android (Capacitor) nem no build de teste dos smokes (a não ser com `?sw=1`, que o smoke39 usa).
- Versão nova baixada: aviso "Versão nova disponível" com Atualizar e Depois; só troca quando o jogador pede.
- No .exe e no Android: o jogo compara a versão do pacote com a última aberta no aparelho e avisa que foi
  atualizado. Nenhum dado sai do aparelho. **A consulta online de versões nova aguarda um endereço aprovado
  pelo dono.**
- Sem rede: o smoke39 desliga a rede (`set_offline`) e o jogo abre e roda do cache. Detalhe: os scripts
  de módulo pedem com o cabeçalho Origin e o servidor responde "Vary: Origin"; o service worker ignora o
  Vary ao procurar no cache.

## 6. Limites conhecidos

- No co-op em rede, os avisos que o anfitrião manda chegam no idioma dele.
- Uma criatura que já está no mundo troca o nome da placa na hora; falas já abertas na tela terminam no
  idioma antigo (a próxima fala sai no novo).
- O balbucio dos moradores lê o texto na língua escolhida (o ñ soa como nh, o y como i).

## 7. Testes

- `tests/i18n.test.ts`: varredura de texto visível em todo o `src`, paridade das três línguas (chaves,
  parâmetros, plurais), texto esquecido sem tradução, troca ao vivo nas tabelas de dados, plurais,
  números, listas, idioma do sistema e migração de configurações antigas.
- `tests/daltonismo.test.ts`: contraste WCAG e simulação de cada modo.
- `tests/acessibilidade39.test.ts`: importação de save, aviso de versão, legendas, vibração, regras do
  service worker e balbucio em inglês e espanhol.
- `tests/browser/smoke39_idiomas.py`: espanhol pela língua do navegador, troca ao vivo para inglês e
  espanhol em várias telas, daltonismo, legenda de um aviso de golpe tocado pelo motor de som, aviso de
  versão, exportar e importar por arquivo (e arquivos ruins), celular em pé (390 px) sem texto cortado,
  botões de toque arrastados e salvos, e o jogo abrindo sem rede.

## 8. Para o README e o CONTRATO

- README, seção "Contrato 4 (v4)": item 39 (feito nesta fase).
- CONTRATO §14, Fase 39: os dois critérios de teste marcados. O terceiro ("a fase 34 passa a valer depois
  desta") é da fase 34.
