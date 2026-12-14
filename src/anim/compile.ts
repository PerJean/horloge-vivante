import type * as THREE from 'three';
import { JOINT_NAMES } from '../scene/contracts';
import type { EyeMode, JointName, MouthMode } from '../scene/contracts';
import { EYE_MODES, MOUTH_MODES } from '../characters/face';
import { applyEase, easeIndex } from './easing';
import type { ClipDef, ClipLayers, Pose, PoseWriter } from './types';

/**
 * Compilation des clips en tableaux typés, échantillonnage, mélange et application SANS allocation.
 *
 * Disposition d'une pose compilée : 9 flottants par articulation (ordre JOINT_NAMES) :
 *   [rx, ry, rz, px, py, pz, sx, sy, sz]   (r et p : décalages ajoutés ; s : facteurs, 1 = repos)
 */

export const JOINT_COUNT = JOINT_NAMES.length;
export const STRIDE = 9;

export const JOINT_INDEX: Readonly<Record<JointName, number>> = Object.fromEntries(
  JOINT_NAMES.map((n, i) => [n, i]),
) as Record<JointName, number>;

/** Tampon de pose réutilisable (une pose = 9 × J flottants + l'expression). */
export class PoseBuffer implements PoseWriter {
  readonly data = new Float32Array(JOINT_COUNT * STRIDE);
  /** Expression demandée par la pose (null = ne pas toucher). */
  eyes: EyeMode | null = null;
  mouth: MouthMode | null = null;

  constructor() {
    this.reset();
  }

  /** Pose neutre (= repos). */
  reset(): void {
    const d = this.data;
    d.fill(0);
    for (let j = 0; j < JOINT_COUNT; j++) {
      d[j * STRIDE + 6] = 1;
      d[j * STRIDE + 7] = 1;
      d[j * STRIDE + 8] = 1;
    }
    this.eyes = null;
    this.mouth = null;
  }

  copy(o: PoseBuffer): void {
    this.data.set(o.data);
    this.eyes = o.eyes;
    this.mouth = o.mouth;
  }

  addR(joint: JointName, x: number, y: number, z: number): void {
    const o = JOINT_INDEX[joint] * STRIDE;
    const d = this.data;
    d[o] = (d[o] as number) + x;
    d[o + 1] = (d[o + 1] as number) + y;
    d[o + 2] = (d[o + 2] as number) + z;
  }

  addP(joint: JointName, x: number, y: number, z: number): void {
    const o = JOINT_INDEX[joint] * STRIDE + 3;
    const d = this.data;
    d[o] = (d[o] as number) + x;
    d[o + 1] = (d[o + 1] as number) + y;
    d[o + 2] = (d[o + 2] as number) + z;
  }

  mulS(joint: JointName, x: number, y: number, z: number): void {
    const o = JOINT_INDEX[joint] * STRIDE + 6;
    const d = this.data;
    d[o] = (d[o] as number) * x;
    d[o + 1] = (d[o + 1] as number) * y;
    d[o + 2] = (d[o + 2] as number) * z;
  }

  setFace(eyes: EyeMode | null, mouth: MouthMode | null): void {
    if (eyes) this.eyes = eyes;
    if (mouth) this.mouth = mouth;
  }

  /** Lecture d'un canal (tests, éditeur). */
  get(joint: JointName, ch: 'r' | 'p' | 's', axis: 0 | 1 | 2): number {
    const o = JOINT_INDEX[joint] * STRIDE + (ch === 'r' ? 0 : ch === 'p' ? 3 : 6) + axis;
    return this.data[o] as number;
  }
}

export interface CompiledClip {
  readonly def: ClipDef;
  readonly name: string;
  readonly duration: number;
  readonly loop: boolean;
  /** Instants des clés (triés). */
  readonly times: Float32Array;
  /** Valeurs des clés : K × J × 9 (base comprise). */
  readonly values: Float32Array;
  /** Courbe de la clé (depuis la précédente). */
  readonly eases: Uint8Array;
  /** Expressions résolues (état complet à chaque clé d'expression). */
  readonly faceTimes: Float32Array;
  readonly faceEyes: Uint8Array;
  readonly faceMouth: Uint8Array;
  /** Oscillateurs : N × 8 = [indice de canal, type (0 add, 1 mul), amp, freq, phase, from, to, fade]. */
  readonly osc: Float32Array;
  readonly oscCount: number;
  readonly eventTimes: Float32Array;
  readonly eventNames: readonly string[];
  readonly exitAt: Float32Array;
  readonly layers: Readonly<Required<ClipLayers>>;
}

/** Composition additive de poses (r, p additionnés ; s multipliés ; l'expression de la dernière gagne). */
export function composePose(...poses: (Pose | undefined)[]): Pose {
  const out: Record<string, { r: [number, number, number]; p: [number, number, number]; s: [number, number, number] }> = {};
  let face: { eyes?: EyeMode; mouth?: MouthMode } | undefined;
  for (const pose of poses) {
    if (!pose) continue;
    for (const name of JOINT_NAMES) {
      const jp = pose[name];
      if (!jp) continue;
      const cur = (out[name] ??= { r: [0, 0, 0], p: [0, 0, 0], s: [1, 1, 1] });
      for (let a = 0; a < 3; a++) {
        if (jp.r) cur.r[a] = (cur.r[a] as number) + (jp.r[a] as number);
        if (jp.p) cur.p[a] = (cur.p[a] as number) + (jp.p[a] as number);
        if (jp.s) cur.s[a] = (cur.s[a] as number) * (jp.s[a] as number);
      }
    }
    if (pose.face) face = { ...face, ...pose.face };
  }
  return face ? { ...out, face } : out;
}

function writePose(pose: Pose, out: Float32Array, offset: number): void {
  for (let j = 0; j < JOINT_COUNT; j++) {
    const o = offset + j * STRIDE;
    out[o + 6] = 1;
    out[o + 7] = 1;
    out[o + 8] = 1;
    const jp = pose[JOINT_NAMES[j] as JointName];
    if (!jp) continue;
    for (let a = 0; a < 3; a++) {
      if (jp.r) out[o + a] = jp.r[a] as number;
      if (jp.p) out[o + 3 + a] = jp.p[a] as number;
      if (jp.s) out[o + 6 + a] = jp.s[a] as number;
    }
  }
}

const DEFAULT_LAYERS: Required<ClipLayers> = { breath: 'awake', blink: true, look: true, sway: true, ears: 1, nose: true };

/** Compile un clip (vérifie : clés triées et dans [0, durée], exitAt et événements dans les bornes). */
export function compileClip(def: ClipDef): CompiledClip {
  const D = def.duration;
  const err = (m: string): never => {
    throw new Error(`Clip « ${def.name} » : ${m}`);
  };
  if (!(D > 0)) err('durée invalide');
  if (def.keys.length === 0) err('aucune clé');
  let prev = -Infinity;
  for (const k of def.keys) {
    if (k.t < prev) err(`clés non triées (t = ${k.t} après ${prev})`);
    if (k.t < 0 || k.t > D) err(`clé hors du clip (t = ${k.t})`);
    prev = k.t;
  }
  for (const x of def.exitAt ?? []) if (x < 0 || x > D) err(`exitAt hors du clip (${x})`);
  for (const e of def.events ?? []) if (e.t < 0 || e.t > D) err(`événement « ${e.name} » hors du clip (${e.t})`);
  for (const f of def.faceKeys ?? []) if (f.t < 0 || f.t > D) err(`expression hors du clip (${f.t})`);

  const K = def.keys.length;
  const times = new Float32Array(K);
  const values = new Float32Array(K * JOINT_COUNT * STRIDE);
  const eases = new Uint8Array(K);
  def.keys.forEach((k, i) => {
    times[i] = k.t;
    eases[i] = easeIndex(k.ease);
    writePose(def.base ? composePose(def.base, k.pose) : k.pose, values, i * JOINT_COUNT * STRIDE);
  });

  // Expressions : clés de pose (face) + faceKeys, résolues en états complets.
  const fk: { t: number; eyes?: EyeMode; mouth?: MouthMode }[] = [];
  if (def.base?.face) fk.push({ t: 0, ...def.base.face });
  for (const k of def.keys) if (k.pose.face) fk.push({ t: k.t, ...k.pose.face });
  for (const f of def.faceKeys ?? []) fk.push(f);
  fk.sort((a, b) => a.t - b.t);
  if (fk.length === 0 || (fk[0] as { t: number }).t > 0) {
    // État avant la première clé : en boucle, celui de la fin du cycle ; sinon yeux ouverts et sourire.
    let eyes: EyeMode = 'open';
    let mouth: MouthMode = 'smile';
    if (def.loop) {
      for (const f of fk) {
        if (f.eyes) eyes = f.eyes;
        if (f.mouth) mouth = f.mouth;
      }
    }
    fk.unshift({ t: 0, eyes, mouth });
  }
  const faceTimes = new Float32Array(fk.length);
  const faceEyes = new Uint8Array(fk.length);
  const faceMouth = new Uint8Array(fk.length);
  let ce: EyeMode = 'open';
  let cm: MouthMode = 'smile';
  fk.forEach((f, i) => {
    if (f.eyes) ce = f.eyes;
    if (f.mouth) cm = f.mouth;
    faceTimes[i] = f.t;
    faceEyes[i] = EYE_MODES.indexOf(ce);
    faceMouth[i] = MOUTH_MODES.indexOf(cm);
  });

  const oscDefs = def.osc ?? [];
  const osc = new Float32Array(Math.max(1, oscDefs.length) * 8);
  oscDefs.forEach((o, i) => {
    const chOff = o.ch === 'r' ? 0 : o.ch === 'p' ? 3 : 6;
    osc.set(
      [JOINT_INDEX[o.joint] * STRIDE + chOff + o.axis, o.ch === 's' ? 1 : 0, o.amp, o.freq, o.phase ?? 0, o.from ?? 0, o.to ?? D, o.fade ?? 0],
      i * 8,
    );
  });

  const ev = [...(def.events ?? [])].sort((a, b) => a.t - b.t);
  return {
    def,
    name: def.name,
    duration: D,
    loop: def.loop,
    times,
    values,
    eases,
    faceTimes,
    faceEyes,
    faceMouth,
    osc,
    oscCount: oscDefs.length,
    eventTimes: Float32Array.from(ev.map((e) => e.t)),
    eventNames: ev.map((e) => e.name),
    exitAt: Float32Array.from([...(def.exitAt ?? [])].sort((a, b) => a - b)),
    layers: { ...DEFAULT_LAYERS, ...def.layers },
  };
}

const cache = new WeakMap<ClipDef, CompiledClip>();

/** Clip compilé (mis en cache : chaque ClipDef n'est compilé qu'une fois). */
export function compiled(def: ClipDef | CompiledClip): CompiledClip {
  if ('values' in def) return def;
  let c = cache.get(def);
  if (!c) {
    c = compileClip(def);
    cache.set(def, c);
  }
  return c;
}

/** Ramène t dans le clip (modulo en boucle, borné sinon). */
export function wrapTime(c: CompiledClip, t: number): number {
  if (c.loop) {
    const m = t % c.duration;
    return m < 0 ? m + c.duration : m;
  }
  return t < 0 ? 0 : t > c.duration ? c.duration : t;
}

/** Échantillonne le clip à l'instant t (clés + oscillateurs + expression). Aucune allocation. */
export function sampleClip(c: CompiledClip, tIn: number, out: PoseBuffer): void {
  const t = wrapTime(c, tIn);
  const times = c.times;
  const K = times.length;
  const N = JOINT_COUNT * STRIDE;
  const v = c.values;
  const d = out.data;
  // Segment [a → b] et position w.
  let a = 0;
  let b = 0;
  let w = 0;
  const first = times[0] as number;
  const last = times[K - 1] as number;
  if (K === 1) {
    a = b = 0;
  } else if (t < first) {
    if (c.loop) {
      a = K - 1;
      b = 0;
      const span = first + c.duration - last;
      w = span > 0 ? (t + c.duration - last) / span : 1;
    } else {
      a = b = 0;
    }
  } else if (t >= last) {
    if (c.loop) {
      a = K - 1;
      b = 0;
      const span = first + c.duration - last;
      w = span > 0 ? (t - last) / span : 0;
    } else {
      a = b = K - 1;
    }
  } else {
    let k = 0;
    while (k < K - 2 && (times[k + 1] as number) <= t) k++;
    a = k;
    b = k + 1;
    const span = (times[b] as number) - (times[a] as number);
    w = span > 0 ? (t - (times[a] as number)) / span : 1;
  }
  w = applyEase(c.eases[b] as number, w < 0 ? 0 : w > 1 ? 1 : w);
  const oa = a * N;
  const ob = b * N;
  for (let i = 0; i < N; i++) {
    const x = v[oa + i] as number;
    d[i] = x + ((v[ob + i] as number) - x) * w;
  }
  // Oscillateurs.
  const o = c.osc;
  for (let i = 0; i < c.oscCount; i++) {
    const k = i * 8;
    const from = o[k + 5] as number;
    const to = o[k + 6] as number;
    if (t < from || t > to) continue;
    const fade = o[k + 7] as number;
    let env = 1;
    if (fade > 0) env = Math.min(1, (t - from) / fade, (to - t) / fade);
    const val = (o[k + 2] as number) * Math.sin(2 * Math.PI * (o[k + 3] as number) * (t - from) + (o[k + 4] as number)) * env;
    const ch = o[k] as number;
    if (o[k + 1] === 1) d[ch] = (d[ch] as number) * (1 + val);
    else d[ch] = (d[ch] as number) + val;
  }
  // Expression : dernière clé d'expression atteinte.
  const ft = c.faceTimes;
  let f = 0;
  while (f < ft.length - 1 && (ft[f + 1] as number) <= t) f++;
  out.eyes = EYE_MODES[c.faceEyes[f] as number] ?? 'open';
  out.mouth = MOUTH_MODES[c.faceMouth[f] as number] ?? 'smile';
}

/** out = a + (b − a)·w (r, p, s interpolés linéairement). out peut être a ou b. */
export function blendPose(a: PoseBuffer, b: PoseBuffer, w: number, out: PoseBuffer): void {
  const da = a.data;
  const db = b.data;
  const d = out.data;
  for (let i = 0; i < d.length; i++) {
    const x = da[i] as number;
    d[i] = x + ((db[i] as number) - x) * w;
  }
  out.eyes = w < 0.5 ? a.eyes : b.eyes;
  out.mouth = w < 0.5 ? a.mouth : b.mouth;
}

/** Applique la pose aux articulations : repos + décalages. Aucune allocation. */
export function applyPose(joints: readonly THREE.Object3D[], rest: Float32Array, pose: PoseBuffer): void {
  const d = pose.data;
  for (let j = 0; j < JOINT_COUNT; j++) {
    const o = j * STRIDE;
    const obj = joints[j];
    if (!obj) continue;
    obj.rotation.set((rest[o] as number) + (d[o] as number), (rest[o + 1] as number) + (d[o + 1] as number), (rest[o + 2] as number) + (d[o + 2] as number));
    obj.position.set((rest[o + 3] as number) + (d[o + 3] as number), (rest[o + 4] as number) + (d[o + 4] as number), (rest[o + 5] as number) + (d[o + 5] as number));
    obj.scale.set((rest[o + 6] as number) * (d[o + 6] as number), (rest[o + 7] as number) * (d[o + 7] as number), (rest[o + 8] as number) * (d[o + 8] as number));
  }
}

/** Écrit une Pose (objet) dans un tampon (éditeur, vitrine ; alloue peu, pas pour chaque image). */
export function poseToBuffer(pose: Pose, out: PoseBuffer): void {
  out.reset();
  writePose(pose, out.data, 0);
  out.eyes = pose.face?.eyes ?? null;
  out.mouth = pose.face?.mouth ?? null;
}
