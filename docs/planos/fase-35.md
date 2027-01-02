# Fase 35: alicerce

O `src/game.ts` tinha 6376 linhas numa classe só. Esta fase divide esse código em módulos sem mudar
o jogo. Traz também para o repositório os testes de navegador, que rodam no GitHub a cada envio,
cria um orçamento de desempenho que reprova o teste e tira a API de depuração do jogo publicado.

**Este é o documento que os outros agentes leem antes de mexer no jogo.** As seções 1 a 4 explicam
onde fica cada coisa e como ligar algo novo.

## 1. Mapa dos módulos

A classe `Game` continua sendo uma só: o save, os testes e o `main.ts` não mudaram. O código dela,
porém, mora em "partes". Cada parte é um arquivo em `src/jogo/` com uma classe sem estado, cujos métodos
declaram `this: Game`. No fim do `game.ts`, a chamada `instalarPartes(Game, [...])` copia esses métodos
para o protótipo de `Game`. A interface `Game` herda os tipos de todas as partes. Assim, `this.melee(h)`
dentro de qualquer parte continua valendo, com tipo conferido pelo `tsc`.

| Arquivo | O que tem |
| --- | --- |
| `src/game.ts` (~580 linhas) | Os campos do jogo (estado), o construtor em etapas, os atalhos `p1`/`session`/`players`, o laço `frame()` e a lista de partes |
| `src/jogo/montagem.ts` | O que o construtor cria, na mesma ordem: mundo, combate, entrada, telas e eventos da janela |
| `src/jogo/fluxo.ts` | Título, slots, novo jogo, entrar no mundo, salvar, voltar ao título e Novo Jogo+ |
| `src/jogo/mundo.ts` | Lugares do mapa, clima por setor, temperatura do ar, mapa, viagem rápida, música e passos |
| `src/jogo/heroi.ts` | Sobrevivência, XP, desmaio, movimento, voo, pose, aparência, emotes e a visão da câmera |
| `src/jogo/combate.ts` | Ataques, magias, esquiva, alvo travado, dano, derrota de selvagens e saque |
| `src/jogo/chefes.ts` | Luta de chefe, lacaios, mutações, altares e a Fenda |
| `src/jogo/aldeias.ts` | Interação, conversas, rotina dos moradores, obras e defesa em ondas |
| `src/jogo/missoes.ts` | Ofertas e entrega de missões, recompensas, eventos, rastreio no HUD e escolta |
| `src/jogo/menus.ts` | Pausa, configurações, controles, habilidades, árvore, equipamento, forja, avisos (`toast`) e dicas |
| `src/jogo/entrada.ts` | Teclado, mouse, toque, controles (gamepad), ações e textos de tecla |
| `src/jogo/evolucao.ts` | Mesclagem e evolução: cena, ofertas e escala por estágio |
| `src/jogo/coop.ts` | Co-op local: convidados, desmaio e resgate, HUD dos convidados e duelo |
| `src/jogo/rede.ts` | Rede local (LAN): hospedar, entrar, mensagens e retratos do estado |
| `src/jogo/perfil.ts` | Perfil do aparelho, cosméticos, fotos e cartas |
| `src/jogo/sandbox.ts` | Caixa de areia: painel e atalhos (teleporte, selvagens, chefes) |
| `src/jogo/comum.ts` | Constantes e tipos que várias partes usam (`SPAWN`, `Interactable`, `RemoteLink`...) |
| `src/jogo/depuracao.ts` | Os ganchos `debug*` e `installDebugApi` (`window.__mer`). **Só no build de teste** |
| `src/jogo/partes.ts` | `instalarPartes`: copia os métodos e recusa nome repetido |
| `src/jogo/sistema.ts` | O contrato de "sistema do jogo" e a `ListaDeSistemas` |
| `src/jogo/sistemas/` | Os sistemas ligados. Hoje: `qualidadeAutomatica` (exemplo curto) |

A regra de arquitetura continua: `src/core`, `src/data`, `src/systems`, `src/world` e `src/entities`
nunca importam `three`. As regras do jogo (puras, testáveis no Node) ficam lá. `src/jogo` é a cola entre
as regras, a cena e a interface.

## 2. Como ligar um sistema novo (o caminho preferido)

Para algo novo e com estado próprio, como o companheiro, a culinária, a afinidade com moradores, o
desafio da semana ou a acessibilidade, crie um **sistema**. Isso não pede mudança no `game.ts`.

1. Ponha a regra pura em `src/systems/<nome>.ts`, sem `three`, com testes Vitest.
2. Crie `src/jogo/sistemas/<nome>.ts`, com uma fábrica:

   ```ts
   import type { Game } from '../../game';
   import type { SistemaDoJogo } from '../sistema';

   export function companheiro(): SistemaDoJogo<Game> {
     let modelo: SculptCreature | null = null; // estado do sistema fica aqui dentro
     return {
       id: 'companheiro',
       init(jogo) { /* cena, HUD e menus já existem: crie malhas, elementos, ouvintes */ },
       update(jogo, dt, quadro) { if (!quadro.jogando) return; /* use quadro.simDt na simulação */ },
       aoEntrarNoMundo(jogo) { /* jogo.session já existe: leia o que o save guardou */ },
       aoSairDoMundo(jogo) { /* roda ANTES do último save: guarde o que precisa em jogo.session */ },
       aoMudarConfiguracoes(jogo) { /* jogo.settings acabou de mudar */ },
       dispose(jogo) { /* solte malhas, ouvintes e timers */ },
     };
   }
   ```

3. Acrescente a chamada em `criarSistemas()` (`src/jogo/sistemas/index.ts`). É uma linha.

Regras dos ganchos:

- Todos são opcionais. Eles rodam na ordem da lista; o `dispose` roda na ordem inversa.
- `update` roda a cada quadro, também no título e na pausa. Use `quadro.jogando` e `quadro.congelado`.
  Ele roda depois dos moradores, da cena de combate, do HUD de dicas e da calma, e antes da visão do
  chefe e da Fenda (o lugar exato fica em `frame()`).
- O contexto é o próprio `Game`, com tudo à mão: `jogo.gfx.scene`, `jogo.world`, `jogo.p1`,
  `jogo.session`, `jogo.overlay`, `jogo.audio`, `jogo.toast(...)`, `jogo.saveNow()`,
  `jogo.questEvents(...)`, `jogo.combat`...
- Se um sistema lançar um erro, ele vai para o console uma vez e o sistema é desligado. O jogo segue.
- Dados que vão no save ficam na `Session` (`src/systems/session.ts`) e passam por `src/systems/save.ts`,
  com migração e teste. Um save antigo precisa abrir.

## 3. Quando mexer numa parte (e não num sistema)

Mude um método existente na parte dele (seção 1). Para um método novo que pertence a uma área
existente, por exemplo um golpe novo em `combate.ts`:

- escreva como método da classe da parte, com `this: Game` como primeiro parâmetro;
- o nome precisa ser único em todo o `Game`. Um nome repetido quebra o teste
  `tests/alicerce.test.ts` e também a carga do jogo;
- um campo novo de estado vai em `Game`, no `game.ts`, junto dos outros. É a única mudança no `game.ts`;
- uma parte nova precisa entrar nos dois lugares do fim do `game.ts` (`interface Game extends` e
  `instalarPartes`). O teste confere isso.

Evite crescer o `frame()`. Lógica por quadro nova entra como sistema (seção 2).

## 4. API de depuração e testes de navegador

- `window.__mer` só existe no build de teste (`npm run build:teste`, que gera `dist-teste/`) e no
  servidor de desenvolvimento (`npm run dev`). No build publicado (`npm run build`, que vira o `.exe`
  e o `.apk`), a chamada some: o `main.ts` testa `import.meta.env.MODE === 'teste'`, o Vite troca isso
  por uma constante, e o arquivo `depuracao.ts` nem entra no pacote.
- Um gancho novo entra em `DepuracaoPart` (`src/jogo/depuracao.ts`) e no objeto de `installDebugApi`.
- Novo nesta fase: `__mer.render()` devolve chamadas de desenho, triângulos, geometrias, texturas,
  programas e a memória JS (quando o navegador expõe).
- Testes de navegador: `tests/browser/`. Cada smoke importa `mer_comum.py`, que injeta o `NOLOCK_JS` em
  toda página (o mouse do dono fica livre) e abre o navegador **sempre sem janela**. O smoke recebe a
  URL e a pasta de saída por argumento e termina com `fim(OUT)`, que imprime `N/M passed`.
- Executor: `python -I tests/browser/run_all.py`, ou `npm run test:browser` se o `python` do PATH tiver
  Playwright. Ele gera o build de teste, sobe o preview numa porta livre, roda todos os `smoke*.py`,
  confere o build publicado sem `__mer` e para o preview que ele mesmo subiu. Opções: `--only 07,26`,
  `--skip-build`, `--software`, `--jobs N`, `--out pasta`, `--repetir N`, `--timeout S`.
- Sem placa de vídeo (`--software`, o caso do GitHub), o WebGL por software roda o jogo a uns 4 FPS.
  Com o passo limitado a 50 ms, o jogo andaria em câmera lenta e as verificações de tempo real falhariam.
  Por isso, **só no build de teste**, o `mer_comum.py` grava `mer.teste.dtMax = 0.25` e o jogo aceita esse
  teto maior (no build publicado a leitura nem existe). A verificação de FPS do smoke 07 vira informação
  nesse modo: o FPS é medido com GPU pelo `perf_fps.py`.
- Dez smokes dependem de tempo real a cada quadro e ficam marcados com `PRECISA_GPU = True`: 07, 10,
  11, 12 e 17 (andam até alguém ou apertam algo e conferem o resultado logo no quadro seguinte), 13
  (avisos que vivem 3,2 s), 14 (tela dividida com controles falsos), 15 (dois jogos com WebRTC), 16
  (selvagens caçando: música e tremor) e 22 (menus por controle). Medido nesta máquina: sem GPU cada
  um falhou em pelo menos uma de três rodadas. Com `--software` o executor os pula e diz quantos pulou;
  com GPU eles rodam sempre. Um teste Vitest trava essa lista: marcar outro smoke pede mudar o teste,
  de propósito.
- Nos smokes 18 e 19, que rodam também sem GPU, as esperas passaram a esperar pelo resultado (o portal e
  o aviso da Fenda no quadro seguinte; a malha da galeria parada no detalhe pedido), em vez de um tempo
  fixo. O que eles conferem não mudou.
- Última rodada sem GPU nesta máquina (Chrome com SwiftShader, `--software --repetir 1`): 08, 09, 18,
  19, 20, 21, 23, 24, 25, 26 e o build publicado passam; os 10 marcados ficam de fora.
- Um smoke novo se chama `smokeNN_nome.py` e entra sozinho no executor. Copie o começo de um que já
  existe (as três linhas do `mer_comum`).

## 5. Fluxo do GitHub

`.github/workflows/testes.yml` roda a cada push e pull request:

1. `npm ci`;
2. tipos (`npm run typecheck`);
3. Vitest;
4. build publicado;
5. Python 3.12 com Playwright 1.64.1 e o Chromium dele;
6. `run_all.py --software --repetir 1 --timeout 1500` (WebGL por software, porque a máquina do GitHub
   não tem placa de vídeo; uma segunda tentativa para falha de tempo; os 10 smokes `PRECISA_GPU` ficam
   para a rodada local com GPU, `python -I tests/browser/run_all.py`, obrigatória antes de integrar);
7. capturas e registros guardados como artefato.

Só actions oficiais (`checkout`, `setup-node`, `setup-python`, `upload-artifact`), cada uma presa no
commit exato, com a versão em comentário. Permissão só de leitura.

## 6. Orçamento de desempenho

`tests/browser/smoke26_orcamento.py` mede quatro cenas na qualidade Média: clareira, aldeia do Vale com
todas as obras no fim da tarde, oito selvagens em volta e luta com o Guardião do Vale. O teste reprova
se alguma cena passar do limite de `tests/browser/orcamento.json`.

- Números: chamadas de desenho, triângulos, geometrias e texturas vivas, e memória JS
  (`performance.memory`, só no Chrome).
- Cada número é o maior valor visto em 3 segundos, depois de 2 segundos para a cena assentar.
- Limite = medida de 2027-01-01 com GPU + 25% (memória: + 40%). Um teste Vitest confere que cada
  limite fica entre 10% e 60% acima da medida. Assim, ninguém sobe um limite sem atualizar a medida.
- Com WebGL por software, os números saem menores, porque o mapa carrega menos blocos a tempo.
  O orçamento vale como teto para os dois casos.
- Para remedir: `python -I tests/browser/smoke26_orcamento.py <url> <saida> --medir`. Ele imprime
  as medidas e uma sugestão de limites, sem reprovar.

## 7. Decisões de número

| Decisão | Valor | Por quê |
| --- | --- | --- |
| Teto do `game.ts` | 1500 linhas (critério); ficou em ~580 | Teste em `tests/alicerce.test.ts` |
| Margem do orçamento | +25% (memória +40%) | A cena tem variação (selvagens andam, blocos carregam); memória JS oscila com o coletor de lixo |
| Tempo por smoke no executor | 900 s | O smoke mais longo (07) leva ~4 min com a máquina cheia |
| Smokes em paralelo | 1 (padrão) | As verificações de FPS e de tempo de esquiva reprovam com a máquina carregada |
| Node no GitHub | 26.8.1 | A mesma versão usada no desenvolvimento |
| Teto do passo no build de teste sem GPU | 0,25 s (publicado: 0,05 s) | A ~4 FPS o jogo segue o relógio; com 0,4 s a esquiva (0,36 s de invulnerabilidade) cabia num quadro só e o smoke 10 falhava. Acima de 0,5 s o jogo recusa |
| Tentativas extras no GitHub | 1 | Sem GPU, avisos e tempos de tela oscilam; uma falha real falha duas vezes |

## 8. Referências

- Documentação do three.js (`WebGLRenderer.info`: render.calls, render.triangles, memory.geometries,
  memory.textures). Licença MIT. Aproveitado: o que cada número conta e que `autoReset = false` exige
  `info.reset()` por quadro (o renderizador do jogo já faz isso).
- Documentação do Vite (modos e `import.meta.env.MODE`, troca estática no build). Licença MIT.
  Aproveitado: o modo `teste` e a eliminação do código morto no build publicado.
- Documentação do Playwright para Python (`add_init_script`, `chromium.launch`, `playwright install
  --with-deps`). Licença Apache-2.0. Aproveitado: o script antes de qualquer página e o navegador do
  GitHub.
- Documentação do GitHub Actions (fixar actions pelo commit, `permissions`, `concurrency`). Aproveitado:
  as boas práticas de segurança do fluxo.
- Padrão "sistema com init/update/dispose", comum em motores de jogo (laço de jogo com sistemas
  registrados). Aproveitado: só a ideia dos ganchos. O código é próprio.

Nenhuma dependência nova no `package.json`. O Playwright 1.64.1 (Apache-2.0) só é instalado no
fluxo do GitHub, para os testes de navegador.

## 9. Critérios de aceite

Do contrato:

- [x] `game.ts` abaixo de 1500 linhas (~580). Os testes e os smokes passam sem mudar o que checam,
  com uma expectativa velha atualizada e justificada (seção 10).
- [x] O fluxo do GitHub roda testes, tipos, build e smokes a cada envio.
- [x] No build publicado, `window.__mer` não existe. O executor confere no navegador e no pacote.
- [x] Relatório de FPS antes e depois no `docs/QA.md`, sem perda na Média.

Meus:

- [x] Teste: toda parte está instalada e tipada; nenhum método aparece em duas partes.
- [x] Teste: a lista de sistemas respeita a ordem, recusa id repetido e desliga um sistema que falha
  sem parar os outros.
- [x] Teste: só `depuracao.ts` escreve `window.__mer`, e o `main.ts` só o liga no modo de teste ou de
  desenvolvimento.
- [x] Teste: o fluxo usa só actions oficiais presas num commit, na ordem tipos, testes, build e navegador.
- [x] Teste: o orçamento cobre as quatro cenas com os cinco números e tem margem razoável.
- [x] Smoke do orçamento (`smoke26_orcamento.py`) passando.

## 10. Expectativa velha atualizada

- `smoke07_basico.py`, "rune + buff resist the cold": já falhava na `main` antes desta fase (35,69).
  Desde a fase 31, o clima é sorteado por setor. No setor de (20, -170), o sorteio dá neve na hora do
  teste, e a neve esfria o ar. Com céu limpo, a mesma conta dá 36,40 e passa. O smoke agora fixa o céu
  limpo só para essa medida e depois devolve o clima automático. O que ele checa (runa + chá aquecem
  acima de 36 °C no frio) não mudou.

## 11. Para o orquestrador juntar

- **README.md** (arquitetura): trocar a descrição do `game.ts` pela tabela da seção 1 e pelo parágrafo
  "Como ligar um sistema novo". Acrescentar os comandos `npm run build:teste` e `npm run test:browser`,
  e o selo do fluxo "Testes".
- **CONTRATO.md**, §14, fase 35: marcar os quatro critérios.
- `.gitignore`: passa a ignorar `dist-teste/` e `tests/browser/saida/` (já está na branch).
