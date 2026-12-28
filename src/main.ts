import './styles/main.css';
import './styles/v2.css';
import { Game } from './game';
import { loadSettings, type DeviceInfo } from './core/settings';
import { browserStore } from './core/storage';

function detectDevice(): DeviceInfo {
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  return { touch: coarse || (navigator.maxTouchPoints > 0 && !window.matchMedia?.('(pointer: fine)').matches) };
}

function boot(): void {
  const canvas = document.querySelector<HTMLCanvasElement>('#game');
  const ui = document.querySelector<HTMLElement>('#ui');
  if (!canvas || !ui) throw new Error('index.html sem #game ou #ui');

  const store = browserStore();
  const device = detectDevice();
  document.documentElement.classList.toggle('is-touch', device.touch);

  try {
    const game = new Game(canvas, ui, store, device, loadSettings(store, device));
    (window as unknown as { __mer: unknown }).__mer = {
      state: () => game.debugState(),
      teleport: (x: number, z: number) => game.debugTeleport(x, z),
      simulate: (seconds: number) => game.debugSimulate(seconds),
      findWater: () => game.debugFindWater(),
      setSurvival: (patch: Record<string, number>) => game.debugSetSurvival(patch),
      give: (id: string, qty: number) => game.debugGive(id, qty),
      spawnWild: (species: string, level: number, dist?: number, elite?: boolean) => game.debugSpawnWild(species, level, dist, elite),
      boss: (id: string | null, wins?: number) => game.debugBoss(id, wins),
      hitWild: (id: number, amount: number) => game.debugHitWild(id, amount),
      coopJoin: (source: 1 | 2 | 3 | 'teste', pad: number) => game.debugCoopJoin(source, pad),
      coopLeave: (index: number) => game.debugCoopLeave(index),
      hero: (index: number, patch: { x?: number; z?: number; hp?: number }) => game.debugHero(index, patch),
      guestAction: (index: number, action: string) => game.debugGuestAction(index, action),
      duel: () => game.debugDuel(),
      endgame: (patch: { ng?: number; best?: number; bosses?: boolean; oneBoss?: boolean; level?: number }) => game.debugEndgame(patch),
      faint: () => game.debugFaint(),
      emote: (id: string) => game.debugEmote(id),
      village: (patch: Parameters<typeof game.debugVillage>[0]) => game.debugVillage(patch),
      inputDevice: (d: string) => game.debugInputDevice(d),
      playSeconds: (s: number) => game.debugPlaySeconds(s),
      clearWilds: () => game.debugClearWilds(),
      setEnergy: (v: number) => game.debugSetEnergy(v),
      xp: (n: number) => game.debugXp(n),
      patchMonster: (p: { affinity?: Record<string, number>; desmaios?: number; care?: Record<string, number> }) => game.debugPatchMonster(p),
      save: () => game.debugSave(),
      world: (patch: { clock?: number; hour?: number; weather?: 'limpo' | 'nublado' | 'chuva' | 'neve' | 'areia' | null }) => game.debugWorld(patch),
      setQuest: (id: string, state: 'ativa' | 'concluida' | 'entregue' | null) => game.debugSetQuest(id, state),
      questEvent: (ev: Parameters<typeof game.debugQuestEvent>[0]) => game.debugQuestEvent(ev),
      importSave: (slot: 1 | 2 | 3 | 'sandbox', text: string) => game.debugImport(slot, text),
      exportSave: (slot: 1 | 2 | 3 | 'sandbox') => game.debugExport(slot),
    };
    // A LAN invitation link (…#sala=CODE, from the QR): straight to the join screen, then a clean address.
    const hash = location.hash;
    if (hash.startsWith('#sala=')) {
      history.replaceState(null, '', location.pathname + location.search);
      game.openLanJoin(hash.slice(6));
    }
  } catch (err) {
    console.error(err);
    ui.innerHTML =
      '<div class="screen fatal"><div class="panel"><h2>Não foi possível iniciar o 3D</h2>' +
      '<p>Este navegador ou dispositivo não liberou o WebGL. Atualize o navegador ou ative a aceleração de hardware.</p></div></div>';
  }
}

boot();
