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
| atirador | ×0,7 / ×0,8 | fica entre 7 e 10 m; foge se o jogador chega a 5 m; dispara a cada 2,8 s com 700 ms de aviso; o projétil pode ser aparado e volta para ele |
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

## 4. Critérios de aceite (testáveis)

Do contrato:
- [ ] Teste de cada regra (pilha, cancelamento, limite do preço, recuperação): já existiam e continuam passando.
- [ ] Simulação com semente fixa: 1000 combates do monstro contra selvagem no nível do bioma dão vitória entre 40% e 70% nos três biomas (`tests/balance.test.ts`, sem `it.fails`).
- [ ] Nenhum save antigo quebra (migração testada): `tests/save32v4.test.ts`.

Meus:
- [ ] Janela de aparar medida em ms e testada nas bordas (159 ms aparou, 161 ms virou guarda; normal e assistido).
- [ ] Janela de esquiva perfeita medida em ms e testada nas bordas; câmera lenta com fator, duração e recarga testados; sem câmera lenta com "Reduzir movimento".
- [ ] Buffer de entrada: um comando apertado até 150 ms antes do fim da recuperação sai; com 151 ms, não.
- [ ] Combos: cada corrente da tabela sai na sequência certa; passou da janela de emenda, volta ao começo.
- [ ] A tabela de reações tem os 15 pares, sem repetição, e cada reação é testada (dano, estado, área).
- [ ] Cada papel tem teste do comportamento; tokens de ataque nunca passam do limite; o bando foge quando o líder cai.
- [ ] Cada chefe novo vence na simulação com o monstro no nível recomendado (perfil atento: de 50% a 80% de 1000 lutas) e no modo assistido (perfil casual: ao menos 60%).
- [ ] Cada chefe novo tem nome original e rosto distinto dos outros (teste compara os descritores e as malhas do rosto).
- [ ] `npx tsc --noEmit`, `npx vitest run` e `npx vite build` passam.

## 5. API de integração (para a próxima onda, SOM e EFEITOS)

Detalhada no fim do trabalho (seção 7), com os nomes finais de funções e eventos.

## 6. O que NÃO foi feito nesta onda (restrição do orquestrador)

- Não editei `src/game.ts` nem `src/main.ts`: ligar o Combate 2.0 à cena é da próxima onda. Os sistemas são puros e testados; a cena só precisa chamar a API da seção 7.
- `README.md` e `CONTRATO.md` não foram tocados; o que deve entrar neles está na seção 8.
