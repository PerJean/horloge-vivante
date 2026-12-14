import { Announcer } from '../audio/announcer';
import { Chime } from '../audio/chime';
import { Voice } from '../audio/voice';
import { activity } from '../core/activities/registry';
import { ACTIVITY_IDS } from '../core/activities/types';
import { defaultConfig } from '../core/schedule/defaults';
import { resolveAt } from '../core/schedule/resolve';
import type { Config } from '../core/schedule/types';
import { skyAt } from '../core/sky';
import { TimeSource } from '../core/time/TimeSource';
import { requestFullscreenInGesture } from '../system/fullscreen';
import { installGestureGuards } from '../system/gestures';
import { requestPersist } from '../system/persist';
import { WakeLockKeeper } from '../system/wakelock';
import { Hud, type HudTouchTarget } from '../ui/Hud';
import { mixColor } from '../ui/hudModel';
import { bunnyHeadSvg, pictoSvg } from '../ui/icons';
import { StartOverlay } from '../ui/StartOverlay';
import type { DebugParams } from './params';

/**
 * Vitrine de l'interface enfants (?dev=hud), sans 3D, sur un dégradé de ciel (couleurs de skyAt).
 *   ?dev=hud&at=2027-01-11T20:05   lundi 20:05 (dents → ensuite histoire)
 *   &night=1                        force la nuit (saute au milieu du prochain « dodo »)
 *   &start=1                        affiche l'écran « Touchez pour commencer »
 *   &touchme=1                      affiche le badge « touchez-moi »
 *   &free=1                         dessine la zone libre laissée à la 3D
 *   &touch=clock|bubble|badge       simule un toucher au chargement (avec &caption=1 : phrase affichée)
 *   &awake=1                        la nuit, HUD rallumé comme après un toucher
 *   &hold=1                         montre l'anneau de l'appui long parent (coin haut droit)
 *   &sheet=icons                    planche de tous les pictogrammes
 * Les touchers parlent pour de vrai (carillon et voix française) dans un navigateur.
 */
export function run(canvas: HTMLCanvasElement, params: DebugParams): void {
  const q = new URLSearchParams(location.search);
  canvas.style.display = 'none';
  const hudRoot = (document.getElementById('hud') as HTMLElement | null) ?? document.body;

  if (q.get('sheet') === 'icons') {
    iconSheet();
    return;
  }

  installGestureGuards();
  const config: Config = defaultConfig();
  const time = new TimeSource();
  if (params.start) time.set(params.start);
  if (params.speed !== 1) time.setSpeed(params.speed);
  if (params.freeze) time.freeze(true);

  if (q.get('night') === '1') {
    // Saute au milieu du prochain « dodo » si l'on n'y est pas déjà.
    const r = resolveAt(config.planning, time.now());
    if (r.current.activity !== 'dormir') {
      let t = time.now();
      for (let k = 0; k < 40; k++) {
        const rr = resolveAt(config.planning, t);
        if (rr.current.activity === 'dormir') break;
        t = rr.end;
      }
      time.set(new Date(t.getTime() + 150 * 60_000));
      if (params.freeze) time.freeze(true);
    }
  }

  const hud = new Hud(hudRoot);
  const freeBox = q.get('free') === '1' ? makeFreeBox() : null;
  const caption = q.get('caption') === '1' ? makeCaption() : null;

  // Son et voix (réels dans un navigateur ; silencieux sans voix française).
  const chime = new Chime({ volume: config.voice.volume });
  void chime.prepare();
  const voice = new Voice();
  const announcer = new Announcer({
    chime,
    voice,
    getConfig: () => config,
    now: () => time.now(),
    log: (m) => console.info(`[vitrine] ${m}`),
  });
  const wake = new WakeLockKeeper();

  const tick = (): void => {
    const now = time.now();
    const resolved = resolveAt(config.planning, now);
    const sky = skyAt(config.planning, now);
    paintSky(sky.top, sky.horizon, sky.night);
    hud.update({ now, resolved, sky, config });
  };
  tick();
  const loop = (): void => {
    tick();
    setTimeout(loop, 1000 - (Date.now() % 1000) + 5);
  };
  setTimeout(loop, 1000 - (Date.now() % 1000) + 5);

  const react = (target: HudTouchTarget): void => {
    const text = announcer.react(target, resolveAt(config.planning, time.now()));
    if (caption && text) caption.textContent = `« ${text} »`;
  };
  for (const t of ['clock', 'bubble', 'badge'] as const) hud.onTouch(t, () => react(t));
  hud.onParentLongPress(() => {
    if (caption) caption.textContent = 'Accès parent (appui long de 3 s)';
  });

  const overlay = new StartOverlay(document.body, {
    name: config.bunnyName,
    onStart: [
      () => chime.unlockInGesture(),
      () => voice.unlockInGesture(),
      () => wake.requestInGesture(),
      () => requestFullscreenInGesture(),
      () => requestPersist(),
      () => announcer.welcome(resolveAt(config.planning, time.now()), { chimeAlreadyPlayed: true }),
    ],
    onRetouch: [() => chime.unlockInGesture('rappel'), () => voice.unlockInGesture(), () => wake.requestInGesture()],
  });
  voice.onBlockedChange((blocked) => (blocked ? overlay.showTouchMe() : overlay.hideTouchMe()));
  if (q.get('start') === '1') overlay.show();
  if (q.get('touchme') === '1') overlay.showTouchMe();

  if (freeBox) {
    const show = () => {
      const r = hud.getFreeRect();
      Object.assign(freeBox.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
    };
    hud.onLayout(show);
    void hud.ready.then(show);
  }

  void hud.ready.then(() => {
    const touch = q.get('touch');
    if (touch === 'clock' || touch === 'bubble' || touch === 'badge') react(touch);
    if (q.get('awake') === '1') hud.wake(600_000);
    if (q.get('hold') === '1') hud.el.querySelector('.hv-parent')?.classList.add('hv-holding', 'hv-hold-demo');
    // Laisse le temps à la mise en page de se stabiliser avant de signaler la fin du rendu.
    setTimeout(() => {
      window.__ready = true;
    }, 300);
  });
}

function paintSky(top: number, horizon: number, night: number): void {
  const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;
  // Le pré s'assombrit avec la nuit (comme le jardin de la 3D) : vert tendre → bleu nuit.
  const k = Math.min(1, Math.max(0, night));
  const g1 = mixColor('#CFE3B8', '#26305A', k * 0.85);
  const g2 = mixColor('#B5D39C', '#1B2347', k * 0.85);
  const bg = `linear-gradient(180deg, ${hex(top)} 0%, ${hex(horizon)} 78%, ${g1} 78%, ${g2} 100%)`;
  if (document.body.dataset.sky !== bg) {
    document.body.dataset.sky = bg;
    document.body.style.background = bg;
  }
}

function makeFreeBox(): HTMLDivElement {
  const box = document.createElement('div');
  Object.assign(box.style, {
    position: 'fixed',
    zIndex: '5',
    border: '3px dashed rgba(255,255,255,.85)',
    borderRadius: '12px',
    boxSizing: 'border-box',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    pointerEvents: 'none',
  });
  // Silhouette du lapin pour juger la composition.
  box.innerHTML = `<div style="width:38%;max-width:260px;aspect-ratio:1;opacity:.9">${bunnyHeadSvg()}</div>`;
  document.body.appendChild(box);
  return box;
}

function makeCaption(): HTMLDivElement {
  const c = document.createElement('div');
  Object.assign(c.style, {
    position: 'fixed',
    zIndex: '40',
    left: '50%',
    top: '42%',
    transform: 'translateX(-50%)',
    maxWidth: '70vw',
    padding: '12px 22px',
    borderRadius: '22px',
    background: 'rgba(255,255,255,.92)',
    color: '#3A3A4A',
    font: '600 24px Fredoka, system-ui, sans-serif',
    textAlign: 'center',
    boxShadow: '0 6px 0 rgba(58,58,74,.14)',
    pointerEvents: 'none',
  });
  document.body.appendChild(c);
  return c;
}

/** Planche de tous les pictogrammes, à plusieurs tailles, pour les relire. */
function iconSheet(): void {
  document.body.style.background = '#F6EEE3';
  document.body.style.overflow = 'auto';
  const wrap = document.createElement('div');
  Object.assign(wrap.style, {
    position: 'absolute',
    inset: '0',
    padding: '16px',
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(176px, 1fr))',
    gap: '12px',
    fontFamily: 'Fredoka, system-ui, sans-serif',
    color: '#3A3A4A',
  });
  const cell = (inner: string, label: string, color: string) => {
    const c = document.createElement('div');
    Object.assign(c.style, {
      background: '#fff',
      borderRadius: '18px',
      border: `4px solid ${color}`,
      padding: '8px',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      gap: '4px',
    });
    c.innerHTML = `<div style="display:flex;align-items:flex-end;gap:10px">
        <div style="width:96px;height:96px">${inner}</div>
        <div style="width:40px;height:40px">${inner}</div>
        <div style="width:24px;height:24px">${inner}</div>
      </div><div style="font-size:18px;font-weight:600">${label}</div>`;
    wrap.appendChild(c);
  };
  for (const id of ACTIVITY_IDS) {
    const a = activity(id);
    cell(pictoSvg(id), `${a.mot} · ${id}`, a.couleur);
  }
  cell(bunnyHeadSvg(), 'tête (jauge)', '#A8A4AE');
  cell(bunnyHeadSvg({ sleepy: true }), 'tête endormie', '#2E3A78');
  document.body.appendChild(wrap);
  setTimeout(() => {
    window.__ready = true;
  }, 400);
}
