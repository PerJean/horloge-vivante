import { parseParams } from './debug/params';

const params = parseParams(location.search);
const canvas = document.getElementById('scene') as HTMLCanvasElement;

/**
 * Aiguillage :
 *   (rien)      → l'horloge vivante
 *   ?dev=smoke  → scène minimale WebGL
 *   ?dev=rig    → vitrine du lapin (poses, tenues, planche-contact)
 *   ?dev=house  → vitrine de la maison (plans caméra, jour/nuit)
 *   ?dev=hud    → vitrine de l'interface enfants
 */
async function boot(): Promise<void> {
  switch (params.dev) {
    case 'smoke':
      (await import('./debug/SmokeScene')).runSmoke(canvas);
      return;
    case 'rig':
      (await import('./debug/RigShowcase')).run(canvas, params);
      return;
    case 'house':
      (await import('./debug/HouseShowcase')).run(canvas, params);
      return;
    case 'hud':
      (await import('./debug/HudShowcase')).run(canvas, params);
      return;
    default:
      (await import('./app/App')).startApp(canvas, params);
  }
}

boot().catch((err) => {
  console.error(err);
});
