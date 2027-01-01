# Plano da fase 26: bases e partes completas (modelagem e genoma)

## 1. Objetivo

As 5 bases (Bípede, Quadrúpede, Cauda, Nuvem, Lesma) em GLB, com todas as partes do corpo de `src/data/body.ts` como peças presas aos ossos, expressões em shape keys e o rosto único (ver `rostos.md`) também nesse caminho. O genoma continua escolhendo base, parte, cor e proporção, então os saves não mudam de aparência.

## 2. Arquitetura (como ficou)

```
src/render/glb/glbKit.ts        puro: receita canônica → esqueleto com nomes estáveis, corpo e peças por encaixe
tools/pipeline/exportar_receitas.mjs   grava o kit das 5 bases para o Blender
tools/pipeline/blender/build_bases.py  uma base e um nível por chamada (ver fase-25.md §2)
tools/pipeline/build_modelos.py        tudo de uma vez: receitas, Blender em paralelo, meshopt, validação, manifesto
public/modelos/<base>.glb, <base>_baixo.glb, manifesto.json
src/render/glb/glbPlan.ts       puro: genoma → plano de montagem (peças, nível das peças, escala por papel de osso,
                                rosto, assinatura)
src/render/glb/glbMesh.ts       lê o GLB (readGlb) e monta a geometria de um genoma (buildFromGlb)
src/render/glb/glbLibrary.ts    carrega cada GLB uma vez (GLTFLoader + meshopt) e liga a fonte de geometria
```

### 2.1 Peças

Cada peça é um nó de malha no GLB, `parte.<encaixe>.<id>` (ex.: `parte.chifres.galhada`) ou `nariz.<estilo>` (`focinho`, `tromba`, `chato`: os narizes que mudam o contorno da cabeça). O corpo é `corpo`. O jogo mostra só a peça de cada encaixe que o genoma pede (`renderPart`: as exclusivas de chefe usam a peça normal, maior). Encaixes vazios (`semChifre`, `semBraco`, `lisa`, `redonda`) não têm peça. As orelhas e a cauda "vazias" (`orelha`, `curta`) têm peça, porque o corpo as mostra.

| Encaixe | Peças | Ossos |
| --- | --- | --- |
| cabeça | focinho, bico, mandíbula, elmo | `head`, `jaw` |
| chifres | chifres, antenas, crista, coroa, galhada | `head` |
| orelhas | orelha, barbatana, asinha | `ear.L`, `ear.R` |
| braços | patinhas, garras, lâminas, punhos, tentáculos (no Quadrúpede: garras e lâminas nas patas) | `armU`, `armL`, `hand` |
| costas | asas, espinhos, carapaça, nadadeira, chamas | `chest`, `wing.L/R` |
| cauda | curta, clava, leque, ferrão, tocha | cadeia `tail.*` |

### 2.2 Genoma → aparência

- **Base**: escolhe o arquivo. **Partes**: escolhem as peças. **Nível da parte**: escala da peça em volta da base dela (o vértice mais perto do tronco, de cada lado).
- **Proporção**: cada vértice vai para o esqueleto do genoma: Σ peso·(osso do genoma + k·(vértice − osso canônico)), com k do papel do osso (cabeça, tronco, braços, pernas, cauda). Assim estágio, `bulk` e `shape` mudam o corpo como no esculpido.
- **Cor**: pintada na montagem a partir das primitivas do próprio genoma (região, estampa, brilho, oclusão), igual ao `paintVerts` do esculpido; tubos pegam a cor do tubo do genoma mais perto (elemento da parte). Os saves não mudam de cor.
- **Esqueleto**: os índices de osso do GLB viram os do esqueleto do esculpido (mesmos nomes). O animador (IK, clipes, molas, emotes) é o mesmo.
- **Rosto**: o mesmo `FaceRig` e o mesmo `faceGenomeOf`. No GLB não há órbita escavada: o olho sai até a pele lisa. As shape keys seguem a expressão (`boca` = boca aberta, `sorriso`, `bravo`, `surpresa`).

### 2.3 API para a integração (próxima onda)

```ts
import { ativarModelosGlb, desativarModelosGlb } from './render/glb/glbLibrary';
await ativarModelosGlb();                // no boot (main.ts), antes dos monstros; em erro, fica o esculpido
ativarModelosGlb({ carregar: false });   // só liga: cada base carrega quando aparece pela primeira vez
desativarModelosGlb();                   // volta tudo para o esculpido
```

Não há classe nova: o `sculptService` ganhou uma **fonte de geometria** (`setGeometrySource`). Com os GLB ligados, `acquireNow`/`prepare` devolvem a geometria do GLB no mesmo formato; sem o GLB da base (falhou, ainda carregando), devolvem o esculpido. Então `hero.ts`, `combatScene.ts` e `game.ts` não precisam mudar: basta chamar `ativarModelosGlb()` no boot. `SculptCreature.source` diz `'glb'` ou `'esculpido'`; a opção `{ malha: 'esculpido' }` força o esculpido (a galeria compara os dois). Moradores (receitas à mão de `npcRecipes.ts`) continuam esculpidos.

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
