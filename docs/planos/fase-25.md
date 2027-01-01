# Plano da fase 25: pipeline de arte e piloto do Bípede

## 1. Estado de partida (verificado em 2027-01-01)

- Já existem: `tools/pipeline/validate_glb.py` (14 testes), `tools/pipeline/blender_validate.py`, `tools/pipeline/blender/build_biped.py`, `public/modelos/bipede_base.glb` (18 KB, 1232 triângulos, 6 ossos), `src/render/bipedGlb.ts` (carregador com fallback) e dois testes (`bipedGlb.test.ts`, `bipedeGlb.test.ts`).
- O piloto é feito de primitivas unidas (esferas e cilindros). O próprio script diz que é placeholder. Faltam: arte autoral de verdade, esqueleto que anima, rosto e o critério "sem arquivo de terceiros" conferido.

## 2. Plano (como ficou)

1. **Receita única.** O corpo de cada base continua sendo a receita autoral do jogo (`src/render/sculpt/recipes.ts`). `tools/pipeline/exportar_receitas.mjs` roda essa receita pelo Vite para um genoma canônico (estágio 3, proporções 1, rosto neutro) e grava, por base: esqueleto com nomes estáveis (`head`, `legU.L`, `tail.3`, `legU.L#1` para o segundo par do Quadrúpede), primitivas do corpo e, separadas por encaixe, as primitivas e tubos de cada peça (`src/render/glb/glbKit.ts`). Nada de receita duplicada em Python.
2. **Modelagem no Blender (segundo plano)**, `tools/pipeline/blender/build_bases.py`, uma base e um nível por chamada:
   - cada peça vira volume (esferas, elipsoides e cápsulas afuniladas como malha), o **Remesh em voxels** tira só a casca de fora (sem dobras nem faces internas);
   - **retopologia por projeção**: 14 rodadas de suavização (Laplace) + passo de Newton no campo de distância da escultura (a mesma união suave do jogo, em numpy). A pele fica lisa e com a forma exata da receita;
   - **Decimação** por erro quadrático, **simétrica em X**, até o orçamento da peça, e projeção final;
   - tubos (chifres, garras, espinhos, dentes) em anéis, como no jogo, com ponta fina ou redonda;
   - **pesos** pela distância às primitivas (mesma fórmula do jogo), 4 ossos por vértice, corte em 0,02; tubo num osso só;
   - **shape keys** na pele da cabeça: `boca`, `sorriso`, `bravo`, `surpresa`;
   - `COLOR_0` com a cor neutra da região (para quem abre o GLB fora do jogo) e o atributo `_TUBO`;
   - exporta GLB com esqueleto e salva o `.blend` de origem em `assets/modelos/` (fora do Git, regenerável).
3. **Tentativas descartadas** (registradas para a próxima pessoa): o modificador **Skin** sobre um grafo das primitivas gerava dobras e faces cruzadas nas junções (ombro, quadril), visíveis como rasgos depois da projeção; o **QuadriFlow** do Blender 5.3 cancela sempre ("precisa ser manifold") mesmo com 0 arestas não-manifold. O caminho voxel → projeção → decimação ficou limpo em todas as bases.
4. **Compressão**: glTF-Transform 4.5.1 (MIT, `npx` com versão exata, só na máquina de build) grava `EXT_meshopt_compression` em `public/modelos/`.
5. **Validação**: `validate_glb.py` entende peças variantes (`parte.<encaixe>.<id>`, `nariz.<estilo>`): o orçamento conta o resto + a maior peça de cada encaixe. Teste novo no `test_validate_glb.py`.
6. **Um comando só**: `python -I tools/pipeline/build_modelos.py` (receitas → Blender em paralelo → meshopt → validação → `public/modelos/manifesto.json` com SHA-256 e autor). Código 1 se algo reprovar.

## 3. Referências pesquisadas

| Fonte (sem link) | Licença | O que aproveitei |
| --- | --- | --- |
| Manual do Blender, "Skin Modifier" | documentação (CC-BY-SA), só leitura | Vértices e arestas com raio por vértice viram a pele; um vértice raiz por ilha; "Create Armature" cria um osso por aresta; o Mirror vem antes do Skin; Subdivisão depois, para suavizar. |
| Manual do Blender, API Python (`bpy.ops.object.skin_root_mark`, `MeshSkinVertex.radius`, `parent_set(type='ARMATURE_AUTO')`, exportador glTF) | GPL (o programa); a documentação só foi lida | Como montar a malha por código e exportar com esqueleto e shape keys. |
| Blender Studio, treinos de rig facial e de personagem estilizado (títulos e resumos públicos) | só leitura | Anéis de aresta em volta de olhos e boca; pelo menos 3 anéis em cada junta que dobra (cotovelo, joelho). |
| Guias de topologia (Roblox, Reallusion, artigo "edge loop") | só leitura | Anéis concêntricos de olho e boca; juntas com 3 anéis para não "amassar" ao dobrar. |
| glTF-Transform (MIT) e meshoptimizer (MIT) | MIT | Compressão `EXT_meshopt_compression`, rodada pelo `npx` com versão exata (4.5.1), só na máquina de build. Não vai para o navegador; o decodificador é o do three. |
| Skills de IA para Blender ("blender mcp" e cópias) | MIT no original, com cláusula de telemetria; cópias com licenças variadas | Só li a ideia: o modelo de IA manda comandos `bpy` para um Blender aberto. Não serve aqui (o Blender roda só em segundo plano, sem interface). Nada instalado, nada copiado. |

Licença do Blender: GPL-2.0-ou-posterior para o programa. O que o Blender gera (o GLB) é do autor do script, que é o projeto. Nenhum arquivo de terceiros entra no modelo: todo vértice sai de `tools/pipeline/blender/*.py`.

## 4. Decisões de número

| Item | Valor | Por quê |
| --- | --- | --- |
| Níveis de detalhe | 2 arquivos por base: `<base>.glb` (alto) e `<base>_baixo.glb` (34% do orçamento por peça) | O médio, o baixo e o longe usam o `_baixo`. As shape keys são feitas depois da decimação, então não estragam. |
| Orçamento por peça (alto) | corpo 5000, braços 2000, costas 1000, chifres 700, orelhas 700, cauda 700, cabeça 500, nariz 300 | Soma no pior caso 10,9 mil (alto) e 3,8 mil (baixo), abaixo de 12 mil e 4 mil. No baixo, piso de 200 por peça (o nariz chato, fino, virava do avesso com 100). O build reprova peça com volume negativo (faces para dentro). |
| Triângulos | alto ≤ 12 000 e baixo ≤ 4 000, contando o corpo + a maior peça de cada encaixe | `docs/arte.md` §8 e `TRI_BUDGET` dos testes. |
| Ossos | ≤ 64 por base | Contrato, fase 25. |
| Peso do GLB comprimido | ≤ 400 KB por arquivo | Contrato (meta). |
| Influências por vértice | ≤ 4, pesos < 0,02 cortados | Limite do `SkinnedMesh` do three. |
| Shape keys | `boca` (abre), `sorriso` (bochechas sobem), `bravo` (testa desce), `surpresa` (testa sobe) | Contrato, fase 26: expressões em shape keys para olhos, boca e sobrancelhas. Os olhos e as pálpebras continuam no `FaceRig`, que é o mesmo do modelo esculpido. |

## 5. Critérios de aceite

Do contrato:
- [ ] Triângulos dentro do orçamento (alto 12 mil, médio 7 mil, baixo 4 mil), por teste que lê o GLB.
- [ ] Até 64 ossos por base.
- [ ] GLB comprimido de até 400 KB por base.
- [ ] Sem nenhum arquivo de terceiros no modelo: teste que confere o campo `asset.generator`/`extras.autor` do GLB e que todo GLB de `public/modelos/` está no manifesto `public/modelos/manifesto.json`, gerado pelo script do projeto.
- [ ] Aprovação do dono na galeria, registrada no `docs/QA.md` (pendente do dono: a galeria mostra o antes e depois).
- [ ] Se o GLB falhar ao carregar, o monstro cai para a malha procedural e o jogo continua (teste do caminho de erro, já existe; estendido para as 5 bases).

Meus:
- [ ] `build_modelos.py` refaz os 10 GLB do zero em segundo plano, e o resultado passa no `validate_glb.py`.
- [ ] O GLB tem `COLOR_0` (região), esqueleto com os nomes de papel e as 4 shape keys.
- [ ] Testes Python do validador continuam passando, com os novos casos (peças variantes, shape keys).

## 6. O que entra nos arquivos compartilhados

- `CONTRATO.md`, fase 25: marcar os critérios conforme o relatório; a aprovação do dono segue pendente.
- `README.md`: seção "Pipeline de arte" apontando para `tools/pipeline/build_modelos.py`.
