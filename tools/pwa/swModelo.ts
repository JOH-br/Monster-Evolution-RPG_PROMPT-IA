// Texto do service worker do jogo (fase 39). Puro, para o teste conferir as regras sem navegador.
//
// - install: guarda todos os arquivos do jogo num cache com o nome da versão;
// - a versão nova NÃO assume sozinha: ela espera o jogador apertar "Atualizar" (mensagem 'atualizar');
// - activate: apaga os caches das versões antigas do jogo (prefixo "mer-") e assume as abas abertas;
// - fetch: só GET do próprio endereço. Primeiro o cache; sem cache, a rede (e guarda a cópia); sem rede
//   numa navegação, a página do jogo guardada. Nada de outro endereço passa por aqui.
// - ignoreVary: os scripts de módulo pedem com o cabeçalho Origin e o servidor responde "Vary: Origin";
//   sem isso a cópia guardada na instalação (pedida sem Origin) não serviria sem rede.

export const PREFIXO_CACHE = 'mer-';

export function montarServiceWorker(versao: string, arquivos: readonly string[]): string {
  return `// Gerado no build (tools/pwa). Versão ${versao}.
const CACHE = ${JSON.stringify(PREFIXO_CACHE + versao)};
const ARQUIVOS = ${JSON.stringify(arquivos)};

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARQUIVOS)));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((ks) => Promise.all(ks.filter((k) => k.startsWith(${JSON.stringify(PREFIXO_CACHE)}) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (e) => {
  if (e.data && e.data.tipo === 'atualizar') self.skipWaiting();
  if (e.data && e.data.tipo === 'versao' && e.source) e.source.postMessage({ tipo: 'versao', cache: CACHE });
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  e.respondWith(
    caches.match(req, { ignoreSearch: true, ignoreVary: true }).then(
      (achou) =>
        achou ||
        fetch(req)
          .then((resp) => {
            if (resp.ok && resp.type === 'basic') {
              const copia = resp.clone();
              caches.open(CACHE).then((c) => c.put(req, copia));
            }
            return resp;
          })
          .catch(() => (req.mode === 'navigate' ? caches.match('./index.html', { ignoreVary: true }).then((p) => p || caches.match('./', { ignoreVary: true })) : Response.error())),
    ),
  );
});
`;
}
