import type { DebugParams } from '../debug/params';

/** Application complète : assemblée après les jalons 3 à 8. */
export function startApp(canvas: HTMLCanvasElement, params: DebugParams): void {
  void import('../debug/SmokeScene').then((m) => m.runSmoke(canvas));
  void params;
}
