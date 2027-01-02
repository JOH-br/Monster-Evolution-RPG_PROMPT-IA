# Fase 32: sistemas de RPG mais completos (com o Combate 2.0 da §14)

Branch `v4/rpg`. Este plano cobre a fase 32 do `CONTRATO.md` e os complementos da §14: aparar, esquiva perfeita com câmera lenta curta, combos leves e pesados, reações entre elementos, selvagens com papéis e IA de grupo, e quatro chefes novos. O modo assistido continua valendo para tudo.

## 1. O que já existia (commit da fase 32 na v3.x) e o que falta

Já estava no código, com teste:
- resistências numéricas (`src/systems/resistance.ts`, `RESIST` em `src/data/elements.ts`);
- estados que empilham até 3, com duração e cancelamento em dados (`src/data/statusRules.ts`, `tests/stacks.test.ts`);
- missões com ramificação e obra que muda de estilo (`tests/branching.test.ts`);
- banca com preço que reage às trocas, limite de ±30% e volta em 3 dias (`tests/market.test.ts`);
- forja com graus de material (`tests/forge.test.ts`);
- modificador diário das Fendas (`tests/rift.test.ts`);
- saves antigos com padrões para os campos novos (`tests/save32.test.ts`).

Faltava:
- **a simulação de equilíbrio dentro da faixa**: o monstro vencia 100% dos combates contra o selvagem do bioma (o teste estava marcado `it.fails`);
- todo o Combate 2.0 da §14.

## 2. Pesquisa (só ideias de gênero; nada copiado)

| Fonte (sem URL) | Licença / tipo | O que aproveitei |
| --- | --- | --- |
| Artigo "What goes into a good parry system" (gamedev.net) | texto, só leitura | aparar precisa de risco: errar o tempo tem custo (aqui, 300 ms sem poder aparar de novo). |
| Notas de frame data de jogos de luta (dev.to, fóruns de análise) | texto | janelas de aparar de 2 a 12 quadros (33 a 200 ms) nos jogos de ação; escolhemos 160 ms, no meio, e 280 ms no assistido. |
| Notas de desenvolvedores de um jogo de duelo sobre atraso de entrada (site da editora) | texto | um buffer de entrada de cerca de 100 ms segura o comando apertado um pouco cedo; usamos 150 ms (toque e controle). |
| Série "Trinity" sobre arquétipos de inimigos (Game Developer) | texto | papéis legíveis (perto, longe, pesado, enxame) e "cada grupo faz uma pergunta ao jogador". |
| Artigo sobre arquétipos de inimigos (blog da Wayline) | texto | tanque, dano e suporte; o suporte vira alvo prioritário; papel precisa de sinal visual e sonoro. |
| Regras de papéis de criatura em RPG de mesa (artigos do D&D Beyond e do "Reclaim the Wild") | texto | todo encontro que não é chefe mistura ao menos dois papéis. |
| Páginas de guias sobre reações elementais de RPGs de ação (wikis de fãs) | texto | marca (aura) no alvo + segundo elemento = reação; a reação pode deixar um estado que abre outra. Tabela e nomes nossos. |
| Artigo "Enemy attacks and telegraphing" (Game Developer) e "Designing for difficulty: readability" (Game Developer) | texto | todo golpe de chefe tem aviso legível; o padrão se repete para o jogador aprender. |
| Post "Boss phases: readable, learnable, beatable" (blog pessoal de design) | texto | fases sobem densidade e velocidade, não aleatoriedade; a fase nova reaproveita o que a anterior ensinou. |

Nenhum código, arte, som ou nome foi trazido de fora. Nenhuma dependência nova.

## 3. Decisões de número

### 3.1 Aparar, esquiva perfeita, buffer, hitstop (`src/data/combate2.ts`)

| Regra | Normal | Assistido |
| --- | --- | --- |
| Janela de aparar perfeito (antes do impacto) | 160 ms | 280 ms |
| Janela de guarda (bloqueio parcial, antes da janela perfeita) | +240 ms, leva 50% do dano | +300 ms, leva 50% |
| Aparar sem golpe vindo: tempo sem poder aparar de novo | 300 ms | 150 ms |
| Janela de esquiva perfeita (esquiva começou até X ms antes do impacto) | 130 ms | 240 ms |
| Câmera lenta da esquiva perfeita | fator 0,35 por 450 ms (tempo real) | igual |
| Recarga da câmera lenta | 2500 ms (não encadeia) | igual |
| Contra-golpe depois de aparar / esquiva perfeita | ×1,5 / ×1,35 por 900 / 1200 ms | igual |
| Buffer de entrada | 150 ms | 250 ms |
| Hitstop: leve / pesado / fim de combo / aparo / reação | 45 / 80 / 110 / 110 / 70 ms (crítico +25, teto 140) | igual |
| Tokens de ataque (selvagens mordendo ao mesmo tempo) | 2 | 1 |
| Tempo extra de aviso nos golpes de chefe | 0 | +35% |

Com "Reduzir movimento" ligado, a câmera lenta não acontece (o bônus de contra-golpe continua).

### 3.2 Combos (`COMBOS` em `src/data/combate2.ts`)

Botão leve (L) e pesado (P). Depois da recuperação de um golpe há 380 ms para emendar o próximo; depois disso a corrente volta ao começo.

| Corrente | Nome | Preparo / ativo / recuperação (ms) | Dano (× força corpo a corpo) | Postura | Extra |
| --- | --- | --- | --- | --- | --- |
| L | Patada | 110 / 60 / 180 | 0,65 | 6 | |
| L-L | Patada dupla | 100 / 60 / 200 | 0,70 | 7 | |
| L-L-L | Rodopio | 130 / 80 / 320 | 1,10 | 12 | empurra |
| P | Pancada | 280 / 90 / 380 | 1,40 | 22 | |
| L-P | Impulso | 240 / 90 / 360 | 1,30 | 20 | derruba (atordoa 1 pilha) |
| L-L-P | Quebra-guarda | 300 / 100 / 420 | 1,70 | 45 | quebra guarda |
| P-P | Esmagar | 360 / 110 / 480 | 1,90 | 35 | |

O golpe básico de hoje (Investida, 0,55 s, ×1,0) continua valendo até a integração: a taxa de dano da corrente leve (0,65/0,35 s ≈ 1,9 por segundo) fica perto da Investida (1,8 por segundo), para não mudar o equilíbrio. Os ganhos vêm da postura e do fim da corrente.

### 3.3 Postura

Chefes e escudeiros têm postura. Aparar soma a postura do golpe aparado; golpes pesados somam a postura da tabela. Cheia: **quebra** por 2200 ms, o alvo leva ×1,5 e a guarda cai. Recupera 8 por segundo depois de 2 s sem levar postura.

### 3.4 Reações entre elementos (`src/data/reacoes.ts`)

Todo golpe com elemento deixa uma **marca** no alvo por 4 s. Um golpe de outro elemento numa marca consome a marca e dispara a reação do par. Mesmo elemento só renova a marca. Seis elementos dão 15 pares:

| Par | Reação | Dano | O que faz |
| --- | --- | --- | --- |
| fogo + água | Vapor | ×1,6 | cega (1 pilha) quem está a 2,5 m |
| fogo + vento | Labareda | ×1,3 | espalha Queimando a 4 m |
| fogo + terra | Brasa | ×1,4 | campo de brasas por 3 s (queima quem fica) |
| fogo + luz | Clarão | ×1,5 | cega 2 pilhas |
| fogo + sombra | Fogo-fátuo | ×1,3 | Queimando e Envenenado |
| água + vento | Tempestade | ×1,4 | atordoa 1 pilha e acerta 50% em volta (3,5 m); dissipa névoa |
| água + terra | Lama | ×1,2 | Encharcado 2 pilhas e poça de lama por 4 s |
| água + luz | Prisma | ×1,3 | cura quem disparou em 8% do dano |
| água + sombra | Maré Negra | ×1,4 | puxa os vizinhos (4 m) para o alvo |
| vento + terra | Tempestade de Areia | ×1,2 | cega 1 pilha em 3,5 m |
| vento + luz | Relâmpago | ×1,7 | atordoa 1 pilha |
| vento + sombra | Uivo | ×1,2 | +40 de postura e empurra em 3 m |
| terra + luz | Cristal | ×1,3 | congela 1 pilha e quebra escudo |
| terra + sombra | Areia Movediça | ×1,2 | atordoa 2 pilhas em 2,5 m |
| luz + sombra | Eclipse | ×2,0 | quebra escudo e tira todas as marcas em 3 m |

Toda reação quebra o escudo elemental de um chefe (a regra de escudo não depende de qual par). As combinações antigas por estado (`elementCombo`: Vapor de estado, Estilhaçar etc.) continuam; na integração, a reação por marca tem prioridade e a combinação por estado só vale quando não houve reação no golpe (ver §6).

### 3.5 Papéis dos selvagens (`src/data/papeis.ts`, `src/systems/bando.ts`)

| Papel | Vida / mordida | Comportamento |
| --- | --- | --- |
| comum | ×1 / ×1 | a IA de sempre (`stepWild`), mas só morde com um token de ataque e ocupa um lugar em volta do jogador (não empilha) |
| atirador | ×0,7 / ×0,8 | fica entre 7 e 10 m e recua se o jogador chega mais perto; não atira com o jogador a menos de 5 m; dispara a cada 2,8 s com 700 ms de aviso; o tiro pode ser aparado e volta para ele |
| curandeiro | ×0,8 / ×0,5 | fica atrás dos aliados; canaliza 900 ms e cura 25% da vida de quem estiver abaixo de 60%; levar um golpe interrompe; sozinho, foge |
| escudeiro | ×1,4 / ×0,9 | fica entre o jogador e o aliado mais frágil; de frente toma 30% do dano até a postura quebrar (Quebra-guarda, aparar ou Uivo); postura 60 + 3 por nível |
| líder de bando | ×1,6 / ×1,2 | aliados a 8 m mordem 20% mais forte e andam 15% mais rápido; a cada 6 s ordena um cerco (dois vão pelos lados); se cai, o bando perde a moral e cada um foge com 50% de chance |

Vida em grupo: num bando de n membros, a vida de cada um é multiplicada por `1 / (1 + 0,25 (n − 1))` (o bando todo vale um pouco mais que um selvagem sozinho, não n vezes).

Composição pelo nível (`montarBando`): nível 1 e 2: dois comuns; 3 a 5: comum + atirador (ou curandeiro); 6 a 9: três, com escudeiro; 10+: líder + escudeiro + atirador + curandeiro (um de cada papel de suporte no máximo).

### 3.6 Dureza dos selvagens (para a simulação cair na faixa)

Números antigos: o monstro vencia 100% e cada luta durava de 0,5 a 1,4 s. Agora (`WILD_TUNING` e `WILD_GROWTH` em `src/data/wild.ts`):
- vida ×5 em todas as espécies (a luta de troca de golpes dura de 4 a 6 s);
- mordida ×6,2 (Rasteiro), ×4 (Escaldante) e ×2,7 (Geadinho): o Rasteiro tem a mordida base mais fraca e luta em nível mais baixo;
- crescimento por nível: vida +12%, mordida +8%, defesa +0,6 (antes 22%, 16% e 1,2). O antigo crescia mais rápido que o monstro e os selvagens de nível alto ficavam impossíveis com a dureza nova.
- Elites: a vida extra cai de 3 + 0,5 por traço para 2 + 0,25 por traço, porque a base já subiu.

A simulação do contrato é "troca de golpes": o monstro fica parado batendo, sem esquivar, sem itens e sem equipamento. Em jogo, esquiva, aparar, equipamento e o modo assistido (metade do dano) sobem muito a taxa; as medições de cada perfil estão no `docs/QA.md`.

### 3.7 Chefes novos (`src/data/chefes.ts`, `src/systems/chefes.ts`)

Os quatro ficam num registro próprio (`ChefeId`), fora de `BOSS_IDS`, para não mexer no `game.ts` nesta onda (ver §6). Cada um tem rosto próprio (`rosto` nos dados, montado em `src/render/chefesNovos.ts`).

| Chefe | Onde | Elemento | Nível recomendado | Mecânica que exige |
| --- | --- | --- | --- | --- |
| Brumagoa, a Mãe da Névoa | pântano com névoa (arena a preencher pelo MAPA) | água | 12 | some na névoa; o bote da névoa só dá para escapar com esquiva (perfeita a revela); qualquer reação (Tempestade em especial) também a revela |
| Altaneiro, o Gavião das Pedras | planalto de vento (arena a preencher) | vento | 18 | voa e só leva dano cheio exposto; o mergulho esquivado na hora certa o crava no chão; as penas-lâmina aparadas voltam para ele |
| Grilhão, o Carcereiro de Musgo | masmorra (a preencher) | terra | 10 | guarda frontal (leva 15%) até a postura quebrar: aparar a corrente de três golpes e o Quebra-guarda enchem a postura |
| Lumiara, a Tecelã de Espelhos | masmorra (a preencher) | luz | 20 | reflexos (só a verdadeira leva dano); aparar o raio quebra um espelho; escudo de luz que só uma reação quebra |

Assistido: névoa, voo e escudo caem sozinhos depois de um tempo; a guarda deixa passar 50% em vez de 15%; os avisos duram 35% a mais; a janela de aparar e a de esquiva crescem. Ninguém fica travado por não dominar uma mecânica.

## 4. Critérios de aceite (testáveis) e situação

Do contrato:
- [x] Teste de cada regra (pilha, cancelamento, limite do preço, recuperação): `tests/stacks.test.ts`, `tests/market.test.ts` (já existiam, passam).
- [x] Simulação com semente fixa: 1000 combates do monstro contra selvagem no nível do bioma: 55,0% (verdejante), 62,3% (brasa), 55,9% (gélido) em `tests/balance.test.ts`. O `it.fails` saiu.
- [x] Nenhum save antigo quebra: `tests/save32.test.ts` e `tests/save32v4.test.ts` (campos novos `world.chefes` e `world.reacoes`, com lixo virando padrão).

Meus:
- [x] Janela de aparar em ms, testada nas bordas: 160 aparou, 161 virou guarda, 401 acertou; assistido 280/281/581 (`tests/combate2.test.ts`).
- [x] Janela de esquiva perfeita em ms: 130 perfeita, 131 comum, 361 acertou; assistido 240/241. Câmera lenta 0,35 por 450 ms, recarga 2500 ms, sem câmera lenta com "Reduzir movimento".
- [x] Buffer: 150 ms guardou, 151 ignorou; 250 no assistido.
- [x] Combos: as sete correntes na ordem; a emenda vale até 380 ms.
- [x] 15 reações, sem repetir par, cada uma testada (`tests/reacoes.test.ts`).
- [x] Cada papel testado; tokens nunca passam do limite; o bando foge com 50% quando o líder cai (`tests/bando.test.ts`).
- [x] Cada chefe novo vencível no nível recomendado: atento 55,1% a 75,8%; casual no assistido 61,3% a 64,4%; quem não usa as mecânicas novas, 0% (`tests/chefes.test.ts`).
- [x] Rostos distintos: dados (no máximo um traço igual entre dois chefes, nenhum enfeite repetido) e malhas (assinaturas diferentes), mais as fotos do smoke de jogo `tests/browser/smoke32_combate2.py` (antes, `tools/smokes/smoke32.py`, removido na integração).
- [x] `npx tsc --noEmit`, `npx vitest run` e `npx vite build` passam (contagem no relatório).

Medidas completas e premissas: seção da fase 32 no `docs/QA.md`.

## 5. API de integração (próxima onda: cena de combate, SOM e EFEITOS)

Tudo é puro e fica em `src/systems` e `src/data`. A cena guarda um `Lutador` por herói, um `RegistroMarcas` por cena, um `Bando` por grupo e uma `LutaChefe` por chefe novo.

### 5.1 Entrada do jogador → regra

| Entrada (teclado / controle / toque) | Chamada | Observação |
| --- | --- | --- |
| Golpe leve (o botão do ataque básico de hoje) | `comandar(lutador, 'L')` | substitui `melee()`; o dano entra no evento `golpeAtivo` |
| Golpe pesado (segurar o ataque, ou um botão novo) | `comandar(lutador, 'P')` | |
| Aparar (botão novo; no toque, um botão ao lado da esquiva) | `comandar(lutador, 'aparar')` | |
| Esquivar (o de hoje) | `comandar(lutador, 'esquivar')` | a esquiva do game.ts (dash e i-frames) continua; o lutador só mede a esquiva perfeita |
| Cada quadro | `passo(lutador, dtReal)` | dt **real** em ms; devolve `golpeAtivo`, `golpe`, `aparoNoVazio` |
| Velocidade do mundo | `escalaTempo(lutador)` | multiplica o dt do mundo (câmera lenta); o relógio do lutador continua real |
| Golpe do jogador acertou | `gastarContra(lutador)` | multiplica o dano pelo contra-golpe, uma vez |
| Pausa de impacto | `hitstopDe(passo, critico)` | ms de pausa do mundo (o evento `hitstop` também traz isso) |

Dano de um golpe do combo (no `golpeAtivo`): `rollHit(meleePower × passoDe(corrente).dano × gastarContra(l), defesa, ...)`. Postura: `passo.postura` (dobrada com `quebraGuarda` contra guarda).

### 5.2 Golpe inimigo → regra

- Mordida de selvagem: quando `stepWild` devolve `bite`, chamar `resolverImpacto(lutador, { defesa: 'aparavel', acertaria: true })` e multiplicar o dano por `danoMult` (0 aparado, 0,5 guarda). Aparado: somar postura no selvagem (escudeiro: `golpeNoEscudeiro`).
- Tiro de atirador: `passoBando` devolve `impactos`; resolver como aparável; se `aparado`, devolver `danoDevolvido(impacto)` ao atirador.
- Chefe novo: `passoChefe(luta, dtJogo, rng, marcas)` devolve `impactos`; para cada um, `resolverImpacto` com `golpe.defesa` e depois `responderImpacto(luta, impacto, resultado)` (reflete, quebra espelho, revela, crava, expõe).
- Golpe do jogador num chefe novo: `golpeNoChefe(luta, marcas, { dano, elemento, postura, quebraGuarda }, rng)` com o dano já mitigado; usar `resultado.dano`.

### 5.3 Reações

- Em `spellHit` (game.ts), trocar `elementCombo(w, el)` por `reacaoOuCombo(marcas, w, el, agoraMs)`. Com reação: `aplicarReacao(marcas, reacao, w, combat.inRadius(w.x, w.z, 5), poder, agoraMs)`, multiplicar o dano por `mult`, aplicar `area.fracao` aos `atingidos`, curar `curaAtacante × dano`, guardar o `campo` numa lista e chamar `passoCampos(campos, selvagens, agoraMs)` a cada quadro.
- Primeira vez de cada reação: `registrarReacao(session.world, id)` devolve true → balão "Reação descoberta: Vapor!".

### 5.4 Bandos

- Ao criar selvagens próximos em grupo (spawn), `composicaoPorNivel(nivel, rng)` e `criarBando(id, selvagens, papeis, JANELAS[modo].tokens)`.
- A cada quadro: `passoBando(bando, porId, { px, pz, dtMs, rng, golpeados })` e, para cada membro, `stepWild(w, ctxDoMembro(membro, ctxDeSempre), chao)`.
- `vidaEmGrupo(n)` também deve valer para as ondas da Fenda e para os ajudantes chamados pelos guardiões, que hoje nascem com a dureza nova (ver §3.6).
- Sinal visual do papel: `PAPEIS[papel].icone` sobre a cabeça e `acessorio` no corpo.

### 5.5 Chefes novos

- Registro: `CHEFES`, `CHEFE_IDS`, `CRIATURAS_CHEFES` (formato `WildSpeciesDef`, pronto para entrar no `CREATURES`). `posicao` é `null` até o MAPA preencher (arenas do pântano e do planalto em `docs/planos/fase-31.md`, branch `v4/mapa`; masmorras `carcereDeMusgo` e `galeriaDosEspelhos`).
- Modelo: `SculptCreature` com `criatura.body` e `criatura.look`; rosto: `montarRosto(def.rosto, raioDaCabeca)` no osso da cabeça, no lugar do rosto genérico.
- Efeitos: `criarNevoa`, `densidadeDaNevoa`, `criarEscudo`, `posicoesDosReflexos`, `COR_DEFESA` (aviso amarelo apara, vermelho esquiva, laranja área).
- Vitória: `registrarVitoria(session.world, id)` (true na primeira).

### 5.6 Eventos para SOM e EFEITOS (`src/systems/eventosCombate.ts`)

A cena publica com `emitirCombate2(eventos)`; quem escuta usa `ouvirCombate2(fn)`.

| Evento | Sugestão de som | Sugestão de efeito |
| --- | --- | --- |
| `golpe` (corrente, pesado, fim) | balanço leve ou pesado; o fim mais grave | trilha no membro |
| `golpeAtivo` | — (o impacto vem do acerto) | quadro do impacto |
| `hitstop` (ms) | — | pausa do mundo por `ms` |
| `aparoPerfeito` | "tim" metálico brilhante | faísca branca e anel curto |
| `guarda` | batida abafada | faísca pequena |
| `aparoNoVazio` | clique seco | nenhum |
| `esquivaPerfeita` | sopro invertido | rastro fantasma do monstro |
| `cameraLenta` (fator, ms) | abafar o mix (filtro passa-baixa) por `ms` | vinheta leve |
| `contraGolpe` | carga curta | brilho no corpo até o próximo golpe |
| `posturaQuebrada` | vidro rachando grave | estrelas girando sobre o alvo |
| `marcaElemental` | — | aro da cor do elemento no alvo |
| `reacao` (id, x, z, raio) | som próprio por reação | `REACOES[id].cor` e o `raio` |
| `aviso` (defesa, ms) | aviso por tipo de defesa | marca no chão com `COR_DEFESA[defesa]` |
| `papel` (disparo, cura, curaInterrompida, proteger, ordem, fuga, moralQuebrada) | um som por ação | ícone do papel pisca |
| `chefe` (fase, escondeu, revelou, voou, pousou, cravou, escudo, escudoQuebrado, espelhos, espelhoQuebrado, guardaQuebrada, exposto, marca) | deixa da música, rugido, vidro | névoa, bolha, reflexos |

## 6. O que NÃO foi feito nesta onda (restrição do orquestrador)

- Não editei `src/game.ts` nem `src/main.ts`: ligar o Combate 2.0 à cena é da próxima onda (§5).
- A dureza nova dos selvagens já vale no jogo (ela está em `wildStats`). Enquanto a cena não tiver aparar, combos e `vidaEmGrupo`, as ondas da Fenda e os ajudantes dos guardiões ficam mais duros que o planejado. Passo da integração: aplicar `vidaEmGrupo` nesses dois lugares.
- Os guardiões antigos foram medidos com a Investida. Depois de ligar os combos e as reações, rodar de novo `tests/balance.test.ts` (parte dos chefes) e, se passarem da faixa, subir a vida deles.

## 7. Arquivos

Novos: `src/data/combate2.ts`, `src/data/reacoes.ts`, `src/data/papeis.ts`, `src/data/chefes.ts`, `src/systems/combate2.ts`, `src/systems/eventosCombate.ts`, `src/systems/reacoes.ts`, `src/systems/bando.ts`, `src/systems/chefes.ts`, `src/render/chefesNovos.ts`, `tests/combate2.test.ts`, `tests/reacoes.test.ts`, `tests/bando.test.ts`, `tests/chefes.test.ts`, `tests/chefesVisual.test.ts`, `tests/save32v4.test.ts`, `tests/helpers/simChefe.ts`.

Alterados: `src/data/wild.ts` (dureza), `src/systems/combat.ts` (`wildStats`), `src/systems/wild.ts` (elite, `destino` e `semMordida` no contexto), `src/systems/quests.ts` e `src/systems/save.ts` (campos novos), `tests/balance.test.ts`, `tests/combat.test.ts`, `tests/boss.test.ts` (expectativas da dureza nova), `docs/QA.md` (seção nova no fim).

## 8. O que o orquestrador deve juntar no README e no CONTRATO

- README (arquitetura): `src/systems/combate2.ts` (aparar, esquiva perfeita, combos, buffer, postura), `src/systems/reacoes.ts` (marcas e 15 reações), `src/systems/bando.ts` (papéis e IA de grupo), `src/systems/chefes.ts` (chefes novos), `src/systems/eventosCombate.ts` (eventos para som e efeitos), `src/render/chefesNovos.ts` (rostos e efeitos dos chefes novos).
- CONTRATO, fase 32: marcar os três critérios como cumpridos (números acima) e anotar que a simulação passou a cumprir a faixa com a dureza nova dos selvagens (vida ×5; mordida ×6,2, ×4 e ×2,7; crescimento 12%, 8% e 0,6).
- CONTRATO, §14 (complemento da 32): aparar, esquiva perfeita, combos, reações, papéis e os quatro chefes entregues como regra pura com teste; a ligação à cena fica para a onda de integração.
- Nenhuma dependência nova.

## 9. Onda de integração: o que ficou ligado ao jogo

Base: `v4/integra` @ 7ac71ac (divisão do `game.ts` da fase 35). Ações e respostas em `src/jogo/combate2.ts` (parte `Combate2Part`, métodos com nome único); o que roda a cada quadro no sistema `src/jogo/sistemas/combate2.ts`; o estado (`c2`) é um campo do `Game`.

### 9.1 Os passos da §5

| Passo | Onde | Como ficou |
| --- | --- | --- |
| 1. Entrada → `comandar` | `onAction` (entrada.ts) | `atacar` = L, `golpePesado` = P, `aparar`, `esquivar` (a esquiva só conta se o salto sair). O buffer que solta uma esquiva também faz o salto. A Investida (`melee`) fica só como código antigo, sem botão. |
| 1b. Passo e tempo | sistema `combate2` | `passo(lutador, dt real)`; hitstop e câmera lenta multiplicam só o dt da cena de combate (`escalaDoMundoC2`), o herói anda no tempo real. |
| 2. Golpe inimigo → `resolverImpacto` | `onBite` (combate.ts) | Mordida e tiro: aparável; especiais dos guardiões antigos: só esquiva; golpes dos chefes novos: a defesa do golpe. Aparado: o selvagem fica tonto; tiro aparado volta para o atirador. |
| 2b. Esquiva perfeita | `esquivarC2` | Medida no começo da esquiva ("começou até 130 ms antes do impacto"), contra a mordida preparada que ia pegar e contra o golpe do chefe com o herói na marca. Medir no impacto falhava: o salto tira o herói do alcance e a mordida nem sai. |
| 3. Reações | `spellHit` → `reacaoNoGolpeC2` | `reacaoOuCombo` no lugar de `elementCombo`; área, campo, cura, postura no escudeiro; "Reação descoberta" na primeira vez (`registrarReacao`). |
| 4. Bandos | ganchos `spawned` e `wildCtx` da cena | 30% dos agressivos que nascem sozinhos chamam o bando (papéis por `composicaoPorNivel`, ícone do papel no nome). Ondas da Fenda e ajudantes dos guardiões viram bando (`vidaEmGrupo` e papéis). |
| 5. Chefes novos | `acordarChefeNovo` e `passoChefeNovo` | Brumagoa e Altaneiro acordam sozinhos nas arenas do mundo (Lagoa Turva e Mesa do Vendaval). Grilhão e Lumiara: `acordarChefeDaMasmorra('fornoAntigo' / 'observatorio', x, z)` para a sala final (o MAPA chama). Rosto próprio no osso da cabeça (`SculptCreature.usarRostoProprio` + `montarRosto`), marca no chão com a cor da defesa, névoa, voo, escudo e reflexos translúcidos, barra do chefe, música por fase, recompensa e `registrarVitoria`. |
| 6. Eventos | `emitirCombate2` | Todos os eventos do lutador, das reações, dos bandos e dos chefes novos são publicados (para SOM e EFEITOS). |

Também: `await ativarModelosGlb()` no boot (main.ts, sem travar se faltar arquivo); `genome.faceSeed = w.id` nos selvagens (combatScene.addView); modo assistido com as janelas maiores (o lutador segue `settings.access.assist`; "Reduzir movimento" tira a câmera lenta).

### 9.2 Botões

| Ação | Teclado | Controle | Toque |
| --- | --- | --- | --- |
| Golpe leve (combo) | 1 / clique | X | 💥 |
| Golpe pesado | X / botão do meio | Y quando não há nada para interagir | 🔨 (coluna da esquiva) |
| Aparar | Z | B parado (sem direção); B com direção esquiva | 🛡 (coluna da esquiva) |

Os 16 botões do controle já tinham dono; por isso os dois golpes novos são de contexto, e a dica do controle diz isso.

### 9.3 Decisões de número da integração

| Decisão | Valor | Por quê |
| --- | --- | --- |
| Chance de bando | 30% dos agressivos que nascem sozinhos | O mundo continua com selvagens soltos; o bando é um encontro |
| Hitstop no mundo | fator 0,04 (quase parado) | Parar de todo travaria a IA; 4% dá o peso sem perder o quadro |
| Chefe novo em revanche | nível +2 por vitória (até +10) | Mesma ideia dos guardiões |
| Dica depois de perder | uma das dicas do chefe | Pedido do plano (§3): a dica é o que salva o "casual sem ajuda" |
| Mordida longe demais | ignorada (mais de 2,4 m + corpo + 2 m) | Um desmaio no meio do quadro levava o herói à clareira e a mordida já preparada derrubava de novo (falha do smoke07) |
| Começo gentil (`WILD_COMECO`) | mordida ×0,92 no nível 1 | O primeiro Rasteiro era o ponto mais duro da curva (49%); agora 59%, o bioma 64,8% (contrato 40% a 70%) |
| Dica "Aparar" | na primeira vez que um selvagem vem para cima | Aparando, o jogador novo vence quase todas as primeiras lutas |
| Clipes do corpo (ARTE, fase 27) | `ligarClipesDeCombate2` uma vez, no `init` do sistema combate2 | O evento 'golpe' toca o clipe do combo; aparar e esquivar tocam os seus; o dano do combo fica no `golpeAtivo` da regra, o mesmo instante do `impacto` do clipe |
| Voo na luta do chefe novo (VOO) | `bloqueiosDeVoo.add('chefe')` ao acordar, `delete` em `encerrarChefeNovo` | Todo fim de luta passa por ali (vitória, derrota, fuga, saída da masmorra, título) |
| Efeitos da fase 28 (EFEITOS) | localizador: chefe novo pela luta, espelhos reais (`reflexosDoChefeC2`), chão de agora | O estouro do aparo, a área da reação e o brilho do disparo saíram da cena: são do motor, pelos eventos (sem efeito em dobro) |
| Chão do espaço (MAPA) | `CombatScene.usarChao` a cada quadro | Dentro da masmorra, selvagens e chefe pisam no chão e batem nas paredes do espaço |
| Aviso do bote e das marcas antigas | evento `aviso` (aparável / esquivável) | O som e os efeitos escutam `ouvirCombate2`; os avisos do bando e dos chefes novos já saíam das regras |

### 9.4 Medidas

- Guardiões antigos com combos e reações (1000 lutas): preparado 65,4% a 69,4% (faixa 55% a 75%); 3 níveis abaixo 18% a 39%; repetindo uma habilidade até 1,2%. Vida dos guardiões sem mudança. Números em `docs/QA.md`.
- Smoke de jogo `tests/browser/smoke32_combate2.py`: 33/33 com GPU (inclui os eventos publicados, os clipes do combo, o Grilhão no Forno Antigo, o bloqueio do voo e o som e os efeitos no aparo, na esquiva perfeita e na reação).
- Primeira luta de um jogo novo (`tests/balance.test.ts`): 65,5% sem defesa, 79,9% com um quarto das mordidas defendidas, mediana de 3,7 s.
- smoke07 batia 14 vezes num Rasteiro com 5 vezes a vida: agora bate até ele cair (limite de 25 s). smoke13 dormia 1,9 s para um rugido de 1,6 s de tempo do mundo (que anda devagar com a máquina ocupada, quadros acima de 50 ms): agora espera a barra sair de "imune". O elite fica entre 2,25 e 2,75 vezes a vida (a base já é 5 vezes mais dura).

### 9.5 Pendências

- ~~Grilhão e Lumiara dependem da sala final da masmorra (MAPA)~~: ligado depois do merge do MAPA. O sistema `combate2` vigia também as arenas das masmorras (coordenadas do espaço) e a `CombatScene` usa o chão do espaço lá dentro (`usarChao`). O baú de cada masmorra dá uma runa de nível 2 da família dela (`RUNA_DA_MASMORRA`).
- Acessório do papel no corpo (só o ícone no nome, por enquanto).
- O nome do lugar no HUD mostrava o bioma antigo na Lagoa Turva; depois do merge o MAPA lê o lugar por `lugarDoHud` (conferir em jogo).
