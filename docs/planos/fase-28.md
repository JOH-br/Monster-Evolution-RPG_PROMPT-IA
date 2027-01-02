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
- Realce das formas de magia: cor × (1 + (boost − 1) × 0,5) e depois corte no canal mais forte: 1,3 para anéis, cortes, fitas e lascas; 0,95 para formas cheias (esfera, pilar, disco), que só brilham onde se somam a outra camada. Sem o corte, a bolha de luz e o escudo da Lumiara viravam uma mancha branca e perdiam o matiz (visto nas capturas). Partículas de magia: cor × 0,7 (o boost delas é o do jogo, no shader).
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

O atlas (4 × 4 quadros de 64 px, 14 usados) é desenhado por código no começo: brilho, faísca em estrela, fumaça (4 quadros), chama (4 quadros), gota, lasca, pena, estrela. Cada partícula leva `vida` (0..1), `sprite` e `cresce` como atributos; o shader escolhe o quadro pela vida (flipbook), gira o sprite pela semente e cresce a fumaça. A simulação continua na CPU até a medida da seção 7 mostrar que ela pesa; a decisão está registrada lá.

### 4.3 Fitas (`src/render/fx/fitas.ts`)

Todas as fitas numa geometria só. Cada vértice guarda o centro, o lado (±1) e a direção; o shader vira a fita para a câmera. A cor e a opacidade caem da cabeça para a cauda. Raios são fitas paradas com pontos em zigue-zague e um piscar no shader.

### 4.4 Fantasmas (`src/render/fx/fantasmas.ts`)

Na primeira esquiva perfeita, o motor clona o modelo (esqueleto próprio, mesma geometria) até 3 vezes com um material de fantasma (fresnel, skinning do three). Nas próximas, só copia a pose dos ossos e a posição. Se o modelo mudar (evolução), os clones são refeitos uma vez.

### 4.5 Tela (`src/render/fx/tela.ts`)

Uma camada HTML por cima do canvas: vinheta azulada da câmera lenta e clarão curto (clarão, relâmpago, escudo quebrado). Não custa chamada de desenho. Com "Reduzir movimento" a vinheta não aparece e o clarão fica em no máximo 25%.

### 4.6 Ondas de calor (`src/render/gameRenderer.ts`)

Passe de pós-processamento com ruído que desloca a imagem dentro de até 4 círculos projetados (labareda, brasa, fase de chefe). Só no preset Alta e só quando há fonte viva; na Média o `EffectComposer` nem ganha o passe.

### 4.7 Aquecimento dos shaders

Uma malha sentinela vazia (0 vértices) no grupo dos efeitos recebe o `onBeforeRender` do three a cada quadro: dali o motor pega a câmera (lado padrão do corte) e, no primeiro quadro, compila todos os seus programas com `renderer.compile` duas vezes (direto na tela e dentro de um alvo HalfFloat, a versão que o bloom usa) e depois `compileAsync`. Um `SkinnedMesh` mínimo com o material de fantasma entra na compilação para o shader dos fantasmas também ficar pronto.

## 5. Critérios de aceite

Do contrato:
- [x] Teste de dados: cada uma das 6 magias elementais e as 5 categorias de ramo têm preparo, impacto e fim.
- [x] Cada efeito de impacto dispara no quadro do evento do clipe (teste com o tempo do clipe).
- [x] O brilho continua só nas magias, sem aumentar o custo do bloom no preset Média.
- [x] Média segue em 60 FPS na cena "8 selvagens em volta". Baixa não cai abaixo de 30.

Meus:
- [x] As 15 reações, os eventos de combate (aparar, guarda, esquiva perfeita, contra-golpe, postura, marca) e os 3 tipos de aviso têm efeito nos dados; nenhuma reação repete assinatura.
- [x] Cada ação de chefe novo que aparece em `AcaoChefe` tem efeito ou é declarada sem efeito nos dados.
- [x] Pool não vaza: 2000 efeitos seguidos, depois de 10 s tudo volta a zero; o número de materiais e geometrias não muda depois do construtor.
- [x] Nenhum material criado por quadro (contagem de `renderer.info.programs` e `memory` estável na página de teste).
- [x] Efeitos não mágicos não passam do limiar do bloom (cor ≤ 1).
- [x] Com "Reduzir movimento": sem vinheta, clarão ≤ 25%, um fantasma.
- [x] Página `efeitos.html` dispara cada efeito; smoke headless com GPU mede FPS e chamadas de desenho (Média e Baixa, 8 selvagens, tempestade de efeitos) e tira as capturas.
- [x] `npx tsc --noEmit`, `npx vitest run` (1071 testes) e `npx vite build` passam; `run_all.py --only 26,28`: 42/42 (o orçamento do jogo continua dentro do limite com os projéteis no pool).

## 6. API de integração

Tudo o que o jogo precisa está em `Effects` (`src/render/effects.ts`, a fachada que o `CombatScene` já cria) e no `MotorDeEfeitos` dela (`effects.motor`). Nenhuma chamada antiga mudou de assinatura (`ring`, `burst`, `preparo`, `impacto`, `particles`, `group`, `update`); as novas são opcionais.

### 6.1 Por quadro

```ts
effects.update(dtJogo, dtReal);            // dtJogo já com a câmera lenta (escalaTempo); dtReal para a tela e os fantasmas
gfx.setCalor(effects.motor.calor, tempo);  // ondas de calor: só fazem algo no preset Alta
```

Hoje o `CombatScene.update` chama `effects.update(step)`; sem o segundo argumento, `dtReal = dtJogo` (a vinheta da câmera lenta anda mais devagar, nada quebra).

### 6.2 Qualidade e acessibilidade

```ts
effects.motor.setQualidade('baixa' | 'media' | 'alta');   // orçamento da seção 3.5 (formas, fumaça, fantasmas)
effects.motor.setReduzirMovimento(settings.reduzirMovimento); // sem vinheta, clarão ≤ 0,25, um fantasma
effects.motor.boost = glow.boost;                          // a fachada já copia a cada update
```

Sem essas chamadas, a fachada deduz a qualidade pela capacidade de partículas (≤ 300 Baixa, ≤ 800 Média, senão Alta) e o "Reduzir movimento" pela densidade de partículas (< 1), sem mexer no jogo.

### 6.3 Habilidades (preparo, impacto, fim)

No `SculptCreature.onClipEvent` (ou com `AgendaDeHabilidade` quando não há modelo):

```ts
const v = visualDeHabilidade(spell);
if (ev.nome === 'preparo') effects.preparo(v, x, y, z, yaw, ancora);
if (ev.nome === 'impacto') effects.impacto(v, x, y, z, yaw, ancora); // agenda o fim sozinho (fim − impacto)
```

`y` é o peito (pés + 0,8). `yaw` vira o corte do golpe para a frente do monstro (sem ele, o corte fica de frente para a câmera). `ancora` (opcional) é `(out) => boolean` com os pés e a altura de quem faz: a fita da investida segue o corpo. Não chame a fase `fim` à mão depois de `impacto` (sairia duas vezes); `habilidade(v, 'fim', ...)` existe para quem usa só a agenda.

Fase 27 (ARTE, já integrada): os clipes de cada ramo trazem `preparo` e `impacto` (tabela em `docs/planos/fase-27.md`); o teste da agenda usa esses tempos.

### 6.4 Combate 2.0, reações, avisos e chefes

```ts
const desligar = effects.motor.ligarCombate2({
  posicao(ref, out) { /* pés (y = chão), altura; false se não existe */ },
  chefe: (id) => refDoChefeNaCena(id),
  modelo: (ref) => raizDoModelo(ref),       // fantasmas da esquiva (o motor prepara os clones do herói 0 sozinho)
  yaw: (ref) => yawDe(ref),
  alvoDoAviso: (origem) => heroiMaisPerto(origem),
  chao: (x, z) => world.heightAt(x, z),
  reflexos: (id) => reflexosVivosDaLumiara(),
});
```

Depois disso, todo evento publicado com `emitirCombate2` é desenhado: `aparoPerfeito`, `guarda`, `esquivaPerfeita`, `cameraLenta`, `contraGolpe`, `posturaQuebrada`, `marcaElemental`, `reacao`, `aviso`, `chefe` (14 ações), `golpe`/`golpeAtivo` e `papel`. Chaves sustentadas (névoa, voo, escudo, espelhos, contragolpe, postura) acabam com a ação que as encerra, com o prazo do evento, quando o dono some da cena ou quando o último reflexo quebra. Chamadas diretas também existem: `reacao(id, x, chao, z, raio)`, `aviso(defesa, golpe, origem, alvo, ms)`, `esquivaPerfeita(modelo, x, chao, z, ancora)`, `chefe(id, acao, x, chao, z, ancora)`, `efeito(EfeitoFx, x, chao, z)`.

### 6.5 Projéteis

`CombatScene` já usa: `motor.projetil(cor, brilha)` devolve um id; `moverProjetil(id, x, y, z)` a cada quadro; `soltarProjetil(id)` no fim. Núcleo, halo e fita saem do pool (antes: malha, material e `Trail` por projétil).

### 6.6 Ligação ao jogo (feita na onda de integração)

1. `src/jogo/sistemas/efeitos.ts` (sistema `efeitos`, registrado em `sistemas/index.ts`):
   - `ligarCombate2` no `init`, com o localizador: heróis pelo corpo (altura 1,4 × estágio), selvagens e chefes pela cena de combate (`CombatScene.efeitoDoSelvagem`), chão pelo mundo, aviso no herói mais perto de quem golpeia;
   - `setQualidade` e `setReduzirMovimento` no `init` e a cada `aoMudarConfiguracoes` (`Effects.controleExterno = true` desliga a dedução pelas partículas);
   - relógio: a cena de combate anda o motor com o tempo de jogo (`simDt`, o mesmo da simulação, onde entra a câmera lenta); o sistema passa o tempo real do quadro em `Effects.dtReal` para a vinheta e os fantasmas;
   - `gfx.setCalor(motor.calor, jogo.time)` a cada quadro (só faz algo na Alta);
   - `motor.limpar()` ao voltar ao título.
2. `ligarAnimacaoDeCombate` (`src/jogo/combate.ts`): um ouvinte `model.ouvirClipes` por herói (fase 27; o som escuta o mesmo clipe, ninguém sobrescreve o `onClipEvent`). A habilidade em curso decide o efeito; `preparo` e `impacto` saem nos quadros da tabela da fase 27 (ex.: golpe 0,200 e 0,300 s; buff 0,350 e 0,450 s), com `yaw` (direção do monstro) e `ancora` (segue o corpo); golpe e investida saem 1,1 m à frente.
3. `__mer.efeitos()` (build de teste): o que está vivo no motor, materiais, qualidade, tela, passes. Os eventos entram por `__mer.combate2` (do SOM).
4. Smoke de jogo: `tests/browser/smoke28_efeitos_jogo.py`.
5. README e CONTRATO (não editados por mim): fase 28 entregue e ligada; página `efeitos.html`; smokes 28.

## 7. Medidas e decisões de desempenho

Notebook com placa integrada (Intel Iris Xe, ANGLE D3D11), Chrome sem janela com GPU, 1280×720, página `efeitos.html`, cena "8 selvagens em volta" (herói, 8 selvagens, um chefe novo), tempestade de efeitos ligada (um efeito a cada 0,12 s e uma reação num selvagem a cada dois, por 8 s, depois de 1,5 s de aquecimento). Números de duas rodadas do `smoke28_efeitos.py` (outros agentes usando a mesma máquina; uma terceira rodada, junto com o `vitest` inteiro, caiu para 46 de mediana e foi descartada como medida de máquina ocupada):

| Preset | FPS mediano | Pior segundo | Pior quadro | Chamadas sem efeito → pico | Passes |
| --- | --- | --- | --- | --- | --- |
| Média (bloom) | 60,2 e 58,8 | 47,8 e 45,9 | 78 e 82 ms | 167 → 206 | render, bloom, saída |
| Baixa | 60,2 e 60,2 | 46,7 e 59,2 | 118 e 44 ms | 145 → 145 | nenhum |
| Alta | — | — | — | — | render, bloom, calor, saída |

- Os efeitos custam **no máximo 7 formas + 2 nuvens de partículas + 1 geometria de fitas** em chamadas de desenho (mais as malhas dos fantasmas vivos), seja 1 efeito ou 150. Na Média a cena parada desenha 167 chamadas e o pico da tempestade 206 (a conta inclui a troca para a câmera geral, que mostra mais cenário).
- Programas de shader: 44, iguais do começo ao fim. O aquecimento (seção 4.7) compila tudo no primeiro quadro, também na versão que desenha dentro do bloom (alvo HalfFloat, saída linear), e prepara os clones dos fantasmas a cada 2 s fora da hora da esquiva. Antes disso o primeiro efeito de cada primitiva travava o quadro 0,7 a 1,5 s e a primeira esquiva 0,2 s.
- Simulação das partículas: continua na CPU. Com 150 efeitos vivos a mediana não saiu de 60 FPS na placa integrada; passar para a GPU não compensaria o trabalho agora.
- Recursos estáveis: numa nova volta por todo o catálogo, programas, geometrias, texturas e materiais do motor não mudam (smoke). Os chefes da página ficam de fora dessa conta: trocar o modelo do chefe esculpe um monstro novo e o `SculptCreature.dispose()` deixa ~4 texturas e 1 a 3 geometrias para trás a cada troca (medido na página: 4 ciclos pelos 4 chefes, texturas 46 → 50 → 54 → 58). Isso é da escultura (fase 25/26), não dos efeitos; anotado para quem cuida dela.
- Capturas: `smoke28_efeitos.py` grava as fotos dos efeitos principais e da tempestade na pasta de saída.
