# Plano da fase 26: bases e partes completas (modelagem e genoma)

## 1. Objetivo

As 5 bases (Bípede, Quadrúpede, Cauda, Nuvem, Lesma) em GLB, com todas as partes do corpo de `src/data/body.ts` como peças presas aos ossos, expressões em shape keys e o rosto único (ver `rostos.md`) também nesse caminho. O genoma continua escolhendo base, parte, cor e proporção, então os saves não mudam de aparência.

## 2. Arquitetura

```
tools/pipeline/blender/build_bases.py   uma base por chamada: corpo (Skin + Subdivisão), cabeça com anéis,
                                        esqueleto, pesos, shape keys e TODAS as peças variantes da base
tools/pipeline/build_modelos.py         chama o Blender (-b) para as 5 bases e os 2 níveis, comprime (meshopt) e valida
public/modelos/<base>.glb               alto
public/modelos/<base>_baixo.glb         baixo (usado no médio, no baixo e no longe)
public/modelos/manifesto.json           gerado: arquivo, base, nível, triângulos, ossos, KB, autor = projeto
src/render/glb/glbPlan.ts               puro (sem three): genoma → plano de montagem (base, nível, peças visíveis,
                                        escala dos ossos, cores por região, rosto). Testado no Node.
src/render/glb/glbLibrary.ts            carrega e guarda cada GLB uma vez (GLTFLoader + MeshoptDecoder)
src/render/glb/glbCreature.ts           GlbCreature: monta a criatura a partir do plano, com fallback
```

### 2.1 Peças

Cada peça é um objeto de malha no GLB, chamado `parte.<encaixe>.<id>` (ex.: `parte.chifres.galhada`), com pesos no esqueleto da base. O jogo mostra só a peça de cada encaixe que o genoma pede (`renderPart`, então as peças de chefe usam a peça normal maior). O nível da peça (`tier`) vira escala no osso de encaixe da peça, igual ao `tierScale` da receita esculpida.

| Encaixe | Peças | Osso |
| --- | --- | --- |
| cabeça | redonda, focinho, bico, mandíbula, elmo | `head` e `jaw` |
| chifres | semChifre, chifres, antenas, crista, coroa, galhada | `head` |
| orelhas | orelha, barbatana, asinha | `ear.L` e `ear.R` |
| braços | semBraco, patinhas, garras, laminas, punhos, tentaculos | `armU`, `armL`, `hand` (sem braços no Quadrúpede, como no esculpido) |
| costas | lisa, asas, espinhos, carapaca, nadadeira, chamas | `chest` e `wing.L/R` |
| cauda | curta, clava, leque, ferrao, tocha | cadeia `tail.*` |

### 2.2 Genoma → aparência

- **Base**: escolhe o arquivo.
- **Partes**: escolhem as peças visíveis.
- **Cor**: o atributo `COLOR_0` do GLB traz a região; o jogo monta a cor por vértice com a paleta (mesma tabela de `recipes.ts`) e usa o mesmo material de pele do esculpido (`skinMaterial`: rampa toon, estampa, luz de borda, brilho).
- **Proporção**: escala de ossos. Cabeça: `shape.head` e o estágio (cabeça grande no 1, proporcional no 5). Pernas e braços: `shape.limbs` e a postura (`postureOf`). Cauda: `shape.tail`. Tronco: `bulk`.
- **Rosto**: `faceGenomeOf(genoma)`, o mesmo do esculpido; `FaceRig` preso ao osso `head` do GLB, com a superfície da cabeça lida da própria malha (raio da cabeça exportado em `extras`).

### 2.3 API para a próxima onda (integração no jogo)

```ts
import { GlbCreature } from './render/glb/glbCreature';
const c = new GlbCreature(genome, { role: 'player', outline: true });
// mesma interface pública do SculptCreature: root, anchors, setGenome, animate(dt, pose), attack, hurt,
// celebrate, cast, playEmote, setGear, refreshDetail, debugInfo, dispose.
await c.ready;        // resolve quando o GLB chegou (ou quando caiu no fallback)
c.source;             // 'glb' ou 'esculpido' (fallback)
```

O `GlbCreature` usa o `SculptCreature` como animador e fallback: o esqueleto do esculpido continua calculando pose (IK dos pés, clipes, molas e emotes) e o GLB copia as rotações osso a osso, convertidas da pose de descanso de um para a do outro. Se o GLB não carregar, o esculpido aparece e o jogo segue. Trocar `new SculptCreature` por `new GlbCreature` em `hero.ts`, `combatScene.ts` e `game.ts` é a integração da próxima onda (não mexo em `game.ts` nem em `main.ts` nesta passada).

## 3. Referências

As mesmas de `fase-25.md`, mais:

| Fonte (sem link) | Licença | O que aproveitei |
| --- | --- | --- |
| Documentação do three.js (`SkeletonUtils.clone`, `GLTFLoader`, `morphTargetInfluences`) | MIT | Clonar o GLB por criatura sem copiar a geometria; shape keys viram `morphTargetInfluences`. |
| Artigo de SIGGRAPH 2008 sobre a animação do Spore | só leitura | Peças achadas por convenção de nome e animação independente da forma: é o que permite um animador para os dois caminhos. |

## 4. Decisões de número

- Silhueta por base (regra de `docs/arte.md` §2): Bípede em pera e de pé; Quadrúpede horizontal com peito alto; Cauda em S no chão subindo ao tronco; Nuvem em tufos ao redor de um núcleo, flutuando; Lesma com pé longo e tronco erguido na frente. O teste compara a caixa e o perfil das bases: razão altura/comprimento e altura do centro de massa diferentes entre todas.
- Unicidade: com 1000 genomas simulados (o mesmo gerador do teste da v2, `merge.test.ts`), a assinatura do plano de montagem (base, peças, nível das peças, cores, escalas de osso arredondadas e assinatura do rosto) é diferente em pelo menos 99%.

## 5. Critérios de aceite

Do contrato:
- [ ] Com 1000 genomas simulados, pelo menos 99% saem diferentes (sobre as peças novas).
- [ ] Cada base se reconhece só pela silhueta (galeria, vista "GLB: 5 bases", e teste de perfil).
- [ ] Um save da v3 carrega com a mesma base e as mesmas partes (teste com um save v3 montado pelo `makeSave`, passando pela migração atual, e o plano GLB tem as peças que o save pede).
- [ ] Orçamento de triângulos e de ossos da fase 25 por base.

Meus:
- [ ] Toda peça de `PART_IDS` (menos as exclusivas, que usam a peça normal) existe em todo GLB onde o encaixe existe.
- [ ] O rosto do `faceGenomeOf` aparece no caminho GLB (teste: o `FaceRig` monta o mesmo número de olhos e a mesma assinatura).
- [ ] As shape keys `boca`, `sorriso`, `bravo` e `surpresa` existem e mexem a malha.
- [ ] Fallback: GLB ausente → `GlbCreature.source === 'esculpido'`.

## 6. Arquivos compartilhados

- `CONTRATO.md` fase 26: marcar critérios.
- `docs/arte.md` §10: peças por encaixe (tabela 2.1).
- `README.md`: `src/render/glb/` na arquitetura.
