import * as THREE from 'three';
import {
  ARROSE_T, BAL_T, CAROTTE_T, CHANGE_T, CUBE_GRIP, JOUER_LAYOUT, LIRE_LIVRE, LIRE_RIT, POTAGER_L, RANGE_T, SABLE_L, SABLE_T, TOUR_T, TRAIN_T,
  XYLO_NOTES, XYLO_T, dehors_balance, jardin_arrose, jardin_carotte, jouer_fini, jouer_range, jouer_tour, jouer_train,
  jouer_vers_tour, jouer_vers_train, jouer_vers_xylo, jouer_xylo, libre_coucou, libre_fenetre, libre_fredonne, libre_oreille,
  lire_etonne, lire_fin, lire_montre, lire_ouvre, lire_page, lire_rit, sable_pate, type BookKey,
} from '../../anim/clips/jeux';
import type { ClipDef } from '../../anim/types';
import type { Posture } from '../contracts';
import { LowBuilder, heartShape, starShape } from '../house/build';
import { basic } from '../materials';
import { propMaterial } from '../props/models';
import { idle, onPosture, once, type ProgramItem, type Stage, type StageContext, type StageRuntime, type StageTable } from './types';

/**
 * SALON et JARDIN : jouer, lire, temps libre, jouer dehors.
 *
 * Les clips donnent les gestes ; ce fichier anime les OBJETS : livre ouvert et pages tournées, cubes, train,
 * xylophone et coffre, balançoire, arrosoir et carotte, seau et pâté de sable.
 * Tout est piloté par l'instant du clip en cours : une capture figée (?clipTime=) montre le bon état.
 * Aucune allocation par image : vecteurs de travail créés une fois ici. exit() remet tout en place.
 */

// ───────────────────────────── Outils (état du module, réutilisé) ─────────────────────────────

/** Debug (serveur de développement seulement) : `&stageFrom=<clip>` fait commencer le programme par ce clip. */
const STAGE_FROM: string | null =
  import.meta.env?.DEV && typeof location !== 'undefined' ? new URLSearchParams(location.search).get('stageFrom') : null;
function devFrom(program: ProgramItem[]): ProgramItem[] {
  const i = STAGE_FROM ? program.findIndex((p) => p.clip.name.startsWith(STAGE_FROM)) : -1;
  return i > 0 ? [...program.slice(i), ...program.slice(0, i)] : program;
}

const tmp = new THREE.Vector3();
const tmp2 = new THREE.Vector3();
const cubeP = new THREE.Vector3();
const cubeQ = new THREE.Quaternion();
const eTmp = new THREE.Euler();
const mTmp = new THREE.Matrix4();
const hP = new THREE.Vector3();
const hQ = new THREE.Quaternion();
const hS = new THREE.Vector3();
const hD = new THREE.Vector3();
const eAxisY = new THREE.Vector3(0, 1, 0);

const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (x: number): number => {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
};
/** Même courbe que l'interpolation par défaut des clips (inOutSine) : les objets suivent les pattes. */
const sine = (x: number): number => 0.5 - 0.5 * Math.cos(Math.PI * clamp01(x));
const lerp = (a: number, b: number, u: number): number => a + (b - a) * u;
/** 1 entre a et b, avec des bords adoucis de `f` secondes. */
const plateau = (t: number, a: number, b: number, f = 0.25): number => smooth((t - a) / f) * (1 - smooth((t - b) / f));

/**
 * Horloge du clip en cours : instant courant et précédent (une seule mise en scène à la fois).
 * Quand on touche le lapin, le metteur en scène joue un rire puis RELANCE le clip depuis le début. Ici, le jeu
 * est seulement suspendu : `clip` et `t` gardent leur valeur pendant le rire (les objets restent dans la patte
 * ou à leur place), puis le clip reprend où il en était. `rire` va de 0 à 1 pendant ce rire.
 */
const clk = { clip: null as ClipDef | null, t: 0, prev: -1, changed: false, touche: false, rire: 0 };
const estRire = (c: ClipDef | null): boolean => !!c && c.name.startsWith('laugh');

/** Pendant le rire, ce qui bouge tout seul (chute de la tour, train lancé, seau qui se retourne…) continue. */
function coule(c: ClipDef, t: number): boolean {
  if (c === jouer_vers_tour || c === jouer_vers_train || c === jouer_vers_xylo || c === jouer_xylo) return true;
  if (c === jouer_tour) return t > TOUR_T.vacille && (t < TOUR_T.chute + 1.5 || t > TOUR_T.range);
  if (c === jouer_train) return t > 6.4 && t < TRAIN_T.retour;
  if (c === sable_pate) return (t > SABLE_T.retourne[0] && t < SABLE_T.retourne[1]) || (t > SABLE_T.leve[0] && t < SABLE_T.cote) || t > SABLE_T.splat;
  return false;
}

function debutHorloge(): void {
  clk.clip = null;
  clk.touche = false;
  clk.rire = 0;
}

function tick(rt: StageRuntime): void {
  const c = rt.animator.currentClip;
  if (clk.clip && estRire(c)) {
    clk.touche = true;
    clk.rire = Math.min(1, clk.rire + rt.dt / 0.2);
    clk.changed = false;
    clk.prev = clk.t;
    if (coule(clk.clip, clk.t)) {
      const d = clk.clip.duration;
      clk.t += rt.dt;
      if (clk.t >= d) clk.t = clk.clip.loop ? clk.t - d : d - 0.01;
    }
    return;
  }
  clk.rire = Math.max(0, clk.rire - rt.dt / 0.3);
  if (clk.touche) {
    clk.touche = false;
    if (c && c === clk.clip) {
      rt.animator.play(c, { time: clk.t, fade: 0.3 });
      clk.changed = false;
      clk.prev = clk.t;
      return;
    }
  }
  clk.changed = c !== clk.clip;
  clk.prev = clk.changed || rt.animator.clipTime < clk.t ? -1e-6 : clk.t;
  clk.clip = c;
  clk.t = rt.animator.clipTime;
}
/** Le clip `c` vient de passer l'instant `t`. */
const passe = (c: ClipDef, t: number): boolean => clk.clip === c && clk.prev < t && clk.t >= t;

/** Position et rotation d'un objet du lapin (prise, accessoire) dans le repère de root. */
function inRoot(rt: StageRuntime, o: THREE.Object3D, p: THREE.Vector3, q: THREE.Quaternion): void {
  mTmp.copy(rt.rig.root.matrixWorld).invert().multiply(o.matrixWorld).decompose(p, q, hS);
}

/**
 * Tient `obj` dans une patte, avec l'orientation `q` et la prise `grip` (point de l'objet) données dans le
 * repère de root. `k` va de 0 (posé en `rest`) à 1 (dans la patte : il la suit alors exactement).
 */
function carry(rt: StageRuntime, obj: THREE.Object3D, socket: THREE.Object3D, k: number, rest: readonly number[], grip: readonly number[], q: THREE.Quaternion): void {
  const root = rt.rig.root;
  hD.set(grip[0] ?? 0, grip[1] ?? 0, grip[2] ?? 0).applyQuaternion(q);
  if (k <= 0) {
    if (obj.parent !== root) root.add(obj);
    obj.position.set(rest[0] ?? 0, rest[1] ?? 0, rest[2] ?? 0);
    obj.quaternion.copy(q);
    return;
  }
  if (obj.parent !== socket) socket.add(obj);
  inRoot(rt, socket, hP, hQ);
  hQ.invert();
  if (k >= 1) obj.position.copy(hD).negate();
  else obj.position.set(lerp(rest[0] ?? 0, hP.x - hD.x, k) - hP.x, lerp(rest[1] ?? 0, hP.y - hD.y, k) - hP.y, lerp(rest[2] ?? 0, hP.z - hD.z, k) - hP.z);
  obj.position.applyQuaternion(hQ);
  obj.quaternion.copy(hQ).multiply(q);
}

/** Oriente un bâton (origine = bout du manche, pointe vers +y) tenu dans la patte vers le point `x, y, z` de root. */
function aim(rt: StageRuntime, obj: THREE.Object3D, socket: THREE.Object3D, x: number, y: number, z: number, grip = 0.03, long = 0): void {
  if (obj.parent !== socket) socket.add(obj);
  hD.set(x, y, z).applyMatrix4(rt.rig.root.matrixWorld);
  mTmp.copy(socket.matrixWorld).invert();
  hD.applyMatrix4(mTmp);
  // Longueur donnée : le manche glisse un peu dans la patte pour que le bout tombe juste sur la cible.
  if (long > 0) grip = Math.min(0.06, Math.max(-0.03, long - hD.length()));
  hD.normalize();
  obj.quaternion.setFromUnitVectors(eAxisY, hD);
  obj.position.copy(hD).multiplyScalar(-grip);
}

/** Émet des particules en un point du repère de root. */
function emitAt(rt: StageRuntime, kind: 'vapeur' | 'etincelle' | 'pouf', x: number, y: number, z: number, count: number, scale: number): void {
  tmp.set(x, y, z).applyMatrix4(rt.rig.root.matrixWorld);
  rt.fx.emit(kind, tmp, { count, scale });
}

// ───────────────────────────── Notes de musique (xylophone, chansonnette) ─────────────────────────────

const NOTE_COLS = ['#E8574B', '#F2B84B', '#6FBF4A', '#5F8FE0', '#A566D6'] as const;
let notes: THREE.Mesh[] | null = null;
/** Cinq petites notes de musique colorées (croches), construites une fois. */
function noteMeshes(): THREE.Mesh[] {
  if (notes) return notes;
  const mb = new LowBuilder();
  mb.sphere(0.05, '#FFFFFF', { scale: [1.15, 0.85, 0.6], rot: [0, 0, 0.35] }, 10, 7);
  mb.box(0.018, 0.2, 0.018, '#FFFFFF', { pos: [0.048, 0.105, 0] });
  mb.box(0.075, 0.03, 0.018, '#FFFFFF', { pos: [0.08, 0.18, 0], rot: [0, 0, -0.6] });
  const g = mb.geometry();
  notes = NOTE_COLS.map((c, i) => {
    const m = new THREE.Mesh(g, basic(c));
    m.name = `note${i}`;
    m.visible = false;
    return m;
  });
  return notes;
}
function showNotes(rt: StageRuntime): void {
  for (const m of noteMeshes()) {
    rt.rig.root.add(m);
    m.visible = false;
  }
}
/** Note i, née il y a `age` secondes en (x, y, z) : elle monte en se dandinant et s'écarte du visage. */
function placeNote(i: number, age: number, x: number, y: number, z: number, vx: number): void {
  const m = notes?.[i];
  if (!m) return;
  const life = 1.7;
  m.visible = age >= 0 && age < life;
  if (!m.visible) return;
  const s = 1.25 * smooth(age / 0.15) * (1 - smooth((age - life + 0.35) / 0.35));
  m.scale.setScalar(Math.max(0.001, s));
  m.position.set(x + vx * age + 0.03 * Math.sin(age * 6 + i), y + 0.5 * age, z);
  m.rotation.z = 0.25 * Math.sin(age * 5 + i * 2);
}
function hideNotes(): void {
  for (const m of notes ?? []) {
    m.visible = false;
    m.removeFromParent();
  }
}

// ───────────────────────────── JOUER : le tapis et ses jouets ─────────────────────────────

/**
 * Repère du tapis : les jouets sont accrochés à l'emplacement `place_tapis` de la maison, à l'origine du
 * repère de root du lapin (JOUER_LAYOUT). `rootToPlace` = passage du repère de root à celui du tapis.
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

/**
 * État des jouets : `cubes` et `xylo` vont de 0 (rangé sur le côté) à 1 (en jeu, devant lui) ; `train` est
 * l'angle de la locomotive sur son circuit (il avance toujours). `…0` = valeur au début du clip en cours.
 */
const jeu = { cubes: 0, cubes0: 0, xylo: 0, xylo0: 0, train: 0, train0: 0, puff: 0, range: -1 };
/** Angle de la locomotive garée (derrière lui, à sa droite). */
const GARE = 3.5;
const TAU = Math.PI * 2;
const TR = L.train;
const RT = RANGE_T;

let xylo: THREE.Object3D | null = null;
let train: THREE.Object3D | null = null;
const wagons: (THREE.Object3D | null)[] = [null, null, null];
let rail: THREE.Object3D | null = null;

/** Un jouet à ranger : d'où il part, et sa pose d'origine dans son modèle. */
interface Mover {
  o: THREE.Object3D | null;
  readonly p: THREE.Vector3;
  readonly s: THREE.Vector3;
}
const movers: Mover[] = Array.from({ length: RT.n }, () => ({ o: null, p: new THREE.Vector3(), s: new THREE.Vector3(1, 1, 1) }));
/** Pose d'origine des voitures et du rail. */
const trainHome: { o: THREE.Object3D; p: THREE.Vector3; r: number; s: THREE.Vector3 }[] = [];

function bindToys(rt: StageRuntime): void {
  cubesGroup = putOnTapis(rt, 'cubes', [0, 0, 0]);
  train = putOnTapis(rt, 'train', [0, 0, 0]);
  if (!cubesGroup || !train) return;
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
  trainHome.length = 0;
  for (const o of train.children) trainHome.push({ o, p: o.position.clone(), r: o.rotation.y, s: o.scale.clone() });
  rail = train.getObjectByName('rail') ?? null;
  wagons[0] = train.getObjectByName('loco') ?? null;
  wagons[1] = train.getObjectByName('wagon1') ?? null;
  wagons[2] = train.getObjectByName('wagon2') ?? null;
  // Rail resserré autour de lui : sa patte atteint la locomotive.
  if (rail) {
    rail.scale.set(TR.r / 0.75, 1, TR.r / 0.75);
    rail.position.set(0, 0, TR.z);
  }
  rt.props.attach('xylophone', cubesGroup);
  xylo = rt.props.get('xylophone');
  sticksOnXylo(rt);
}

/** Les baguettes attendent sur le xylophone. */
function sticksOnXylo(rt: StageRuntime): void {
  if (!xylo || rt.props.get('baguette')?.parent === xylo) return;
  rt.props.attach('baguette', xylo, { pos: [-0.14, 0.095, 0.03], rot: [0, 0.15, -Math.PI / 2] });
  rt.props.attach('baguette2', xylo, { pos: [-0.1, 0.095, -0.05], rot: [0, -0.1, -Math.PI / 2] });
}

/** Cube i, à la fraction `v` du trajet tas → place de jeu (petits bonds décalés). */
function cubeHop(i: number, v: number): void {
  const st = cubeStates[i] as CubeState;
  const m = st.mesh;
  if (!m || !cubesGroup) return;
  if (st.inHand || m.parent !== cubesGroup) {
    cubesGroup.attach(m);
    st.inHand = false;
  }
  st.t0 = -1;
  cubeTarget(st.k, i, 0, cubeP, cubeQ);
  const u = clamp01(v * 1.75 - i * 0.15);
  tmp.set(st.homeP.x + L.tas[0], st.homeP.y, st.homeP.z + L.tas[2]);
  m.position.lerpVectors(tmp, cubeP, u);
  m.position.y += 0.3 * 4 * u * (1 - u);
  m.quaternion.slerpQuaternions(st.homeQ, cubeQ, u);
}

/** Met les cubes à leur place pour l'instant ct du clip de la tour. */
function updateTour(rt: StageRuntime, t: number): void {
  if (!cubesGroup) return;
  const hand = rt.rig.sockets.handL;
  for (let i = 0; i < 6; i++) {
    const st = cubeStates[i] as CubeState;
    const m = st.mesh;
    if (!m) continue;
    const k = st.k;
    const wantHand = k >= 0 && t >= T.prend(k) && t < T.pose(k);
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

/** Place la locomotive à l'angle `a` du circuit (0 = à sa gauche, π/2 = devant), les wagons derrière elle. */
function placeTrain(a: number): void {
  jeu.train = a;
  for (let i = 0; i < 3; i++) {
    const w = wagons[i];
    if (!w) continue;
    const b = a - i * TR.ecart;
    w.position.set(Math.cos(b) * TR.r, 0.02 + 0.004 * Math.sin(b * 40 + i), TR.z + Math.sin(b) * TR.r);
    w.rotation.y = -b - Math.PI / 2;
  }
}
/** Prochain angle ≡ `goal` en avançant depuis `from`. */
const devant = (from: number, goal: number): number => goal + Math.ceil((from - goal) / TAU - 1e-6) * TAU;

/** Angle de la locomotive pendant `jouer_train`. */
function trainAngle(t: number): number {
  const { a0, a1, elan, retour } = TRAIN_T;
  if (t < 1.6) return lerp(a0, a1, sine(t / 1.6));
  if (t < 2.8) return lerp(a1, a0, sine((t - 1.6) / 1.2));
  if (t < 4) return lerp(a0, a1, sine((t - 2.8) / 1.2));
  if (t < elan) return lerp(a1, a0, sine((t - 4) / 1));
  return a0 + TAU * smooth((t - elan) / (retour - elan));
}

function placeXylo(v: number): void {
  jeu.xylo = v;
  if (!xylo) return;
  const a = L.xyloRange;
  const b = L.xylo;
  xylo.position.set(lerp(a[0], b[0], v), 0.45 * 4 * v * (1 - v), lerp(a[2], b[2], v));
  xylo.rotation.set(0, lerp(a[3], b[3], v), 0);
}

/** Baguettes : chacune vise sa prochaine lame ; elles retombent pile sur les notes de la mélodie. */
const stickX = [-0.1, 0.1];
/** Xylophone un peu épaissi, que ses baguettes atteignent ; écart et hauteur des lames (centre de la boule posée). */
const XYLO_S = [1.1, 1.9, 1.05] as const;
const LAME = 0.09 * XYLO_S[0];
const LAME_Y = 0.17;
function updateSticks(rt: StageRuntime, t: number): void {
  const s = rt.rig.sockets;
  const bravo = Math.max(clk.rire, plateau(t, XYLO_T.bravo - 0.3, XYLO_T.bravo + 1.4, 0.35));
  for (let h = 0; h < 2; h++) {
    const obj = rt.props.get(h ? 'baguette2' : 'baguette');
    if (!obj) continue;
    let near = 9;
    let nx = stickX[h] as number;
    let past = -9;
    let px = nx;
    let next = 99;
    for (const n of XYLO_NOTES) {
      if (n[2] !== h) continue;
      const d = n[0] - t;
      const x = (n[1] - 2) * LAME;
      if (Math.abs(d) < Math.abs(near)) near = d;
      if (d >= 0 && d < next) {
        next = d;
        nx = x;
      }
      if (d < 0 && d > past) {
        past = d;
        px = x;
      }
    }
    const u = next > 90 ? 0 : smooth(-past / Math.max(0.05, -past + next));
    const x = lerp(past < -8 ? nx : px, nx, next > 90 ? 0 : u);
    const y = LAME_Y + 0.2 * smooth(Math.abs(near) / 0.22);
    const side = h ? 1 : -1;
    aim(rt, obj, h ? s.handL : s.handR, lerp(x, side * 0.7, bravo), lerp(y, 1.5, bravo), lerp(L.xylo[2], 0.5, bravo), 0.03, 0.22);
  }
  // Une note de musique s'envole de chaque lame frappée
  for (let i = 0; i < 5; i++) {
    let age = -1;
    for (const n of XYLO_NOTES) if (n[1] === i && t >= n[0]) age = t - n[0];
    placeNote(i, age, (i - 2) * 0.12, 0.22, 0.5, i < 2 ? -0.36 : 0.36);
  }
  for (const n of XYLO_NOTES) if (!clk.touche && passe(jouer_xylo, n[0])) emitAt(rt, 'etincelle', (n[1] - 2) * LAME, LAME_Y, 0.5, 1, 0.5);
}

/** Dans la patte (milieu des deux prises), repère de root. */
function pawsMid(rt: StageRuntime, out: THREE.Vector3): void {
  inRoot(rt, rt.rig.sockets.handL, out, hQ);
  inRoot(rt, rt.rig.sockets.handR, hP, hQ);
  out.add(hP).multiplyScalar(0.5);
}

/** Début du rangement : on note d'où part chaque jouet. */
function startRange(rt: StageRuntime): void {
  if (!cubesGroup) return;
  sticksOnXylo(rt);
  const order = [3, 2, 1, 0, 5, 4];
  for (let i = 0; i < RT.n; i++) {
    const mv = movers[i] as Mover;
    if (i < 6) {
      const st = cubeStates[order[i] as number] as CubeState;
      if (st.mesh && st.mesh.parent !== cubesGroup) cubesGroup.attach(st.mesh);
      st.inHand = false;
      mv.o = st.mesh;
    } else mv.o = i === 6 ? xylo : i < 10 ? (wagons[9 - i] ?? null) : rail;
    if (mv.o) {
      mv.p.copy(mv.o.position);
      mv.s.copy(mv.o.scale);
    }
  }
}

function updateRange(rt: StageRuntime, t: number): void {
  const lid = rt.parts.coffre_couvercle;
  const open = smooth((t - RT.ouvre) / 0.6) * (1 - smooth((t - RT.ferme - 0.4) / 0.45));
  if (lid) lid.rotation.x = -1.9 * open;
  pawsMid(rt, tmp2);
  tmp2.y -= 0.05;
  tmp2.z += 0.03;
  if (clk.rire > 0) {
    // Il rit les pattes écartées : le jouet reste dans la patte droite, il ne flotte pas entre les deux.
    inRoot(rt, rt.rig.sockets.handR, hP, hQ);
    hP.y -= 0.08;
    tmp2.lerp(hP, clk.rire);
  }
  for (let i = 0; i < RT.n; i++) {
    const mv = movers[i] as Mover;
    const o = mv.o;
    if (!o) continue;
    const u = t - (RT.debut + RT.pas * i);
    // Le rail et le xylophone se font petits pour tenir dans les pattes, puis dans le coffre.
    const petit = i === 10 ? 0.32 : i === 6 ? 0.75 : i > 6 ? 0.85 : 1;
    o.visible = u < RT.tombe;
    if (u <= 0) {
      o.position.copy(mv.p);
      o.scale.copy(mv.s);
    } else if (u < RT.lance) {
      const k = smooth(u / RT.prend);
      o.position.lerpVectors(mv.p, tmp2, k);
      o.position.y += 0.22 * 4 * k * (1 - k);
      o.scale.copy(mv.s).multiplyScalar(lerp(1, petit, k));
    } else if (u < RT.tombe) {
      const k = (u - RT.lance) / (RT.tombe - RT.lance);
      o.position.set(lerp(-0.3, L.coffre[0], k), lerp(0.48, L.coffre[1], k) + 0.32 * 4 * k * (1 - k), lerp(0.36, L.coffre[2], k));
      o.scale.copy(mv.s).multiplyScalar(petit * lerp(1, 0.8, k));
      o.rotation.y += rt.dt * 5;
    }
    if (passe(jouer_range, RT.debut + RT.pas * i + RT.tombe)) emitAt(rt, 'pouf', L.coffre[0], 0.5, L.coffre[2], 2, 0.45);
  }
  if (passe(jouer_range, RT.ferme + 0.85)) emitAt(rt, 'etincelle', L.coffre[0], 0.65, L.coffre[2], 6, 1);
}

/** Fraction de mise en place des jouets dans les clips `jouer_vers_*`. */
const change = (t: number): number => clamp01((t - CHANGE_T.from) / (CHANGE_T.to - CHANGE_T.from));

function updateToys(rt: StageRuntime): void {
  const c = clk.clip;
  const t = clk.t;
  if (clk.changed) {
    jeu.cubes0 = jeu.cubes;
    jeu.xylo0 = jeu.xylo;
    jeu.train0 = jeu.train;
  }
  const vers = c === jouer_vers_tour ? 0 : c === jouer_vers_train ? 1 : c === jouer_vers_xylo ? 2 : -1;
  if (vers >= 0) {
    const u = change(t);
    if (vers !== 2 || u < 0.9) sticksOnXylo(rt);
    placeXylo(lerp(jeu.xylo0, vers === 2 ? 1 : 0, smooth(u)));
    placeTrain(lerp(jeu.train0, devant(jeu.train0, vers === 1 ? TRAIN_T.a0 : GARE), sine(u)));
    jeu.cubes = lerp(jeu.cubes0, vers === 0 ? 1 : 0, u);
    for (let i = 0; i < 6; i++) cubeHop(i, jeu.cubes);
    hideNotesNow();
  } else if (c === jouer_tour) {
    jeu.cubes = 1;
    updateTour(rt, t);
  } else if (c === jouer_train) {
    placeTrain(trainAngle(t));
    // Petits nuages de vapeur quand il roule tout seul
    jeu.puff += rt.dt;
    if (t > TRAIN_T.elan && t < TRAIN_T.retour - 0.6 && jeu.puff > 0.32) {
      jeu.puff = 0;
      const w = wagons[0];
      if (w) emitAt(rt, 'vapeur', w.position.x, 0.36, w.position.z, 1, 1);
    }
  } else if (c === jouer_xylo) {
    placeXylo(1);
    updateSticks(rt, t);
  }
}
function hideNotesNow(): void {
  for (const m of notes ?? []) m.visible = false;
}

/** Jouets sortis, chacun à sa place d'attente (à l'arrivée, ou si l'horloge recule après le rangement). */
function sortToys(rt: StageRuntime): void {
  for (const st of cubeStates) if (st.mesh) st.mesh.visible = true;
  for (const h of trainHome) h.o.visible = true;
  if (rail) rail.scale.set(TR.r / 0.75, 1, TR.r / 0.75);
  if (rail) rail.position.set(0, 0, TR.z);
  for (const w of wagons) w?.scale.setScalar(TR.taille);
  for (const st of cubeStates) st.mesh?.scale.setScalar(1);
  if (xylo) {
    xylo.visible = true;
    xylo.scale.set(XYLO_S[0], XYLO_S[1], XYLO_S[2]);
  }
  jeu.range = -1;
  jeu.cubes = jeu.cubes0 = 0;
  jeu.train0 = GARE;
  jeu.xylo0 = 0;
  jeu.puff = 0;
  placeXylo(0);
  placeTrain(GARE);
  for (let i = 0; i < 6; i++) cubeHop(i, 0);
  sticksOnXylo(rt);
}

function resetToys(rt: StageRuntime): void {
  const g = rt.props.get('cubes');
  for (const st of cubeStates) {
    const m = st.mesh;
    if (!m) continue;
    if (g && m.parent !== g) g.add(m);
    m.position.copy(st.homeP);
    m.quaternion.copy(st.homeQ);
    m.scale.setScalar(1);
    m.visible = true;
    st.inHand = false;
    st.t0 = -1;
  }
  for (const h of trainHome) {
    h.o.position.copy(h.p);
    h.o.rotation.set(0, h.r, 0);
    h.o.scale.copy(h.s);
    h.o.visible = true;
  }
  trainHome.length = 0;
  for (const mv of movers) mv.o = null;
  cubesGroup = train = xylo = rail = null;
}

const TOYS = ['baguette', 'baguette2', 'xylophone', 'train', 'cubes'] as const;
/** On range dans la fin du créneau : 5 % d'un créneau d'une heure = 3 minutes. */
const RANGE_FROM = 0.95;
/** Horloge rallumée tout à la fin du créneau : plus le temps de ranger, c'est déjà fait. */
const RANGE_FAIT = 0.985;

const jouer: Stage = {
  program: devFrom([
    { clip: jouer_vers_tour },
    { clip: jouer_tour },
    { clip: jouer_tour },
    { clip: jouer_vers_train },
    { clip: jouer_train, secs: TRAIN_T.duree * 3 },
    { clip: jouer_vers_xylo },
    { clip: jouer_xylo, secs: XYLO_T.duree * 4 },
  ]),
  enter(rt) {
    bindTapis(rt);
    bindToys(rt);
    showNotes(rt);
    sortToys(rt);
    debutHorloge();
    if (rt.progress >= RANGE_FAIT) {
      startRange(rt);
      jeu.range = RT.duree;
      updateRange(rt, RT.duree);
    }
  },
  update(rt) {
    tick(rt);
    if (rt.progress >= RANGE_FROM) {
      // Le rangement prend la main sur le programme.
      const reprend = !clk.touche && clk.rire > 0;
      if (jeu.range < 0) {
        jeu.range = 0;
        hideNotesNow();
        startRange(rt);
      } else jeu.range += rt.dt;
      const want = jeu.range < RT.duree ? jouer_range : jouer_fini;
      if (clk.touche) {
        // On l'a touché : il rit, et les jouets continuent de sauter dans le coffre.
        clk.clip = want;
        clk.t = want === jouer_range ? jeu.range : 0;
        clk.prev = clk.t - rt.dt;
        updateRange(rt, want === jouer_range ? jeu.range : RT.duree);
        return;
      }
      if (clk.clip !== want) {
        rt.animator.play(want, { fade: reprend || jeu.range === 0 || want === jouer_fini ? 0.35 : 0, time: want === jouer_range ? jeu.range : 0 });
        tick(rt);
      }
      if (want === jouer_range) jeu.range = clk.t;
      updateRange(rt, want === jouer_range ? clk.t : RT.duree);
      return;
    }
    if (jeu.range >= 0) {
      // L'horloge a été reculée : on ressort les jouets.
      sortToys(rt);
      if (rt.parts.coffre_couvercle) rt.parts.coffre_couvercle.rotation.x = 0;
      rt.animator.play(jouer_vers_tour);
      tick(rt);
    }
    updateToys(rt);
  },
  exit(rt) {
    resetToys(rt);
    hideNotes();
    for (const n of TOYS) rt.props.returnHome(n);
    if (rt.parts.coffre_couvercle) rt.parts.coffre_couvercle.rotation.x = 0;
    tapis = null;
  },
};

// ───────────────────────────── LIRE ─────────────────────────────

const livre = {
  spread: 0,
  turning: false,
  lus: 0,
  /** Clip interrompu par un toucher, et l'instant où il reprendra. */
  avant: null as ClipDef | null,
  avantT: 0,
  /** Fondu de la pose du livre après un changement de clip en cours de geste (s, ≥ FONDU : fini). */
  fondu: 9,
};
const FONDU = 0.3;
/** Une étoile et un cœur sur les deux plats du livre : même fermé, on reconnaît un livre d'images. */
let decors: THREE.Mesh[] | null = null;
function decorerLivre(o: THREE.Object3D): void {
  if (!decors) {
    decors = [starShape(0.085, 0.04), heartShape(0.095)].map((f, i) => {
      const mb = new LowBuilder();
      mb.extrude(f, 0.006, i ? '#FFF3DC' : '#FFD25A', { rot: [0, Math.PI, 0] });
      const m = mb.mesh(propMaterial(), `livre_decor${i}`);
      m.position.set(i ? -0.138 : 0.138, i ? 0.17 : 0.165, -0.016);
      return m;
    });
  }
  o.getObjectByName('livreD')?.add(decors[0] as THREE.Mesh);
  o.getObjectByName('livreG')?.add(decors[1] as THREE.Mesh);
}
const book = new Float32Array(6);
const bookDe = new Float32Array(6);

/** Pose du livre à l'instant t (interpolée entre deux repères, même courbe que les pattes). */
function sampleBook(keys: readonly BookKey[], t: number): void {
  let i = 0;
  while (i < keys.length - 1 && (keys[i + 1] as BookKey)[0] <= t) i++;
  const a = keys[i] as BookKey;
  const b = keys[Math.min(i + 1, keys.length - 1)] as BookKey;
  const u = b[0] > a[0] ? sine((t - a[0]) / (b[0] - a[0])) : 0;
  for (let k = 0; k < 6; k++) book[k] = lerp(a[k + 1] as number, b[k + 1] as number, u);
}

/**
 * Il lit dans le fauteuil : un livre par boucle du programme (≈ 85 s), pages tournées pour de vrai, images
 * montrées du doigt ; à la fin il le serre contre lui et en prend un autre, d'une autre couleur.
 */
const lire: Stage = {
  program: devFrom([
    { clip: lire_ouvre },
    { clip: lire_page },
    { clip: lire_etonne },
    { clip: lire_page },
    { clip: lire_montre },
    { clip: lire_page },
    { clip: lire_rit },
    { clip: lire_page },
    { clip: lire_montre },
    { clip: lire_page },
    { clip: lire_fin },
  ]),
  enter(rt) {
    livre.spread = rt.props.book.spread;
    livre.turning = false;
    livre.lus = 0;
    livre.avant = null;
    livre.fondu = 9;
    debutHorloge();
    rt.props.attach('livre', rt.rig.root);
    decorerLivre(rt.props.book.object);
  },
  update(rt) {
    const a = rt.animator;
    if (clk.clip && estRire(a.currentClip)) {
      // On l'a touché : il rit avec son livre dans les pattes, puis reprend sa lecture où il en était.
      const pg = LIRE_LIVRE.get(clk.clip)?.page;
      livre.avant = clk.clip;
      livre.avantT = pg && clk.t > pg[0] && clk.t < pg[1] ? pg[1] : clk.t;
      a.play(lire_rit, { time: LIRE_RIT.from, fade: 0.2 });
      bookDe.set(book);
      livre.fondu = 0;
      tick(rt);
    } else if (livre.avant && (a.currentClip !== lire_rit || a.clipTime < LIRE_RIT.from)) {
      const c = livre.avant;
      livre.avant = null;
      if (a.currentClip === c) a.play(c, { time: livre.avantT, fade: 0.3 });
      bookDe.set(book);
      livre.fondu = 0;
      tick(rt);
      clk.changed = false;
    } else tick(rt);
    const b = rt.props.book;
    const o = b.object;
    const t = clk.t;
    if (clk.changed && clk.clip === lire_ouvre) {
      if (livre.lus > 0) {
        b.setCover(livre.lus);
        emitAt(rt, 'etincelle', 0, 0.6, 0.4, 5, 0.7);
      }
      livre.lus++;
    }
    const track = clk.clip ? LIRE_LIVRE.get(clk.clip) : undefined;
    if (!track) return;
    sampleBook(track.keys, t);
    if (livre.fondu < FONDU) {
      livre.fondu += rt.dt;
      const e = smooth(livre.fondu / FONDU);
      for (let k = 0; k < 6; k++) book[k] = lerp(bookDe[k] as number, book[k] as number, e);
    }
    let y = book[1] as number;
    let rx = book[3] as number;
    if (clk.clip === lire_rit) {
      const g = plateau(t, LIRE_RIT.from, LIRE_RIT.to, 0.3);
      y += 0.012 * g * Math.sin((t - LIRE_RIT.from) * TAU * 5);
      rx += 0.03 * g * Math.sin((t - LIRE_RIT.from) * TAU * 5 + 0.8);
    }
    o.position.set(book[0] as number, y, book[2] as number);
    o.rotation.set(rx, book[4] as number, 0);
    b.setOpen(book[5] as number);
    // La page suit la patte
    const pg = track.page;
    if (pg && t >= pg[0] && t < pg[1]) {
      b.setTurn(sine((t - pg[0]) / (pg[1] - pg[0])));
      livre.turning = true;
    } else if (livre.turning) {
      b.setTurn(1);
      livre.turning = false;
    }
  },
  exit(rt) {
    const b = rt.props.book;
    b.setTurn(0);
    rt.props.returnHome('livre');
    b.setSpread(livre.spread);
    b.setCover(0);
    for (const d of decors ?? []) d.removeFromParent();
    livre.turning = false;
  },
};

// ───────────────────────────── JOUER DEHORS : la balançoire ─────────────────────────────

const SWING_AMP = 0.38;
/** Écartement des cordes : sa grosse tête passe entre elles (0,27 → 0,40 de chaque côté). */
const CORDES = 0.4 / 0.27;

/** Il est attaché au siège ; jambes et buste donnent l'élan (clip calé sur le balancement). */
const balancoire: Stage = {
  program: [{ clip: dehors_balance, secs: 1e9 }],
  enter(rt) {
    const corps = rt.parts.balancoire?.getObjectByName('balancoire_corps');
    if (corps) corps.scale.x = CORDES;
  },
  update(rt) {
    const pivot = rt.parts.balancoire;
    if (!pivot) return;
    const P = BAL_T.periode;
    const D = P * BAL_T.n;
    const t = rt.t % D;
    // Après une réaction au toucher, le clip repart de zéro : on le recale sur le balancement.
    const a = rt.animator;
    if (a.currentClip === dehors_balance && Math.abs(a.clipTime - t) > 0.12 && Math.abs(a.clipTime - t) < D - 0.12) a.play(dehors_balance, { time: t, fade: 0.3 });
    // Élan en 4 s, puis 30 s de grand balancement et une dizaine de secondes plus calmes.
    const calme = plateau(t, BAL_T.calme - P / 2, D - P, P);
    pivot.rotation.x = SWING_AMP * Math.min(1, rt.t / 4) * (1 - 0.55 * calme) * Math.sin((t * TAU) / P);
  },
  exit(rt) {
    const pivot = rt.parts.balancoire;
    if (!pivot) return;
    pivot.rotation.x = 0;
    const corps = pivot.getObjectByName('balancoire_corps');
    if (corps) corps.scale.x = 1;
  },
};

// ───────────────────────────── JOUER DEHORS : le potager ─────────────────────────────

const N_GOUTTES = 18;
let gouttes: THREE.InstancedMesh | null = null;
const dummy = new THREE.Object3D();
function gouttesMesh(): THREE.InstancedMesh {
  if (gouttes) return gouttes;
  const g = new THREE.IcosahedronGeometry(0.02, 0);
  g.scale(1, 1.9, 1);
  gouttes = new THREE.InstancedMesh(g, basic('#6FC3F0'), N_GOUTTES);
  gouttes.name = 'gouttes';
  gouttes.frustumCulled = false;
  gouttes.visible = false;
  return gouttes;
}
const arrQ = new THREE.Quaternion();
const carQ = new THREE.Quaternion();
const G0 = [0, 0, 0] as const;
/** On tient la carotte par ses fanes. */
const FANES = [0, 0.07, 0] as const;
const bec = new THREE.Vector3();
const cSol = [0, 0, 0];

function placePotager(rt: StageRuntime): void {
  const can = rt.props.get('arrosoir');
  const car = rt.props.get('carotte');
  const g = gouttesMesh();
  const hand = rt.rig.sockets.handR;
  const c = clk.clip;
  const t = clk.t;
  // ── Arrosoir
  let k = 0;
  let verse = 0;
  if (c === jardin_arrose) {
    k = plateau(t, ARROSE_T.prend, ARROSE_T.pose - 0.1, 0.25);
    verse = plateau(t, ARROSE_T.verse - 0.3, ARROSE_T.stop, 0.45) * (1 - clk.rire);
  }
  if (can) {
    eTmp.set(0, lerp(POTAGER_L.arrosoirCap, -0.55, k), -0.62 * verse + 0.05 * Math.sin(t * 4) * verse);
    arrQ.setFromEuler(eTmp);
    carry(rt, can, hand, k, POTAGER_L.arrosoir, G0, arrQ);
  }
  // ── Eau : gouttes en parabole depuis la pomme de l'arrosoir
  g.visible = verse > 0.6;
  if (g.visible && can) {
    inRoot(rt, hand, hP, hQ);
    bec.set(0.31, -0.065, 0).applyQuaternion(arrQ).add(hP);
    const chute = Math.sqrt(Math.max(0.02, bec.y - 0.22) / 2.2) + 0.08;
    for (let i = 0; i < N_GOUTTES; i++) {
      const u = (t * 1.9 + ((i * 7) % N_GOUTTES) / N_GOUTTES) % 1;
      const a = i * 2.4;
      const s = u * chute;
      const cx = Math.cos(a);
      const cz = Math.sin(a);
      dummy.position.set(bec.x + 0.03 * cx + (0.3 + 0.55 * cx) * s, bec.y + 0.35 * s - 2.2 * s * s, bec.z + 0.03 * cz + (0.5 + 0.55 * cz) * s);
      dummy.scale.setScalar(0.7 + 0.5 * u);
      dummy.updateMatrix();
      g.setMatrixAt(i, dummy.matrix);
    }
    g.instanceMatrix.needsUpdate = true;
  }
  // ── Carotte
  if (!car) return;
  const C = POTAGER_L.carotte;
  cSol[0] = C[0];
  cSol[1] = C[1];
  cSol[2] = C[2];
  let kc = 0;
  let pench = 0;
  if (c === jardin_carotte) {
    for (const s of CAROTTE_T.tire) {
      // Elle monte avec les pattes, puis redescend… sauf la dernière fois
      const e = plateau(t, s, s === CAROTTE_T.tire[2] ? CAROTTE_T.pop + 1 : s + CAROTTE_T.effort, 0.35);
      cSol[1] = (cSol[1] as number) + 0.13 * e * (t < CAROTTE_T.pop + 1 ? 1 : 0);
      pench += 0.1 * e * Math.sin(t * 30);
    }
    if (t >= CAROTTE_T.pop - 0.05) kc = t < CAROTTE_T.plante ? smooth((t - CAROTTE_T.pop + 0.05) / 0.12) : 1 - smooth((t - CAROTTE_T.plante) / 0.3);
    if (kc > 0) pench = kc * 0.22 * Math.sin((t - CAROTTE_T.pop) * 5);
    if (passe(jardin_carotte, CAROTTE_T.pop)) {
      emitAt(rt, 'pouf', C[0], 0.3, C[2], 4, 0.5);
      // (derrière la tête, de chaque côté : elles ne cachent pas sa surprise)
      emitAt(rt, 'etincelle', C[0] - 0.5, 0.85, C[2] - 0.75, 4, 1.2);
      emitAt(rt, 'etincelle', C[0] + 0.5, 0.85, C[2] - 0.75, 4, 1.2);
    }
    if (passe(jardin_carotte, CAROTTE_T.plante + 0.25)) emitAt(rt, 'pouf', C[0], 0.28, C[2], 2, 0.35);
  } else if (c === jardin_arrose) pench = 0.12 * verse * Math.sin(t * 5);
  eTmp.set(0, 0.3, pench);
  carQ.setFromEuler(eTmp);
  carry(rt, car, hand, kc, cSol, FANES, carQ);
}

const potager: Stage = {
  program: devFrom([{ clip: jardin_arrose }, { clip: jardin_carotte }, idle('stand', 4), { clip: libre_coucou }]),
  enter(rt) {
    debutHorloge();
    rt.rig.root.updateMatrixWorld(true);
    rt.props.attach('arrosoir', rt.rig.root);
    rt.props.attach('carotte', rt.rig.root);
    rt.rig.root.add(gouttesMesh());
    placePotager(rt);
  },
  update(rt) {
    tick(rt);
    placePotager(rt);
  },
  exit(rt) {
    rt.props.returnHome('arrosoir');
    rt.props.returnHome('carotte');
    if (gouttes) {
      gouttes.visible = false;
      gouttes.removeFromParent();
    }
  },
};

// ───────────────────────────── JOUER DEHORS : le bac à sable ─────────────────────────────

interface Sable {
  seau: THREE.Object3D;
  /** Sable dans le seau (monte à chaque pelletée). */
  plein: THREE.Object3D;
  pelle: THREE.Object3D;
  /** Petite motte sur la pelle. */
  motte: THREE.Object3D;
  pate: THREE.Object3D;
}
let sable: Sable | null = null;
const SAND = '#E2BF6E';
const SAND2 = '#EBD08F';
function sableMeshes(): Sable {
  if (sable) return sable;
  const mat = propMaterial();
  const H = SABLE_L.h;
  const b = new LowBuilder();
  // Seau bleu (le rouge du décor est fixe) : paroi, fond, anse
  b.lathe([[0.078, 0], [0.105, H], [0.115, H], [0.115, H - 0.02], [0.088, 0]], '#4F8FDB', {}, 16);
  b.disc(0.086, '#4F8FDB', { pos: [0, 0.004, 0] }, 16);
  b.cylinder(0.108, 0.106, 0.025, '#F6D04D', { pos: [0, H * 0.72, 0] }, 16);
  const seau = b.mesh(mat, 'jeu_seau');
  const p = new LowBuilder();
  p.dome(0.096, SAND2, { scale: [1, 0.4, 1] }, 14, 4);
  const plein = p.mesh(mat, 'jeu_sable_seau');
  seau.add(plein);
  const s = new LowBuilder();
  s.cylinder(0.014, 0.014, 0.17, '#F6D04D', { pos: [0, 0.085, 0] }, 8);
  s.sphere(0.024, '#E8574B', { pos: [0, 0, 0] }, 8, 6);
  s.roundedBox(0.09, 0.11, 0.022, 0.01, '#F6D04D', { pos: [0, 0.215, 0] });
  const pelle = s.mesh(mat, 'jeu_pelle');
  const m = new LowBuilder();
  m.sphere(0.05, SAND2, { scale: [1, 1, 0.8] }, 10, 7);
  const motte = m.mesh(mat, 'jeu_motte');
  motte.position.set(0, 0.22, 0.03);
  pelle.add(motte);
  const c = new LowBuilder();
  c.cylinder(0.084, 0.112, H, SAND, { pos: [0, H / 2, 0] }, 14);
  c.cylinder(0.088, 0.088, 0.012, SAND2, { pos: [0, H, 0] }, 14);
  c.sphere(0.018, '#E98AA0', { pos: [0, H * 0.55, 0.1], scale: [1, 1, 0.5] }, 8, 5);
  c.sphere(0.014, '#FFFFFF', { pos: [-0.05, H * 0.5, 0.087], scale: [1, 1, 0.5] }, 8, 5);
  c.sphere(0.014, '#FFFFFF', { pos: [0.05, H * 0.5, 0.087], scale: [1, 1, 0.5] }, 8, 5);
  const pate = c.mesh(mat, 'jeu_pate');
  sable = { seau, plein, pelle, motte, pate };
  return sable;
}

const Z = SABLE_T;
function placeSable(rt: StageRuntime): void {
  const o = sableMeshes();
  // Hors du clip (réaction, repos) : seau debout devant lui, pelle plantée dans le tas.
  const t = clk.clip === sable_pate ? clk.t : 0;
  const hand = rt.rig.sockets.handR;
  const P = SABLE_L.pate;
  const H = SABLE_L.h;
  // ── Pelle : plantée, ou dans la patte droite
  let charge = 0;
  if (t >= Z.prendPelle && t < Z.posePelle) {
    // Pointe visée : le tas quand il creuse, le dessus du seau quand il verse
    let v = 0;
    for (const s of Z.pelletees) {
      v = Math.max(v, plateau(t, s + Z.charge + 0.15, s + 1.72, 0.42));
      charge = Math.max(charge, plateau(t, s + Z.charge, s + Z.vide + 0.05, 0.16));
    }
    v = Math.max(v, plateau(t, 6.5, 8.0, 0.4));
    let tape = 0;
    for (const s of Z.tape) tape = Math.max(tape, 1 - smooth(Math.abs(t - s) / 0.18));
    const S = SABLE_L.tas;
    const Q = SABLE_L.pellePointe;
    const plant = 1 - plateau(t, Z.prendPelle + 0.1, Z.posePelle - 0.35, 0.3);
    const haut = t > 6.5 ? H + 0.1 - 0.08 * tape : H + 0.09;
    aim(
      rt, o.pelle, hand,
      lerp(lerp(S[0], P[0], v), Q[0], plant),
      lerp(lerp(S[1], haut, v), Q[1], plant),
      lerp(lerp(S[2], P[2], v), Q[2], plant),
      0.02,
    );
  } else {
    if (o.pelle.parent !== rt.rig.root) rt.rig.root.add(o.pelle);
    const a = SABLE_L.pelleManche;
    const b = SABLE_L.pellePointe;
    hD.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    o.pelle.position.set(a[0], a[1], a[2]);
    o.pelle.quaternion.setFromUnitVectors(eAxisY, hD);
  }
  o.motte.scale.setScalar(Math.max(0.001, charge));
  // ── Sable dans le seau : une pelletée de plus à chaque fois
  let plein = 0;
  for (const s of Z.pelletees) plein += smooth((t - s - Z.vide) / 0.2) / 3;
  const envers = sine((t - Z.retourne[0]) / (Z.retourne[1] - Z.retourne[0]));
  o.plein.visible = plein > 0 && envers < 0.9;
  o.plein.position.y = lerp(0.02, H - 0.012, plein);
  o.plein.scale.setScalar(lerp(0.8, 1, plein));
  // ── Seau : retourné d'un tour de pattes, soulevé, posé de côté, repris
  const leve = sine((t - Z.leve[0]) / (Z.leve[1] - Z.leve[0]));
  const cote = sine((t - Z.leve[1] - 0.05) / (Z.cote - Z.leve[1] - 0.05));
  const retour = sine((t - Z.reprend) / (Z.duree - Z.reprend - 0.3));
  const saut = 0.24 * Math.sin(Math.PI * envers);
  const C = SABLE_L.seauCote;
  const ang = Math.PI * envers * (1 - retour);
  let y = saut + 0.24 * leve * (1 - cote);
  if (retour > 0) y += 0.25 * Math.sin(Math.PI * retour);
  const d = cote * (1 - retour);
  // Origine au fond du seau : à l'envers, le fond est en haut
  o.seau.position.set(lerp(P[0], C[0], d), y + (H / 2) * (1 - Math.cos(ang)), lerp(P[2], C[2], d) - (H / 2) * Math.sin(ang));
  o.seau.rotation.set(ang, 0, 0);
  // ── Pâté : né sous le seau, puis splatch !
  const splat = smooth((t - Z.splat + 0.04) / 0.14);
  const fond = smooth((t - Z.reprend + 0.4) / 0.7);
  o.pate.visible = t > Z.leve[0] + 0.05 && fond < 1;
  const wob = leve > 0 && t < Z.leve[1] + 0.6 ? 0.05 * Math.sin((t - Z.leve[1]) * 24) * (1 - smooth((t - Z.leve[1]) / 0.6)) : 0;
  // (un peu plus fin tant que le seau le coiffe : il ne passe pas à travers le plastique)
  const fin = lerp(0.86, 1, smooth((t - Z.leve[0] - 0.35) / 0.35));
  o.pate.scale.set(fin * (1 + 0.55 * splat) * (1 - 0.6 * fond) - wob, fin * fin * lerp(1, 0.16, splat) * (1 - 0.9 * fond) + wob, fin * (1 + 0.4 * splat) * (1 - 0.6 * fond) - wob);
  o.pate.position.set(P[0], 0, P[2]);
  if (passe(sable_pate, Z.leve[1] + 0.1)) {
    emitAt(rt, 'etincelle', -0.26, 0.12, P[2] + 0.14, 4, 0.9);
    emitAt(rt, 'etincelle', 0.26, 0.12, P[2] + 0.14, 4, 0.9);
  }
  if (passe(sable_pate, Z.splat)) emitAt(rt, 'pouf', 0, 0.1, P[2] + 0.1, 4, 0.5);
}

const bacASable: Stage = {
  program: [{ clip: sable_pate, secs: SABLE_T.duree }, { clip: onPosture(libre_coucou, 'sitFloor') }],
  enter(rt) {
    debutHorloge();
    const o = sableMeshes();
    rt.rig.root.add(o.seau, o.pelle, o.pate);
    rt.rig.root.updateMatrixWorld(true);
    placeSable(rt);
  },
  update(rt) {
    tick(rt);
    placeSable(rt);
  },
  exit() {
    if (!sable) return;
    sable.seau.removeFromParent();
    sable.pelle.removeFromParent();
    sable.pate.removeFromParent();
  },
};

/** Le coin du jardin change tous les quarts d'heure (scene/staging.ts). */
const jouer_dehors = (ctx: StageContext): Stage =>
  ctx.target.anchor === 'jar.potager' ? potager : ctx.target.anchor === 'jar.bac_sable' ? bacASable : balancoire;

// ───────────────────────────── TEMPS LIBRE ─────────────────────────────

function libreStage(p: Posture): Stage {
  const fredonne = onPosture(libre_fredonne, p);
  const program: ProgramItem[] = [
    { clip: fredonne, secs: 16 },
    once(libre_fenetre, p),
    idle(p, 4),
    once(libre_coucou, p),
    { clip: fredonne, secs: 8 },
    once(libre_oreille, p),
    idle(p, 4),
  ];
  return {
    program: devFrom(program),
    enter(rt) {
      debutHorloge();
      showNotes(rt);
    },
    update(rt) {
      tick(rt);
      // Une note toutes les 0,8 s, tantôt à gauche, tantôt à droite de sa tête
      const on = clk.clip === fredonne && !clk.touche;
      for (let i = 0; i < 5; i++) {
        const t = clk.t - 0.4 - i * 0.8;
        const age = t < 0 ? -1 : t % 4;
        const cote = i % 2 ? 1 : -1;
        placeNote(i, on ? age : -1, cote * 0.42, 0.75, 0.2, cote * 0.12);
      }
    },
    exit() {
      hideNotes();
    },
  };
}
const LIBRE = new Map<Posture, Stage>();
const temps_libre = (ctx: StageContext): Stage => {
  let s = LIBRE.get(ctx.posture);
  if (!s) LIBRE.set(ctx.posture, (s = libreStage(ctx.posture)));
  return s;
};

/** Salon et jardin : jouer, lire, temps libre, jouer dehors. */
export const STAGES_JEUX: StageTable = { jouer, jouer_dehors, lire, temps_libre };
