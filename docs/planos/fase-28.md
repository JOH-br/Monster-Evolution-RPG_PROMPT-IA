# Fase 28: animação de habilidades e efeitos visuais (plano do agente EFEITOS)

Branch `v4/efeitos`, a partir de `v4/integra`. Cobre a fase 28 do `CONTRATO.md` e os efeitos pedidos para o Combate 2.0 da fase 32: as 15 reações, aparar, esquiva perfeita, postura quebrada, o aviso de golpe por tipo de defesa e os quatro chefes novos.

Restrição desta onda: `src/game.ts` e `src/main.ts` não são editados. Tudo o que o jogo já chama (`effects.ring`, `burst`, `preparo`, `impacto`, `particles.emit`) continua com a mesma assinatura e passa a usar o motor novo por dentro; o resto fica pronto para a integração (seção 8).

## 1. O que já existia e o que falta

Já existia (fase 15 e começo da 28):
- `src/data/vfx.ts`: cor e forma de impacto por elemento, desenho por ramo, tempos lidos do clipe (`marcosDoClipe`);
- `src/render/particles.ts`: um `Points` com `ShaderMaterial` aditivo, alimentado pela simulação em CPU (`particleSim.ts`);
- `src/render/effects.ts`: anel e explosão, **com um material novo a cada efeito** (criado no disparo e descartado no fim);
- `src/render/trail.ts`: fita atrás do projétil, **com `new THREE.Vector3` a cada quadro** e um material por projétil;
- `src/render/bossFx.ts`: marcas de chão dos guardiões antigos;
- `src/render/chefesNovos.ts` (fase 32): rostos, névoa, escudo e reflexos simples dos chefes novos.

Falta:
- preparo, impacto e fim com desenho próprio para cada elemento e cada ramo (hoje só o impacto tem forma);
- o fim (dissipação) de cada habilidade;
- efeitos do Combate 2.0 (reações, aparar, esquiva perfeita, postura, aviso por defesa, chefes novos);
- pool de verdade: nenhum material, geometria ou objeto criado por quadro ou por efeito;
- ondas de calor no preset Alta (entrega do contrato).

## 2. Pesquisa (só técnicas; nada copiado, nenhuma textura de terceiros)

| Fonte (sem URL) | Licença / tipo | O que aproveitei |
| --- | --- | --- |
| Fórum Real Time VFX ("shaders e materiais de todo dia", tópicos sobre borda de fresnel) | discussões, só ideias | a caixa de ferramentas do VFX estilizado é pequena: máscara radial, ruído rolando, corte por limiar (dissolve), fresnel na borda e cor por gradiente. Fresnel não funciona em plano: no plano usa-se dissolve. |
| Artigo do 80 Level sobre efeitos de combate estilizados no estilo de um RPG de ação | artigo, só ideias | impacto em três tempos (antecipação curta, estouro forte, dissipação longa); formas simples e legíveis; brilho só no núcleo |
| Game Developer, "The great disappearing act: dissolve VFX" | artigo, só ideias | dissolve = ruído comparado a um limiar que anda com o tempo, com uma borda fina mais clara no limiar |
| Guia de estilo de VFX publicado por um estúdio de jogo competitivo (PDF público) | guia, só ideias | hierarquia de leitura: o aviso do inimigo tem a cor mais forte; efeitos do próprio jogador ficam mais discretos; forma antes de cor; silhueta clara contra o fundo |
| Game Developer, "Enemy attacks and telegraphing" e "VFX as game design tools" (análise de dois jogos de ação) | artigos, só ideias | o aviso precisa dizer onde, quando e como se defender; o ritmo é aviso → impacto → resolução; a mesma forma sempre quer dizer a mesma defesa |
| Artigo de UX aplicada a VFX (blog de um estúdio de jogos para celular, no Medium) | artigo, só ideias | forma é o que se percebe primeiro; cor é o segundo identificador; as duas juntas ajudam quem não distingue cores |
| Artigo de análise de legibilidade de um remake de RPG (blog de um estúdio de VFX) | artigo, só ideias | uma única cor primária por intenção; ambiente nunca compete com o aviso |
| Fórum do three.js (InstancedMesh com shader próprio, atributos por instância, `InstancedBufferAttribute`) | discussões, só ideias | capacidade fixa alocada no começo e reciclagem de lugares; atributos por instância em vez de material por objeto; só enviar a faixa viva |
| Documentação do three.js (InstancedMesh, ShaderMaterial, `ShaderChunk` de skinning, EffectComposer/ShaderPass, SkeletonUtils) | MIT (já é dependência) | instanciamento, fantasma com esqueleto próprio, passe de pós-processamento |
| Manual de partículas do Unity (fluxos de vértice, "vertex streams") | documentação, só ideias | mandar vida e tamanho por partícula para o shader animar o sprite (flipbook) sem custo de CPU por quadro de animação |

Nenhuma dependência nova. Nenhuma imagem, textura ou som de fora: o atlas de sprites é gerado por código no começo (seção 4.2).

## 3. Decisões

### 3.1 Forma de cada coisa (leitura antes de beleza)

- **Elemento = cor + forma do impacto** (já decidido na fase 28): fogo brasas que sobem, água respingo que cai, vento cortes finos em anel, terra poeira pesada e lascas de pedra, luz halo e pilar, sombra pulso que implode.
- **Ramo = desenho do golpe**: golpe arco de corte; investida fita atrás do corpo e onda no chão; área anel no chão; projétil clarão na boca e fita; buff coluna de luz.
- **Três fases sempre**: preparo (carga que converge para o ponto de saída, curta), impacto (estouro forte, no quadro do evento), fim (dissipação lenta, baixa, sem competir com o próximo golpe).
- **Aviso do chefe por defesa** (forma e cor, para quem não distingue cores):
  - aparável, amarelo: **anel que fecha** sobre o alvo; quando encosta no anel de dentro é a hora de aparar;
  - esquivável, vermelho: **área que enche com setas para fora** ("saia daqui");
  - área, laranja: **disco com listras** que enche até a borda.
  E um **lampejo** sobre a cabeça do chefe, na cor da defesa, no instante do aviso.
- **Reações**: cada uma tem assinatura própria (tabela 3.3). Nenhuma repete a combinação de primitivas e estilos (teste).
- **Aparar**: faísca branca-amarela em estrela e anel fino vertical que se abre (não brilha: é físico). Guarda: faísca pequena, sem anel.
- **Esquiva perfeita**: três fantasmas do monstro (silhueta com borda de fresnel), rastro em fita e a vinheta azulada enquanto durar a câmera lenta. Com "Reduzir movimento": sem vinheta, um fantasma só e nada pisca.
- **Postura quebrada**: anel de cacos que estoura, estrelas girando sobre a cabeça pelo tempo da quebra (2,2 s).

### 3.2 Brilho (regra da fase 15)

- Só **magia** ultrapassa o limiar do bloom (cor × `glow.boost`). Cada efeito tem `brilha` nos dados; aparar, guarda, postura, poeira, lama e fumaça têm `brilha: false` e cor limitada a 1 (teste).
- O bloom da Média **não muda**: mesmos três passes, mesmo buffer. As ondas de calor entram só na Alta (`ondasDeCalor` no preset), num passe próprio que só roda quando há fonte de calor na tela.

### 3.3 Reações (15)

| Reação | Assinatura visual |
| --- | --- |
| Vapor | fumaça branca grossa subindo (fumaça em flipbook) + onda baixa |
| Labareda | espiral de chamas + anel de fogo largo (4 m) + calor |
| Brasa | chão rachado em brasa pelo tempo do campo, brasas saindo dele |
| Clarão | esfera de luz que estoura + estrelas + clarão da tela (fraco com Reduzir movimento) |
| Fogo-fátuo | chamas roxas e verdes que flutuam em espiral |
| Tempestade | três raios do céu + chuva de gotas + anel de 3,5 m |
| Lama | respingos marrons pesados + poça de lama pelo tempo do campo |
| Prisma | arco de luz em cores do espectro + brilhos subindo |
| Maré Negra | redemoinho escuro no chão + partículas puxadas para o centro |
| Tempestade de Areia | nuvem de areia girando (3,5 m) + grãos |
| Relâmpago | um raio grosso + clarão + anel fino |
| Uivo | três ondas roxas concêntricas + riscos para fora |
| Cristal | lascas de cristal brotando do chão em volta do alvo |
| Areia Movediça | redemoinho de areia que afunda + poeira |
| Eclipse | esfera escura com coroa de luz que implode + anel |

### 3.4 Chefes novos

| Chefe | Ação | Efeito |
| --- | --- | --- |
| Brumagoa | escondeu / revelou | névoa em camadas com ruído que anda (densidade por `densidadeDaNevoa`); ao esconder, dissolve em fumaça; ao revelar, a névoa se abre num anel |
| Altaneiro | voou / pousou / cravou | ao voar, onda de poeira e penas no chão e fitas de vento nas pontas das asas enquanto estiver no ar; ao cravar, cratera com lascas de pedra, poeira e estrelas |
| Grilhão | guardaQuebrada | cacos de pedra e faísca grande; anel de postura |
| Lumiara | escudo / escudoQuebrado / espelhos / espelhoQuebrado | bolha de luz em hexágonos com fresnel enquanto durar; ao quebrar, cacos e clarão; espelhos com pilar de luz fino; espelho quebrado solta cacos de vidro |
| todos | fase / fúria / exposto | fase: onda grande e calor; fúria: anel vermelho pulsando; exposto: brilho amarelo sobre a cabeça |

### 3.5 Pools e orçamento (por preset)

| Pool | Baixa | Média | Alta | Chamadas de desenho |
| --- | --- | --- | --- | --- |
| Partículas aditivas (magia) | 300 | 800 | 1500 | 1 |
| Partículas de fumaça/poeira (mistura normal) | 120 | 320 | 600 | 1 |
| Formas instanciadas (anel, disco, esfera, pilar, corte, lascas) | 32 cada | 64 cada | 96 cada | 1 por forma com algo vivo (até 6) |
| Fitas (trilhas, raios, vento) | 12 × 16 pontos | 24 × 24 | 32 × 24 | 1 |
| Projéteis | 16 | 24 | 32 | 2 por forma (núcleo e halo, instanciados) |
| Fantasmas da esquiva | 1 | 3 | 3 | malhas do monstro × fantasmas vivos |
| Ondas de calor | não | não | sim | 1 passe (só com fonte de calor) |

Todos os materiais e geometrias são criados no construtor. Um efeito novo só escreve números em arrays já alocados. Pool cheio: o efeito mais velho daquele pool cede o lugar (nunca cresce, nunca falha).

### 3.6 Tempo

- O impacto sai no quadro do evento `impacto` do clipe (evento do `SculptCreature.onClipEvent`, já ligado no `game.ts`). O fim sai `fim − impacto` segundos depois, agendado pelo motor (os clipes não têm evento de fim; assim o `clipes.ts` da fase 27 não muda).
- `AgendaDeHabilidade` (puro, `src/systems/agendaFx.ts`) segue o tempo do clipe e devolve as fases que cruzaram o quadro; é ela que o teste usa com o tempo do clipe e que a página de teste usa sem monstro.
- Quando a fase 27 (ARTE) trocar os clipes, basta que o clipe de cada ramo continue com os eventos `preparo` e `impacto`. Qualquer evento chamado `impacto` serve (impacto genérico).

## 4. Técnica

### 4.1 Formas instanciadas com shader próprio (`src/render/fx/formas.ts`)

Um `InstancedMesh` por primitiva, com capacidade fixa e dois atributos por instância: `aCor` (cor já com o brilho) e `aFx` (progresso 0..1, opacidade, semente, estilo). O shader de cada primitiva faz, por estilo:
- anel: onda suave, anel fino, anel quebrado por ruído (dissolve), anel que fecha (aviso aparável), anel de runas;
- disco: brilho radial (também como sprite virado para a câmera), redemoinho, chão rachado em brasa, poça, aviso que enche, listras, setas, névoa;
- esfera: casca de fresnel, núcleo sólido, eclipse (núcleo escuro e coroa), escudo em hexágonos, dissolve;
- pilar: luz, vento em espiral;
- corte: arco que varre com ponta clara e cauda que dissolve;
- lascas: cristal, pedra, vidro (instâncias de um octaedro esticado).
O ruído é de valor (hash) no próprio shader; nenhuma textura.

### 4.2 Partículas com flipbook gerado por código (`src/render/fx/atlas.ts`, `particles.ts`)

O atlas (8 × 4 quadros de 32 px) é desenhado por código no começo: brilho, faísca em estrela, fumaça (4 quadros), chama (4 quadros), gota, lasca, pena, estrela. Cada partícula leva `vida` (0..1), `sprite` e `cresce` como atributos; o shader escolhe o quadro pela vida (flipbook), gira o sprite pela semente e cresce a fumaça. A simulação continua na CPU até a medida da seção 7 mostrar que ela pesa; a decisão está registrada lá.

### 4.3 Fitas (`src/render/fx/fitas.ts`)

Todas as fitas numa geometria só. Cada vértice guarda o centro, o lado (±1) e a direção; o shader vira a fita para a câmera. A cor e a opacidade caem da cabeça para a cauda. Raios são fitas paradas com pontos em zigue-zague e um piscar no shader.

### 4.4 Fantasmas (`src/render/fx/fantasmas.ts`)

Na primeira esquiva perfeita, o motor clona o modelo (esqueleto próprio, mesma geometria) até 3 vezes com um material de fantasma (fresnel, skinning do three). Nas próximas, só copia a pose dos ossos e a posição. Se o modelo mudar (evolução), os clones são refeitos uma vez.

### 4.5 Tela (`src/render/fx/tela.ts`)

Uma camada HTML por cima do canvas: vinheta azulada da câmera lenta e clarão curto (clarão, relâmpago, escudo quebrado). Não custa chamada de desenho. Com "Reduzir movimento" a vinheta não aparece e o clarão fica em no máximo 25%.

### 4.6 Ondas de calor (`src/render/gameRenderer.ts`)

Passe de pós-processamento com ruído que desloca a imagem dentro de até 4 círculos projetados (labareda, brasa, fase de chefe). Só no preset Alta e só quando há fonte viva; na Média o `EffectComposer` nem ganha o passe.

## 5. Critérios de aceite

Do contrato:
- [ ] Teste de dados: cada uma das 6 magias elementais e as 5 categorias de ramo têm preparo, impacto e fim.
- [ ] Cada efeito de impacto dispara no quadro do evento do clipe (teste com o tempo do clipe).
- [ ] O brilho continua só nas magias, sem aumentar o custo do bloom no preset Média.
- [ ] Média segue em 60 FPS na cena "8 selvagens em volta". Baixa não cai abaixo de 30.

Meus:
- [ ] As 15 reações, os eventos de combate (aparar, guarda, esquiva perfeita, contra-golpe, postura, marca) e os 3 tipos de aviso têm efeito nos dados; nenhuma reação repete assinatura.
- [ ] Cada ação de chefe novo que aparece em `AcaoChefe` tem efeito ou é declarada sem efeito nos dados.
- [ ] Pool não vaza: 2000 efeitos seguidos, depois de 10 s tudo volta a zero; o número de materiais e geometrias não muda depois do construtor.
- [ ] Nenhum material criado por quadro (contagem de `renderer.info.programs` e `memory` estável na página de teste).
- [ ] Efeitos não mágicos não passam do limiar do bloom (cor ≤ 1).
- [ ] Com "Reduzir movimento": sem vinheta, clarão ≤ 25%, um fantasma.
- [ ] Página `efeitos.html` dispara cada efeito; smoke headless com GPU mede FPS e chamadas de desenho (Média e Baixa, 8 selvagens, tempestade de efeitos) e tira as capturas.
- [ ] `npx tsc --noEmit`, `npx vitest run` e `npx vite build` passam.

## 6. API de integração

Ver seção 8 no fim deste arquivo (preenchida na entrega).

## 7. Medidas e decisões de desempenho

Preenchido na entrega.
