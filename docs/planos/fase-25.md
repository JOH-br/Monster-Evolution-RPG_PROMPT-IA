# Plano da fase 25: pipeline de arte e piloto do Bípede

## 1. Estado de partida (verificado em 2027-01-01)

- Já existem: `tools/pipeline/validate_glb.py` (14 testes), `tools/pipeline/blender_validate.py`, `tools/pipeline/blender/build_biped.py`, `public/modelos/bipede_base.glb` (18 KB, 1232 triângulos, 6 ossos), `src/render/bipedGlb.ts` (carregador com fallback) e dois testes (`bipedGlb.test.ts`, `bipedeGlb.test.ts`).
- O piloto é feito de primitivas unidas (esferas e cilindros). O próprio script diz que é placeholder. Faltam: arte autoral de verdade, esqueleto que anima, rosto e o critério "sem arquivo de terceiros" conferido.

## 2. Plano

1. **Trocar a técnica de modelagem** do piloto: de primitivas coladas para o modificador **Skin** do Blender. Um grafo de vértices (o "esqueleto de modelagem", com raio por vértice) vira uma malha de quadriláteros com anéis de aresta em cada junta. Depois, Subdivisão (Catmull-Clark) e aplicação. É modelagem por script, autoral, sem nada importado.
2. **Cabeça com anéis** em volta da órbita e da boca: a cabeça é modelada à parte (esfera de quads com órbitas rebaixadas), unida ao corpo, para que as shape keys de boca e bochecha deformem sem rasgar.
3. **Esqueleto com os mesmos papéis** do modelo esculpido (`root`, `hips`, `chest`, `neck`, `head`, `jaw`, braços, pernas, cauda, orelhas). Nomes iguais nos 5 corpos, para o animador do jogo servir aos dois caminhos.
4. **Pesos**: automáticos (`ARMATURE_AUTO`, calor), depois limpos por script: no máximo 4 ossos por vértice, pesos abaixo de 0,02 cortados, normalizados. Peças rígidas (chifres, garras) ganham peso 1 num osso só.
5. **Cor por região** no atributo de cor do vértice (`COLOR_0`): o canal vermelho guarda a região (corpo, barriga, detalhe, escuro, núcleo). O jogo troca pela paleta do genoma. Assim um GLB serve a todas as cores.
6. **Exportação** GLB sem compressão → `assets/modelos/build/` (ignorado pelo Git) → **meshopt** com glTF-Transform → `public/modelos/`.
7. **Validação**: `validate_glb.py` passa a entender "peças variantes" (só uma por encaixe aparece de cada vez; o orçamento conta o corpo + a maior peça de cada encaixe) e a checar shape keys.
8. **Um comando só**: `tools/pipeline/build_modelos.py` roda o Blender em segundo plano para as 5 bases, comprime e valida. Código de saída 1 se algo reprovar.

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
| Níveis de detalhe | 2 arquivos por base: `<base>.glb` (alto, Subdivisão 2) e `<base>_baixo.glb` (Subdivisão 1) | O médio (7,2 mil) usa o baixo. Subdivisão mantém os anéis de aresta; dizimar estragaria as shape keys. |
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
