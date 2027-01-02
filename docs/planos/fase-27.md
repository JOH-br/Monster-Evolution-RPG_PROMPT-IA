# Fase 27: movimento do corpo (animação por clipes)

Plano e registro da fase 27 (v4, ARTE). O contrato pede `AnimationMixer` por monstro com os clipes de estado,
fusão de 0,2 s, IK dos pés depois do mixer, molas somadas depois dos clipes e eventos de quadro para som e efeitos.
A fase também anima as ações novas do Combate 2.0 (fase 32) e melhora o que o dono pediu na v3: mais movimento de
braços, olhos e cabeça, e um movimento mais natural.

## Como ficou

```
código procedural (inclinação, balanço, olhar, respiração)
        │
        ▼
ClipRig.aplicar()  ◄── motor de clipes ──┬── Crossfader puro   (malha esculpida; o que os testes no Node medem)
        │                                 └── THREE.AnimationMixer (malha GLB; clipes assados a 120 chaves/s)
        ▼
IK dos pés (pePlano + duas juntas)  → os pés ficam no chão mesmo com o clipe agachando o quadril
        ▼
molas de cauda, orelhas e asas (somadas por cima; o clipe só dá a intenção)
```

- **Biblioteca pura** (`src/data/`): `clipesKit.ts` (juntas, sinais e atalhos), `clipes.ts` (estados e habilidades),
  `clipesCombate.ts` (Combate 2.0 e papéis), `clipesEmotes.ts` (os 6 emotes), `clipesBase.ts` (a versão de cada base).
  Nada disso importa three.
- **Dois motores, a mesma pose**: o `Crossfader` (`src/core/clips.ts`) e o `MotorMixer` (`src/render/sculpt/motorMixer.ts`).
  O mixer toca cada clipe assado em um `THREE.AnimationClip` sobre um esqueleto de apoio (um nó por junta); a
  `ClipRig` lê esse esqueleto e escreve nos ossos de verdade como faz com o motor puro. Um teste compara os dois
  em toda base e todo clipe (diferença menor que 0,03 rad).
- **Qual motor**: a criatura escolhe sozinha pela malha que está mostrando (`geo.userData.glb`): GLB → mixer,
  esculpido → puro. A troca acontece junto com a troca de malha, sem fusão e sem perder o tempo do clipe.
- **Fusão**: 0,2 s por padrão e duração por clipe (`Clip.fusao`): tranco 0,12 s, golpes leves 0,08 s, pesados 0,12 s,
  aparo perfeito e guarda 0,05 s (já partem da pose de guarda), emotes 0,3 s. No mixer os pesos são controlados
  pela `MotorMixer`: o `fadeOut` do three começa sempre do peso 1, e trocar de clipe no meio de outra fusão dava um
  tranco (relato conhecido no fórum do three.js, "fade duplo causa tranco").
- **Giro de volta inteira** (rodopio, emote girar): o canal `giro` vai num `quaternion` no mixer (caminho curto) e,
  no puro, a pose de partida de uma fusão volta para (−π, π]. Nenhum dos dois desgira na fusão seguinte.

## Canais (juntas) dos clipes

| Canal | O que mexe | Como entra |
|---|---|---|
| `raiz` | posição da malha inteira (m) | soma; os pés vão junto (pulo, bote) |
| `quadrilPos` | posição do quadril (m) | soma; os pés ficam no chão e o IK dobra os joelhos |
| `giro` | corpo inteiro (y pião, z tombar) | multiplica o quaternion |
| `quadril`, `peito` | x frente, y torção, z rolar | soma |
| `pescoco`, `cabeca` | x abaixa, y vira | soma |
| `mandibula` | x abre a boca | soma |
| `bracoE`/`bracoD`, `cotoveloE`/`cotoveloD`, `maoE`/`maoD` | braços | substitui (com peso) |
| `cauda` | y abana, x ergue; espalhado pela corrente, mais forte na base | soma, antes da mola |
| `olhos` | desvio do olhar (x lados, y cima) | lido pelo rosto, não é osso |

Os canais de posição são escritos para um monstro de ~1,1 m até o alto da cabeça; a `ClipRig` escala pelo tamanho
de cada um (`escalaPos`).

## Cada base do seu jeito

`clipesDaBase(base)` parte da mesma coreografia e aplica um estilo (`ESTILO_BASE`):

- **bípede**: como escrito (bate com os braços);
- **quadrúpede**: a intenção dos braços (ir para a frente) vira cabeçada e mordida, e o peito inclina mais;
- **cauda** (serpente): torce mais o tronco, dá o bote com o pescoço e a torção do peito vira abano de cauda;
- **nuvem**: flutua um pouco quando abre os braços, rola junto com o peito e quase não agacha (sem joelho);
- **lesma**: empina o peito, estica para a frente no golpe e achata mais no agachar.

Quem não tem braço (peças trocadas) também mostra o golpe: a intenção passa para a cabeça.

## Clipes e eventos (nome e tempo)

Os eventos saem no quadro em que o relógio do clipe passa do tempo marcado, uma vez por toque (ou por volta, nos
clipes em loop). A criatura avisa por `onClipEvent` (o que o game.ts já usa) e por `ouvirClipes(fn)` (vários
ouvintes ao mesmo tempo: som e efeitos). Nomes:

- `passo`: pé no chão (andar e correr em 0 e 0,5 do ciclo, presos à fase das pernas), pouso de pulo e de esquiva;
- `preparo`: fim da antecipação (o ponto mais recuado do golpe; bom para o som de carga ou o brilho);
- `impacto`: o quadro do contato. Nos golpes de corrente é o mesmo instante do `golpeAtivo` da regra;
- `volta`: fim do quadro ativo de um golpe de corrente (começa a recuperação);
- `guarda`, `aparo`, `esquiva`, `lento`: defesa (guarda erguida, faísca do aparo, zunido da esquiva, início da câmera lenta);
- `tontura`: cada volta do atordoado (estrelinhas);
- `disparo`, `cura`, `ordem`, `susto`: papéis do bando;
- `queda`, `aceno`, `ronco`, `rugido`: estados e emotes.

| Clipe | Duração (s) | Loop | Fusão (s) | Rosto | Eventos (nome @ s) |
|---|---|---|---|---|---|
| `parado` | 3,000 | sim | 0,200 | — | — |
| `andar` | 1,000 | sim | 0,200 | — | passo @ 0,000 · passo @ 0,500 |
| `correr` | 1,000 | sim | 0,200 | — | passo @ 0,000 · passo @ 0,500 |
| `nadar` | 2,094 | sim | 0,200 | — | — |
| `noAr` | 1,200 | sim | 0,200 | — | — |
| `cair` | 0,800 | não | 0,200 | desmaio | queda @ 0,420 |
| `levantar` | 0,800 | não | 0,200 | — | passo @ 0,450 |
| `ataque` | 0,500 | não | 0,200 | bravo | preparo @ 0,140 · impacto @ 0,200 |
| `tranco` | 0,500 | não | 0,120 | dor | impacto @ 0,020 |
| `comemorar` | 1,000 | não | 0,200 | feliz | impacto @ 0,500 · passo @ 0,920 |
| `golpe` | 0,600 | não | 0,200 | bravo | preparo @ 0,200 · impacto @ 0,300 |
| `investida` | 0,500 | não | 0,200 | bravo | preparo @ 0,150 · impacto @ 0,250 |
| `area` | 0,700 | não | 0,200 | bravo | preparo @ 0,300 · impacto @ 0,400 |
| `projetil` | 0,600 | não | 0,200 | bravo | preparo @ 0,250 · impacto @ 0,330 |
| `buff` | 0,900 | não | 0,200 | feliz | preparo @ 0,350 · impacto @ 0,450 |
| `combo.L` (Patada) | 0,350 | não | 0,080 | bravo | preparo @ 0,049 · impacto @ 0,110 · volta @ 0,170 |
| `combo.LL` (Patada dupla) | 0,360 | não | 0,080 | bravo | preparo @ 0,045 · impacto @ 0,100 · volta @ 0,160 |
| `combo.LLL` (Rodopio) | 0,530 | não | 0,080 | bravo | preparo @ 0,058 · impacto @ 0,130 · volta @ 0,210 |
| `combo.P` (Pancada) | 0,750 | não | 0,120 | bravo | preparo @ 0,140 · impacto @ 0,280 · volta @ 0,370 |
| `combo.LP` (Impulso) | 0,690 | não | 0,120 | bravo | preparo @ 0,108 · impacto @ 0,240 · volta @ 0,330 |
| `combo.LLP` (Quebra-guarda) | 0,820 | não | 0,120 | bravo | preparo @ 0,160 · impacto @ 0,300 · volta @ 0,400 |
| `combo.PP` (Esmagar) | 0,950 | não | 0,120 | bravo | preparo @ 0,220 · impacto @ 0,360 · volta @ 0,470 |
| `aparar` | 0,500 | não | 0,080 | bravo | guarda @ 0,060 |
| `aparoPerfeito` | 0,550 | não | 0,050 | bravo | aparo @ 0,030 |
| `guarda` | 0,400 | não | 0,050 | dor | impacto @ 0,020 |
| `esquiva` | 0,420 | não | 0,080 | — | esquiva @ 0,030 · passo @ 0,340 |
| `esquivaPerfeita` | 0,600 | não | 0,100 | surpreso | esquiva @ 0,020 · lento @ 0,080 · passo @ 0,470 |
| `atordoado` | 1,200 | sim | 0,150 | desmaio | tontura @ 0,000 |
| `disparo` (atirador) | 0,800 | não | 0,200 | bravo | preparo @ 0,200 · disparo @ 0,420 |
| `cura` (curandeiro) | 1,350 | não | 0,200 | feliz | preparo @ 0,100 · cura @ 0,900 |
| `proteger` (escudeiro) | 1,000 | não | 0,200 | bravo | passo @ 0,160 · guarda @ 0,180 |
| `ordem` (líder) | 1,300 | não | 0,200 | bravo | preparo @ 0,400 · ordem @ 0,500 |
| `susto` (fuga, moral quebrada) | 0,700 | não | 0,080 | surpreso | susto @ 0,050 · passo @ 0,400 |
| `emote.acenar` | 2,200 | não | 0,300 | feliz | aceno @ 0,300 |
| `emote.dancar` | 3,200 | não | 0,300 | feliz | passo @ 0,25 · 0,75 · 1,25 · 1,75 · 2,25 · 2,75 |
| `emote.pular` | 1,800 | não | 0,300 | surpreso | passo @ 0,417 · 0,833 · 1,250 |
| `emote.dormir` | 5,000 | não | 0,300 | sono | ronco @ 1,900 · ronco @ 4,750 |
| `emote.rugir` | 1,600 | não | 0,300 | bravo | preparo @ 0,200 · rugido @ 0,350 |
| `emote.girar` | 1,200 | não | 0,300 | feliz | passo @ 1,100 |

De onde vêm os tempos:

- golpes de corrente: `COMBOS` (`src/data/combate2.ts`). `impacto` = preparo do combo, `volta` = preparo + ativo,
  duração = preparo + ativo + recuperação. O balanço (do `preparo` ao `impacto`) é 55% do preparo, até 0,14 s;
- `aparar`: a janela do aparo mais a da guarda (`JANELAS.normal`, 400 ms) e 0,1 s para baixar;
- `cura`: o canal do curandeiro (`IA_PAPEL.curandeiro.canal`, 900 ms);
- emotes: as durações do menu (`EMOTES`); um teste confere que batem.

## Ações do RPG no corpo

`SculptCreature` ganhou: `golpeCombo(corrente)`, `aparar()`, `aparoPerfeito()`, `bloquear()`, `esquivar(perfeita)`,
`atordoar(ms)` (volta sozinho para a locomoção), `acaoDePapel(acao)`, `tocarClipe(nome)`, `ouvirClipes(fn)`,
`clipeAtual`, `clipes` e, para a galeria, `fixarClipe(nome, t)`.

`src/render/sculpt/animCombate2.ts` liga os eventos do Combate 2.0 ao corpo (a regra continua sem saber de clipe):

| Evento (`eventosCombate`) | Quem | Corpo |
|---|---|---|
| `golpe` | ator | `golpeCombo(corrente)` |
| `aparoPerfeito` | defensor | `aparoPerfeito()` |
| `guarda` | defensor | `bloquear()` |
| `esquivaPerfeita` | defensor | `esquivar(true)` |
| `posturaQuebrada` | alvo | `atordoar(ms)` |
| `aviso` com golpe `cura` | origem | `tocarClipe('cura')` (o canal começa no aviso; o evento `cura` do clipe cai quando a cura sai) |
| `papel` (disparo, proteger, ordem, fuga, moralQuebrada, curaInterrompida) | ator | `acaoDePapel(acao)` |

Apertar aparar ou esquivar não gera evento; a cena toca `clipeDoComando(cmd)` quando `comandar` devolve `'feito'`.

## Movimento mais natural (o que o dono pediu na v3)

- **Antecipação e continuação** em todo golpe (`tempos()` em `clipesKit`): recua antes, golpe rápido, passa do alvo
  com uma oscilação amortecida e acomoda devagar. Cabeça e cauda chegam um instante depois do corpo (sobreposição).
- **Peso no passo**: o evento `passo` achata o corpo um pouco (mais correndo); o quadril desce no apoio.
- **Respiração**: o peito enche, os ombros sobem e a cabeça acompanha depois. O fôlego sobe correndo e lutando:
  a respiração acelera e a boca abre um pouco (ofegar); volta ao normal em ~8 s.
- **Olhar**: os olhos vão primeiro e a cabeça segue; quando o olhar salta para longe, o monstro pisca no caminho.
  A cabeça desfaz parte da inclinação do corpo (olhar nivelado, como bicho de verdade). Clipes mexem os olhos
  (canal `olhos`): esquiva olha o atacante, atordoado gira os olhos.
- **Braços**: respiram parados, balançam com os ombros andando e ficam um pouco para trás nas curvas (inércia).
- **Molas com continuação**: `impacto`, `aparo`, `disparo`, `ordem` e `rugido` dão um chicote nas orelhas e na cauda;
  `preparo` e `esquiva` dão o recuo.
- **Pés plantados**: a passada vem da velocidade real da raiz (`velFrente`): enquanto o pé está no chão a raiz anda
  exatamente o que o pé volta (`pePlano`), e a cadência sobe se a passada mais longa não alcança. Teste: o pé de
  apoio não desliza mais de 0,05 m por passo (bípede e quadrúpede, andando e correndo).
- **Sem tranco ao parar**: a velocidade pedida é suavizada (inclinação, passada e braços) e a perna passa do IK
  para o balanço solto (nadando, caída) por mistura, não de uma vez.

## Escamas sem serrilhado (base Cauda)

O "pixelado" das escamas vinha do relevo: a altura tinha degraus duros de um pixel e o relevo era feito pela
derivada na tela (por bloco de 2×2 pixels), que passava pela rampa do sombreado de desenho animado e virava
serrilhado. Agora: escamas com borda macia em 4 amostras por pixel e desfoque leve; textura 4× maior ampliada por
Catmull-Rom; altura em 16 bits (R e G); e o relevo pintado na própria textura (canal B, iluminado de cima), sem
derivada de tela. O relevo pela normal ficou desligado.

## Orçamento do "longe" com o GLB

Com os modelos GLB ligados, o nível `longe` usava o GLB baixo (3,5 mil triângulos), acima do orçamento de 1,8 mil
(o smoke19 da integração pegou). Agora o `longe` fica no esculpido (cerca de mil) e, quando a malha troca de fonte
(GLB ↔ esculpido), o rosto é refeito (o GLB encaixa os olhos na pele lisa; o esculpido, na órbita).

## Troca de modelo sem vazamento

Medido pelo agente de efeitos: a cada troca de modelo sobravam cerca de 4 texturas e 1 a 3 geometrias. Causas e
correções:

- textura dos ossos: o renderer cria uma por esqueleto e só a solta com `Skeleton.dispose()`, que não era chamado;
- equipamento: `dispose()` tirava as peças da cena sem soltar as geometrias (peças e gemas);
- olhos: com rostos únicos cada monstro pode ter um olho novo e o cache de texturas de olho só crescia; agora é
  contado por uso (`eyeTexture` / `soltarOlho`) com reserva de 12 sem uso;
- geometria: o cache só aparava ao guardar malha esculpida; as do GLB (`fromSource`) nunca saíam. Agora o cache
  fica em ordem de uso e guarda no máximo 16 sem uso (a mais antiga sai da placa com a textura de morfos);
- `ClipRig.dispose()` solta o mixer.
- acessórios do editor de aparência (fase 36): cada peça cria as suas geometrias; agora elas saem da placa na
  troca de aparência e no `dispose()`.

Conferência: `tests/apoio/memoriaFalsa.ts` imita o `renderer.info.memory` (entra ao desenhar, sai no evento
'dispose'); `tests/vazamentoModelo.test.ts` e o caso GLB de `tests/glbModelos.test.ts` trocam o modelo N vezes e
comparam a conta; no navegador, o smoke19 troca as 5 bases 4 vezes e compara o `renderer.info.memory` de verdade.

## Critérios do contrato e como são medidos

- Transições sem salto: `tests/animacaoClipes.test.ts` amostra os clipes com three a 60 quadros por segundo, nas
  5 bases e nos 2 motores; trocar entre estados de locomoção não move nenhuma ponta (mãos, focinho, ponta da cauda)
  mais de 0,15 m por quadro; o monstro inteiro (`SculptCreature`), passando por parado, andar, correr, nadar e no ar,
  também não (todos os ossos de ponta). Para golpes, que por natureza passam de 0,15 m por quadro, a fusão não pode
  somar mais de 15% ao que o próprio clipe já se move.
- Pés: menos de 0,05 m de deslize por passo (teste com o monstro andando de verdade) e pés no chão quando o clipe
  agacha (o IK roda depois do clipe).
- Cada base tem todos os clipes: teste em `clipesDaBase` para as 5 bases.
- 60 FPS na Média: `tests/browser/perf_fps.py` nas cenas de docs/QA.md §10 (resultado em docs/QA.md).

## Referências (pesquisa)

- Os 12 princípios da animação (livro *The Illusion of Life*): antecipação, continuação e sobreposição, aceleração
  e desaceleração, arcos, ação secundária, exagero.
- Tese de mestrado sobre locomoção semi-procedural (2009): o pé planta onde o passo prevê, e a passada se ajusta à
  velocidade real; base do `pePlano` com passada pela velocidade da raiz.
- Palestras da SIGGRAPH sobre pés e locomoção em jogos (Half-Life: Alyx, "o pé certo no lugar errado"; Gears of
  War 4, animação de alto desempenho): fase do pé casada entre transições, senão o passo fica estranho. Daí o ciclo
  de passada entrar na fase em que as pernas já estão.
- Manuais das máquinas de estado de animação (Mecanim do Unity, Blend Spaces do Unreal): estados com fusão por
  tempo e árvores de mistura por velocidade.
- Documentação do three.js (`AnimationMixer`, `AnimationAction`, `PropertyMixer`) e o fórum do three.js (fusão
  interrompida e fade duplo dão tranco; pesos controlados à mão resolvem).
- Estabilização da cabeça em aves e mamíferos (biologia da locomoção): a cabeça compensa o balanço do corpo.

## Pendente / para a integração

- Chamar uma vez `ligarClipesDeCombate2(ref => modeloDe(ref))` na cena quando o Combate 2.0 entrar no fluxo do
  jogo (hoje a regra existe, mas a cena ainda não publica os eventos; o game.ts não foi tocado nesta fase).
- Passar os eventos de clipe para SOM e EFEITOS com `ouvirClipes`.
- Golpes de chefe (`aviso` de chefe) ainda usam os clipes de habilidade; clipes próprios por chefe ficam para depois.
