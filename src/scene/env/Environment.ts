import * as THREE from 'three';
import type { SkyState } from '../../core/sky';
import type { V3 } from '../contracts';
import { createSkyDome, type SkyDome } from './SkyDome';
import { disposeEnvTextures } from './textures';

/**
 * Lumière et ciel. EXACTEMENT 3 lumières, créées une fois (aucune recompilation de shader) :
 *  - HemisphereLight (ciel / sol, bleutée la nuit) ;
 *  - DirectionalLight depuis (5, 8, 6), sans ombres ;
 *  - 1 PointLight chaude #FFC27A qui suit la lampe de la pièce active, et qui devient la VEILLEUSE la nuit.
 * Plus le dôme du ciel (étoiles, soleil, lune endormie, nuages) et un brouillard doux couleur d'horizon.
 *
 *   const env = createEnvironment(scene);
 *   env.applySky(skyAt(planning, now), house.focus('chambre'));   // { lampPos, nightLightPos }
 *   env.update(dt, camera, cameraRig.focusDistance);              // chaque image
 */

export interface EnvFocus {
  /** Lampe principale de la pièce active (null : pas de lampe, ex. dehors). */
  lampPos: V3 | null;
  /** Veilleuse de la chambre (la lumière ponctuelle s'y place la nuit). */
  nightLightPos: V3 | null;
}

export interface Environment {
  readonly hemi: THREE.HemisphereLight;
  readonly sun: THREE.DirectionalLight;
  readonly lamp: THREE.PointLight;
  readonly sky: SkyDome;
  readonly fog: THREE.Fog;
  applySky(sky: SkyState, focus: EnvFocus): void;
  update(dt: number, camera: THREE.Camera, focusDistance?: number): void;
  dispose(): void;
}

const HEMI_DAY_SKY = new THREE.Color('#DDF0FF');
const HEMI_NIGHT_SKY = new THREE.Color('#3B4A80');
const HEMI_DAY_GROUND = new THREE.Color('#CBB89A');
const HEMI_NIGHT_GROUND = new THREE.Color('#1A1A2E');
const LAMP_COLOR = new THREE.Color('#FFC27A');
const NIGHT_LIGHT_COLOR = new THREE.Color('#FFB870');

/** Réglages (intensités three ≥ r155, unités physiques). */
export const LIGHTS = {
  /** Lampe de la pièce active à pleine puissance (soir). */
  lampIntensity: 7,
  lampDistance: 6,
  /** Veilleuse de nuit. */
  nightIntensity: 3.2,
  nightDistance: 3.8,
  /** Multiplicateurs appliqués aux intensités du SkyState. */
  sunScale: 1.0,
  hemiScale: 1.0,
} as const;

export function createEnvironment(scene: THREE.Scene): Environment {
  const hemi = new THREE.HemisphereLight(HEMI_DAY_SKY, HEMI_DAY_GROUND, 1.5);
  hemi.name = 'hemisphere';
  const sun = new THREE.DirectionalLight(0xfff6e6, 2.4);
  sun.name = 'soleil';
  sun.position.set(5, 8, 6);
  sun.castShadow = false;
  sun.target.position.set(0, 0, 0);
  const lamp = new THREE.PointLight(LAMP_COLOR, 0, LIGHTS.lampDistance, 2);
  lamp.name = 'lampe_mobile';
  lamp.castShadow = false;
  scene.add(hemi, sun, sun.target, lamp);

  const sky = createSkyDome();
  scene.add(sky.group);
  const fog = new THREE.Fog(0xd2ecfb, 60, 200);
  scene.fog = fog;

  const target = new THREE.Vector3();

  const env: Environment = {
    hemi,
    sun,
    lamp,
    sky,
    fog,
    applySky(s: SkyState, focus: EnvFocus): void {
      const night = Math.min(1, Math.max(0, s.night));
      hemi.color.copy(HEMI_DAY_SKY).lerp(HEMI_NIGHT_SKY, night);
      hemi.groundColor.copy(HEMI_DAY_GROUND).lerp(HEMI_NIGHT_GROUND, night);
      hemi.intensity = s.hemi * LIGHTS.hemiScale;
      sun.color.setHex(s.sunColor);
      sun.intensity = s.sunIntensity * LIGHTS.sunScale;
      fog.color.setHex(s.horizon);
      sky.apply(s);

      // Lumière mobile : lampe de la pièce le soir, veilleuse la nuit (fondu entre les deux).
      const lamps = Math.min(1, Math.max(0, s.lamps));
      const toNight = focus.nightLightPos ? Math.min(1, Math.max(0, (night - 0.6) / 0.35)) : 0;
      if (toNight > 0.5 || !focus.lampPos) {
        const p = focus.nightLightPos ?? focus.lampPos;
        if (p) lamp.position.set(p[0], p[1], p[2]);
      } else {
        lamp.position.set(focus.lampPos[0], focus.lampPos[1], focus.lampPos[2]);
      }
      const lampI = focus.lampPos ? LIGHTS.lampIntensity * lamps : 0;
      lamp.intensity = lampI * (1 - toNight) + LIGHTS.nightIntensity * toNight;
      lamp.distance = LIGHTS.lampDistance + (LIGHTS.nightDistance - LIGHTS.lampDistance) * toNight;
      lamp.color.copy(LAMP_COLOR).lerp(NIGHT_LIGHT_COLOR, toNight);
    },
    update(dt: number, camera: THREE.Camera, focusDistance?: number): void {
      sky.update(dt, camera);
      // brouillard adaptatif : le sujet n'est jamais embrumé
      const d = focusDistance ?? camera.position.distanceTo(target.set(0, 3, 0));
      fog.near = d + 15;
      fog.far = d + 110;
    },
    dispose(): void {
      scene.remove(hemi, sun, sun.target, lamp, sky.group);
      if (scene.fog === fog) scene.fog = null;
      sky.dispose();
      disposeEnvTextures();
    },
  };
  return env;
}
