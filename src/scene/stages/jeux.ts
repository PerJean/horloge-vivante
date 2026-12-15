import * as THREE from 'three';
import { CLIPS } from '../../anim/clips';
import { CUBE_GRIP, JOUER_LAYOUT, TOUR_T, jouer_tour } from '../../anim/clips/jeux';
import type { ClipDef } from '../../anim/types';
import { idle, once, type Stage, type StageRuntime, type StageTable } from './types';

/**
 * SALON et JARDIN : jouer, lire, temps libre, jouer dehors.
 *
 * Les jouets du coffre (cubes, train, xylophone, baguettes) sont posés sur le tapis à l'arrivée et rangés au
 * départ ; ils vivent avec le lapin (cubes pris, empilés, renversés ; train qui roule ; xylophone qui sonne).
 * Tout est piloté par l'instant du clip en cours : une capture figée (?clipTime=) montre le bon état.
 * Aucune allocation par image : vecteurs de travail créés une fois ici. exit() remet tout en place.
 */

// ───────────────────────────── Outils (état du module, réutilisé) ─────────────────────────────

const tmp = new THREE.Vector3();
const tmp2 = new THREE.Vector3();
const cubeP = new THREE.Vector3();
const cubeQ = new THREE.Quaternion();
const eTmp = new THREE.Euler();
const mTmp = new THREE.Matrix4();

const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (x: number): number => {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
};

/** Instant du clip `c` s'il est en cours, sinon −1. */
function clipTime(rt: StageRuntime, c: ClipDef): number {
  return rt.animator.currentClip === c ? rt.animator.clipTime : -1;
}

/**
 * Repère du tapis : les jouets sont accrochés à l'emplacement `place_tapis` de la maison, positionnés
 * dans le repère de root du lapin (JOUER_LAYOUT). `rootToPlace` = passage du repère de root à celui du tapis.
 */
const rootToPlace = new THREE.Matrix4();
let tapis: THREE.Object3D | null = null;

function bindTapis(rt: StageRuntime): void {
  tapis = rt.parts.place_tapis ?? rt.rig.root;
  tapis.updateWorldMatrix(true, false);
  rt.rig.root.updateWorldMatrix(true, false);
  rootToPlace.copy(tapis.matrixWorld).invert().multiply(rt.rig.root.matrixWorld);
}

/** Pose un jouet de la maison sur le tapis, au point `p` du repère de root (cap `rotY`). */
function putOnTapis(rt: StageRuntime, name: string, p: readonly number[], rotY = 0): THREE.Object3D | null {
  if (!tapis) return null;
  tmp.set(p[0] ?? 0, p[1] ?? 0, p[2] ?? 0).applyMatrix4(rootToPlace);
  rt.props.attach(name, tapis, { pos: [tmp.x, tmp.y, tmp.z], rot: [0, rotY, 0] });
  return rt.props.get(name);
}

// ───────────────────────────── JOUER : la tour de cubes ─────────────────────────────

const L = JOUER_LAYOUT;
const S = L.cube;
const T = TOUR_T;

/** Un cube de la tour : sa place dans la pile, son étage dans la tour, où il retombe. */
interface CubeState {
  mesh: THREE.Object3D | null;
  /** Ordre de pose (0 = premier posé, en bas de la tour) ; −1 = cube de décor. */
  k: number;
  inHand: boolean;
  /** Début du dernier fondu (instant du clip) et pose locale de départ. */
  t0: number;
  readonly p0: THREE.Vector3;
  readonly q0: THREE.Quaternion;
  /** Pose d'origine dans le modèle (remise en place à la sortie). */
  readonly homeP: THREE.Vector3;
  readonly homeQ: THREE.Quaternion;
}

const cubeStates: CubeState[] = [0, 1, 2, 3, 4, 5].map(() => ({
  mesh: null,
  k: -1,
  inHand: false,
  t0: -1,
  p0: new THREE.Vector3(),
  q0: new THREE.Quaternion(),
  homeP: new THREE.Vector3(),
  homeQ: new THREE.Quaternion(),
}));
let cubesGroup: THREE.Object3D | null = null;
const gripPos = new THREE.Vector3(...CUBE_GRIP.pos);
const qIdentity = new THREE.Quaternion();

/** Cube i (0…5) du modèle → ordre de pose : la pile a cube0 en bas, cube3 en haut ; on prend par le haut. */
const orderOf = (i: number): number => (i <= 3 ? 3 - i : -1);

/** Position (dessous du cube) et rotation du cube d'ordre k à l'instant ct du clip de la tour, hors patte. */
function cubeTarget(k: number, i: number, ct: number, outP: THREE.Vector3, outQ: THREE.Quaternion): void {
  const pileP = (): void => {
    outP.set(L.pile[0], L.pile[1] + S * i, L.pile[2]);
    outQ.identity();
  };
  if (k < 0) {
    const d = L.decor[i - 4] as [number, number, number, number];
    outP.set(d[0], d[1], d[2]);
    outQ.setFromAxisAngle(eAxisY, d[3]);
    return;
  }
  if (ct < T.prend(k)) return pileP();
  const fallAt = T.chute + (3 - k) * 0.08;
  // Sur la tour (elle vacille de plus en plus avant de tomber)
  const towerPose = (t: number): void => {
    let th = 0;
    if (t > T.vacille) {
      const a = 0.015 + 0.08 * smooth((t - T.vacille) / (T.chute - T.vacille));
      th = a * Math.sin((t - T.vacille) * Math.PI * 2 * 2.1);
    }
    const h = S * k;
    outP.set(L.tour[0] - h * Math.sin(th), L.tour[1] + h * Math.cos(th), L.tour[2]);
    eTmp.set(0, (k % 2 ? 0.12 : -0.08), th);
    outQ.setFromEuler(eTmp);
  };
  if (ct < fallAt) return towerPose(ct);
  const d = L.chute[k] as [number, number, number, number];
  const back = T.range + T.rangeStep * (3 - k);
  if (ct < fallAt + T.chuteDur) {
    // Chute en arc (au ralenti), en tournoyant
    towerPose(fallAt);
    tmp2.copy(outP);
    const u = (ct - fallAt) / T.chuteDur;
    const e = u * u * (3 - 2 * u) * 0.35 + u * 0.65;
    outP.lerpVectors(tmp2, tmp.set(d[0], d[1], d[2]), e);
    outP.y += (0.18 + 0.06 * k) * 4 * e * (1 - e);
    // atterrit à plat (petit rebond à la fin)
    if (u > 0.82) outP.y += 0.04 * Math.sin(((u - 0.82) / 0.18) * Math.PI);
    eTmp.set(Math.sin(u * Math.PI) * 1.2 * (k % 2 ? 1 : -1), d[3] * e, (1 - e) * 0.08 + Math.sin(u * Math.PI) * 0.9);
    outQ.setFromEuler(eTmp);
    return;
  }
  if (ct < back) {
    outP.set(d[0], d[1], d[2]);
    outQ.setFromAxisAngle(eAxisY, d[3]);
    return;
  }
  if (ct < back + T.rangeDur) {
    // Il saute sur la pile
    const u = (ct - back) / T.rangeDur;
    tmp2.set(L.pile[0], L.pile[1] + S * i, L.pile[2]);
    outP.lerpVectors(tmp.set(d[0], d[1], d[2]), tmp2, u);
    outP.y += 0.28 * 4 * u * (1 - u);
    outQ.setFromAxisAngle(eAxisY, d[3] * (1 - u) + u * Math.PI * 2 * (k % 2 ? 1 : -1));
    return;
  }
  pileP();
}
const eAxisY = new THREE.Vector3(0, 1, 0);

function bindCubes(rt: StageRuntime): void {
  cubesGroup = putOnTapis(rt, 'cubes', [0, 0, 0]);
  if (!cubesGroup) return;
  for (let i = 0; i < 6; i++) {
    const st = cubeStates[i] as CubeState;
    const m = cubesGroup.getObjectByName(`cube${i}`) ?? null;
    if (m && st.mesh !== m) {
      st.homeP.copy(m.position);
      st.homeQ.copy(m.quaternion);
    }
    st.mesh = m;
    st.k = orderOf(i);
    st.inHand = false;
    st.t0 = -1;
  }
}

/** Met les cubes à leur place pour l'instant ct du clip de la tour (ct < 0 : pile au repos). */
function updateCubes(rt: StageRuntime, ct: number): void {
  if (!cubesGroup) return;
  const t = ct < 0 ? 0 : ct;
  const hand = rt.rig.sockets.handL;
  for (let i = 0; i < 6; i++) {
    const st = cubeStates[i] as CubeState;
    const m = st.mesh;
    if (!m) continue;
    const k = st.k;
    const wantHand = ct >= 0 && k >= 0 && ct >= T.prend(k) && ct < T.pose(k);
    if (wantHand !== st.inHand) {
      // Changement de parent sans saut : la pose monde est conservée, puis un court fondu.
      (wantHand ? hand : cubesGroup).attach(m);
      st.p0.copy(m.position);
      st.q0.copy(m.quaternion);
      st.t0 = t;
      st.inHand = wantHand;
    }
    if (st.inHand) {
      const e = smooth((t - st.t0) / 0.2);
      m.position.lerpVectors(st.p0, gripPos, e);
      m.quaternion.slerpQuaternions(st.q0, qIdentity, e);
      continue;
    }
    cubeTarget(k, i, t, cubeP, cubeQ);
    if (st.t0 >= 0 && t - st.t0 < 0.18 && t >= st.t0) {
      const e = smooth((t - st.t0) / 0.18);
      m.position.lerpVectors(st.p0, cubeP, e);
      m.quaternion.slerpQuaternions(st.q0, cubeQ, e);
    } else {
      m.position.copy(cubeP);
      m.quaternion.copy(cubeQ);
    }
  }
}

function resetCubes(rt: StageRuntime): void {
  for (const st of cubeStates) {
    const m = st.mesh;
    if (!m) continue;
    const g = rt.props.get('cubes');
    if (g && m.parent !== g) g.add(m);
    m.position.copy(st.homeP);
    m.quaternion.copy(st.homeQ);
    st.inHand = false;
    st.t0 = -1;
  }
  cubesGroup = null;
}

const TOYS = ['cubes', 'train', 'xylophone'] as const;

const jouer: Stage = {
  program: [{ clip: jouer_tour }, idle('sitFloor', 3)],
  enter(rt) {
    bindTapis(rt);
    bindCubes(rt);
    updateCubes(rt, clipTime(rt, jouer_tour));
  },
  update(rt) {
    updateCubes(rt, clipTime(rt, jouer_tour));
  },
  exit(rt) {
    resetCubes(rt);
    for (const n of TOYS) rt.props.returnHome(n);
    tapis = null;
  },
};

/**
 * Jardin : le lapin se balance sur la balançoire (il est attaché au siège, il suit le balancement).
 * L'amplitude monte doucement à l'arrivée ; de temps en temps il rit, puis il ralentit pour souffler.
 */
const SWING_PERIOD = 2.6;
const SWING_AMP = 0.38;
const jouer_dehors: Stage = {
  program: [idle('sit', 10), once(CLIPS.laugh, 'sit'), idle('sit', 8), once(CLIPS.look_around, 'sit')],
  update(rt) {
    const pivot = rt.parts.balancoire;
    if (!pivot) return;
    // Montée en 4 s, puis un cycle de 40 s : 30 s d'élan, 10 s plus calmes.
    const ramp = Math.min(1, rt.t / 4);
    const calme = rt.t % 40 > 30 ? 0.45 : 1;
    pivot.rotation.x = SWING_AMP * ramp * calme * Math.sin((rt.t * 2 * Math.PI) / SWING_PERIOD);
  },
  exit(rt) {
    const pivot = rt.parts.balancoire;
    if (pivot) pivot.rotation.x = 0;
  },
};

/** Salon et jardin : jouer, lire, temps libre, jouer dehors. */
export const STAGES_JEUX: StageTable = {
  jouer,
  jouer_dehors,
  lire: { program: [idle('sit', 16), once(CLIPS.look_around, 'sit')] },
  temps_libre: { program: [idle('sitFloor', 12), once(CLIPS.look_around, 'sitFloor')] },
};

void mTmp;
