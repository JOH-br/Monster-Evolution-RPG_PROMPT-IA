# Plano: rostos únicos (pedido do dono)

> "Os modelos 3D precisam que cada um tenha seu próprio rosto. Hoje todos os rostos são iguais."

## 1. Diagnóstico (verificado no código em 2027-01-01)

| Peça | Onde | Por que todo rosto sai igual |
| --- | --- | --- |
| Olhos | `recipes.ts` (`buildHead`), `sculptCreature.ts` (`buildFace`) | Sempre 2, no mesmo lugar (`at(±0,4; 0,1; 0,84)`), mesma esfera; só o raio muda com o estágio. |
| Íris e pupila | `textures.ts` (`eyeTexture`) | Cor do núcleo misturada com o detalhe; pupila sempre redonda, esclera sempre branca, íris sempre do mesmo tamanho. |
| Pálpebras | `sculptCreature.ts` | Duas meias esferas na cor do corpo; mesma abertura de repouso em todos (`FACES.neutro.lid = 0,14`). |
| Sobrancelhas | `sculptCreature.ts` | Um traço curvo igual, na cor do detalhe escurecido. |
| Nariz | `recipes.ts` | Só a cabeça "focinho" tem nariz (uma bolinha escura). Cabeças "redonda", "mandíbula" e "elmo" não têm nariz. |
| Boca | `sculptCreature.ts` | Mesmo grupo para todos: interior, língua, dentes, duas presas sempre visíveis e três linhas de lábio (sorriso, reta, triste) com a mesma largura. |
| Moradores | `npcRecipes.ts` | Corpos feitos à mão, mas o rosto é o mesmo da função `villager()`: 2 olhos de raio 0,27, focinho e nariz iguais. |
| Chefes | `combatScene.ts` → `SculptCreature` | Usam o mesmo caminho dos selvagens: rosto genérico, só maior. |
| Caminho antigo | `creatureModel.ts` (v2) | Só aparece na galeria como "antes". Não recebe rosto novo (é a comparação). |

Conclusão: o rosto não tem nenhum parâmetro próprio. Tudo que varia é o tamanho da cabeça.

## 2. Referências pesquisadas

| Fonte (sem link) | Licença | O que aproveitei |
| --- | --- | --- |
| Blog da Unity, "como desenhar um personagem reconhecível" | texto de blog, só leitura | Silhueta primeiro, depois bloco de cor, depois detalhe. O rosto é o "detalhe" que aparece de perto: por isso as variações fortes (número de olhos, dentes à mostra, nariz e bochecha) mudam o contorno da cabeça, e as finas (pupila, pintas) ficam para o close. |
| Artigos da 80.lv e da RocketBrush sobre linguagem de forma | só leitura | Formas redondas = amigável (olho redondo, bochecha cheia); angulosas = ameaça (sobrancelha angular, fenda, serrilha). O viés por elemento segue isso: sombra e fogo puxam para ângulos, luz e água para círculos. |
| Blender Studio, treino "stylized character workflow" e "facial rigging" (títulos e resumos) | só leitura | Rosto estilizado precisa de anéis de aresta em volta de olhos e boca (3 anéis + 2 de apoio). No caminho GLB (fase 26) a cabeça é modelada com anéis em volta da órbita e da boca, para as shape keys não rasgarem. |
| Artigo "Engineering Spore" (IEEE Spectrum) e o artigo de SIGGRAPH 2008 sobre animar morfologias desconhecidas | só leitura | Peças montadas por convenção de nome, e animação que não conhece o corpo de antemão. Usei a mesma ideia: o rosto é montado por parâmetros e o animador só conhece "olho", "pálpebra", "sobrancelha" e "boca", nunca um rosto específico. |
| Guias de design de criatura (olhos como foco) | só leitura | Os olhos são o foco do rosto: a maior parte da variação está neles (forma, inclinação, pálpebra, íris, pupila e, raramente, número). |

Skills de IA e repositórios de Blender (busca por "blender mcp"): o projeto original diz MIT, mas tem cláusula de telemetria, e as cópias têm licenças diferentes. Só li ideias; nada instalado, nada copiado. Ver `fase-25.md`.

## 3. O genoma de rosto

Arquivo novo: `src/render/sculpt/faceGenome.ts` (código puro, sem `three`, testado no Node).

```ts
faceGenomeOf(g: Genome): FaceGenome        // determinístico
faceSignature(f: FaceGenome): string       // assinatura para os testes
VILLAGER_FACES / BOSS_FACES                // rostos feitos à mão
```

### 3.1 De onde vem

- **Identidade** (o que não muda quando o monstro evolui): hash de `base`, das quatro cores da paleta, das proporções da semente (`shape`) e de `faceSeed`, se houver. Um monstro que evolui mantém os olhos, as marcas e as sobrancelhas. O nariz e a boca acompanham a cabeça nova.
- **Viés por elemento**: o elemento dominante das partes (o da própria parte e o que a fusão gravou) pesa as escolhas. Exemplos: fogo puxa fenda e sobrancelha angular; água, olho redondo e bigode; terra, pálpebra pesada e nariz chato; vento, amêndoa e cílios; luz, pupila em estrela e sardas; sombra, esclera escura, olhos extras e serrilha.
- **Viés por base**: quadrúpede puxa focinho e bigode; cauda, fenda e narinas; nuvem, olhos redondos e bochechas; lesma, pálpebra pesada.
- **Cabeça**: "bico" força bico; "focinho" força focinho (o comprimento varia); "mandíbula" força dentes à mostra.
- `faceSeed?` (opcional, novo em `Genome`): o jogo pode passar o id do selvagem para que dois da mesma espécie tenham rostos diferentes. Sem ele, a espécie tem um rosto próprio. Não entra no save (o genoma é derivado).

### 3.2 Partes e números

| Parte | Opções | Faixa |
| --- | --- | --- |
| Olhos: quantidade | 2 (normal), 1 (ciclope, ~3%), 3 (terceiro olho na testa, ~3%), 4 (dois pares, ~2%) | sombra e luz dobram a chance |
| Olhos: forma | redondo, arregalado, amêndoa, sonolento, felino, gota | muda a proporção do globo e a pálpebra de repouso |
| Olhos: tamanho, espaçamento, altura, inclinação | ×0,78 a ×1,25; 0,30 a 0,52 do raio; −0,04 a 0,2; −0,3 a 0,3 rad | |
| Íris | cor (núcleo, detalhe ou cor própria do elemento), tamanho 0,55 a 0,9 | |
| Pupila | redonda, fenda, horizontal, estrela | |
| Esclera | clara, creme ou escura (sombra) | |
| Pálpebras | repouso de cima 0 a 0,42; de baixo 0 a 0,3; cílios 0 a 3 | |
| Sobrancelha | nenhuma, fina, grossa, tufo, angular, pontos; espessura, ângulo e cor | |
| Nariz | nenhum, botão, chato, tromba curta, focinho, bico, narinas | tamanho ×0,7 a ×1,3 |
| Boca | sorriso, reta, gato (ω), larga, pequena, torta | largura ×0,7 a ×1,35 |
| Dentes | nenhum, dentinhos, presas, caninos, dentuços, serrilha, presas de baixo | tamanho ×0,8 a ×1,4 |
| Bigodes | 0 a 3 de cada lado, comprimento e cor | |
| Marcas | nenhuma, bochechas, sardas, máscara, listras, lágrimas, losango, pintas | cor própria |
| Bochechas | volume ×0,75 a ×1,3 (muda o contorno da cabeça) | |

### 3.3 Onde cada parte vira geometria

- **Forma grande** (muda o contorno): bochechas, focinho, nariz chato e tromba entram como primitivas no campo (`recipes.ts`). A geometria fica no mesmo cache por genoma; custo zero de chamada de desenho.
- **Olhos**: globo com proporção e inclinação próprias; textura por (íris, pupila, esclera, tamanho da íris). Órbita escavada para cada olho.
- **Detalhes finos** (nariz de botão, narinas, bigodes, marcas, sardas): uma malha só por criatura, `faceDeco`, presa ao osso da cabeça. As marcas são retalhos que acompanham a pele: cada vértice é projetado na superfície do campo (busca binária ao longo da normal da cabeça).
- **Dentes à mostra**: fundidos numa geometria só (uma chamada de desenho).
- **Cílios**: filhos da pálpebra de cima, para piscar junto.

### 3.4 Expressões

O animador de rosto sai de `sculptCreature.ts` para `faceRig.ts` (classe `FaceRig`), usado pelo modelo esculpido e pelo GLB (fase 26). Regras:

- pálpebra = max(piscada, expressão + repouso × (1 − expressão));
- sobrancelha = ângulo próprio + ângulo da expressão;
- curva da boca = curva da expressão + viés próprio;
- ciclope, três e quatro olhos: todos piscam e olham juntos.

## 4. Critérios de aceite

- [ ] Vitest: 1000 genomas aleatórios → pelo menos 95% de assinaturas de rosto diferentes.
- [ ] Vitest: cada morador (13) e cada chefe (4) tem assinatura única, e nenhuma coincide com a de outro.
- [ ] Vitest: o mesmo genoma dá sempre o mesmo rosto; um monstro que evolui mantém olhos, íris, marcas e sobrancelhas.
- [ ] Vitest: olhos de 1 a 4 aparecem; os quatro tipos de pupila aparecem em 1000 genomas.
- [ ] Vitest: todas as expressões e emotes rodam em criaturas com 1, 2, 3 e 4 olhos, sem erro, e a piscada fecha todos os olhos.
- [ ] Galeria: vista "Rostos" com 24 monstros sorteados e todos os moradores e chefes, lado a lado, com close no rosto.
- [ ] Sem perda de FPS na Média: no máximo +1 chamada de desenho por criatura (a `faceDeco`), e as presas passam de 2 malhas para 1.

## 5. O que entra nos arquivos compartilhados (o orquestrador junta)

- `README.md`, arquitetura: "`src/render/sculpt/faceGenome.ts` (genoma de rosto, puro) e `faceRig.ts` (olhos, pálpebras, sobrancelhas, boca e decoração do rosto, usados pelo modelo esculpido e pelo GLB)".
- `docs/arte.md` §3 (Rosto): trocar pela tabela 3.2 deste plano.
- Integração (próxima onda, fora de `game.ts` nesta passada): em `combatScene.ts`, passar `genome.faceSeed = w.id` para selvagens da mesma espécie terem rostos diferentes (opcional).
