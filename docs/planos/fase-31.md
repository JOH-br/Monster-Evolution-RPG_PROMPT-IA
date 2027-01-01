# Fase 31: mapa maior, em blocos, com dinâmica (plano do agente MAPA)

Este plano fecha a fase 31 do `CONTRATO.md` junto com os complementos da seção 14: dois biomes novos, cavernas e masmorras curtas com quebra-cabeças, interior das casas, a Toca do monstro e os eventos do mundo.

## 1. Ponto de partida (verificado no código em 2027-01-01)

Uma passada anterior já deixou pronta a base da fase 31. O que existe e funciona:
- Mapa de 1024 m (`DEFAULT_WORLD.size`), com o centro de 480 m idêntico à v3 (teste em `tests/mapa.test.ts`, com uma cópia do campo da v3 como referência).
- Blocos de 64 m (`src/world/chunks.ts`), malha por bloco com saia (`src/world/chunkTerrain.ts`), Web Worker (`src/render/chunkWorker.ts`), 3 níveis de detalhe (32, 16 e 8 segmentos), cache LRU de 120 malhas e o `ChunkStreamer` ligado ao jogo.
- Ecologia por setor de 256 m (`src/systems/ecologia.ts`), quatro totens novos e a exploração migrada da v3.

O que faltava, e é o trabalho desta passada:
- As medições de navegador (FPS, chamadas de desenho, travada ao cruzar um bloco). O roteiro de QA as marca como pendentes.
- Todos os complementos da seção 14.

## 2. Decisões de tamanho (mundo denso, não enorme)

O mapa continua com **1024 m**. A pesquisa sobre mundos abertos (seção 9) é unânime: o que dá a sensação de tamanho é a densidade de lugares com algo a fazer, não a área.

Mas o anel novo (de 240 m a 512 m do centro) quase não tinha chão útil:
- a cordilheira da v3 descia ao longo de 160 m;
- a borda nova começava em 410 m.

Sobravam uns 10 a 50 m de vale por lado. A mudança é só fora dos 480 m:

| Número | Antes | Agora | Por quê |
| --- | --- | --- | --- |
| Descida da cordilheira da v3 | 240 → 400 m | 240 → 340 m | libera 60 m de chão no anel |
| Início da borda do mapa | 0,80 × 512 = 410 m | 0,88 × 512 = 451 m | mais 40 m de vale antes da parede |
| Faixa útil do anel | ~10 a 50 m | ~110 m | cabem os dois biomas novos e as masmorras |

Regra de densidade adotada: do ponto onde o jogador está, ele deve ver outro lugar com função (totem, entrada de masmorra, ninho, arena, aldeia) ou chegar a um em menos de 30 s de corrida (10,2 m/s, cerca de 300 m). O teste `tests/mapa31.test.ts` mede o maior vão entre lugares no anel.

## 3. Biomas novos

Os dois ficam no anel, fora dos 480 m da v3: por isso o centro continua idêntico.

O tipo `BiomeId` (3 biomas) fica como está, porque o jogo usa `Record<BiomeId, …>` em clima, música, missões, veios e save, e o `game.ts` está sendo dividido agora. Entra um tipo maior, `BiomaId = BiomeId | 'pantano' | 'planalto'`, com a função `world.biomaAt(x, z)`. Cada bioma novo tem um "bioma-pai" (`verdejante` nos dois): o `biomeAt` antigo devolve o pai, então todo o código atual continua coerente (clima, selvagens, música) até a integração trocar para o `biomaAt`.

### Pântano: Brejo das Brumas (leste)

- **Onde:** máscara `x > ~320 m`, faixa de `z` entre -190 e 60, com borda ondulada por ruído.
- **Relevo:** chão quase plano entre -1 e 1,8 m. Cerca de 30% fica abaixo da água, formando poças e canais rasos que dá para atravessar nadando. Nenhuma parede íngreme.
- **Cor:** verde-oliva escuro, lama marrom, musgo nas margens.
- **Temperatura base:** 24 °C, úmido.
- **Névoa:** 0,65 (a distância da neblina cai para 45% de dia e 30% à noite), com cor verde-acinzentada.
- **Cenário:** árvores mortas, cogumelos gigantes e juncos.
- **Veio:** Musgo do Brejo.

### Planalto de vento: Planalto dos Ventos (oeste)

- **Onde:** máscara `x < ~-300 m`, faixa de `z` entre -180 e 50.
- **Relevo:** mesa a cerca de 24 m, em terraços de 3 m (inclinação menor que o limite de subida do corpo, 1,5).
- **Cor:** capim dourado, pedra ocre nos degraus.
- **Temperatura base:** 14 °C, mais o frio da altitude (cerca de 8 °C em cima).
- **Vento:** força-base 0,85, contra 0,35 nos outros biomas. Isso soma à subida do voo da fase 30 e alimenta o som.
- **Cenário:** pilares de pedra esculpidos pelo vento e capim alto.
- **Veio:** Pedra-Vento.

### Para o agente SOM (clima e som desejados)

| Bioma | Clima | Ambiente sonoro desejado |
| --- | --- | --- |
| Pântano | Névoa quase sempre; garoa 35% do tempo, chuva 20%; noite mais escura (névoa sobe). | Coaxar grave e espaçado (2 a 6 s), borbulhas de lama, zumbido de insetos à noite, gotas caindo na água, pássaro distante de dia. Passos: lama (chapinhado curto). Vento quase ausente. Música: tom menor, lenta, com pedal grave. |
| Planalto | Céu limpo 60% do tempo; rajadas fortes a cada 60 s (regra do `vento.ts`); às vezes tempestade de poeira leve. | Vento contínuo com assobio que sobe e desce com a força (`ventoEm`), rajadas com estalo de capim, sinos de pedra (pilares ocos) raros, ave de rapina longe. Passos: capim seco e pedra. Música: aberta, com notas longas e intervalo de quinta. |

A força do vento e a névoa por posição saem de `atmosferaEm(world, x, z, clock)` em `src/world/regioes.ts`. O som pode ler daí.

## 4. Lugares novos (`src/data/lugares31.ts`)

Todos têm posição fixa e teste de "dentro do mapa, com folga de 20 m da borda, em terra firme, com inclinação baixa e longe de outros lugares".
- **2 totens novos:** um no pântano e um no planalto. Total: 12.
- **6 entradas de masmorra:** uma em cada bioma (3 antigos e 2 novos) e uma ruína no anel norte.
- **4 arenas reservadas** para o agente RPG: 2 no mundo e 2 dentro de masmorras, com posição e raio.
- **A entrada da Toca do monstro**, perto da Clareira.
- **Ninhos** (eventos).

Os blocos do anel não põem árvore nem pedra em cima desses lugares: o `chunkProps` consulta o círculo reservado de cada um.

### Arenas reservadas para o agente RPG

| Id | Onde | Centro | Raio | Observação |
| --- | --- | --- | --- | --- |
| `arenaPantano` | mundo, Brejo das Brumas | ver `ARENAS_31` | 18 m | Chão plano e seco no centro, poças em volta: dá para um chefe de água ou veneno. |
| `arenaPlanalto` | mundo, Planalto dos Ventos | ver `ARENAS_31` | 18 m | Topo de terraço, vento forte: dá para um chefe de vento que empurra. |
| `arenaForno` | masmorra Forno Antigo, sala final | local (0, -8) | 7 m | Sala de 16 × 16 m, fechada até o quebra-cabeça ser resolvido. |
| `arenaEstelar` | masmorra Observatório Caído, sala final | local (0, -9) | 7 m | Sala de 16 × 16 m, com luz e sombra. |

As coordenadas exatas estão em `src/data/lugares31.ts` (`ARENAS_31`), e o teste garante que cada arena do mundo é plana o bastante e que cada arena de masmorra cabe na sala.

## 5. Masmorras curtas com quebra-cabeças

### Formato

- Cada masmorra é um **espaço** próprio: uma grade de ladrilhos de 2 m, escrita como texto no arquivo de dados (`src/data/masmorras.ts`), com coordenadas locais centradas em (0, 0).
- O jogo troca o chão (`heightAt`, `limit`, `resolve`) pelo do espaço ao entrar, do mesmo jeito que a Fenda já é uma cena à parte.
- Duração-alvo: de 4 a 8 minutos. São de 2 a 4 salas, 1 ideia principal e 1 variação.
- Tudo é resolvível com o que há dentro: uma **fonte elemental** dá uma carga do elemento, então o jogador não depende da afinidade do monstro. Quem tem magia daquele elemento pode usá-la direto (atalho).

### Peças

| Símbolo | Peça | Regra |
| --- | --- | --- |
| `#` | parede | bloqueia |
| `.` | chão | livre |
| `S` | entrada/saída | onde o jogador aparece |
| `L` | alavanca | alterna ligada e desligada quando o jogador a usa ao lado |
| `P` | placa de pressão | apertada enquanto o jogador ou um bloco está em cima |
| `B` | bloco | empurrado um ladrilho por vez, não passa por parede, porta, outro bloco nem buraco |
| `D` | porta | abre quando a condição dela é verdadeira (lista de placas e alavancas) |
| `~` | fosso ou água funda | bloqueia até virar ponte (elemento) |
| `G` | parede de gelo | some com fogo |
| `V` | cipó | some com fogo |
| `R` | laje de terra | com terra, ergue uma ponte sobre o fosso ligado |
| `T` | turbina | com vento, abre a comporta ligada |
| `C` | cristal apagado | com luz, acende e abre a porta de luz ligada |
| `F` | fonte elemental | dá uma carga do elemento dela (uma por vez) |
| `X` | arena de chefe ou altar final | objetivo |
| `$` | baú | recompensa opcional |

**Sequência de alavancas.** Uma porta pode pedir alavancas numa ordem. Errar desliga todas, a regra "errou, reinicia" da pesquisa.

### As 6 masmorras

| Id | Nome | Bioma | Ideia | Elemento | Final |
| --- | --- | --- | --- | --- | --- |
| `grutaMusgo` | Gruta do Musgo | Verdejante | alavanca abre porta; bloco numa placa segura a outra | terra (ponte) | altar com baú |
| `cavernaCristal` | Caverna Cristalina | Gélido | derreter gelo para liberar um bloco; dois blocos em duas placas | fogo | altar com baú |
| `fornoAntigo` | Forno Antigo | Brasa | sequência de 3 alavancas; cipó queimado | fogo e terra | **arena de chefe** |
| `cisternaBrejo` | Cisterna Afogada | Pântano | placa que só segura com bloco; ponte de terra sobre a água | terra | altar com baú |
| `fendaVentos` | Fenda dos Ventos | Planalto | turbinas abrem comportas; bloco numa placa | vento | altar com baú |
| `observatorio` | Observatório Caído | Gélido, anel norte | cristais de luz e sequência de alavancas | luz | **arena de chefe** |

Critério próprio: um **resolvedor** (busca em largura sobre o estado: posição do jogador, blocos, alavancas, cargas e obstáculos destruídos) usa as mesmas funções da regra do jogo e prova, em teste, que cada masmorra chega ao final só com o que tem dentro. O teste também garante que nenhuma chega ao final sem passar pelo quebra-cabeça: com as portas travadas, o final fica inalcançável.

### Progresso no save

`session.mundo.masmorras[id] = { feita, bau }`. O estado do quebra-cabeça não é salvo: as salas são curtas e reiniciam ao entrar. Masmorra feita abre com as portas abertas.

## 6. Interior das casas das aldeias

- Cada aldeia tem 4 casas (posição e porta já definidas em `buildVillage`, com ângulos 0,4 / 1,9 / 3,3 / 4,6).
- `casasDaAldeia(v)` devolve as mesmas posições, como regra pura.
- `interiorDaCasa(v, i)` gera o interior: um espaço redondo de 7 m com cama, mesa, baú e lareira ou fogareiro, conforme o bioma. Os móveis variam pela semente da casa e são sempre os mesmos para a mesma casa.
- A porta fica de frente para o centro da aldeia, como no modelo 3D.
- Entrar pela porta (a até 1,6 m dela) troca o chão para o interior.

## 7. A Toca do monstro

- A entrada é uma gruta perto da Clareira, numa posição livre de cenário (teste).
- Dentro, uma sala de 12 × 10 ladrilhos de 1 m, com:
  - uma porta;
  - paredes que aceitam peças de parede;
  - chão que aceita móveis e tapetes.
- **Catálogo:** 24 peças. Cada uma tem:
  - tamanho (largura × fundo);
  - camada (tapete, móvel ou parede);
  - origem (achado, forja ou troféu);
  - custo em itens que já existem no jogo, ou uma condição, como chefe vencido ou masmorra feita.
- **Regras puras:**
  - a peça cabe na sala;
  - não sobrepõe outra da mesma camada (o tapete fica embaixo de móvel);
  - peça de parede só fica encostada na parede;
  - a porta e um caminho livre da porta até a cama ficam sempre abertos;
  - no máximo 40 peças.
- **Conforto:** soma das peças, com bônus por variedade, limitado a 100. Vira um bônus de descanso quando o jogador dorme na Toca (a regra está pronta; o efeito no jogo é integração).
- **Save:** `session.mundo.toca = { pecas: [{ peca, x, z, rot }], guardadas: { peca: n } }`. Save antigo sem o campo abre com a Toca vazia e a cama de palha inicial.

## 8. Eventos do mundo e ecologia

Tudo é função pura de (semente, dia ou relógio), sem dado novo no save, exceto o que o jogador colheu (que já vai em `session.harvested`).

- **Chuva de meteoros.**
  - Em 1 de cada 4 dias (sorteio pela semente e pelo dia), entre 21h e 3h, num setor de 256 m do anel ou do centro.
  - Caem de 3 a 5 meteoros em terra firme, longe de aldeias. Cada um deixa um veio de **Minério Estelar** (item novo, raro) que dura 2 dias do jogo.
  - A id é `meteoro-<dia>-<n>`, então a colheita vai no save como qualquer veio.
- **Migração de selvagens.**
  - A regra de borda dia/noite continua.
  - Entra a migração de bando: a cada 3 dias, um bando de 4 a 6 selvagens de um bioma cruza para um bioma **vizinho** por uma rota de pontos, andando ao longo do dia.
  - A lista de vizinhos é um dado (`VIZINHOS`), e um teste confere, amostrando o mapa, que cada par declarado se toca de verdade.
- **Ninhos.**
  - Pontos fixos por bioma (2 em cada). Cada ninho tem ovos quando está "ativo", num ciclo de 5 dias com 3 dias ativos.
  - Enquanto tem ovos, fica guardado por um adulto agressivo.
  - Pegar o ovo marca o ninho como colhido até o próximo ciclo. A chave fica em `harvested`.
- **Ecologia determinística.** Mesma semente e mesmo dia dão o mesmo resultado. A migração só vai para bioma vizinho (teste).

## 9. Selvagens novos (dados; a arte é do agente ARTE)

São 4 espécies, 2 por bioma novo, cada uma com **rosto próprio**.
- O campo `rosto` descreve, em dados: formato e número de olhos, pupila, boca, dentes e marcas.
- O teste garante que não há dois rostos iguais entre elas, nem com os rostos de referência das 3 espécies atuais.

| Id | Nome | Bioma | Base | Elemento | Cor (corpo / detalhe) | Rosto |
| --- | --- | --- | --- | --- | --- | --- |
| `lodoso` | Lodoso | Pântano | quadrúpede | água | verde-lodo / bege | olhos altos e salientes (de sapo), pupila horizontal, boca larga sem dentes, pintas nas bochechas |
| `brumeiro` | Brumeiro | Pântano | serpente | sombra | cinza-azulado / lilás | 4 olhos pequenos em losango, pupila em fenda, boca fina com 2 presas, máscara escura |
| `ventania` | Ventania | Planalto | alado | vento | areia / azul-céu | olhos grandes redondos voltados para a frente (de coruja), bico curto, penacho na testa |
| `rochedo` | Rochedo | Planalto | bípede | terra | ocre / musgo | olhos fundos sob uma sobrancelha de pedra, boca quadrada com dentes retos, rachaduras na face |

## 10. Renderização

- **Bioma novo no terreno.** A cor por vértice vem da mistura dos 5 biomas. O worker já constrói com a cor, então nada muda no streamer.
- **Cenário novo:**
  - `arvoreMorta`, `cogumelo` e `pilarVento` são `PropKind`s novos, com forma perto e longe em `scenery.ts`;
  - os juncos e o capim entram como decoração (`DecorKind` `junco` e `capim`).
- **Travada ao cruzar um bloco.**
  - Antes, o streamer refazia todos os `InstancedMesh` de cenário e descartava os materiais a cada bloco novo. Descartar o material pode obrigar o navegador a compilar o shader de novo.
  - Agora os materiais ficam em cache, os arbustos e veios são atualizados sem recriar o material, e a recontagem acontece no máximo uma vez a cada 250 ms.
  - A página `mundo.html` mede o antes e o depois.
- **Névoa por região.** O novo `GameRenderer.setRegiao(atm, blend)` escurece a neblina e a aproxima no pântano; no planalto, deixa o céu mais claro.
- **Espaços (masmorra, casa, Toca).**
  - `src/render/espacoRender.ts` monta um `THREE.Group` a partir da grade: chão, paredes por `InstancedMesh`, portas, alavancas, placas, blocos, obstáculos e móveis.
  - Ele atualiza só o que muda (porta, alavanca, placa, bloco).

## 11. API de integração (para a próxima onda, quem liga ao `game.ts`)

### A cada quadro, no mundo aberto

```ts
streamer.update(p.x, p.z);                                  // já ligado
const atm = atmosferaEm(world, p.x, p.z, s.clock);          // névoa, vento, cores
gfx.setRegiao(atm, damp(2, dt));
const bioma = world.biomaAt(p.x, p.z);                      // 5 biomas, para HUD, música, som
const ev = eventosAtivos(world, s.clock);                   // meteoros, bando migrando, ninhos ativos
//   ev.veios: veios de meteoro para a busca de interação (id em harvested)
//   ev.bando: pontos e espécie do bando em trânsito (spawn perto do jogador)
//   ev.ninhos: ninhos ativos e o guardião
```

O sorteio de espécie (`spawnBiomeAt` em `combat`) passa a usar `biomaMigratorioEm(world, x, z, clock)`, que devolve um `BiomaId`, e `selvagensDoBioma(bioma)` (dados de `src/data/wild31.ts`).

### Entrar e sair de um espaço (masmorra, casa, Toca)

```ts
const alvo = entradaPerto(p.x, p.z);                        // { tipo: 'masmorra'|'casa'|'toca', id } ou null
const espaco = alvo.tipo === 'masmorra' ? masmorraEspaco(alvo.id, s.mundo)
             : alvo.tipo === 'casa' ? casaEspaco(alvo.id)
             : tocaEspaco(s.mundo.toca);
const chao = chaoDoEspaco(espaco);                          // Ground: heightAt, waterLevel, limit, slopeAt + resolve
const vis = new EspacoView(espaco); scene.add(vis.group);   // esconde o streamer e a água enquanto dentro
player.placeAt(espaco.inicio.x, espaco.inicio.z);
```

### Dentro da masmorra, a cada quadro

```ts
const m = masmorraEstado;                                   // criarEstado(def, feita)
pisar(m, tileDe(p.x, p.z));                                 // placas (o jogador conta como peso)
const r = interagir(m, tileDe(p.x, p.z), facingTile, carga); // alavanca, fonte, obstáculo
empurrarSePreciso(m, tileDe(p.x, p.z), dirDoMovimento);      // blocos
vis.sync(m);                                                // portas, alavancas, placas, blocos
if (chegouAoFim(m, tileDe(p.x, p.z))) { concluir(s.mundo, id); /* baú, chefe */ }
```

A magia do jogador que acerta um obstáculo chama `usarElemento(m, tile, elemento)`. A regra aceita o elemento da magia ou a carga de uma fonte.

### Salvar

- `session.mundo` é criado por `criarMundo()` e lido por `mundoDoSave(raw)` em `src/systems/mundo.ts`. Isso já está ligado em `createSession` e `parseSave`.
- A Toca:
  - `colocarPeca(toca, peca, x, z, rot, inventario, s)` valida e desconta o custo;
  - `tirarPeca(toca, indice)` devolve a peça para `guardadas`.

## 12. Critérios de aceite

### Do contrato

- [ ] Teste: altura, bioma e temperatura de todo ponto dentro dos 480 m antigos iguais aos da v3. O teste existente continua; ganha também o `biomaAt` e a amostragem fina em 1 m na borda dos 240 m.
- [ ] Teste: lugares, totens, arenas, entradas de masmorra, Toca e ninhos dentro do mapa, com folga de 20 m.
- [ ] Teste: ecologia determinística; migração só entre biomas vizinhos (5 biomas).
- [ ] Medição (página `mundo.html` e smoke): chamadas de desenho até 600; nenhuma travada acima de 50 ms ao cruzar um bloco; 60 FPS na Média. O FPS real é da placa de referência; o smoke headless mede o custo de CPU por quadro.
- [ ] Até 120 geometrias de terreno no pico (teste e smoke).
- [ ] Um save da v3 abre com o jogador no mesmo lugar (teste existente), e abre com `mundo` vazio (teste novo).

### Meus

- [ ] Teste: cada uma das 6 masmorras tem solução pelo resolvedor, e nenhuma tem solução que pule o quebra-cabeça.
- [ ] Teste: a decoração da Toca vai no save e volta igual; peça inválida é descartada; save sem Toca abre.
- [ ] Teste: as regras da Toca (cabe, não sobrepõe, parede só na parede, caminho da porta à cama livre, limite de peças, custo).
- [ ] Teste: meteoros determinísticos, em terra firme, dentro do mapa e longe das aldeias; o veio some depois de 2 dias.
- [ ] Teste: ninhos com ciclo certo e guardião só quando ativo.
- [ ] Teste: as 4 espécies novas têm rosto distinto entre si e das atuais.
- [ ] Teste: os biomas novos existem no mapa, com área mínima de 2 hectares cada, e o pântano tem água.
- [ ] Teste: o interior das casas é igual para a mesma casa e tem a porta alcançável.

## 13. Referências pesquisadas (sem link; só ideias de gênero)

| Fonte | Licença | O que aproveitei |
| --- | --- | --- |
| Fórum do three.js, tópicos sobre terreno infinito e LOD | texto de fórum, só leitura | A saia vertical para esconder a fresta entre níveis de detalhe (já usada) e histerese na troca de nível. |
| Tutorial "Three.js From Zero", seção de mundos procedurais | só leitura | O número de referência de cerca de 10 ms para gerar um bloco 64 × 64 na thread principal, que confirma o worker. |
| Artigo do site PulseGeek sobre costura de terreno | só leitura | Grade de tamanho fixo e regra de borda determinística (a borda vem do campo, não do bloco). Também o orçamento de streaming com pré-carga à frente (já usado: `heading`). |
| Blog da Cinevva, "open world in the browser" | só leitura | Anéis de detalhe com neblina do céu para esconder o limite de carga. Por isso a névoa do pântano encurta a vista sem custo. |
| Pacote `@interverse/three-terrain-lod` (npm) | não usado | Lido só o resumo. Não entra como dependência: o nosso streamer já cobre o caso, e o pacote é pequeno e recente. |
| Palestra de GDC 2024 sobre ruínas com quebra-cabeças ambientais (estúdio de jogos de ação) | só leitura | Mecânicas de combate e travessia que servem de ferramenta de quebra-cabeça. Por isso as magias do jogador abrem caminho. |
| Blog do Giant Bomb, introdução ao design de quebra-cabeças | só leitura | Um objeto com mais de um uso (o bloco segura placa e serve de degrau) e salas curtas e legíveis num jogo de ação. |
| Blog do Dungeonscrawl, quebra-cabeças de masmorra | só leitura | Sequência de alavancas com gabarito e "errou, reinicia". |
| Site Zarban, quebra-cabeças ambientais | só leitura | Placa que só segura enquanto há peso e sala sem objeto que distraia. |
| Site Game Developer, quebra-cabeças aninhados | só leitura | Pequenos quebra-cabeças que abrem um maior (a sala final depende das anteriores). |
| PC Gamer, "Size isn't everything in open-world games" | só leitura | Mundo menor e denso em vez de maior e vazio. |
| Artigos da GFinity e da G2A sobre escala em mundo aberto | só leitura | Lugares à vista uns dos outros e a pergunta "o que os próximos minutos têm de novo" (regra dos 30 s). |
| Site 80.lv, entrevista sobre mundos maiores nem sempre melhores | só leitura | A mesma ideia, do ponto de vista de produção. |

Nenhum código, arte, nome ou fase de jogo existente foi copiado. Os nomes, as salas e as regras são deste projeto.

## 14. O que entra no README e no CONTRATO (para o orquestrador)

- **README, arquitetura:**
  - `src/world/regioes.ts` (biomas novos);
  - `src/world/espacos.ts` (espaços internos);
  - `src/data/lugares31.ts`, `src/data/masmorras.ts`, `src/data/decoracao.ts` e `src/data/wild31.ts`;
  - `src/systems/masmorra.ts`, `src/systems/toca.ts`, `src/systems/eventosMundo.ts` e `src/systems/mundo.ts`;
  - `src/render/espacoRender.ts`;
  - a página `mundo.html`.
- **CONTRATO, fase 31:** marcar os critérios que passaram, com as medições do roteiro de QA, e citar este plano.
