import { parseParams } from './debug/params';

const params = parseParams(location.search);
const canvas = document.getElementById('scene') as HTMLCanvasElement;

async function boot(): Promise<void> {
  switch (params.dev) {
    case 'smoke': {
      const m = await import('./debug/SmokeScene');
      m.runSmoke(canvas);
      return;
    }
    default: {
      const m = await import('./debug/SmokeScene');
      m.runSmoke(canvas);
    }
  }
}

boot().catch((err) => {
  console.error(err);
});
