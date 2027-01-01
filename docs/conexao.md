# Conexão entre aparelhos

Este documento reúne o que já existe na conexão (fase 24 e formato 2 da fase 33), o que um navegador
pode e não pode fazer na rede, o plano de descoberta automática nativa (fase 33b) e o contrato do
serviço de sinalização (fase 33a), que ainda não foi feito.

## 1. O que existe hoje

O jogo conecta dois aparelhos na mesma rede com WebRTC, sem servidor. O convite (oferta) e a resposta
viajam como **código**: o jogador copia e cola, ou mostra um QR que o outro lê com a câmera ou com o
leitor do próprio jogo.

### Formato 2 (fase 33): código compacto

O código leva só o necessário para o canal de dados: usuário e senha ICE, impressão digital DTLS (SHA-256),
papel DTLS e os candidatos de host (UDP). Não leva nome de jogador nem nada do jogo.

Ordem dos campos no binário:

| Campo | Tamanho | Observação |
| --- | --- | --- |
| Versão | 1 byte | `2`. Leitor recusa versão que não conhece |
| Flags | 1 byte | oferta ou resposta (1 bit), papel DTLS (2), nº de candidatos 1 a 4 (3), reserva zero (2) |
| Usuário ICE | 1 + 6 bits por caractere | comprimento − 4 em 8 bits |
| Senha ICE | 1 + 6 bits por caractere | mesmo formato |
| Impressão digital | 32 bytes | crua |
| Candidatos | 2 bits de tipo + endereço + porta de 16 bits | IPv4 em 4 bytes; `uuid.local` do mDNS em 16 bytes; outro nome em texto de 7 bits |
| CRC-8 | 1 byte | polinômio 0x07; pega qualquer erro de um caractere |

O binário é escrito em **base32** (RFC 4648), em maiúsculas, sem preenchimento. Só letras e dígitos,
sem símbolo que precise de escape. O leitor aceita minúsculas e ignora espaço e quebra de linha.

O código antigo (`MER1~o~…`) continua sendo lido por `unpackSignal`.

### Tamanho medido

Medido com o mesmo sinal de teste do projeto (ICE com usuário de 4 e senha de 25 caracteres):

| Caso | Formato 1 (antigo) | Formato 2 | QR da resposta (antes → depois) |
| --- | --- | --- | --- |
| Oferta ou resposta: `uuid.local` + IPv4 | 151 caracteres | 135 caracteres | versão 8, modo byte → versão 6, modo alfanumérico |
| Só `uuid.local` | 132 caracteres | 124 caracteres | versão 8 → versão 6 |
| Só IPv4 | 102 caracteres | 104 caracteres | versão 6 → versão 5 |

O link de convite (`…/#sala=CÓDIGO`) tem letras minúsculas, então o QR dele fica em modo byte:
201 → 185 caracteres, versão 10 nos dois casos.

**Por que não encurta mais:** o piso do código é a impressão digital (32 bytes) e a senha ICE
(cerca de 18 bytes), que o navegador escolhe e não dá para comprimir. Em base32 cada byte vira 1,6 caractere.
Alternativas medidas, não adotadas:

- base45 (RFC 9285): cerca de 126 caracteres no caso típico. Usa espaço como símbolo, que conflita com a
  limpeza de espaço e quebra de linha ao colar.
- base64url: cerca de 112 caracteres. Não é alfanumérico, então o QR não ganha o modo denso.

Encurtar de verdade exige o código curto de 8 caracteres da fase 33a (servidor de sinalização).

### QR

- `src/net/qr.ts` escolhe sozinho o modo: **alfanumérico** quando o texto só tem `0-9 A-Z` espaço e
  `$%*+-./:`, senão **byte**. O código de resposta cabe no alfanumérico.
- O link de convite precisa de letras minúsculas (o endereço começa com o protocolo em minúsculas), então fica em modo byte. Assim a câmera
  do celular continua abrindo a tela de entrada, como na fase 24.
- `src/net/qrScan.ts` (jsQR) lê os dois modos.

## 2. O que um navegador pode e não pode fazer

**Pode:**

- WebRTC com candidatos de host (UDP) na mesma rede. O navegador troca candidatos pela oferta e pela resposta.
- Ler QR pela câmera (`getUserMedia`) ou por foto, e copiar texto pela área de transferência.
- Abrir um link com o código no fragmento (`#sala=…`).
- Fazer conexões de saída (WebSocket, HTTP, WebRTC) para um serviço externo.

**Não pode:**

- **mDNS:** não há API web para anunciar um serviço na rede local nem para procurar um. O navegador só
  resolve nomes `.local` que outros aparelhos anunciam, como faz com os candidatos `uuid.local` do Chrome.
- **Broadcast ou multicast UDP:** sem acesso a sockets UDP brutos, não há como enviar ou receber pacotes de
  descoberta.
- **Listar aparelhos ou salas:** nem o endereço IP local é exposto (Chrome troca por um nome `.local`).
- **Falar com outro aparelho sem um dos dois passos:** trocar o código de alguma forma (copiar, QR) ou usar
  um servidor. Por isso a descoberta automática só existe onde há código nativo.

Consequência: no navegador, a conexão começa sempre com um código trocado por uma pessoa (ou por um
servidor, na fase 33a).

## 3. Descoberta automática nativa (fase 33b, opcional)

Só faz sentido depois que a fase 33a estiver estável. Os dois caminhos nativos reaproveitam o mesmo código
compacto como carga útil, então o protocolo de sala não muda.

### Electron (`electron/main.cjs`)

Hoje o arquivo só abre a janela. O plano:

1. O processo principal anuncia a sala por mDNS, como um serviço `_monstermevo._tcp` com o código de convite
   no registro TXT (até 255 bytes por string; o código cabe em uma).
2. O processo principal procura os serviços da mesma rede e entrega a lista à tela por IPC, por um
   `preload` com `contextBridge` (o projeto ainda não tem `preload`).
3. A resposta volta por HTTP curto para o endereço anunciado pelo hospedeiro (um servidor mínimo no processo
   principal, só na rede local), e não precisa ser copiada.
4. A biblioteca de mDNS só entra como dependência depois de aprovação: versão exata e razão escrita em
   CONTRATO.md (seção 10, item 2).

### Android (Capacitor)

A WebView não tem acesso a NSD (Network Service Discovery). Precisa de um plugin próprio do Capacitor
(Kotlin, `NsdManager`), com o mesmo anúncio e a mesma busca do Electron, expostos à camada web por uma
ponte. Pontos de atenção: as permissões de rede e de dispositivos próximos dependem da versão do Android
(Wi-Fi e, no Android 13 ou superior, dispositivos próximos); confirmar na documentação do Android no dia da
implementação. Sem testes em aparelho real, isso não vale como entregue.

### Sem nativo (navegador comum)

Nada muda: o código compacto ou o QR continuam sendo o caminho. É o mesmo caminho de reserva da fase 33a.

## 4. Contrato do serviço de sinalização (fase 33a, ainda não feito)

Este é o contrato que o servidor precisa cumprir. O cliente ainda não tem o lado do WebSocket, só o formato
do código compacto.

**Conexão:** WebSocket, mensagens em JSON. Limite de 2000 caracteres por mensagem (igual a
`unpackSignal`).

**Mensagens do cliente para o servidor:**

- `{"t":"criar","sdp":"…"}`: o hospedeiro manda a oferta. O servidor responde com
  `{"t":"sala","codigo":"K7Q2M9XD"}`: código de 8 caracteres, uso único, válido por 10 minutos.
- `{"t":"entrar","codigo":"K7Q2M9XD"}`: quem entra pede a sala. O servidor devolve a oferta
  `{"t":"oferta","sdp":"…"}`.
- `{"t":"resposta","codigo":"K7Q2M9XD","sdp":"…"}`: quem entra manda a resposta. O servidor repassa ao
  hospedeiro, marca o código como usado e fecha o relé da sala.

**Regras:**

- O servidor valida o formato e o tamanho. Em 33a o SDP completo, com candidatos `srflx` e `relay` (TURN),
  vai pelo relé, então a validação é de tamanho (proposto: até 16 KB por mensagem) e de sintaxe SDP.
  O código compacto (`decodeSignalBytes`, de `src/net/signal.ts`) só serve para a conexão na mesma rede.
- Código recusado com `{"t":"erro","motivo":"…"}` quando: expirado, já usado, formato errado, acima do
  tamanho, ou limite de tentativas excedido (mínimo de 5 por minuto por endereço, item 33c).
- Depois que a conexão WebRTC abre, o servidor não guarda nem repassa nada do jogo: só a sinalização.
- Custo mensal do serviço e do TURN: **não medido**. Precisa ser medido e aprovado pelo dono (CONTRATO.md,
  fase 33a).

**Nota sobre o código compacto:** o código de 135 caracteres só carrega candidatos de host (rede local).
Para conexão entre redes, a sinalização leva o SDP inteiro pelo relé, sem passar pelo código.

## 5. Roteiro de QA da conexão

Itens para `docs/QA.md` (ficam aqui para não mexer no arquivo enquanto outras fases o editam):

- [ ] Convite por QR: a câmera do celular abre a tela de entrada, com a sala preenchida.
- [ ] Resposta por QR: o leitor do jogo lê o QR da resposta (modo alfanumérico) e conecta.
- [ ] Copiar e colar: o código (cerca de 135 caracteres) entra sem ajuste, com espaços, quebra de linha
      e em minúsculas.
- [ ] Um caractere trocado no código: o jogo recusa com mensagem de cópia de novo, nunca conecta errado.
- [ ] Código antigo (`MER1~…`) continua sendo aceito.
- [ ] Mesma rede: conexão funciona pelo caminho local (sem servidor).
- [ ] Entre redes (Wi-Fi de casa e dados móveis) e com TURN forçado: **pendente, depende da fase 33a.**

## 6. O que falta na fase 33

- 33a: servidor de sinalização, lado do cliente do WebSocket, código de 8 caracteres, TURN. Não feito.
- 33b: descoberta nativa no Electron e no Android. Não feito, opcional.
- 33c: limites de tentativas e validade de 10 minutos. Não feito (depende do servidor).
- Custo mensal medido e aprovado pelo dono. Não feito.
