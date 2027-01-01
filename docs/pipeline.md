# Pipeline de arte, áudio e desempenho (v4)

Este documento é o plano técnico de arte, áudio e desempenho. Ele complementa o `CONTRATO.md` (fases 25 a 34), que continua sendo a fonte dos critérios de aceite. Onde os dois diferem, vale o que está medido no código, e a diferença aparece na seção 1.

Data da verificação: 2027-01-01. Tudo que está marcado como "verificado" foi conferido no código, nos arquivos deste repositório ou no GitHub e no npm nessa data.

---

## 1. Diagnóstico do estado atual

### 1.1 Personagens (as 5 bases)

Comparativo `docs/img/corpo-v3/antes-bipede.png` e `depois-bipede.png`. O v3 melhorou a silhueta e as juntas, mas o problema de escultura bruta continua, e as causas estão no código:

| Sintoma | Causa no código (verificado) |
| --- | --- |
| Pintura "esticada" e manchas que deformam em curva | A pele não tem UV autoral. `sculptModel.ts:31` usa triplanar (modo 0) ou projeção lateral (modo 1). A estampa é uma textura de canvas (`textures.ts`), não um mapa desenhado sobre a malha. |
| Rosto com pouca definição (boca achatada, sobrancelha de traço) | O rosto é uma receita de campo de distância (`recipes.ts`, `frontSkin`). Não há pálpebra, lábio nem dente modelados; o detalhe vem de textura pintada. |
| Contorno e forma "de massa" | A forma sai de primitivas (esferas, cápsulas) unidas por `smin` no campo (`field.ts`), depois passam por *surface nets*. É uma malha de isossuperfície, sem topologia de edge loops, ruim para deformar e para bake. |
| Antenas e chifres com cara de tubo | Tubos de 5 a 8 lados (`SIDES`, `sculptService.ts`). Não há bordas cortantes nem ponta modelada. |
| Sombreado sem normal map nem AO baked | O sombreado é toon (`gradientMap`), com oclusão calculada por vértice. Não existe normal map nem curvatura, então os detalhes dependem só da geometria. |
| Orçamento já no limite no nível alto | Medido em `docs/arte.md` §11: alto de 7,6 mil a 11,6 mil triângulos (limite de 12 mil). Sobra pouco espaço para detalhe sem retopologia. |

Conclusão: o problema é de **fonte de malha**, não de shader. Enquanto a forma sair de um campo SDF, a pele vai continuar sem UV e sem topologia. A solução é modelar em Blender (esculpir, retopologizar, fazer UV e bake) e exportar GLB. Isso já está previsto na fase 25 do contrato, mas nada disso existe ainda no repositório: não há `.blend`, nem `.glb`, nem `GLTFLoader` no código.

### 1.2 Mapa

- **O tamanho já é 1024 m no código** (`src/world/worldField.ts`, `DEFAULT_WORLD.size = 1024`). O `CONTRATO.md` §2 ainda diz 480 m, e está desatualizado. O que falta não é tamanho: falta medição no navegador (QA §16, itens pendentes) e detalhe visual.
- Blocos de 64 m, streaming e ecologia existem (`chunks.ts`, `chunkStreamer.ts`, `ecologia.ts`), com erosão e vento (`docs/mapa.md`).
- O terreno usa **cor por vértice** (`chunkTerrain.ts`, `colors`). Não há textura, splatmap nem triplanar no terreno. Essa é a maior lacuna para transições de solo, trilhas e rochas, e o item de terreno do pipeline precisa resolver isso.
- Medição de referência (QA §10, Intel Iris Xe, Média): 418 a 509 chamadas de desenho e 215 a 430 mil triângulos por cena, com 60 FPS. A meta "chamadas até 600" do mapa novo ainda não foi medida.

### 1.3 Animação

- O motor de clipes existe e foi entregue nas fases 27 e 28 (`src/core/clips.ts`, `src/data/clipes.ts`, `src/render/sculpt/clipRig.ts`, commit `5ddbb66`). **O `CONTRATO.md` §2 diz que não existe, e está desatualizado nesse ponto.**
- Os clipes são **poses por código** (funções de tempo sobre as juntas), não animação autoral. Não há `AnimationMixer` nem arquivo de keyframe. Por isso a animação "não mudou" na percepção: o código muda as juntas, mas nenhuma pose foi desenhada por artista.
- O IK de perna (`src/core/ik.ts`, `solveLeg`) resolve dois ossos. O pé de criatura (`sculptCreature.ts`) não consulta o terreno: não há `heightAt` nesse arquivo. Os pés não se adaptam a degraus do terreno.

### 1.4 Áudio

- Todo o áudio é sintetizado em Web Audio (`src/audio/audioEngine.ts`, `soundProfiles.ts`): osciladores e ruído, com 3 variações de tom (`pickPitch`, ±5%).
- **Não há nenhum arquivo de som no projeto.** As "camadas" da fase 29 são sintéticas.
- Falta: amostras de origem com licença registrada, pré-carga com `decodeAudioData`, ducking, limite de vozes e compressor no mestre (fase 29 do contrato).

### 1.5 Desempenho

- Metas de FPS (QA §10) são cumpridas na medição de referência. O que falta é a medição das metas novas (mapa de 1024 m e animação), marcada como pendente no QA.
- Gargalo provável no celular: um `SkinnedMesh` por monstro, com contorno (casca invertida) e olhos como malhas separadas. Se isso estiver certo, cada monstro custa 3 ou 4 chamadas de desenho. É uma estimativa, não uma medição.

---

## 2. Arquitetura de pastas e pipeline

### 2.1 Pastas

```
assets/                          fonte (versionada). Nada que o jogo carrega sai daqui direto.
  modelos/                       .blend de origem (por base e por parte)
  texturas/                      bake e máscaras em PNG/EXR (fonte)
  audio/                         WAV/FLAC de origem e licencas.json (manifesto)
tools/pipeline/                  scripts de validação e build (Python, sem dependência além da padrão)
  validate_glb.py                orçamento de triângulos, ossos, UV, LOD, extensões, peso (testado)
  blender_validate.py            checagem das malhas no .blend (bpy, Blender 5.3.1; testado, ver 3.2)
  blender/build_biped.py         base procedural do Bípede + exportação GLB (piloto da fase 25)
  tests/test_validate_glb.py     testes do validador
public/modelos/                  build: GLB final (meshopt) e KTX2. É o que o navegador carrega.
public/audio/                    build: OGG ou MP3 final, pré-carregado
docs/pipeline.md                 este documento
```

`assets/` pode ser grande. Os `.blend` binários entram no Git por uma decisão do dono (ver seção 7): Git LFS ou pasta fora do repositório.

### 2.2 Etapas (fonte bruta → build → runtime)

| # | Etapa | Ferramenta | Entrada → saída | Checagem |
| --- | --- | --- | --- | --- |
| 1 | Escultura | Blender (sculpt) | esboço → malha alta | Não entra no orçamento |
| 2 | Retopologia | Blender | malha alta → malha baixa, quads, edge loops nas juntas | `blender_validate.py` (n-gons, bordas) |
| 3 | UV e bake | Blender (bake) | malha baixa + alta → normal, AO, curvatura, cor | Texel density na seção 4 |
| 4 | Exportação | Blender → GLB sem compressão | `.blend` → `assets/modelos/*.glb` | `validate_glb.py --nivel alto` |
| 5 | Compressão | glTF-Transform (`meshopt`, `uastc`) | GLB → `public/modelos/*.glb` + KTX2 | `validate_glb.py --nivel <nível>` e tamanho |
| 6 | Validação de especificação | glTF-Validator | GLB final | Sem erro (ver tabela da seção 6) |
| 7 | Runtime | `GLTFLoader` + `MeshoptDecoder` + `KTX2Loader` (three r188) | GLB → `SkinnedMesh` | Fallback para a malha procedural se falhar (contrato, fase 25) |

A etapa 4 tem um detalhe: o glTF-Transform comprime depois da exportação. Não dependemos de compressão nativa do Blender, para manter a mesma ferramenta de build para todos os modelos.

---

## 3. Scripts entregues

### 3.1 `tools/pipeline/validate_glb.py` (testado)

Lê o GLB direto (cabeçalho e JSON, só biblioteca padrão) e confere:

- cabeçalho GLB 2.0 válido e tamanho consistente;
- triângulos por modelo, contra o orçamento do nível (`--nivel alto|medio|baixo`);
- ossos por skin (máximo 64);
- UV (`TEXCOORD_0`) em todo primitivo com textura;
- referências externas (o modelo precisa ser autocontido);
- LODs (nós `LOD0`, `LOD1`, ... com triângulos decrescentes);
- extensões: `EXT_meshopt_compression` é aceito; Draco gera aviso (o contrato escolheu meshopt); PNG e JPEG sem KTX2 geram aviso;
- peso em KB (meta de 400 KB, só aviso).

```bash
python -I tools/pipeline/validate_glb.py --nivel alto public/modelos/bipede.glb
python -I tools/pipeline/validate_glb.py --nivel medio --json relatorio.json public/modelos/*.glb
python -I tools/pipeline/tests/test_validate_glb.py        # 14 testes
```

Código de saída 1 se algum arquivo reprovar. Os testes montam GLBs sintéticos em memória; não precisam de arte.

Resultado na última execução: **14 testes passando** (`python -I tools/pipeline/tests/test_validate_glb.py`, "OK"). Ainda não foi rodado contra um GLB real, porque o projeto ainda não tem nenhum.

### 3.2 `tools/pipeline/blender_validate.py` (testado no Blender 5.3.1)

Roda dentro do Blender, sem interface:

```bash
blender -b assets/modelos/bipede.blend -P tools/pipeline/blender_validate.py -- --nivel alto --json relatorio.json
```

Confere, por malha: triângulos após triangulação, n-gons, arestas de borda ou não-variedade, camada UV existente, UV dentro de 0–1, escala não aplicada, modificadores pendentes, materiais por objeto (proposta: máximo 2) e formas-chave. Por armadura: número de ossos. Soma os triângulos de todas as malhas do personagem e compara com o orçamento, porque o orçamento é por personagem e não por peça.

**Testado:** com um `.blend` de teste em pasta temporária, o script reprovou um pentágono sem UV, escala não aplicada, e uma armadura com 70 ossos (código de saída 1). O cubo padrão do Blender passou (código 0). O aviso de modificador ignora o `ARMATURE` que o `parent_set` cria.

---

## 4. Orçamento (checklist)

Os valores de triângulos vêm de `tests/creatureGeometry.test.ts` (`TRI_BUDGET`), que é o que o código testa. Os demais são propostas, marcadas como tal, e devem ser medidas antes de fechar.

### 4.1 Por personagem (selvagem ou jogador)

| Item | Alto (jogador, chefe) | Médio (selvagem perto) | Baixo (celular) | Longe | Fonte |
| --- | --- | --- | --- | --- | --- |
| Triângulos | ≤ 12 000 | ≤ 7 200 | ≤ 4 000 | 800 a 1 500 | `arte.md` §8, teste |
| Ossos | ≤ 64 | ≤ 64 | ≤ 64 | ≤ 64 | Contrato, fase 25 |
| Malhas (chamadas de desenho) | 4 (corpo, olhos, contorno, extra) | 4 | 3 | 1 | Proposta |
| Materiais por malha | ≤ 2 | ≤ 2 | ≤ 2 | 1 | Proposta |
| Texel density | 512 px/m | 256 px/m | 128 px/m | n/a | Proposta, medir |
| Texturas (atlas por base) | 1 de 2048 px (cor, normal, ORM) | 1 de 1024 px | 1 de 1024 px | cor média | Proposta |
| Peso do GLB comprimido | ≤ 400 KB por base | ≤ 400 KB | ≤ 400 KB | n/a | Contrato (meta, a medir) |

**VRAM estimada por personagem alto (proposta, a medir):** atlas de 2048 px com 3 mapas em BC7 ou ASTC (1 byte por pixel), mais 33% de mipmaps. 2048 × 2048 × 1 byte × 1,33 × 3 mapas ≈ 16 MiB. Os vértices: cerca de 7 mil vértices × 56 bytes (posição, normal, UV, ossos e pesos) ≈ 0,4 MiB. Total estimado por personagem: ~17 MiB no alto, e ~5 MiB no médio (1024 px). Com 8 selvagens em cena, ~40 MiB só de atlas. Se a medição passar disso, o atlas de cor passa para 1024 px.

### 4.2 Por cena

| Item | Meta | Medição atual (QA §10, Média) | Status |
| --- | --- | --- | --- |
| FPS | 60 (Média), mínimo 45 em notebook | 60 em todas as cenas | Cumprido |
| Chamadas de desenho | ≤ 600 no mapa novo | 418 a 509 | Pendente no mapa de 1024 m |
| Triângulos | Sem meta definida; medido 430 mil (cena de 8 selvagens) | 430 mil | Sem folga definida: a meta precisa ser escrita antes de otimizar |
| Travada ao cruzar bloco | ≤ 50 ms | Medido só em Node (terreno de bloco: ~5 ms) | Pendente no navegador |
| Geometrias de terreno no pico | ≤ 120 | Verificado por teste | Cumprido |

### 4.3 Como medir antes e depois

1. Antes de cada mudança visual, rodar `validate_glb.py` no GLB antigo e anotar a linha de números (triângulos, ossos, KB).
2. Depois, repetir e anotar o mesmo. A diferença entra no `docs/QA.md`.
3. FPS: a cena de referência é a "8 selvagens em volta" e a "Clareira, andando" do QA §10, com a placa Intel Iris Xe em Chrome, qualidade Média.

---

## 5. Plano em fases (mapeado ao contrato)

A ordem que você pediu é Personagens → Terreno → VFX/Áudio → Profiling. O `CONTRATO.md` já define as fases com critérios de aceite. Esta tabela só diz onde cada fase está hoje.

| Sua ordem | Fase do contrato | Estado verificado | O que falta (critério de aceite) |
| --- | --- | --- | --- |
| Personagens | 25 (piloto do Bípede em Blender) | Cadeia pronta e testada: base procedural → `.blend` (fora do Git) → GLB → meshopt (18 KB, 1232 triângulos, 6 ossos) → carregado pelo three no Node. **Falta ligar ao jogo** (`GLTFLoader` com fallback para a malha procedural), a receita na galeria e a aprovação do dono | Ligação ao jogo com fallback (teste de caminho de erro), receita de galeria, aprovação do dono, e arte autoral (a base é placeholder de primitivas) |
| Personagens | 26 (5 bases e partes) | Partes procedurais (fase 25 e 26 de código) | Shape keys para olhos, boca e sobrancelha; 1000 genomas com 99% diferentes; save da v3 abre igual |
| Personagens | 27 (movimento) | Clipes por código entregues (`clipes.ts`) | Teste de salto entre quadros e pés sem deslize no terreno. Não há animação autoral |
| Terreno | 31 (mapa em blocos) | Mapa de 1024 m, blocos, ecologia e erosão no código. Terreno com cor por vértice, sem textura nem splatmap | Medições no navegador (60 FPS, chamadas ≤ 600, travada ≤ 50 ms). Camadas de solo (splatmap ou triplanar) e props de landmark: não existem ainda |
| VFX e áudio | 28 (habilidades) | Dados de efeito e trilhas entregues | Shaders de Fresnel e dissolução, decals de impacto no terreno: não verificados no código, e não estão no contrato |
| VFX e áudio | 29 (sons em camadas) | Sons sintetizados com variação de tom | Amostras CC0 ou próprias, manifesto `licencas.json`, pré-carga, ducking, limite de vozes |
| Profiling | QA §10, §13, §16 | Metas de FPS cumpridas na cena antiga | Medir as cenas novas (mapa de 1024 m, animação, Bípede em GLB) e registrar o antes e depois |

**Ordem recomendada:** fase 25 (piloto) primeiro, porque é a que testa se o pipeline de Blender funciona de fato. Sem ela aprovada na galeria, não faz sentido replicar para as 5 bases. Fase 29 pode andar em paralelo (áudio não depende de arte).

---

## 6. Tecnologias e repositórios (verificados)

Validação feita em 2027-01-01 com `gh api` (repositório) e `npm view` (pacote). Nenhum código foi baixado para o projeto.

| Item | Papel | Licença | Última atividade | Risco e compatibilidade | Como confirmar |
| --- | --- | --- | --- | --- | --- |
| **three.js r188** (`mrdoob/three.js`) | Renderização, `GLTFLoader`, `KTX2Loader` | MIT | Release r188 em 2026-12-21 | Já é a base do jogo | `ls node_modules/three/examples/jsm/loaders/KTX2Loader.js` (confirmado) |
| **meshopt decoder** (three, `examples/jsm/libs/meshopt_decoder.module.js`) | Decodifica `EXT_meshopt_compression` no navegador | MIT (three.js) | n/a | Vem com o three, sem dependência nova | `ls node_modules/three/examples/jsm/libs/meshopt_decoder.module.js` (confirmado) |
| **glTF-Transform** (`donmccurdy/glTF-Transform`; npm `@gltf-transform/cli` 4.5.1) | Build: `meshopt`, `uastc`, `etc1s` | MIT | Push em 2027-01-01 | **O caminho `KhronosGroup/glTF-Transform` que aparece na lista não existe (HTTP 404). O correto é `donmccurdy`.** Os comandos estão no README. Não confirmei se `uastc` exige `toktx` instalado (o README não diz) | `npx --yes @gltf-transform/cli@4.5.1 meshopt entrada.glb saida.glb` (rodar na fase 25) |
| **meshoptimizer** (`zeux/meshoptimizer`; npm 1.3.0) | Compressão de malha (base do `meshopt`) | MIT | Release v1.3 em 2026-09-25; push em 2026-12-30 | Estável. Não usar Draco junto | `gh api repos/zeux/meshoptimizer/releases/latest` (confirmado) |
| **Basis Universal** (`BinomialLLC/basis_universal`) | Codec KTX2 (UASTC e ETC1S) | Apache-2.0 | Release v3.0.0 em 2027-01-01 (ontem) | **Versão muito recente. Fixar a versão e testar antes de usar** | Primeiro KTX2 gerado com `gltf-transform uastc` e abrir no `KTX2Loader` |
| **KTX-Software** (`KhronosGroup/KTX-Software`) | Ferramentas KTX (`toktx`, validação) | Apache-2.0 pelo arquivo `LICENSE.md` (o GitHub não detecta a licença: `NOASSERTION`, por ser um repositório com licenças mistas) | Release v4.4.2 em 2025-10-04 | Depende do que o glTF-Transform precisa (ver linha do glTF-Transform) | `gh api repos/KhronosGroup/KTX-Software/contents/LICENSE.md` |
| **glTF-Validator** (`KhronosGroup/glTF-Validator`; npm `gltf-validator` 2.0.0-dev.3.10) | Valida a conformidade do GLB com a especificação | Apache-2.0 | Push em 2026-11-24 | **Versão de desenvolvimento no npm. Fixar a versão exata e checar o uso da API antes de usar** | Ver a documentação do pacote na fase 25 |
| **Blender** (`blender/blender`, espelho no GitHub) | Escultura, retopologia, UV, bake, `bpy` | GPL-2.0-or-later, segundo o próprio projeto Blender (o GitHub mostra `NOASSERTION`; a página oficial de licença deu 403 no `CONTRATO.md` §11, então isso ainda precisa ser conferido) | Push em 2027-01-01 | Instalado: **5.3.1** em `C:\Program Files\Blender Foundation\Blender 5.3\blender.exe` (fora do PATH). A licença do **conteúdo exportado** continua com o dono | `"…/blender.exe" --version` (confirmado: 5.3.1) |
| **three-mesh-bvh** (`gkjohnson/three-mesh-bvh`, v0.10.1) | Raycast no terreno, para IK de pé (opcional) | MIT | Push em 2027-01-01 | Não verifiquei a compatibilidade de peer dependency com three r188. Não é necessário para a fase 25 | `npm view three-mesh-bvh peerDependencies` |
| Skills e addons do GitHub para Blender e 3D | Automação extra | n/a | n/a | **Não recomendei nenhum.** Os resultados de busca anteriores (`docs/arte.md` §11) eram de 0 a 1 estrela, sem uso para criaturas. Nenhum foi validado para o projeto | Validar licença, última atualização e código antes de citar, se for o caso |

Nota sobre o `CONTRATO.md` §5: ele lista `@gltf-transform/core` 4.5.1, o que está correto. O `CLI` (`@gltf-transform/cli`) é o que tem os comandos.

---

## 7. Decisões pendentes (do dono)

1. **Blender:** instalado (5.3.1). A licença do conteúdo exportado continua pendente de conferência sua (seção 6).
2. **Arquivos `.blend`:** decidido pelo dono: ficam fora do Git (`*.blend` e `*.blend1` em `.gitignore`). O GLB intermediário em `assets/modelos/build/` também é ignorado, porque é regenerável. O que vai para o jogo é `public/modelos/`.
3. **Contrato desatualizado:** `CONTRATO.md` §2 diz que não há clipes nem mapa de 1024 m, e os dois estão no código. Sugiro uma nova versão do contrato com o estado real, como ele mesmo pede para mudanças de escopo.
4. **Orçamento de textura (seção 4.1):** a VRAM e o texel density são propostas. Vale decidir depois da primeira medição do Bípede.

---

## 8. Arquivos criados nesta passada

- `docs/pipeline.md` (este arquivo)
- `tools/pipeline/validate_glb.py` (testado, 14 testes)
- `tools/pipeline/tests/test_validate_glb.py`
- `tools/pipeline/blender_validate.py` (não testado, sem Blender)

Nenhum arquivo de jogo foi alterado, e nenhuma dependência foi adicionada. `npm test` e `npm run build` não foram rodados de novo, porque o código TypeScript não mudou nesta passada.
