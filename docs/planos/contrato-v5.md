# Contrato V5 — Monster Evolution (APROVADO pelo dono em 02/01/2027)

Base: versão 4.1.0. Este contrato junta tudo o que antes estava dividido entre V5 e V6: não existe V6.

Fontes: o teste do dono em 02/01 (menus, vozes, sons de bits, cabeças em esfera), as folhas de referência do dono
(pasta REFERENCIAS: crânios, corpos, membros, pele, equipamento, guia_biomas, npcs_biomas, chefes_e_deuses; só
consulta, fora do GitHub) e os itens que a V4 deixou para depois.

## Decisões do dono (02/01/2027)
- Um contrato só (V5), fechando na versão 5.0.0.
- Corpo: bicho inteiro por padrão; o tronco híbrido (tipo centauro, em pé com dois braços) só nos estágios 4 e 5.
- Vozes: **só ElevenLabs** (criaturas, moradores, chefes e deuses). Nada gravado pelo dono.
- Joelho invertido: **vem da linhagem**; a eclosão e a árvore só mostram.
- Pele com relevo: +4 MB aceitos.
- Tripo: **sem plano pago.** Só as 200 moedas grátis do mês. Como o jogo **não será comercializado**, os modelos do
  gratuito entram no jogo (ver abaixo).
- Natureza e eletricidade: **variações** (natureza dentro de terra, eletricidade dentro de vento). Continuam 6 elementos.
- Deuses: **os 4 podem ser desafiados**; cada um dá uma recompensa que só se ganha vencendo, e a luta é muito difícil.
- Estilo dos deuses: divindades que **mostram o próprio nome**: quem vê já sabe qual deus é.
- Deserto: **já existe** (bioma brasa, cheio de cactos, vila Oásis). Não vira bioma novo; a folha do deserto só
  serve de referência para os moradores e objetos do Oásis.
- Biomas novos: ~18 MB aceitos, baixados só quando o jogador chega perto.
- Áudio da ElevenLabs: fica numa pasta fora do Git e entra só no .exe, no .apk e no site; o manifesto vai ao GitHub.
- **Orçamento:** cada serviço pago usa no máximo 100% da cota de um mês, e tudo termina neste ciclo. Nada fica
  para o mês seguinte.
- Continuam fora: jogar pela internet (fase 33) e Play Store.

## Regras que valem para todas as fases
- IP original. Referência é só inspiração; nenhum desenho de jogo existente vira modelo.
- Arquivo de terceiros só com licença conferida antes de usar: CC0 de preferência; CC-BY só com crédito; nada
  "não comercial". Cada arquivo entra num manifesto com fonte, autor, licença e data.
- Nenhuma moeda da Tripo e nenhum crédito da ElevenLabs é gasto sem o sim do dono, pedido antes com o custo.
  Antes de cada lote da ElevenLabs: conferir o saldo e o "só estimar".
- REFERENCIAS/ e a chave do APK nunca vão para o GitHub. O áudio da ElevenLabs e os modelos da Tripo também não vão
  como arquivos soltos no repositório: ficam numa pasta fora do Git e entram só empacotados no .exe, no .apk e no
  site. Sem essa pasta, o jogo usa a versão procedural, e os testes do GitHub continuam passando.
- Cada fase fecha com testes, smokes, varredura de privacidade em 0 e envio ao GitHub (commits como JOH-br noreply).

---

## Contas e licenças (conferidas em 02/01/2027)

### ElevenLabs
- Conta: plano **Starter pago, ativo**, 40.000 créditos por mês, 0 usados. Os créditos renovam em 02/02/2027.
  10 vagas de voz própria, 0 usadas.
- Licença (páginas oficiais: central de ajuda, Termos de Uso de 09/10/2026, Termos Criativos de 18/12/2026):
  - Todo plano pago inclui licença comercial, desde que não se use recurso em Beta.
  - O que for gerado durante a assinatura paga pode ser usado **para sempre**, mesmo depois de cancelar.
  - O áudio gerado é do dono. No plano pago não é preciso dar crédito à ElevenLabs.
  - Efeitos de som: permitidos **dentro de jogos**; proibido distribuir o arquivo sozinho ou numa biblioteca de
    sons. Por isso o áudio fica fora do GitHub (decisão acima).
  - Música: não usada (no Starter só vale para jogo "Indie"); a música do jogo continua a nossa.
- Preços: efeito de som com duração escolhida = 40 créditos por segundo; fala = 1 crédito por caractere (v3 e
  Multilingual v2). O desenho de voz nova cobra à parte; o custo exato sai do "só estimar" antes.

### Tripo 3D
- As ferramentas respondem; a conta está vazia. Nenhuma ferramenta mostra saldo nem plano: o dono confere no
  Tripo Studio. Cota do gratuito: 200 moedas por mês, até 15 exportações, só HD v2.5.
- Licença do gratuito: a tabela de planos da Tripo diz "modelos públicos, uso não comercial", e os termos (seção
  5.2.1) dizem que os direitos ficam com a Tripo.
- **Decisão do dono: o jogo não será comercializado** (grátis, sem venda e sem anúncio), então os modelos do
  gratuito entram no jogo. Condições:
  - cada modelo vai no manifesto com fonte "Tripo, plano gratuito", número da tarefa, data e a nota "uso não
    comercial; direitos da Tripo (termos 5.2.1)";
  - a tela de créditos diz "Modelos 3D de base: Tripo AI";
  - se um dia o jogo for vendido ou tiver anúncio, esses modelos são refeitos antes (ou refeitos num plano pago);
  - pedidos só por texto, nunca com recortes de REFERENCIAS, porque no gratuito o modelo e a imagem ficam públicos.
- Limites do gratuito: 200 moedas e até 15 exportações no mês, só HD v2.5. O modelo sai sem textura: o nosso
  sombreamento desenhado pinta por cima, e o esqueleto é posto no Blender (sem gastar moedas).
- Uso na V5: as peças mais vistas e mais difíceis de esculpir por código: os 4 crânios novos e os 4 deuses. O resto
  (moradores, chefes, objetos, cenário) é feito pelo nosso código e pelo Blender do projeto.

---

## Como o mundo cresce

| Bioma | Como se chega | Regra nova | Vila |
|---|---|---|---|
| Oceano | litoral novo depois do pântano | nadar na superfície (todos); mergulhar gasta fôlego; frio e pressão no fundo; peças aquáticas (nadadeira, guelras) dão mais fôlego | Vila das Marés |
| Céu | correntes de vento que sobem do planalto; quem tem asas voa (voo da V4), os outros usam as correntes e pontes de cipó | vento constante empurra; cair da ilha volta para a última corrente | Vila das Alturas |
| Vazio | pelas Fendas do fim de jogo (as de hoje viram a porta) | gravidade baixa (pulo longo), ilhas que flutuam, fendas que puxam; sombra forte, luz fraca | Vila do Limiar |

Os selvagens dos biomas novos continuam procedurais (o genoma do jogo), com peças novas: nadadeiras com raios e
tentáculos no oceano, asas de pena no céu, corpo etéreo e cristais no vazio.

Tudo o que aparece no jogo é feito pelo nosso código ou pelo Blender do projeto (script, sem moedas): chão,
cenário, objetos de destaque, moradores, chefes, selvagens e o monstro do jogador. As únicas formas de base vindas
da Tripo são os 4 crânios novos e os 4 deuses.

---

## Bloco A: o monstro (modelagem)

### Fase 40: crânios e cabeças de verdade
O problema: hoje toda cabeça é uma esfera com peças por cima.

**Entregas**
- 5 crânios, um por tipo de cabeça: redonda (a fofa fica, feita por código), focinho (maxilar comprido, tipo lobo),
  bico (ave, com crista), mandíbula (réptil, boca grande com osso de maxilar que abre de verdade) e elmo (placas
  duras). Os 4 novos partem de uma forma da Tripo (por texto, sem textura); o script do Blender do projeto refaz a
  malha, separa o maxilar, abre as órbitas e deixa o genoma deformar (tamanho, proporção e rosto únicos).
- Ferramenta `tools/pipeline/importar_tripo.py`: do GLB da Tripo ao GLB do jogo (reduzir para o orçamento, nosso
  sombreamento desenhado, ossos, compressão, validação, manifesto). Serve também para os deuses da fase 51.
- Em todos: testa, arco acima dos olhos, maçã do rosto, queixo, e o pescoço ligando ao corpo sem emenda.
- Olhos encaixados em órbitas (hoje ficam colados na superfície).
- Boca com osso próprio: abrir, morder, rugir e falar movem o maxilar, não só a forma da boca.
- Expressão de dor (a que falta nas folhas), somada a bravo, feliz e surpreso.

**Critérios**
- [ ] Cada tipo de cabeça se reconhece só pela silhueta de perfil (teste de contorno e vista na galeria).
- [ ] Orçamento: a cabeça cabe na conta de triângulos da base (alto 12 mil, baixo 4 mil).
- [ ] O rosto único de cada monstro (genoma de rosto da V4) continua: 1000 monstros, pelo menos 95% de rostos diferentes.
- [ ] Saves antigos abrem com a mesma cabeça escolhida.
- [ ] Aprovação do dono na galeria, lado a lado com a V4.

### Fase 41: corpos das 5 bases e o híbrido dos estágios 4 e 5
**Entregas**
- As 5 bases remodeladas com anatomia de bicho: Bípede (tipo dinossauro em pé, cauda de equilíbrio),
  Quadrúpede (tipo felino ou lobo), Cauda (serpente), Nuvem (água-viva que flutua, com véus) e Lesma (corpo
  rastejante com pé aderente).
- Tronco híbrido para os estágios 4 e 5: peito e dois braços em pé sobre a base, uma versão por base
  (dinossauro, centauro, serpente, nuvem e lesma), com a troca acontecendo na evolução.
- Músculos e volumes principais (ombro, peito, coxa) na malha, não só em textura.

**Critérios**
- [ ] Silhueta: cada base e cada versão híbrida se reconhecem sem cor (galeria, vista "Silhueta").
- [ ] A evolução do estágio 3 para o 4 troca para o híbrido com a animação de mesclagem, sem pulo visual.
- [ ] Todos os clipes de animação (V4) funcionam nas 10 versões (5 bases × animal e híbrido).
- [ ] 60 FPS na Média com 8 selvagens (meta da V4 mantida).

### Fase 42: membros, mãos, pés e peças
**Entregas**
- Joelho pela linhagem: cada uma das 6 linhagens define joelho normal (plantígrado) ou invertido (digitígrado,
  tipo cachorro e ave); a eclosão e a árvore mostram qual é. Saves antigos recebem o joelho da sua linhagem.
- Patas com almofadas e garras; mãos com ombro, cotovelo, pulso e dedos separados; punhos que fecham.
- Tentáculos com ventosas; lâminas com base de osso; asas com membrana e nervuras (e uma variante de inseto);
  asas de pena (para o Céu).
- Carapaça com placas; espinhos de tamanhos variados; nadadeira com raios e guelras (para o Oceano); chamas vivas;
  corpo etéreo e cristais (para o Vazio).
- Caudas: curta, clava com cravos, leque de penas, ferrão segmentado, tocha e a vulcânica do chefe com rachaduras brilhando.

**Critérios**
- [ ] Toda peça existe em todo encaixe de toda base onde ela pode aparecer (teste, como na V4).
- [ ] Os pés não deslizam mais de 0,05 m por passo nos dois tipos de joelho.
- [ ] Dedos e garras não atravessam o chão nem o corpo nas animações (teste de colisão simples por osso).

### Fase 43: pele com relevo
**Entregas**
- Relevo de verdade gerado no Blender (mapas de normal): escamas, pelo, placas na barriga, couraça, pele lisa.
- Pintas e listras seguem o relevo (hoje são pintadas por cima da pele lisa).
- Brilho da pele por tipo (escama brilha mais que pelo), no sombreamento desenhado atual.

**Critérios**
- [ ] Peso total das texturas novas até 4 MB, com versão menor para o celular.
- [ ] Sem perda de FPS na Média (medido antes e depois).
- [ ] Aprovação do dono na galeria.

### Fase 44: equipamento pelo corpo
**Entregas**
- Os 6 lugares passam a ser os das folhas: cabeça (elmo, adorno), pescoço (colar, amuleto), dorso (sela, mochila),
  membros (braçadeiras, garras), peito (armadura, arnês) e cauda (anel, adereço). Assim a Lesma e a Nuvem usam
  tudo (hoje há "pés" e "pernas", que elas não têm).
- Cada peça se ajusta à base e ao tipo de cabeça.

**Critérios**
- [ ] Saves antigos: cada peça vai para o lugar novo equivalente, sem perder item, runa ou encaixe (teste de migração).
- [ ] Toda peça aparece presa ao osso certo nas 10 versões de corpo.

---

## Bloco B: o mundo

### Fase 45: alicerce do mundo novo
- Mapa maior com os 3 biomas em pedaços que carregam sob demanda; transição de luz, névoa, clima e música.
- Fôlego (barra nova no HUD), gravidade por bioma, correntes de vento.
- Modelador de personagens e objetos no Blender do projeto (extensão do caminho da fase 25): corpo de bicho em pé
  com roupa e cajado, peças de cenário grandes, nosso sombreamento desenhado e o nosso rosto (piscar, falar,
  expressões). Serve para as fases 46 a 51.

**Critérios**
- [ ] Andar de um bioma a outro sem travar (sem queda abaixo de 50 FPS na Média).
- [ ] Saves antigos abrem no mesmo lugar.
- [ ] Cada bioma novo baixa só quando o jogador chega perto, até 6 MB cada (~18 MB no total).

### Fase 46: Oceano
- Chão e cenário da folha: recife de coral com brilho, floresta de kelp, anêmonas, esponjas, leque-do-mar, rocha
  calcária, areia e luz do sol entrando na água.
- 5 objetos de destaque: navio afundado, coral de chifre, anêmona grande, esponja-tubo e concha gigante.
- Recursos: coral ancestral, pérolas, algas medicinais, conchas raras, sal marinho (entram na forja e nas receitas).
- Vila das Marés: curandeiro (peixe de recife, cajado de coral), comerciante (caranguejo com cesto de conchas),
  ancião navegador (tartaruga com bússola e mapa das correntes). Missões e quadro de pedidos como nas vilas da V4.

### Fase 47: Céu
- Ilhas flutuantes de pedra dourada, grama de ouro, videiras de luz, cachoeiras que caem das ilhas, bancos de nuvem.
- 5 objetos de destaque: templo de mármore, árvore dourada, ilha flutuante, coluna e ruína com escada.
- Recursos: pedra solar, cristal celeste, água pura das alturas, fibra de nuvem, madeira dourada.
- Vila das Alturas: curandeiro dos ventos (ave), comerciante das nuvens (coruja com mochila), sábio das alturas
  (ave branca com manto).

### Fase 48: Vazio
- Chão de pedra rachada com fendas roxas brilhando, plantas e fungos de sombra com brilho, céu de galáxia.
- 5 objetos de destaque: arco em ruína, monólito, cristal grande, ilha rochosa e fungo de sombra.
- Recursos: fragmento de cristal do vazio, matéria escura, minério cósmico, gravitita (pedra que flutua).
- Vila do Limiar: místico do vazio (curandeiro), mercador de fendas, ancião do limiar.

**Critérios das fases 46 a 48**
- [ ] Cada vila com missões, quadro de pedidos e rotina dos moradores, como nas vilas da V4.
- [ ] Cada recurso novo tem uso na forja ou nas receitas (teste).
- [ ] Objetos de destaque dentro do orçamento (até 8 mil triângulos, 2 mil no baixo).
- [ ] Sem perda de FPS na Média no ponto mais cheio de cada bioma.

---

## Bloco C: quem vive no mundo

### Fase 49: os 21 moradores das 7 vilas
- Os 12 moradores das vilas atuais (Vale, Geada, Oásis e pântano) refeitos a partir das folhas de NPC, no estilo
  delas (bichos de pé com roupa e cajado); os do Oásis seguem a folha do deserto.
- Os 9 das vilas novas (Marés, Alturas, Limiar) trocam o modelo provisório das fases 46 a 48 pelo final.

**Critérios**
- [ ] Orçamento: morador até 6 mil triângulos (2 mil no baixo).
- [ ] Rosto: piscar, falar e as expressões funcionam em todos (o smoke de rostos da V4 continua).
- [ ] Peso: os modelos carregam por vila, até 3 MB cada vila.
- [ ] Aprovação do dono na galeria, lado a lado com a V4.

### Fase 50: chefes por elemento
- Os 4 que já existem refeitos a partir das folhas de chefe, com as fases e golpes de hoje: Vazio, Fogo, Terra e
  Luz. O Chefe do Vazio muda a arena para dentro do bioma Vazio.
- 3 novos, cada um com arena no seu bioma:
  - Chefe da Água: serpente do mar com barbatana-vela e armadura de coral, no fundo do Oceano (luta na água).
  - Chefe da Tempestade (vento, variação eletricidade): fera de quatro patas com chifres que puxam raios e cauda
    para-raios, no Céu, na tempestade.
  - Chefe da Floresta Funda (terra, variação natureza): na parte funda da floresta (verdejante), com raízes e espinhos.
- Variações: terra ganha a variação **natureza** (raízes, espinhos, cura pela planta) e vento ganha a variação
  **eletricidade** (raio, choque que para o alvo). Continuam 6 elementos na tabela de vantagens; a variação muda os
  golpes, o visual e o efeito de estado, não a tabela.

**Critérios**
- [ ] Cada chefe com fases, golpes avisados e ponto de volta, como os da V4.
- [ ] Vencível por um monstro do nível pedido em 3 bases diferentes (teste de luta simulada).
- [ ] A tabela de vantagens dos 6 elementos não muda (teste da V4 continua).
- [ ] Orçamento: chefe até 15 mil triângulos (5 mil no baixo); sem perda de FPS numa luta de chefe.

### Fase 51: os 4 deuses e as Provações
**Como cada deus se mostra** (quem vê já sabe qual é; maiores que tudo no jogo, com luz e partículas próprias):
- **Deus da Criação**: corpo de barro vivo e luz dourada, com quatro mãos que moldam sem parar um ovo brilhante; a
  cada passo brotam plantas e pequenas formas de bicho que nascem e se desfazem.
- **Deus da Sabedoria**: figura alta e serena coberta de olhos que abrem e fecham, com livros e pergaminhos girando
  em volta e runas escritas no ar enquanto fala.
- **Deus da Força**: colosso de rocha e brasa, com quatro braços, músculos que brilham por dentro e correntes
  quebradas nos pulsos; o chão racha a cada passo.
- **Deus do Vazio**: silhueta recortada no céu de galáxia, sem rosto, com um buraco escuro no peito que puxa a luz;
  as bordas do corpo se desfazem em poeira de estrelas.

Modelo: forma de base da Tripo (por texto, sem textura) passada pela ferramenta da fase 40; esqueleto, rosto,
luz e partículas são nossos. Orçamento de deus: até 20 mil triângulos (6 mil no baixo).

**Provações (os 4 podem ser desafiados)**
- Só a partir do nível máximo (30). Cada desafio gasta uma **Oferenda** feita na forja com recursos raros do bioma
  do deus; perder não devolve a Oferenda.
- Cada deus tem 3 fases e uma regra própria que muda a luta:
  - Criação: cria cópias do seu monstro com os seus golpes; a cópia verdadeira precisa ser achada.
  - Sabedoria: esconde os avisos de golpe; o padrão é ensinado nas runas da fase anterior e precisa ser lembrado.
  - Força: nada de itens de cura; cada golpe dele acertado quebra um pedaço do equipamento até o fim da luta.
  - Vazio: gravidade que vira, escuridão que só a sua magia ilumina, fendas que puxam para fora da arena.
- **Recompensas (só vencendo; nenhuma se compra, se troca ou cai de outro lugar):**
  - Criação, **Sopro da Criação**: remodelar o seu monstro (base, cabeça, peças) sem perder nível, itens ou
    linhagem, uma vez por dia de jogo; e a peça divina "auréola de barro e luz".
  - Sabedoria, **Olho que Tudo Lê**: mostra a árvore de evolução inteira, incluindo os caminhos escondidos, e as
    fraquezas de todo selvagem e chefe; troca de pontos de habilidade grátis para sempre; peça "coroa de olhos".
  - Força, **Coração do Titã**: 5º espaço na barra de golpes ativos (hoje são 4); peça "braçadeiras de corrente
    quebrada".
  - Vazio, **Passo do Vazio**: viajar na hora entre quaisquer totens já visitados; peça "manto de estrelas". Vencer o
    Deus do Vazio é o **fim da história** (créditos), e o jogo continua depois.
  - Os 4 vencidos: **Ascensão**, o 6º estágio de evolução do seu monstro (forma ascendida, com traços dos 4 deuses)
    e o título "Ascendido".
- Devoção: o jogador escolhe um deus padroeiro; dá um bônus pequeno e enfeites (sem virar obrigação).

**Critérios**
- [ ] Cada Provação é vencível por um monstro de nível 30 bem montado em 3 bases diferentes (teste de luta simulada),
  e um monstro nível 30 sem preparo perde na maioria das simulações.
- [ ] Nenhuma recompensa dos deuses é necessária para vencer o Deus do Vazio.
- [ ] As recompensas só aparecem depois da vitória (teste que varre lojas, baús, missões e queda de itens).
- [ ] Saves antigos não ganham recompensa divina sem luta; a Ascensão passa no teste de migração.

---

## Bloco D: som (ElevenLabs)

### Fase 52: vozes
**Entregas**
- Vozes de criatura: um banco de chamados por linhagem (6 linhagens × 5 chamados: cumprimento, ataque, dor,
  desmaio e alegria), processado por espécie: tom, tamanho e elemento mudam o som (filhote agudo, forma final
  grave). Assim as 42 espécies têm voz diferente sem gerar 42 bancos.
- Chefes e deuses: 5 chamados para cada um dos 7 chefes e dos 4 deuses.
- Moradores: os 21 moradores e o Pipo com voz própria, 6 falas curtas cada (cumprimento, despedida, obrigado,
  ocupado, missão, risada), com a boca mexendo. Falas numa língua inventada do mundo, com a legenda no idioma do
  jogador; uma gravação serve para português, inglês e espanhol. Vozes tiradas da biblioteca da ElevenLabs (não
  gastam vaga nem desenho).
- Deuses: 4 vozes desenhadas (uma por deus) e 10 falas de cada um (desafio, troca de fase, vitória, derrota,
  entrega da recompensa). O desenho da voz pede a descrição e a frase de teste do dono, como a ferramenta exige.
- O balbucio sintetizado de hoje fica só como reserva, para quando a pasta de áudio não estiver presente.

**Critérios**
- [ ] Todo som no manifesto, com o texto do pedido, a data e o plano (o teste da V4 continua valendo).
- [ ] 42 espécies, 7 chefes, os 4 deuses e os moradores com voz diferente (teste de assinatura).
- [ ] Peso do áudio pré-carregado até 4 MB; o resto carrega sob demanda.
- [ ] Aprovação do dono na página de sons.

### Fase 53: efeitos e ambientes sem "bits"
**Entregas**
- Troca dos sons antigos que soam como videogame antigo: menus, moedas, subir de nível, conquistas, golpes e
  magias (3 sons por elemento: lançar, voar e acertar; as variações natureza e eletricidade mudam o som por filtro).
- Passos por tipo de chão, incluindo os novos (coral, areia molhada, nuvem, pedra do vazio).
- Mundo: fogueira, bigorna, forja, água, vento, trovão, chuva, portas, fendas.
- Ambiente de cada bioma e região (8): verdejante, gélido, brasa (o deserto), pântano, planalto, Oceano (ondas e
  bolhas), Céu (vento e sinos) e Vazio (zumbido grave).
- Sons das Provações: início da prova, recompensa recebida e Ascensão.
- Camadas da V4 mantidas (transitório, corpo, cauda), agora com amostras reais.

**Critérios**
- [ ] Nenhum som do jogo vem mais do sintetizador de onda quadrada antigo (teste que varre os perfis).
- [ ] Os volumes por categoria continuam valendo.
- [ ] Aprovação do dono na página de sons.

---

## Bloco E: acabamento

### Fase 54: passada de interface
- Todo menu com o mesmo padrão: título, ✕ no canto, Esc, a mesma tecla fecha, rolagem só no conteúdo.
- Revisão de cada tela no celular de pé e deitado (nada fora da tela, botões de pelo menos 44 px), incluindo as
  telas novas (fôlego, Provações, devoção, Ascensão).
- Os itens em aberto do roteiro do dono da V4 que forem bugs viram correção aqui.
- Critério: [ ] smoke abre e fecha cada tela pelos três jeitos (✕, tecla, toque fora) no PC e no celular.

### Fase 55: desempenho
- A meta que a 4.1 errou por pouco: Média em 60 FPS com 8 selvagens (hoje 58), medida com a máquina parada.
- Os modelos e biomas novos não podem custar FPS: cada fase mede antes e depois; aqui se fecha a conta.
- Critérios: [ ] Média: 60 FPS de mediana em todas as cenas do QA §10, nos 3 biomas novos e numa Provação, nas 2
  rodadas; [ ] Baixa: nunca abaixo de 30.

### Fase 56: fechamento da V5
- Roteiro de QA, FPS medido com a máquina parada, **versão 5.0.0**, .exe e .apk assinado (a chave continua com o
  dono), release no GitHub. O áudio da ElevenLabs vai só dentro do .exe, do .apk e do site do jogo.

---

## Ordem e agentes
- Modelagem: 40 → 41 → 42 → 43 → 44, em sequência (uma depende da outra).
- Mundo: 45 → 46 → 47 → 48, em paralelo com a modelagem; os moradores novos entram com modelo provisório.
- Personagens: 49 → 50 → 51, depois do mundo e da fase 44 (usam o rosto e os lugares de equipamento novos).
- Som: 52 e 53 em paralelo desde o começo; as falas dos deuses saem quando os papéis da 51 estiverem fechados.
- Fim: 54 → 55 → 56.
- Agentes, como na V4: modelagem, mundo, som e interface, e eu integrando.
- Gastos em poucos lotes, cada um pedido ao dono com o custo antes: Tripo (2 lotes: crânios no começo da 40,
  deuses no começo da 51) e ElevenLabs (4 lotes: criaturas e chefes; moradores; efeitos e ambientes; deuses).

---

## Custos (cota de um mês; nada passa de 100% nem fica para o mês seguinte)

### ElevenLabs: 40.000 créditos no mês
Preços medidos em 02/01 pelo "só estimar" da própria ElevenLabs (nada gerado, nada cobrado): **efeito de som = 10
créditos por segundo em cada versão** (4 versões por pedido, para escolher a melhor; a página de preços fala em 40
por segundo, mas a estimativa real é esta); **fala = 1 crédito por caractere em cada versão** (2 versões por pedido).

| Item | Fase | Conta | Créditos |
|---|---|---|---|
| Chamados das 6 linhagens | 52 | 30 × 2 s × 10 × 4 versões | 2.400 |
| Chamados dos 7 chefes e 4 deuses | 52 | 55 × 3 s × 10 × 4 versões | 6.600 |
| Falas de 21 moradores + Pipo | 52 | 132 falas × ~30 caracteres × 2 versões | 7.920 |
| Falas dos 4 deuses | 52 | 40 falas × ~60 caracteres × 2 versões | 4.800 |
| Desenho das 4 vozes dos deuses (teto; o valor exato sai do "só estimar") | 52 | 4 desenhos | 2.000 |
| Interface (menus, moedas, nível, conquistas) | 53 | 15 × 1 s × 10 × 4 versões | 600 |
| Golpes | 53 | 10 × 1,5 s × 10 × 4 versões | 600 |
| Magias (6 elementos × lançar, voar, acertar) | 53 | 18 × 2 s × 10 × 4 versões | 1.440 |
| Passos (10 chãos) | 53 | 10 × 1 s × 10 × 4 versões | 400 |
| Sons do mundo | 53 | 12 × 3 s × 10 × 4 versões | 1.440 |
| Ambientes (8 biomas e regiões, trecho de 15 s que repete) | 53 | 8 × 15 s × 10 × 2 versões | 2.400 |
| Sons das Provações | 53 | 6 × 3 s × 10 × 4 versões | 720 |
| **Subtotal planejado** | | | **31.320** (78%) |
| Reserva para refazer o que sair ruim | | | 6.680 (17%) |
| Folga nunca gasta (erro de estimativa) | | | 2.000 (5%) |
| **Total** | | | **40.000 (100%)** |

Antes de cada lote: conferir o saldo e o "só estimar"; se passar do previsto, o lote encolhe (menos versões ou
trechos mais curtos) em vez de estourar. Se faltar, o primeiro corte é ir de 4 para 2 versões nos efeitos
(−7.100 créditos).

### Tripo: 200 moedas grátis no mês (os modelos entram no jogo)
| Item | Fase | Conta | Moedas |
|---|---|---|---|
| 4 crânios por texto (focinho, bico, mandíbula, elmo; HD v2.5, sem textura) | 40 | 4 × 20 | 80 |
| 4 deuses por texto (Criação, Sabedoria, Força, Vazio; HD v2.5, sem textura) | 51 | 4 × 20 | 80 |
| **Subtotal planejado** | | | **160** (80%) |
| Reserva para refazer 2 modelos | | | 40 (20%) |
| **Total** | | | **200 (100%)** |

Exportações: 8 planejadas (10 com a reserva), dentro das 15 do mês. Os preços da Tripo são de referência (a Tripo
não mostra saldo pelas ferramentas): o dono confere o saldo no Studio antes de cada lote, e, se um modelo custar
mais, o lote para antes de passar de 200.

### Total único da V5
| Fonte | Planejado | Teto do mês | Dinheiro |
|---|---|---|---|
| ElevenLabs | 31.320 créditos | 40.000 créditos (100%) | já pago (Starter) |
| Tripo | 160 moedas | 200 moedas (100%) | 0 (gratuito) |
| Blender, código, bancos livres | 0 | 0 | 0 |
