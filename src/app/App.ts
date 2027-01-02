import { Emitter } from '../core/events';
import { activity } from '../core/activities/registry';
import { resolveAt, shouldAnnounce } from '../core/schedule/resolve';
import { annuler, avancer, loadAvances, peutAnnuler, saveAvances } from '../core/schedule/avance';
import { loadConfig, restorePrevious, saveConfig, type KV } from '../core/schedule/storage';
import type { Avance, Config, Resolved } from '../core/schedule/types';
import { Calendrier } from './Calendrier';
import { skyAt } from '../core/sky';
import { daySeed } from '../core/time/civil';
import { TimeSource } from '../core/time/TimeSource';
import type { DebugParams } from '../debug/params';
import { Announcer } from '../audio/announcer';
import { Chime } from '../audio/chime';
import { Voice } from '../audio/voice';
import { createWorld, type World } from '../scene/World';
import { targetAt, type Target } from '../scene/staging';
import { isStandalone, requestFullscreenInGesture } from '../system/fullscreen';
import { installGestureGuards } from '../system/gestures';
import { isPersisted, requestPersist } from '../system/persist';
import { setupPwa } from '../system/pwa';
import { WakeLockKeeper } from '../system/wakelock';
import { Hud, type HudLayout } from '../ui/Hud';
import { StartOverlay } from '../ui/StartOverlay';
import { Ticker, type AppEvents } from './Ticker';

/**
 * L'HORLOGE VIVANTE assemblée :
 *   TimeSource → Ticker (1 Hz) → bus d'événements → { monde 3D, HUD, annonceur }
 * Le monde reçoit une CIBLE (où doit être le lapin, que fait-il) recalculée chaque seconde à partir
 * de (heure, planning) ; il ne garde aucune mémoire qui pourrait diverger.
 */

const MIN = 60_000;
const LOG_MAX = 200;

interface LogLine {
  t: number;
  msg: string;
  level?: 'info' | 'warn' | 'error';
}

function storageOrNull(): KV | null {
  try {
    const k = '__hv_test__';
    localStorage.setItem(k, '1');
    localStorage.removeItem(k);
    return localStorage;
  } catch {
    return null;
  }
}

export function startApp(canvas: HTMLCanvasElement, params: DebugParams): void {
  const bootedAt = performance.now();
  const logs: LogLine[] = [];
  const log = (msg: string, level: LogLine['level'] = 'info'): void => {
    logs.push({ t: Date.now(), msg, level });
    if (logs.length > LOG_MAX) logs.shift();
    if (params.debug) console.info('[horloge]', msg);
  };
  window.addEventListener('error', (e) => log(`erreur : ${e.message}`, 'error'));
  window.addEventListener('unhandledrejection', (e) => log(`promesse rejetée : ${String(e.reason)}`, 'error'));

  // ── Configuration ──
  const kv = storageOrNull();
  const loaded = loadConfig(kv);
  let cfg: Config = loaded.config;
  if (!params.voice) cfg = { ...cfg, voice: { ...cfg.voice, enabled: false } };
  log(`configuration : ${loaded.source}${loaded.issues.length ? ` (${loaded.issues.length} remarque(s))` : ''}`);

  // ── Temps ──
  const time = new TimeSource();
  const calendrier = new Calendrier({
    kv,
    // Une heure simulée par l'URL compte, pas celle d'un aperçu lancé par les parents.
    now: () => (params.start ? time.now() : new Date()),
    // Pas de placement direct : si la sortie a lieu maintenant, il y va ; sinon la scène en cours continue.
    onChange: () => {
      fusionner();
      ticker.refresh('tick');
    },
    log,
  });
  /** Activités avancées par un appui long : rangées à part, pour survivre à un rechargement sans toucher au planning. */
  let avances: Avance[] = loadAvances(kv);
  /** Ce que suit l'horloge : la configuration des parents, plus les avances et les sorties du calendrier et de l'URL (jamais enregistrées). */
  let suivi: Config = cfg;
  const fusionner = (): void => {
    const ajouts = [...calendrier.sorties, ...(params.sortie ? [params.sortie] : [])];
    suivi =
      ajouts.length || avances.length
        ? { ...cfg, planning: { ...cfg.planning, sorties: [...(cfg.planning.sorties ?? []), ...ajouts], avances } }
        : cfg;
  };
  fusionner();
  const applyDebugTime = (): void => {
    if (params.start) time.set(params.start);
    if (params.speed !== 1) time.setSpeed(params.speed);
    if (params.freeze) time.freeze(true);
  };
  applyDebugTime();
  const bus = new Emitter<AppEvents>();
  const ticker = new Ticker(time, () => suivi.planning, bus);

  // ── Interface ──
  installGestureGuards();
  const hudRoot = document.getElementById('hud') as HTMLElement;
  const hud = new Hud(hudRoot);

  // ── Monde 3D ──
  const quality = params.quality ?? cfg.display.quality;
  const seed = params.seed ?? daySeed(time.now());
  let world: World = createWorld(canvas, { quality, dpr: params.dpr, seed });
  let layout: HudLayout = hud.getLayout();
  const applyLayout = (l: HudLayout): void => {
    layout = l;
    world.setLayout(l.view.w, l.view.h, l.freeRect);
  };
  applyLayout(layout);
  hud.onLayout(applyLayout);
  if (params.camera) world.forceShot(params.camera);
  if (params.clipTime !== null) world.freezeAt(params.clipTime);

  // ── Son et voix ──
  const chime = new Chime({ volume: cfg.voice.volume });
  void chime.prepare();
  const voice = new Voice({ log });
  voice.applyConfig(cfg.voice);
  let parentOpen = false;
  const ann = new Announcer({
    chime,
    voice,
    getConfig: () => cfg,
    now: () => time.now(),
    isSilenced: () => parentOpen,
    log,
  });
  ann.attach(bus);
  const wake = new WakeLockKeeper({ log });

  // ── Cible du lapin ──
  let lastTarget: Target | null = null;
  const forcedActivity = params.activity;
  const targetFor = (now: Date, r: Resolved): Target => {
    const rr = forcedActivity ? { ...r, current: { ...r.current, activity: forcedActivity } } : r;
    return targetAt(suivi.planning, rr, now);
  };
  let hiddenAt: number | null = null;
  let hiddenMs = 0;
  const sync = (now: Date, r: Resolved, o: { snap?: boolean; announce?: boolean; jumped?: boolean }): void => {
    const t = targetFor(now, r);
    if (!o.snap && lastTarget && t.key === lastTarget.key) return;
    lastTarget = t;
    world.setTarget(t, {
      snap: o.snap || params.snap,
      announce: o.announce,
      remainingMs: r.remainingMs,
      jumped: o.jumped,
      hiddenMs,
    });
    log(`lapin → ${t.activity} (${t.anchor})${o.snap ? ' [placé]' : ''}`);
  };

  bus.on('activity:init', ({ now, resolved }) => {
    sync(now, resolved, { snap: true });
    world.tick(now, resolved.progress, skyAt(suivi.planning, now));
  });
  bus.on('activity:change', (e) => {
    const now = time.now();
    const avance = e.reason === 'avance';
    const snap = e.reason !== 'tick' && !avance;
    sync(now, e.resolved, { snap, announce: !snap && (avance || shouldAnnounce(e.current)), jumped: e.reason === 'resume' });
    log(`activité : ${e.current.activity} (${e.reason})`);
  });
  bus.on('clock:jump', ({ now, resolved }) => sync(now, resolved, { snap: true, jumped: true }));
  bus.on('tick', ({ now, resolved }) => {
    sync(now, resolved, {});
    const sky = skyAt(suivi.planning, now);
    world.tick(now, resolved.progress, sky);
    hud.update({ now, resolved, sky, config: suivi, annulable: peutAnnuler(avances, now) });
    softRestartCheck(now);
  });

  // ── Démarrage (premier toucher : son, voix, écran allumé) ──
  const overlay = new StartOverlay(document.body, {
    name: cfg.bunnyName,
    onStart: [
      () => chime.unlockInGesture(),
      () => voice.unlockInGesture(),
      () => wake.requestInGesture(),
      () => requestFullscreenInGesture(),
      () => requestPersist(),
      () => {
        if (ticker.resolved) void ann.welcome(ticker.resolved, { chimeAlreadyPlayed: true });
      },
      () => log('démarrage (toucher)'),
    ],
    onRetouch: [() => chime.unlockInGesture('rappel'), () => voice.unlockInGesture(), () => wake.requestInGesture()],
  });
  if (!params.noOverlay && !params.test) overlay.show();
  voice.onBlockedChange((b) => (b ? overlay.showTouchMe() : overlay.hideTouchMe()));
  const pwa = setupPwa({ hasStarted: () => overlay.started, log });

  // ── Touchers ──
  for (const target of ['clock', 'bubble', 'badge'] as const) {
    hud.onTouch(target, () => {
      if (ticker.resolved) ann.react(target, ticker.resolved);
    });
  }
  // Passer à la suite, ou revenir. Pendant un aperçu de l'écran parent, rien n'est enregistré.
  let apercu = false;
  const setAvances = (a: Avance[], msg: string): void => {
    avances = a;
    try {
      if (kv && !apercu) saveAvances(kv, a);
    } catch (err) {
      log(`avance non enregistrée : ${String(err)}`, 'warn');
    }
    fusionner();
    log(msg);
    ticker.refresh('avance');
  };
  hud.onSuivant(() => {
    const a = avancer(suivi.planning, time.now());
    if (a) setAvances(a, 'passage à l’activité suivante');
  });
  hud.onRevenir(() => setAvances(annuler(avances, time.now()), 'retour à l’activité prévue'));
  canvas.addEventListener('pointerdown', (e) => {
    const r = canvas.getBoundingClientRect();
    if (world.hitBunny(e.clientX - r.left, e.clientY - r.top)) {
      if (world.director.react()) log('lapin touché');
    }
  });

  // ── Écran parent ──
  const applyConfig = (c: Config): void => {
    const qualityChanged = c.display.quality !== cfg.display.quality;
    cfg = c;
    fusionner();
    voice.applyConfig(c.voice);
    chime.setVolume(c.voice.volume);
    overlay.setName(c.bunnyName);
    if (qualityChanged) world.setQuality(c.display.quality);
    ticker.refresh('config');
    const r = ticker.resolved;
    if (r) sync(time.now(), r, { snap: true });
  };
  const openParent = async (): Promise<void> => {
    if (parentOpen) return;
    parentOpen = true;
    hud.setHidden(true);
    voice.stop();
    log('écran parent ouvert');
    const { openParentPanel } = await import('../ui/parent/ParentPanel');
    openParentPanel(document.body, {
      getConfig: () => cfg,
      saveConfig: (c) => {
        if (kv) saveConfig(kv, c);
        applyConfig(c);
        log('configuration enregistrée');
      },
      onPreview: (date, speed) => {
        apercu = true;
        time.set(date);
        time.setSpeed(speed);
        time.freeze(false);
        ticker.refresh('preview');
        log(`aperçu : ${date.toISOString()} ×${speed}`);
      },
      onPreviewEnd: () => {
        time.reset();
        apercu = false;
        avances = loadAvances(kv);
        fusionner();
        applyDebugTime();
        ticker.refresh('preview');
        log('fin de l’aperçu');
      },
      onClose: () => {
        parentOpen = false;
        hud.setHidden(false);
        void wake.request();
        log('écran parent fermé');
      },
      diagnostics: () => {
        const ws = wake.state();
        const vs = voice.frenchVoices();
        const mem = (performance as Performance & { memory?: { usedJSHeapSize: number; totalJSHeapSize: number; jsHeapSizeLimit: number } }).memory;
        return {
          standalone: isStandalone(),
          wakeLock: { supported: ws.supported, active: ws.active },
          frenchVoices: vs.map((v) => ({ name: v.name, lang: v.lang, local: v.local })),
          voiceBlocked: voice.isBlocked(),
          offlineReady: pwa.state().offlineReady,
          version: __APP_VERSION__,
          serviceWorker: pwa.state().swUrl,
          persistentStorage: persisted,
          online: navigator.onLine,
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          fps: Math.round(fpsAvg * 10) / 10 || null,
          renderer: world.stats(),
          memory: mem
            ? { usedMB: mem.usedJSHeapSize / 1048576, totalMB: mem.totalJSHeapSize / 1048576, limitMB: mem.jsHeapSizeLimit / 1048576 }
            : null,
          uptimeMs: performance.now() - bootedAt,
          lastSoftRestart,
          log: logs.map((l) => ({ t: l.t, msg: l.msg, level: l.level })),
        };
      },
      testVoice: (text, uri) => {
        voice.setPreferred(uri);
        void voice.say(text, { volume: cfg.voice.volume, interrupt: true }).finally(() => voice.applyConfig(cfg.voice));
      },
      listVoices: () =>
        typeof speechSynthesis === 'undefined'
          ? []
          : speechSynthesis.getVoices().map((v) => ({ uri: v.voiceURI, name: v.name, lang: v.lang })),
      restartWithUpdate: () => void pwa.applyUpdate(),
      updateAvailable: () => pwa.state().updateReady,
      version: __APP_VERSION__,
      calendrier,
      restorePrevious: () => {
        if (!kv || !restorePrevious(kv)) return null;
        const c = loadConfig(kv).config;
        applyConfig(c);
        return c;
      },
    });
  };
  hud.onParentLongPress(() => void openParent());
  let persisted: boolean | null = null;
  void isPersisted().then((p) => (persisted = p));

  // ── Boucle de rendu (images par seconde plafonnées selon l'activité) ──
  let raf = 0;
  let lastFrame = performance.now();
  let fpsAvg = 0;
  const desiredFps = (): number => {
    if (params.fps) return params.fps;
    if (world.director.busy) return 30;
    const a = lastTarget?.activity;
    if (!a) return 24;
    if (lastTarget?.anchor === 'rte.dodo') return 10;
    return cfg.display.quality === 'eco' ? Math.min(20, activity(a).fps) : activity(a).fps;
  };
  const loop = (t: number): void => {
    raf = requestAnimationFrame(loop);
    const elapsed = t - lastFrame;
    if (elapsed < 1000 / desiredFps() - 3) return;
    const dt = Math.min(0.1, elapsed / 1000);
    lastFrame = t;
    fpsAvg = fpsAvg ? fpsAvg * 0.95 + (1 / Math.max(dt, 1e-3)) * 0.05 : 1 / Math.max(dt, 1e-3);
    try {
      world.frame(dt, time.now());
    } catch (err) {
      log(`rendu : ${String(err)}`, 'error');
      console.error(err);
    }
    adaptQuality(t);
  };

  // Qualité adaptative (mode Auto) : si la tablette n'atteint pas 70 % des images visées pendant
  // 20 s, on baisse la résolution par paliers (jamais sous 1) plutôt que de saccader.
  let slowSince = 0;
  const adaptQuality = (t: number): void => {
    if (cfg.display.quality !== 'auto' || params.dpr || params.test) return;
    if (fpsAvg >= desiredFps() * 0.7) {
      slowSince = 0;
      return;
    }
    if (!slowSince) slowSince = t;
    const dpr = world.renderer.getPixelRatio();
    if (t - slowSince < 20_000 || dpr <= 1) return;
    const next = Math.max(1, dpr - 0.25);
    world.renderer.setPixelRatio(next);
    applyLayout(layout);
    slowSince = 0;
    log(`qualité : résolution ×${next.toFixed(2)} (${fpsAvg.toFixed(1)} images/s)`, 'warn');
  };

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      hiddenAt = performance.now();
      cancelAnimationFrame(raf);
      raf = 0;
      return;
    }
    hiddenMs = hiddenAt ? performance.now() - hiddenAt : 0;
    hiddenAt = null;
    lastFrame = performance.now();
    if (!raf) raf = requestAnimationFrame(loop);
    void wake.request();
    if (hiddenMs > MIN && ticker.resolved) sync(time.now(), ticker.resolved, { snap: true });
    hiddenMs = 0;
  });

  // ── Redémarrage doux (03:00, pendant que le lapin dort) et perte du contexte WebGL ──
  let lastSoftRestart: string | null = null;
  let lastRestartAt = performance.now();
  const rebuildWorld = (why: string): void => {
    const renderer = world.renderer;
    world.dispose();
    world = createWorld(canvas, { quality: cfg.display.quality, dpr: params.dpr, seed: daySeed(time.now()), renderer });
    applyLayout(layout);
    lastSoftRestart = new Date().toISOString();
    lastRestartAt = performance.now();
    const r = ticker.resolved;
    if (r) {
      lastTarget = null;
      sync(time.now(), r, { snap: true });
      world.tick(time.now(), r.progress, skyAt(suivi.planning, time.now()));
    }
    log(`monde 3D reconstruit (${why})`);
  };
  const softRestartCheck = (now: Date): void => {
    if (time.isSimulated()) return;
    if (now.getHours() !== 3 || now.getMinutes() > 10) return;
    if (performance.now() - lastRestartAt < 20 * 60 * MIN) return;
    if (world.director.busy) return;
    rebuildWorld('redémarrage doux de 03:00');
  };
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    log('contexte WebGL perdu', 'warn');
    cancelAnimationFrame(raf);
    raf = 0;
  });
  canvas.addEventListener('webglcontextrestored', () => {
    log('contexte WebGL rétabli', 'warn');
    rebuildWorld('contexte rétabli');
    lastFrame = performance.now();
    if (!raf) raf = requestAnimationFrame(loop);
  });

  // ── Crochets de test (Playwright) ──
  const hooks = {
    ready: false,
    getState: () => {
      const r = ticker.resolved;
      return {
        now: time.now().toISOString(),
        activity: r?.current.activity ?? null,
        next: r?.next.activity ?? null,
        sortie: r?.current.sortie?.genre ?? null,
        target: lastTarget,
        world: world.state(),
        stats: world.stats(),
        fps: fpsAvg,
      };
    },
    setTime: (iso: string, speed = 1) => {
      time.set(new Date(iso));
      time.setSpeed(speed);
      ticker.refresh('preview');
    },
    openParent: () => void openParent(),
    shots: () => world.shotNames(),
    bunnyOnScreen: () => world.bunnyOnScreen(),
    log: () => logs.slice(),
  };
  window.__horloge = hooks;

  // ── C'est parti ──
  ticker.start();
  raf = requestAnimationFrame(loop);
  void hud.ready.then(() => {
    // Quelques images pour que les fondus d'entrée soient terminés avant de signaler « prêt ».
    let frames = 0;
    const settle = (): void => {
      if (++frames < 6) {
        requestAnimationFrame(settle);
        return;
      }
      hooks.ready = true;
      window.__ready = true;
    };
    requestAnimationFrame(settle);
  });
  calendrier.start();
  if (params.parent) void openParent();
}
