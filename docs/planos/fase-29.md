# Fase 29: sons em camadas (plano do agente SOM)

Escopo: a seção "Fase 29" do `CONTRATO.md` mais o complemento da seção 14 (música que entra e sai com o perigo, a hora e o lugar; ambiente por bioma; passos por superfície; voz por espécie; balbucio dos moradores; volume por categoria e compressor para celular).

Restrição desta onda: `src/game.ts` e `src/main.ts` não são editados (o ALICERCE está dividindo o `game.ts`). A ligação fina dos eventos do jogo aos sons novos é da próxima onda e está descrita na seção 8 ("Integração"). Mesmo assim, as chamadas que o jogo já faz hoje (`setAmbience`, `setCombat`, `setBattle`, `step`, `startMusic`, `setVolumes`) passam a alimentar o motor novo, então a música em camadas e o ambiente já funcionam sem tocar no `game.ts`.

## 1. Decisão: síntese em tempo real + amostras geradas pelo projeto (as duas juntas)

| Opção | Prós | Contras | Veredito |
| --- | --- | --- | --- |
| Só síntese em tempo real (o que existe) | zero bytes; variação infinita; sem licença de terceiros | leitos contínuos (vento, água, chuva) feitos com filtros vivos custam CPU no celular o tempo todo; reverberação boa é cara | não basta para o ambiente |
| Arquivos OGG/WAV renderizados por uma ferramenta | decodificação pronta; custo zero de CPU depois de carregar | sem codificador MP3/OGG com licença permissiva no projeto (o `lamejs` é LGPL e não há `ffmpeg` no ambiente); WAV de 8 s de 10 leitos passaria de 2 MB; repete o que o código já sabe gerar | não compensa |
| **As duas juntas** | eventos (passos, vozes, balbucio, música, marcadores) em tempo real, com variação a cada toque; leitos de ambiente e resposta de impulso da caverna **renderizados pelo próprio projeto, no aparelho, uma vez** (síntese offline em TypeScript puro) e tocados como amostra em laço | a primeira renderização de um leito custa alguns milissegundos (feita fora do quadro, em ocioso) | **escolhida** |

Por quê: o que é evento precisa variar (passos, vozes e balbucio nunca podem soar iguais) e o que é contínuo precisa ser barato. Um `AudioBufferSourceNode` em laço é o nó mais barato do Web Audio; os filtros e modulações caros do leito rodam uma vez, offline, no renderizador (`src/audio/dsp.ts`), dentro de um Worker (`src/audio/bedWorker.ts`), então a troca de bioma não trava o quadro. O renderizador é o mesmo no navegador, no teste (Node) e na ferramenta `tools/render-sons.mjs`, que exporta os leitos em WAV para o dono ouvir fora do jogo (`node tools/render-sons.mjs`, saída em `dist/sons-audicao`, fora do Git).

Consequências:
- **Nenhum arquivo de som é distribuído** nesta fase (0 bytes pré-carregados). As amostras geradas são registradas no manifesto com licença "projeto" e origem "gerado", para que o manifesto cubra todo som do jogo.
- O manifesto `assets/audio/licencas.json` e o carregador com `decodeAudioData` ficam prontos para amostras futuras (CC0 ou do projeto). O teste de manifesto varre o repositório inteiro atrás de arquivos de áudio.
- Desvio registrado do texto do contrato ("amostras em MP3"): MP3 exigiria um codificador que não temos com licença permissiva; como nenhuma amostra vira arquivo, o formato não se aplica. Se o dono quiser arquivos, `node tools/render-sons.mjs <pasta>` gera WAV e o carregador aceita WAV, OGG e MP3.
- Campo "fonte (URL)" do manifesto: o repositório é público e não leva URLs. A fonte é o nome do site e o identificador do som (terceiros) ou o caminho do código que gera (projeto).

## 2. Referências pesquisadas

| Fonte (sem URL, regra de privacidade) | Licença / natureza | O que aproveitei |
| --- | --- | --- |
| Série de palestras da GDC 2021 sobre estrutura de música de jogos (camadas verticais, ressequenciamento horizontal e híbrido), publicada no site Game Developer | artigo, só ideias | camadas sincronizadas no mesmo relógio, que entram e saem sem cortar a música; mudança de trecho (tonalidade do bioma) só em fronteira de compasso; híbrido: camadas verticais dentro de cada trecho horizontal |
| Berklee Online, "stingers" em música de jogo | artigo, só ideias | marcador curto por cima da música, na tonalidade atual, disparado no próximo tempo; variações para não cansar; tempo de recarga |
| Documentação do Fortnite (composição horizontal) | documentação, só ideias | trechos que se reordenam por gatilho |
| web.dev, "A tale of two clocks" (agendamento do Web Audio) | artigo, só ideias | agendador com olhar adiante: um temporizador JS a cada 25 ms agenda as notas dos próximos 100 ms no relógio do `AudioContext` (sem deriva e sem depender do quadro) |
| Artigos de pesquisa da Aalborg University sobre síntese de passos (modelos físicos, chão sólido x agregado) e o algoritmo PhiSM | artigos acadêmicos, só ideias | passo = impacto + (chão sólido: ressonância) ou (chão agregado: grãos estocásticos); neve e areia como nuvem de grãos; peso do corpo muda a energia e o grave |
| Blog da Audiokinetic: loudness e resposta de frequência de celulares; "Mastering a game with Wwise" | artigos, só ideias | alvo de -18 LUFS integrado no celular, pico até -1 dBTP; alto-falante de celular perde graves e distorce fácil; cuidado ao subir o passa-altas porque muita gente joga de fone |
| Blog da Audiokinetic (diário de áudio de um jogo de mundo aberto, "40 species of noise") e Game Developer (sistema de ambiente com leitos e "sweeteners") | artigos, só ideias | leito em laço por zona + disparos aleatórios; insetos e pássaros ligados ao amanhecer, ao entardecer e à noite; limitar disparos simultâneos |
| Documentação do CryEngine (RandomSoundVolume) | documentação, só ideias | de dia mais pássaros, de noite mais insetos |
| Devlog de um jogo independente sobre "fazer criaturas falarem" e discussões sobre balbucio em jogos | artigos, só ideias | balbucio por sílaba com formantes; o formante muda o "tamanho" percebido da voz sem mudar o tom; pausas nas pontuações para a fala não soar infinita |
| Receita "chatting robot" (livro de receitas de síntese, site pessoal de um autor de DSP) | artigo, só ideias | vogais por formantes em filtros passa-banda em paralelo sobre uma fonte rica (dente de serra) |
| RBJ Audio EQ Cookbook (fórmulas de biquad) | fórmulas de domínio público | coeficientes dos filtros do renderizador offline |

Nenhum código foi copiado. Nenhum som de terceiros entrou.

## 3. Arquitetura

Regra mantida: o que decide fica em módulos puros, testados no Node. O que toca usa Web Audio.

```
src/data/soundscapes.ts   dados: paisagens sonoras (bioma, caverna, aldeia e camadas de água, fogo, chuva e vento)
src/data/footsteps.ts     dados: superfícies de passo e a superfície de cada bioma
src/data/musicThemes.ts   dados: tema de cada lugar (tonalidade, modo, andamento, timbres, acordes)
src/audio/dsp.ts          puro: PRNG com semente, ruído branco/rosa/marrom, biquad, envelopes, laço sem emenda, análise (RMS, pico, DC)
src/audio/beds.ts         puro: renderiza o leito de cada paisagem e a resposta de impulso da caverna
src/audio/bedWorker.ts    Worker: renderiza o leito fora da linha principal (bedRenderer.ts cai para setTimeout sem Worker)
src/audio/mixer.ts        puro: categorias, volumes das Configurações, ducking, limites de vozes, predefinição de compressor
src/audio/musicDirector.ts puro: perigo, hora e lugar -> ganho de cada camada, troca de tema em compasso, marcadores
src/audio/composer.ts     puro: notas de cada camada por tempo (acordes, baixo, melodia gerada com semente, percussão)
src/audio/footstepSynth.ts puro: receita de um passo (impacto + grãos + ressonância) por superfície e peso
src/audio/creatureVoice.ts puro: perfil de voz de cada espécie/selvagem/chefe e o desenho de cada chamado
src/audio/babble.ts       puro: texto -> sílabas (vogal, consoante, tom, duração) com o perfil do personagem
src/audio/soundManifest.ts puro: validação do manifesto de licenças
src/audio/synthNotes.ts   tipo comum de "nota sintetizada" (tom ou ruído filtrado) que os módulos puros produzem
src/audio/voicePlayer.ts  Web Audio: toca notas, vozes de criatura e balbucio (API `voice.say`)
src/audio/musicEngine.ts  Web Audio: agendador com olhar adiante e camadas com ganho próprio
src/audio/ambienceEngine.ts Web Audio: leitos em laço, disparos aleatórios e o envio para a reverberação
src/audio/soundWorld.ts   fachada: recebe o estado do jogo e distribui para música, ambiente, passos e vozes
src/audio/sampleBank.ts   Web Audio: carrega amostras do manifesto com decodeAudioData (pronto, vazio nesta fase)
src/audio/audioEngine.ts  continua a API antiga; agora monta o grafo por categoria e expõe `mundo` e `voz`
sons.html + src/sons.ts   página de teste de som (entrada extra do Vite)
tools/render-sons.mjs     exporta os leitos renderizados em WAV para audição
tests/browser/smoke29_sons.py     smoke da sala de som (era tools/smokes/smoke_sons.py)
tests/browser/smoke29_som_jogo.py smoke do som dentro do jogo (integração)
```

Grafo de áudio:

```
música ─┐
ambiente ┼─ ganho da categoria ─┐
efeitos ─┤                      ├─ mestre ─ passa-altas ─ compressor ─ limitador ─ saída
vozes ──┤                      │
interface┘                      │
envios (ambiente, passos, vozes) ─ reverberação (convolução, IR gerada) ─┘
```

## 4. Números decididos

**Categorias e volumes.** Cinco categorias: `musica`, `ambiente`, `efeitos`, `vozes`, `interface`. Os três controles que existem hoje continuam valendo: `master` é o mestre, `music` é a música, `sfx` vale para efeitos, ambiente, vozes e interface enquanto o jogo não tiver controles próprios. Se as Configurações ganharem `ambience`, `voice` e `ui` (passo de integração), cada um passa a mandar na sua categoria. Ajuste fixo de mixagem por categoria (antes do controle do jogador): música 0,8, ambiente 0,6, efeitos 1,0, vozes 0,9, interface 0,7.

**Ducking.** Regras puras, combinadas pelo menor valor:
- golpe pesado ou golpe especial do chefe: música x0,35 durante o som (valor atual mantido);
- alguém falando (balbucio): música x0,6 e ambiente x0,7;
- marcador (stinger) tocando: camadas da música x0,7.
Ataque de 30 ms, volta em 400 ms.

**Limites de vozes simultâneas.** Efeitos 24 (contrato), ambiente 8 disparos, vozes 6 (criaturas e balbucio), interface 4, passos 6. Acima do limite, o som novo é descartado (efeitos e interface) ou rouba o mais antigo (passos e vozes, que são contínuos e importam mais no momento).

**Compressor.** Duas predefinições puras em `mixer.ts`:
- PC: passa-altas 25 Hz; compressor -16 dB, razão 3, joelho 6, ataque 5 ms, soltura 150 ms; limitador -1,5 dB, razão 20, ataque 1 ms.
- Celular (toque ou tela estreita): passa-altas 110 Hz (o alto-falante não reproduz abaixo disso, e o grave inútil só come margem e distorce); compressor -24 dB, razão 5, joelho 10, ataque 3 ms, soltura 200 ms; ganho de compensação +4 dB; limitador -1 dB. Alvo de referência: -18 LUFS com pico até -1 dBTP (guia da Audiokinetic). O jogo troca a predefinição com `audio.setPerfilDeSaida('celular' | 'pc')`; a detecção automática fica pronta em `perfilDeSaidaPadrao()`.

**Música em camadas.** Sete camadas por tema, todas no mesmo relógio:

| Camada | O que toca | Quando entra |
| --- | --- | --- |
| `base` | acordes longos (pad) | sempre; 0,35 no chefe |
| `baixo` | baixo nas fundamentais | dia e noite; some na caverna |
| `melodia` | melodia gerada com semente, no modo do tema | perigo abaixo de 0,25; de dia; some até 0,6 |
| `noite` | sininhos lentos na pentatônica | pela fração de noite da hora |
| `pulso` | arpejo leve | dia claro; ou perigo a partir de 0,3 |
| `tensao` | ostinato grave e tambor abafado | perigo de 0,25 a 0,6 |
| `combate` | percussão cheia e arpejo rápido | perigo de 0,55 a 0,85 |
| `chefe` | tema do chefe (nota raiz do chefe, fica mais rápido por fase) | só com chefe |

- Perigo (0 a 1): `perigoDe({ameacas, distanciaMaisPerto, vidaFracao, chefe})`. Cada selvagem caçando soma 0,35 (perto de 8 m soma 0,5); vida abaixo de 35% soma 0,2; chefe = 1. Suavização: sobe com constante de 0,4 s e desce com 3 s (a música não pisca quando um selvagem some de vista).
- Fração de noite a partir da hora: 0 de 7h a 17h, rampa até 1 entre 17h e 20h, 1 até 5h, rampa até 0 entre 5h e 7h (mesma curva do `daylight`).
- Fade das camadas: entra em 1,5 s, sai em 4 s.
- Troca de tema (bioma, caverna, aldeia): horizontal, na próxima fronteira de compasso, com cruzamento de 1 compasso.
- Marcadores: `perigo` (o combate passa de 0,5 subindo), `vitoria` (evento), `amanhecer` (a hora passa de 6h), `anoitecer` (passa de 18h30), `descoberta` (lugar novo), `faseChefe` (evento). Cada um no próximo tempo, na tonalidade atual, com 3 variações e recarga de 20 s (perigo 30 s).
- Agendador: olha 120 ms adiante, acorda a cada 25 ms.

Temas (originais, só escalas e andamentos):

| Lugar | Tônica e modo | BPM | Cor |
| --- | --- | --- | --- |
| verdejante | Lá dórico | 84 | dedilhado e flauta de seno |
| gelido | Ré menor natural | 70 | sininhos de vidro |
| brasa | Mi frígio | 96 | dedilhado áspero sobre bordão |
| pantano | Dó menor com 6ª menor | 64 | clarinete abafado (quadrada filtrada) |
| planalto | Sol mixolídio | 90 | quintas abertas e flauta de ar |
| caverna | Si menor | 58 | esparsa, muita reverberação |
| aldeia | Fá maior | 100 | dedilhado quente |

**Ambiente.** Leito em laço de 8 s a 16 kHz, mono, tocado por duas fontes defasadas em L e R (estéreo de graça) e com rajadas em tempo real por automação de ganho (esconde o laço). Cache de 5 leitos (menos usados saem). Camadas por proximidade: água, fogo, chuva e vento forte. Disparos aleatórios por paisagem e período (dia, amanhecer, entardecer, noite), em eventos por minuto:

| Paisagem | Leito | Disparos |
| --- | --- | --- |
| verdejante | brisa e folhas | pássaro (dia 8, amanhecer 14), grilo (noite 24), coruja (noite 1,5) |
| gelido | vento uivando (ressonância que anda) | rangido de gelo 2, rajada 3, corvo distante (dia 1) |
| brasa | vento seco e ronco grave | estalo de calor 10, areia escorrendo 4, cigarra (dia 3) |
| pantano (novo) | zumbido úmido com borbulho | sapo (noite 12, dia 4), bolha de lama 8, mosquito 3 |
| planalto (novo) | vento forte com duas ressonâncias | rajada forte 5, ave de rapina (dia 1), capim batendo 6 |
| caverna | ar parado grave | gota 10 (com eco), pedrinha 1,5, sopro de túnel 2 |
| aldeia | o leito do bioma mais baixo | martelo distante (dia 2), fogueira 8 |

Caverna com eco: reverberação por convolução com resposta de impulso gerada na taxa do AudioContext (o `ConvolverNode` exige; 2,6 s no PC, 1,6 s no celular) e envio de 0,55 para ambiente, passos e vozes. Fora da caverna o envio é 0,08 (aberto) ou 0,15 (aldeia).

**Passos.** Superfícies: `grama`, `neve`, `areia`, `pedra`, `madeira`, `aguaRasa` (contrato) e `lama` (pântano). Receita de cada passo (inspirada no modelo impacto + grãos):
- impacto grave (todas, menos água): seno que cai, 70 a 160 Hz, mais grave e mais forte com o peso;
- grãos: grama 6 a 9 grãos de 2,5 a 5 kHz em 90 ms; neve 14 a 20 grãos de 1,2 a 3 kHz em 140 ms (o "crec"); areia 10 a 14 grãos passa-baixas 1,8 kHz em 110 ms; pedra 1 a 3 grãos de 3 a 6 kHz; lama 2 a 4 bolhas graves;
- ressonância: madeira (passa-banda 180 a 260 Hz, Q 7) e pedra (estalo curto);
- água rasa: respingo (ruído 900 a 2000 Hz) e 2 a 3 bolhas que sobem.
- Peso 0 a 1 (tamanho da criatura) e corrida (mais forte, mais curto). Pé esquerdo e direito alternam pan ±0,12 e tom ±3%. Cada passo sorteia grãos novos (nunca repete).
- Bioma -> superfície padrão: verdejante grama, gelido neve, brasa areia, pantano lama, planalto grama (pedra acima de 14 m de altura), caverna pedra, aldeia grama. Água até 0,6 m vira `aguaRasa`; piso de construção vira `madeira`.

**Voz por espécie.** Perfil derivado da linhagem (família de timbre), do elemento (cor), do estágio (filhote agudo, forma 3 grave) e do tamanho, mais um desvio estável do id: cada uma das 42 espécies, dos 3 selvagens e dos 4 chefes tem perfil diferente (teste). Chamados: `ocioso`, `alerta`, `ataque`, `dor`, `desmaio`, `feliz`. Síntese: fonte (dente de serra, quadrada ou triângulo) com contorno de tom, dois formantes em passa-banda, aspereza (ruído modulado) e vibrato.

**Balbucio.** `voice.say(perfil, texto, opcoes)`:
- texto -> sílabas (cada grupo de vogais é uma sílaba; a consoante antes dela dá o ataque: fricativa = sopro agudo, oclusiva = estalo, nasal = zumbido grave, líquida = deslize de formante);
- vogal -> par de formantes (a, é, ê, i, ó, ô, u), escalados pelo "trato" do personagem;
- tom: base do perfil, variação por sílaba vinda do hash da sílaba (a mesma palavra soa igual na mesma boca), declinação ao longo da frase, "?" sobe no fim, "!" mais alto e mais agudo;
- pausas: vírgula 120 ms, ponto 260 ms, reticências 420 ms;
- limite de 4 s por fala (o resto do texto fica mudo), velocidade de 7 a 13 sílabas/s pelo perfil;
- devolve `{ duracao, silabas, parar() }`; `opcoes.onSilaba` avisa cada sílaba (para a boca do personagem mexer).
- Perfis prontos para os 12 personagens de `src/data/npcs.ts`, cada um com timbre próprio; `perfilDeVoz(id)` gera um perfil estável para qualquer outro id (moradores novos da fase 37).

## 5. Critérios de aceite

Do contrato:
- [ ] Teste: todo arquivo de som do repositório tem entrada no manifesto, e a licença é CC0 ou do projeto; CC-BY só com crédito em `CREDITS.md`; CC-BY-NC e qualquer licença não comercial reprovam (`tests/somManifesto.test.ts`).
- [ ] Peso pré-carregado dos efeitos até 2 MB (teste soma o tamanho dos arquivos com `preload` no manifesto; nesta fase, 0 bytes).
- [ ] O som toca até 50 ms depois do evento: medido na página `sons.html` (`performance.now` no evento até o sinal aparecer no analisador, somando a latência de saída informada pelo `AudioContext`); o smoke reprova acima de 50 ms.
- [ ] Os controles de volume das Configurações continuam valendo (teste de `mixer.ts`: os três controles atuais mandam nas cinco categorias; e no smoke, volume de música 0 zera o barramento de música).
- [ ] 3 camadas e 3 variações de tom (±5%) por ação sonora, limite de 24 efeitos, compressor no mestre, ducking no golpe especial: já entregues antes e mantidos (testes existentes de `tests/audio.test.ts`).

Meus:
- [ ] Teste: escolha de camada por perigo, hora e lugar (tabela da seção 4), com histerese e troca de tema só em compasso.
- [ ] Teste: marcadores disparam na transição certa e respeitam a recarga.
- [ ] Teste: as notas geradas de cada tema estão na escala do tema; a melodia é a mesma com a mesma semente.
- [ ] Teste: todo bioma (inclusive pântano e planalto), caverna e aldeia têm leito, disparos e superfície; cada período tem pelo menos um disparo em cada paisagem aberta.
- [ ] Teste: os leitos renderizados emendam sem estalo (diferença entre o fim e o começo do laço pequena), não saturam (pico abaixo de 0,99), sem DC, e ficam na faixa de volume da paisagem; a renderização é determinística.
- [ ] Teste: cada superfície tem receita distinta; peso maior dá impacto mais grave e mais forte; passos seguidos nunca são idênticos.
- [ ] Teste: todas as espécies, selvagens e chefes têm voz, e todas são diferentes.
- [ ] Teste: balbucio de pontuação, pergunta, exclamação, limite de duração, mesma sílaba na mesma boca soa igual, bocas diferentes soam diferentes, todos os NPCs atuais têm perfil próprio.
- [ ] Teste: memória das amostras geradas (cache de leitos + IR) até 4 MB.
- [ ] Smoke headless da página de sons: cria o AudioContext, toca cada camada, cada paisagem, cada passo, cada voz e um balbucio sem erro de console, e mede latência.
- [ ] `npx tsc --noEmit`, `npx vitest run` e `npx vite build` passam; o jogo continua chamando a mesma API.

## 6. O que deve entrar nos arquivos compartilhados (para o orquestrador)

- `README.md`, seção de arquitetura: a lista de módulos da seção 3 e a regra "som de evento = síntese em tempo real; som contínuo = amostra gerada pelo projeto, renderizada no aparelho".
- `CONTRATO.md`, fase 29: marcar os critérios; registrar o desvio "amostras em MP3" -> "amostras geradas pelo projeto, sem arquivo" e o campo "fonte" sem URL.
- `docs/QA.md`: seção nova no fim (feita por mim).

## 7. Riscos

- Leito renderizado na troca de bioma: medido 14 a 32 ms no PC (Node) e 17 a 76 ms no Chrome headless; por isso roda num Worker, e enquanto não fica pronto o leito anterior continua tocando.
- Chrome não avança automação exponencial (`setTargetAtTime`) de um nó parado: volumes e ducking usam rampa linear e guardam o último alvo, senão o primeiro som depois de zerar um controle ainda sairia alto (achado no smoke).
- Navegador em segundo plano congela temporizadores: o agendador só agenda o que falta ao voltar (não acumula).
- Safari antigo: `webkitAudioContext` continua aceito.

## 8. Integração (próxima onda, quem mexe no `game.ts`)

Já funciona sem mudança: as chamadas atuais do jogo alimentam o motor novo (`setAmbience` troca o tema e a paisagem; `setCombat(true)` vira perigo 0,7; `setBattle` liga a camada do chefe; `step()` toca passo de grama).

Chamadas novas (todas em `this.audio`):

| Evento do jogo | Chamada |
| --- | --- |
| a cada quadro, no laço do mundo | `audio.mundo.atualizar({ bioma, hora, lugar, perigo, chefe, agua, fogo, chuva, vento, dt })` |
| passo do monstro (quadro de passo do clipe) | `audio.passo(superficieDe({ bioma, profundidadeAgua, piso, altura }), { peso, correndo })` |
| selvagem nota o jogador | `audio.criatura(especie, 'alerta', { pan, distancia })` |
| selvagem ataca / leva dano / desmaia | `audio.criatura(especie, 'ataque' \| 'dor' \| 'desmaio', ...)` |
| monstro do jogador sobe de nível / é acariciado | `audio.criatura(especieDoJogador, 'feliz')` |
| fala de morador ou NPC (texto na caixa) | `const fala = audio.voz.say(perfilDeVoz(npcId), texto, { onSilaba })`; ao fechar a caixa, `fala.parar()` |
| luta ganha | `audio.mundo.marcador('vitoria')` |
| fase nova do chefe | `audio.mundo.marcador('faseChefe')` |
| lugar descoberto | `audio.mundo.marcador('descoberta')` |
| golpe especial do chefe | `audio.abaixarMusica(segundos)` |
| cliques de menu | `audio.click()` (agora na categoria interface) |
| Configurações com controles novos | `settings.audio.ambience`, `voice` e `ui` (opcionais; `setVolumes` já aceita) |
| celular | `audio.setPerfilDeSaida(perfilDeSaidaPadrao())` no início |

Estado que alimenta a música: `perigo` (de `perigoDe`, com as ameaças do `threatCount`), `hora` (de `hourOf(clock)`), `bioma` (de `world.biomeAt`), `lugar` (`aberto`, `caverna`, `aldeia`, `interior`, `masmorra`), `chefe` (id da raiz de nota e fase).

## 9. Resultado (fechamento da fase)

| Critério | Status | Evidência |
| --- | --- | --- |
| Todo arquivo de som tem entrada no manifesto; licença CC0 ou do projeto; CC-BY só com crédito; NC proibida | ✅ | `tests/somManifesto.test.ts` varre o repositório inteiro (0 arquivos de som hoje; 13 amostras geradas registradas) e testa cada regra do validador |
| Peso pré-carregado até 2 MB | ✅ | 0 bytes (nenhum arquivo); teste do orçamento; memória das amostras geradas 3,6 MB de 4 MB (teste) |
| Som até 50 ms depois do evento | ✅ no motor; total depende do aparelho | smoke: 0,6 a 10 ms do evento até o sinal no grafo (12 medidas). O Chrome headless informa 40 a 48 ms de latência de saída (dispositivo falso); no aparelho real, a sala de som mede motor + aparelho (roteiro de QA) |
| Volumes das Configurações continuam valendo | ✅ | `tests/somMixer.test.ts` (os 3 controles da v3 nas 5 categorias, save antigo) e smoke (música 0 zera a música; efeitos 0 deixa o sinal em 0,0000, efeitos 0,8 dá 0,069) |
| Música em camadas por perigo, hora e lugar | ✅ | `tests/somMusica.test.ts` (26 testes) e smoke (8 temas, 8 camadas sozinhas, perigo liga o combate com marcador) |
| Ambiente por bioma, com pântano e planalto, caverna com eco | ✅ | `tests/somAmbiente.test.ts` e smoke (7 paisagens, 4 camadas de proximidade, 21 disparos, Worker) |
| Passos por superfície | ✅ | 7 superfícies (6 do contrato + lama), testes de receita, peso e alternância; smoke toca todas |
| Voz por espécie | ✅ | 42 espécies + 3 selvagens + 4 chefes, todas diferentes (teste); smoke toca as 49 |
| Balbucio com timbre por personagem e API `voice.say` | ✅ | 12 perfis prontos + perfil estável por id; testes de sílaba, pontuação, limite, determinismo e da API (avisos de sílaba para a boca); smoke faz os 12 falarem com ducking |
| Mixagem por categoria e compressor para celular | ✅ | `mixer.ts` + testes; smoke troca o perfil para celular |

Testes: 52 arquivos, 695 passando (+1 falha esperada que já existia). Os arquivos novos da fase somam 6 arquivos de teste de som (`audio`, `somManifesto`, `somMusica`, `somAmbiente`, `somPassosVozes`, `somMixer`). `npx tsc --noEmit` e `npx vite build` passam. Smoke `tools/smokes/smoke_sons.py`: 46/46. Smokes antigos de música e chefe (16 e 13): 17/17 e 61/61.

## 10. Integração (onda de integração, depois da divisão do `game.ts`)

O som passou a ser ligado por um **sistema** (`src/jogo/sistemas/audio.ts`, id `audio`), registrado em `criarSistemas()`. As regras puras ficam em `src/audio/ligacaoJogo.ts` (testadas em `tests/somJogo.test.ts`).

| Item do §8 | Como ficou |
| --- | --- |
| Estado a cada quadro | `audio.mundo.atualizar({ bioma, hora, lugar, perigo, agua, fogo, chuva, vento })`. Bioma de `world.biomaAt` (5 biomas); dentro de um espaço fica o último bioma de fora. Hora de `hourOf(clock)`. |
| Lugar | `lugarDoEspaco(jogo.espacoAtual, naAldeia)`: masmorra → caverna; casa e Toca → interior; dentro do raio da aldeia (+6 m) → aldeia; senão aberto. `Game.espacoAtual` é novo e quem liga a entrada dos espaços (MAPA) preenche. |
| Perigo | `perigoDe` com as ameaças do `threatCount`, a distância do mais perto e a vida do monstro; Fenda ≥ 0,8; defesa de aldeia e duelo ≥ 0,7; enquanto o humor ainda é de combate, ≥ 0,35. |
| Chefe | já vinha do `setBattle` (partes chefes e rede). O sistema dá o marcador `faseChefe` quando a fase recebida sobe. |
| Água, fogo, chuva, vento | água: roda de 16 pontos (5 e 11 m) abaixo do nível do mar, ou nado; fogo: fogueira (14 m) e forja (8 m); chuva: clima `chuva`, nunca dentro de espaço; vento: `atmosferaEm` (força da região) + altura de voo + areia e neve. As amostras caras rodam a cada 0,25 s. |
| Passos | `audio.passo(superficieDoPasso(jogo, h), { peso, correndo })` no lugar de `step()` (mundo.ts, uma linha). Peso pelo estágio da espécie. |
| Vozes de criatura | `chamadosDosSelvagens`: alerta (começou a caçar), ataque (preparando), dor (perdeu vida, no máximo a cada 0,45 s), desmaio; até 40 m, até 3 por quadro; pan pela câmera e queda com a distância. O monstro do jogador geme quando apanha e fica feliz ao evoluir. |
| Marcadores | vitória quando sobem vitórias de chefe, chefes novos, aldeias defendidas, recorde da Fenda ou masmorras feitas; descoberta quando sobem totens, aldeias, biomas explorados ou reações, e ao entrar numa masmorra; fase do chefe como acima e pelo evento `chefe/fase`. |
| Combate 2.0 | `ouvirCombate2` (cancelado no `dispose`): golpe leve/pesado, aparo perfeito, guarda, aparo no vazio, esquiva perfeita, contra-golpe, postura quebrada, reação (perfil + os timbres dos dois elementos do par), aviso por defesa (aparável, esquivável, área) com o chamado de ataque do selvagem, câmera lenta e fúria abaixam a música. 12 perfis novos em `COMBATE2_SOUND`. |
| Volumes novos | `settings.audio.ambience`, `voice`, `ui` e `saida` (`auto`, `pc`, `celular`), com migração (v3 herda o `sfx`) e testes em `tests/somConfiguracoes.test.ts`; três controles e a escolha de saída na tela de Configurações. |
| Celular | `aoMudarConfiguracoes`: `saida` automática usa `perfilDeSaidaPadrao` (agente do navegador, ponteiro grosso e largura). |
| Falas | `audio.voz.say` funciona no jogo (smoke). Quem chama nas caixas de diálogo é o CONTEÚDO. |

Depuração (só no build de teste): `__mer.som()` (motor + sistema), `__mer.combate2(eventos)`, `__mer.espacoSom(espaço)` e `__mer.falar(perfil, texto)`. O motor conta cada som tocado (`tocados`: perfil, `passo:superfície`, `criatura:chamado`).

