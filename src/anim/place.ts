import type { Rig, V3 } from '../scene/contracts';

/** Ancre minimale : position de root, cap, et inclinaison facultative (couché, adossé). */
export interface PlaceSpec {
  pos: V3;
  rotY: number;
  /** Inclinaison du corps autour de son axe x (core/nav/layout.ts : lieBack −1,0 ; sitBed −0,15). */
  rotX?: number;
}

/**
 * Place le personnage sur une ancre (convention de core/nav/layout.ts) : root.position = pos,
 * cap rotY puis inclinaison rotX autour de l'axe x DU LAPIN (ordre d'Euler 'YXZ').
 * Aucune allocation.
 */
export function placeAtAnchor(rig: Rig, a: PlaceSpec): void {
  const r = rig.root;
  r.position.set(a.pos[0], a.pos[1], a.pos[2]);
  r.rotation.order = 'YXZ';
  r.rotation.set(a.rotX ?? 0, a.rotY, 0);
}
