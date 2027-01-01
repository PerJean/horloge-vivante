import * as THREE from 'three';
import type { Animator } from '../../anim/Animator';
import { CLIPS } from '../../anim/clips';
import {
  ADMIRE_MAMAN,
  BALLON_PIED,
  BALLON_T,
  BALLON_TURN,
  CIERGE_T,
  CLASSE_T,
  CRAYON_L,
  DESSIN_T,
  MARELLE_T,
  TAPER_L,
  TOBOGGAN_T,
  ballon_copain,
  ballon_droite,
  ballon_gauche,
  ballon_victoire,
  cantine_bavarde,
  cantine_ecoute,
  cantine_mange,
  cantine_raconte,
  cantine_rit,
  cierge_admire,
  cierge_allume,
  classe_ecoute,
  classe_ecrit,
  classe_leve_main,
  classe_montre,
  classe_regarde,
  classe_rit,
  eco_applaudit,
  eco_bretelles,
  eco_coucou,
  eco_coucouG,
  eco_sautille,
  eglise_blotti,
  eglise_chante,
  eglise_ecoute,
  eglise_main,
  eglise_mamanBlotti,
  eglise_mamanMain,
  maitresse_accueil,
  maitresse_coucou,
  maitresse_interroge,
  maitresse_montre,
  maman_cierge,
  marelle,
  toboggan,
} from '../../anim/clips/dehors';
import { POSES } from '../../anim/poses';
import type { ClipDef } from '../../anim/types';
import type { CritterRig } from '../../characters/rig';
import type { V3 } from '../contracts';
import { MeshBuilder } from '../MeshBuilder';
import { vertexBasic, vertexToon } from '../materials';
import { ALTAR } from '../village/Church';
import {
  BOARD,
  CANDLE_STAND,
  CHURCH,
  CHURCH_ANCHORS_LOCAL,
  CHURCH_SITE,
  HOPSCOTCH,
  SCHOOL,
  SCHOOL_ANCHORS_LOCAL,
  SCHOOL_SHOTS_LOCAL,
  SCHOOL_SITE,
  SLIDE,
  anchorToWorld,
  toWorld,
  type LocalAnchor,
  type LocalShot,
  type Site,
} from '../village/layout';
import type { CastId, ExtraSpec, ProgramItem, Stage, StageRuntime, StageTable } from './types';

/**
 * ÉCOLE et ÉGLISE : arrivée dans la cour, classe, récré, sortie, cantine, messe du dimanche, lumignon.
 *
 * Le lapin reste sur son ancre ; les autres personnages (une souris, un renard, une maîtresse, Papa, Maman :
 * un seul exemplaire de chacun) sont placés près des ancres du village. Certains vivent leur propre boucle
 * (programme de l'ExtraSpec), d'autres sont « tenus » par la mise en scène : à chaque image, update() regarde
 * le clip du lapin et fait jouer au partenaire le clip qui lui répond, CALÉ sur le temps du lapin (le renard
 * tire quand le lapin vient de tirer, Maman chante avec lui, la maîtresse se tourne quand il lève la main).
 * Le ballon, la souris de la marelle et le renard du toboggan sont déplacés d'après le temps de LEUR clip :
 * une capture figée (?clipTime=) montre donc une scène cohérente.
 *
 * Aucune allocation par image : vecteurs de travail créés ici, poignées des personnages gardées à l'entrée.
 * exit() remet le décor en place (ballon, lumignon, crayons, cierge fin, tenues et regards des personnages).
 */

// ───────────────────────────── Repères du village (monde), calculés une fois ─────────────────────────────

interface Place {
  pos: V3;
  rotY: number;
}

const schoolAnchor = (id: string): LocalAnchor => SCHOOL_ANCHORS_LOCAL[id] as LocalAnchor;
const churchAnchor = (id: string): LocalAnchor => CHURCH_ANCHORS_LOCAL[id] as LocalAnchor;

/** Ancre du village en monde (éventuellement décalée en repère local du bâtiment, et tournée). */
function placeAt(site: Readonly<Site>, a: LocalAnchor, dx = 0, dz = 0, drot = 0): Place {
  const w = anchorToWorld(site, { ...a, pos: [a.pos[0] + dx, a.pos[1], a.pos[2] + dz] });
  return { pos: w.pos, rotY: w.rotY + drot };
}
/** Point local d'un bâtiment, cap local → monde. */
function placeLocal(site: Readonly<Site>, p: V3, rotLocal: number): Place {
  return { pos: toWorld(site, p), rotY: rotLocal + site.rotY };
}
const v3 = (p: V3): THREE.Vector3 => new THREE.Vector3(p[0], p[1], p[2]);

const S = SCHOOL_SITE;
const C = CHURCH_SITE;
const COUR = schoolAnchor('eco.cour');

/**
 * Où se tiennent les autres personnages, phase par phase (monde). Exporté pour les tests : chaque place
 * est rattachée à l'ancre du village dont elle est proche (`near`).
 */
export const DEHORS_PLACES = {
  // Cour, arrivée et sortie : les copains de part et d'autre du lapin, À SA HAUTEUR (pas devant lui : ils lui
  // tourneraient le dos pour le regarder), presque face caméra ; la maîtresse en retrait, côté portail.
  cour_souris: { ...placeLocal(S, [-2.3, 0, 4.45], 0.15), near: 'eco.cour_copain1' },
  cour_renard: { ...placeLocal(S, [0.15, 0, 4.5], -0.7), near: 'eco.cour_copain2' },
  cour_maitresse: { ...placeLocal(S, [1.45, 0, 3.85], -0.6), near: 'eco.cour_copain2' },
  // Récré : partenaire du ballon à la hauteur du lapin (~1,6 u) ; tous deux tournés l'un vers l'autre en V
  // ouvert vers la caméra : on voit leurs visages et le ballon roule entre eux, au premier plan.
  foot_renard: { ...placeLocal(S, [0.55, 0, 4.9], -0.6), near: 'eco.cour_copain2' },
  foot_souris: { ...placeLocal(S, [-2.55, 0, 4.9], 0.6), near: 'eco.cour_copain1' },
  marelle_souris: { ...placeAt(S, schoolAnchor('eco.marelle')), near: 'eco.marelle' },
  toboggan_renard: { ...placeAt(S, schoolAnchor('eco.toboggan')), near: 'eco.toboggan' },
  // Classe : pupitres voisins (rang de devant), maîtresse au bout du tableau.
  classe_souris: { ...placeAt(S, schoolAnchor('eco.copain4')), near: 'eco.copain4' },
  classe_renard: { ...placeAt(S, schoolAnchor('eco.copain2')), near: 'eco.copain2' },
  classe_maitresse: { ...placeAt(S, schoolAnchor('eco.maitresse')), near: 'eco.maitresse' },
  // Cantine : de part et d'autre du lapin sur le banc.
  cantine_souris: { ...placeAt(S, schoolAnchor('eco.cantine_copain1')), near: 'eco.cantine_copain1' },
  cantine_renard: { ...placeAt(S, schoolAnchor('eco.cantine_copain2')), near: 'eco.cantine_copain2' },
  // Église : la famille sur son banc ; aux cierges, Maman à côté, Papa reste sur le banc.
  banc_papa: { ...placeAt(C, churchAnchor('egl.papa')), near: 'egl.papa' },
  banc_maman: { ...placeAt(C, churchAnchor('egl.maman')), near: 'egl.maman' },
  // Aux cierges, Maman se tient derrière lui, en retrait (côté nef), tournée vers lui ET vers nous : on voit
  // son visage tendre au-dessus de lui (à côté de lui, elle nous tournait le dos).
  cierges_maman: { ...placeLocal(C, [1.4, 0.15, 0.55], 0.35), near: 'egl.cierges_maman' },
} as const satisfies Record<string, Place & { near: string }>;
const P = DEHORS_PLACES;

/** Têtes (cibles du regard), monde. */
const HEAD_STAND = 0.85;
const HEAD_ADULT = 1.12;
const headAt = (p: Place, h: number): THREE.Vector3 => new THREE.Vector3(p.pos[0], p.pos[1] + h, p.pos[2]);
const LOOK = {
  tableau: v3(toWorld(S, [SCHOOL.x0 + 0.17, BOARD.y, BOARD.z])),
  maitresseClasse: headAt(P.classe_maitresse, HEAD_ADULT),
  maitresseCour: headAt(P.cour_maitresse, HEAD_ADULT),
  sourisCour: headAt(P.cour_souris, HEAD_STAND),
  renardCour: headAt(P.cour_renard, HEAD_STAND),
  lapinCour: headAt(placeAt(S, COUR), HEAD_STAND),
  lapinClasse: headAt(placeAt(S, schoolAnchor('eco.pupitre')), HEAD_STAND),
  sourisCantine: headAt(P.cantine_souris, HEAD_STAND),
  renardCantine: headAt(P.cantine_renard, HEAD_STAND),
  lapinCantine: headAt(placeAt(S, schoolAnchor('eco.cantine')), HEAD_STAND),
  autel: v3(toWorld(C, [ALTAR.x, CHURCH.floorY + 1.25, ALTAR.z])),
  mamanBanc: headAt(P.banc_maman, HEAD_ADULT),
  lapinBanc: headAt(placeAt(C, churchAnchor('egl.banc')), HEAD_STAND),
  mamanCierges: headAt(P.cierges_maman, HEAD_ADULT + 0.1),
  // Visé un peu au-dessus de sa tête : Maman, grande, ne baisse pas le nez (on voit son visage).
  lapinCierges: headAt(placeAt(C, churchAnchor('egl.cierges')), HEAD_STAND + 0.3),
};

/** Lumignon neuf du porte-cierges (le 1er du rang de devant, comme Church.ts) et son voisin allumé du fond. */
const CANDLE_NEW_LOCAL: V3 = [CANDLE_STAND.pos[0] - 0.33, CHURCH.floorY + 0.56 + 0.025 + 0.075, CANDLE_STAND.pos[2] + 0.08];
const CANDLE_NEW = v3(toWorld(C, CANDLE_NEW_LOCAL));

// ───────────────────────────── Personnages présents ─────────────────────────────

interface Actor {
  rig: CritterRig;
  animator: Animator;
}
/** Poignées des autres personnages, prises à l'entrée (rt.extra alloue : pas à chaque image). */
const cast: Record<CastId, Actor | null> = { souris: null, renard: null, maitresse: null, maman: null, papa: null };
const ALL_CAST: readonly CastId[] = ['souris', 'renard', 'maitresse', 'maman', 'papa'];

function grabCast(rt: StageRuntime): void {
  for (const who of ALL_CAST) cast[who] = rt.extra(who);
}

/** Remet les personnages dans leur état normal (regard, tenue, inclinaison) et oublie les poignées. */
function releaseCast(rt: StageRuntime): void {
  rt.animator.setLookTarget(null);
  for (const who of ALL_CAST) {
    const a = cast[who];
    if (a) {
      a.animator.setLookTarget(null);
      a.rig.root.rotation.x = 0;
      if (a.rig.getOutfit() !== 'jour' || a.rig.getExtras().backpack) a.rig.setOutfit('jour');
    }
    cast[who] = null;
  }
}

const PLAY = { fade: 0.3, time: 0 };

/**
 * Fait jouer `clip` à un personnage. `time` ≥ 0 : calé sur ce temps (recalé s'il dérive de plus de 0,2 s) ;
 * sinon il part du début quand le clip change et vit ensuite librement.
 */
function cue(a: Actor | null, clip: ClipDef, time = -1, fade = 0.3): void {
  if (!a) return;
  const an = a.animator;
  // Clip non bouclé : au-delà de sa fin, il tient sa dernière pose (pas de relance à chaque image) ;
  // clip bouclé : on compare dans le même tour.
  if (time >= 0) time = clip.loop ? time % clip.duration : Math.min(time, clip.duration);
  if (an.currentClip !== clip) {
    PLAY.fade = fade;
    PLAY.time = time >= 0 ? time : 0;
    an.play(clip, PLAY);
    return;
  }
  if (time < 0) return;
  let d = Math.abs(an.clipTime - time);
  if (clip.loop) d = Math.min(d, clip.duration - d);
  if (d > 0.2) {
    PLAY.fade = 0;
    PLAY.time = time;
    an.play(clip, PLAY);
  }
}

/** Regard d'un personnage (null = droit devant). */
function look(a: Actor | null, target: THREE.Vector3 | null): void {
  a?.animator.setLookTarget(target);
}

/** Programme d'un personnage joué en boucle d'après une horloge (début de chaque élément précalculé). */
interface Loop {
  items: readonly ProgramItem[];
  starts: number[];
  total: number;
}
function makeLoop(items: readonly ProgramItem[]): Loop {
  const starts: number[] = [];
  let t = 0;
  for (const it of items) {
    starts.push(t);
    t += it.secs ?? it.clip.duration;
  }
  return { items, starts, total: t };
}
/** Joue l'élément de `loop` en cours à l'instant `t`, calé sur ce temps (aucune allocation). */
function playLoop(a: Actor | null, loop: Loop, t: number): void {
  const u = t % loop.total;
  let i = loop.starts.length - 1;
  while (i > 0 && (loop.starts[i] as number) > u) i--;
  cue(a, (loop.items[i] as ProgramItem).clip, u - (loop.starts[i] as number));
}

const tmp = new THREE.Vector3();
const tmp2 = new THREE.Vector3();
const tmpQ = new THREE.Quaternion();
/** Options des étincelles (constantes : aucune allocation en cours d'image). */
const SPARK_CLASSE = { count: 7, scale: 1 } as const;
const SPARK_CIERGE = { count: 8, scale: 0.8 } as const;
const smooth = (x: number): number => {
  const t = x < 0 ? 0 : x > 1 ? 1 : x;
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
/** Instant du clip `c` s'il est en cours chez `an`, sinon −1. */
const timeIn = (an: Animator | undefined, c: ClipDef): number => (an && an.currentClip === c ? an.clipTime : -1);

/** Suivi du clip du lapin : `started` vaut vrai à l'image où un nouveau clip commence. */
const track = { clip: null as ClipDef | null, t: 0, started: false, lastT: 0 };
function follow(rt: StageRuntime): void {
  const c = rt.animator.currentClip;
  track.started = c !== track.clip;
  track.lastT = track.started ? -1 : track.t;
  track.clip = c;
  track.t = rt.animator.clipTime;
}
/** La lecture du clip du lapin vient de passer l'instant `at`. */
const passed = (at: number): boolean => track.lastT < at && track.t >= at;

// ───────────────────────────── Petits objets tenus (crayons, cierge fin) ─────────────────────────────

/** Gros crayon de couleur (lisible de loin), le long de l'avant-bras : pointe en −y (vers le bout de la patte). */
function makePencil(color: string): THREE.Mesh {
  const mb = new MeshBuilder();
  mb.cylinder(0.024, 0.024, 0.18, color, { pos: [0, -0.03, 0] }, 6);
  mb.cone(0.024, 0.04, '#F2D3A0', { pos: [0, -0.14, 0], rot: [Math.PI, 0, 0] }, 6);
  mb.cone(0.009, 0.014, '#3E3A48', { pos: [0, -CRAYON_L + 0.006, 0], rot: [Math.PI, 0, 0] }, 5);
  mb.cylinder(0.025, 0.025, 0.03, '#F4B6C2', { pos: [0, 0.075, 0] }, 6);
  const m = mb.mesh(vertexToon('objets'), 'crayon');
  m.visible = false;
  return m;
}
const pencils: Partial<Record<'lapin' | CastId, THREE.Mesh>> = {};
function pencil(who: 'lapin' | CastId, color: string): THREE.Mesh {
  return (pencils[who] ??= makePencil(color));
}
/** Le crayon est dans la patte GAUCHE (côté caméra) tant que le personnage écrit. */
function syncPencil(who: 'lapin' | CastId, rig: CritterRig | undefined, an: Animator | undefined, color: string): void {
  const p = pencil(who, color);
  const on = !!rig && !!an && an.currentClip === classe_ecrit;
  if (on && rig && p.parent !== rig.sockets.handL) rig.sockets.handL.add(p);
  p.visible = on;
}
function dropPencils(): void {
  for (const k of Object.keys(pencils) as ('lapin' | CastId)[]) {
    const p = pencils[k];
    if (!p) continue;
    p.removeFromParent();
    p.visible = false;
  }
}

/**
 * Feuille de dessin (un soleil, un cœur, de l'herbe) que le lapin brandit : posée dans la scène au-dessus de sa
 * patte gauche et toujours tournée vers la caméra de la classe (elle se lit de loin).
 */
let drawingMesh: THREE.Mesh | null = null;
function drawing(): THREE.Mesh {
  if (drawingMesh) return drawingMesh;
  const mb = new MeshBuilder();
  const z = 0.005;
  // Feuille (avec un petit liseré), herbe, soleil et ses rayons, gros cœur rouge.
  mb.box(0.48, 0.36, 0.008, '#E9DCC6');
  mb.box(0.46, 0.34, 0.01, '#FFFDF6');
  mb.box(0.44, 0.06, 0.002, '#7DBA62', { pos: [0, -0.135, z + 0.001] });
  mb.disc(0.06, '#FFC83D', { pos: [0.13, 0.085, z + 0.001] });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    mb.box(0.016, 0.04, 0.002, '#FFB347', { pos: [0.13 + Math.sin(a) * 0.092, 0.085 + Math.cos(a) * 0.092, z + 0.001], rot: [0, 0, -a] });
  }
  const hx = -0.08;
  const hy = -0.01;
  mb.box(0.085, 0.085, 0.002, '#E8574B', { pos: [hx, hy, z + 0.001], rot: [0, 0, Math.PI / 4] });
  mb.disc(0.043, '#E8574B', { pos: [hx - 0.03, hy + 0.03, z + 0.0015] });
  mb.disc(0.043, '#E8574B', { pos: [hx + 0.03, hy + 0.03, z + 0.0015] });
  drawingMesh = mb.mesh(vertexToon('objets'), 'dessin');
  drawingMesh.visible = false;
  // Face à la caméra du plan de la classe (lacet du plan + rotation de l'école ; un peu basculée vers le haut).
  const shot = SCHOOL_SHOTS_LOCAL.ECOLE_CLASSE as LocalShot;
  drawingMesh.rotation.order = 'YXZ';
  drawingMesh.rotation.set(-(shot.pitch * Math.PI) / 180, (shot.yaw * Math.PI) / 180 + S.rotY, 0);
  return drawingMesh;
}
function drawingEnter(rt: StageRuntime): void {
  const d = drawing();
  rt.rig.root.parent?.add(d);
  d.visible = false;
}
/** `tb` : temps du clip classe_montre (−1 s'il ne le joue pas). */
function drawingUpdate(rt: StageRuntime, tb: number): void {
  const d = drawing();
  const k = tb < 0 ? 0 : Math.min(smooth((tb - DESSIN_T.show) / 0.3), 1 - smooth((tb - DESSIN_T.hide + 0.3) / 0.3));
  d.visible = k > 0.02;
  if (!d.visible) return;
  d.scale.setScalar(Math.max(0.02, k));
  // Au-dessus de sa patte droite (il la tient par le bas), écartée de sa tête dans le prolongement du bras.
  rt.rig.sockets.handR.getWorldPosition(d.position);
  rt.rig.joints.chest.getWorldPosition(tmp2);
  tmp2.subVectors(d.position, tmp2);
  tmp2.y = 0;
  d.position.addScaledVector(tmp2, 0.9 * k);
  d.position.y += 0.12 * k;
}
function drawingExit(): void {
  const d = drawing();
  d.removeFromParent();
  d.visible = false;
}

/** Cierge fin (allume-cierge) avec sa petite flamme au bout. */
let taperMesh: THREE.Mesh | null = null;
let taperFlame: THREE.Mesh | null = null;
function taper(): THREE.Mesh {
  if (taperMesh) return taperMesh;
  const mb = new MeshBuilder();
  mb.cylinder(0.011, 0.013, TAPER_L + 0.05, '#FBF3DC', { pos: [0, -(TAPER_L - 0.05) / 2, 0] }, 6);
  mb.cylinder(0.003, 0.003, 0.02, '#3E3A48', { pos: [0, -TAPER_L - 0.005, 0] }, 4);
  taperMesh = mb.mesh(vertexToon('objets'), 'cierge_fin');
  const fb = new MeshBuilder();
  fb.sphere(0.022, '#FFB347', { pos: [0, 0.018, 0], scale: [1, 1.2, 1] }, 8, 6);
  fb.cone(0.022, 0.06, '#FFE27A', { pos: [0, 0.055, 0] }, 8);
  taperFlame = fb.mesh(vertexBasic('flamme-cierge-fin'), 'cierge_fin_flamme');
  // La flamme pointe vers le haut du monde : elle est retournée (le cierge pointe vers −y local).
  taperFlame.position.set(0, -TAPER_L - 0.02, 0);
  taperFlame.rotation.set(Math.PI, 0, 0);
  taperMesh.add(taperFlame);
  taperMesh.visible = false;
  return taperMesh;
}

// ───────────────────────────── COUR : arrivée et sortie ─────────────────────────────

/**
 * Le lapin salue chacun avec la patte qui est de SON côté (la souris est à sa droite, côté −x : patte droite ;
 * le renard et la maîtresse à sa gauche : patte gauche). Copies nommées : la mise en scène sait à qui il parle.
 */
const coucouSouris: ClipDef = { ...eco_coucou, name: 'eco_coucou_souris' };
const coucouRenard: ClipDef = { ...eco_coucouG, name: 'eco_coucou_renard' };
const coucouMaitresse: ClipDef = { ...eco_coucouG, name: 'eco_coucou_maitresse' };

/** Arrivée : coucou à la souris, tous sautillent, coucou au renard, à la maîtresse, fou rire (boucle ≈ 16 s). */
const ARRIVEE_PROGRAM: ProgramItem[] = [
  { clip: coucouSouris },
  { clip: eco_sautille },
  { clip: coucouRenard },
  { clip: coucouMaitresse },
  { clip: CLIPS.laugh },
  { clip: CLIPS.idle_stand, secs: 3.5 },
];
/** Sortie : fier avec son cartable, au revoir à chacun, un dernier sautillement (boucle ≈ 18 s). */
const SORTIE_PROGRAM: ProgramItem[] = [
  { clip: eco_bretelles, secs: 3 },
  { clip: coucouSouris },
  { clip: coucouRenard },
  { clip: coucouMaitresse },
  { clip: eco_sautille },
  { clip: eco_bretelles, secs: 3 },
  { clip: CLIPS.idle_stand, secs: 2 },
];

/** Réponse d'un personnage au lapin : `clip` calé sur le temps du lapin, avec `delay` s de retard (réaction). */
function answer(a: Actor | null, clip: ClipDef, tb: number, delay: number, rest: ClipDef): void {
  if (tb < delay) cue(a, rest);
  else cue(a, clip, tb - delay);
}

function courStage(program: ProgramItem[]): Stage {
  const idleKid = CLIPS.idle_stand;
  return {
    program,
    extras: [
      { who: 'souris', ...P.cour_souris, program: [{ clip: idleKid, secs: 1e6 }] },
      { who: 'renard', ...P.cour_renard, program: [{ clip: idleKid, secs: 1e6 }] },
      { who: 'maitresse', ...P.cour_maitresse, program: [{ clip: maitresse_accueil, secs: 1e6 }] },
    ],
    enter(rt) {
      grabCast(rt);
      track.clip = null;
      // Les copains arrivent (ou repartent) eux aussi avec leur cartable (et leur bonnet en hiver).
      cast.souris?.rig.setOutfit('jour', { backpack: true, winter: cast.souris.rig.getExtras().winter });
      cast.renard?.rig.setOutfit('jour', { backpack: true, winter: cast.renard.rig.getExtras().winter });
      look(cast.souris, LOOK.lapinCour);
      look(cast.renard, LOOK.lapinCour);
      look(cast.maitresse, LOOK.lapinCour);
    },
    update(rt) {
      follow(rt);
      const c = track.clip;
      const tb = track.t;
      const s = cast.souris;
      const f = cast.renard;
      const m = cast.maitresse;
      // Chacun répond au lapin : on se salue, on sautille ensemble, on rit ensemble.
      if (c === coucouSouris) {
        answer(s, eco_coucouG, tb, 0.35, idleKid);
        cue(f, idleKid);
        cue(m, maitresse_accueil);
      } else if (c === coucouRenard) {
        answer(f, eco_coucou, tb, 0.35, idleKid);
        cue(s, idleKid);
        cue(m, maitresse_accueil);
      } else if (c === coucouMaitresse) {
        answer(m, maitresse_coucou, tb, 0.3, maitresse_accueil);
        cue(s, idleKid);
        cue(f, idleKid);
      } else if (c === eco_sautille) {
        answer(s, eco_sautille, tb, 0.15, idleKid);
        answer(f, eco_sautille, tb, 0.3, idleKid);
        cue(m, maitresse_accueil);
      } else if (c === CLIPS.laugh) {
        answer(s, CLIPS.laugh, tb, 0.25, idleKid);
        answer(f, CLIPS.laugh, tb, 0.1, idleKid);
        cue(m, maitresse_accueil);
      } else if (c === eco_bretelles) {
        cue(s, eco_bretelles);
        cue(f, idleKid);
        cue(m, maitresse_accueil);
      } else {
        cue(s, idleKid);
        cue(f, idleKid);
        cue(m, maitresse_accueil);
      }
      // Regards : le lapin regarde celui qu'il salue ; les copains le regardent.
      if (track.started) {
        rt.animator.setLookTarget(
          c === coucouSouris ? LOOK.sourisCour : c === coucouRenard ? LOOK.renardCour : c === coucouMaitresse ? LOOK.maitresseCour : null,
        );
      }
    },
    exit(rt) {
      releaseCast(rt);
    },
  };
}

const ARRIVEE = courStage(ARRIVEE_PROGRAM);
const SORTIE = courStage(SORTIE_PROGRAM);

// ───────────────────────────── CLASSE ─────────────────────────────

/** Couleurs des crayons : bien distinctes de la fourrure et des habits de chacun. */
const PENCIL_COLORS = { lapin: '#FFC83D', souris: '#E8574B', renard: '#9B6FD0' } as const;
const classeState = { handUp: false, show: false };

/** Les copains applaudissent assis (le dessin du lapin). */
const applauditAssis: ClipDef = { ...eco_applaudit, name: 'eco_applaudit_assis', base: POSES.sitTable };

/**
 * Leçon (boucle ≈ 44 s) : il écoute, lève la main (la maîtresse l'interroge), écrit, montre son dessin
 * (la maîtresse et le renard applaudissent), hoche la tête, écoute, écrit, et toute la classe rit.
 */
const CLASSE_PROGRAM: ProgramItem[] = [
  { clip: classe_ecoute, secs: 6 },
  { clip: classe_leve_main },
  { clip: classe_ecrit, secs: 9 },
  { clip: classe_montre },
  { clip: classe_regarde, secs: 4 },
  { clip: classe_ecoute, secs: 5 },
  { clip: classe_ecrit, secs: 8 },
  { clip: classe_rit },
];
/** Boucles des copains (calées sur le temps de la scène : décalées entre elles et par rapport au lapin). */
const SOURIS_CLASSE = makeLoop([
  { clip: classe_ecrit, secs: 9 },
  { clip: classe_ecoute, secs: 8 },
  { clip: classe_leve_main },
  { clip: classe_ecoute, secs: 6 },
  { clip: classe_regarde, secs: 4 },
]);
const RENARD_CLASSE = makeLoop([
  { clip: classe_ecoute, secs: 4 },
  { clip: classe_ecrit, secs: 12 },
  { clip: classe_regarde, secs: 6 },
  { clip: classe_ecrit, secs: 7 },
]);

const CLASSE: Stage = {
  program: CLASSE_PROGRAM,
  extras: [
    { who: 'souris', ...P.classe_souris, program: [{ clip: classe_ecrit, secs: 1e6 }] },
    { who: 'renard', ...P.classe_renard, program: [{ clip: classe_ecoute, secs: 1e6 }] },
    { who: 'maitresse', ...P.classe_maitresse, program: [{ clip: maitresse_montre, secs: 1e6 }] },
  ],
  enter(rt) {
    grabCast(rt);
    track.clip = null;
    classeState.handUp = false;
    classeState.show = false;
    look(cast.souris, LOOK.tableau);
    look(cast.renard, LOOK.tableau);
    look(cast.maitresse, LOOK.tableau);
    drawingEnter(rt);
  },
  update(rt) {
    follow(rt);
    const c = track.clip;
    const tb = track.t;
    const s = cast.souris;
    const f = cast.renard;
    const m = cast.maitresse;
    // Regard du lapin selon ce qu'il fait (en écrivant, il regarde son cahier : clip sans regard).
    // Main levée : il regarde devant lui (visage de ¾ vers nous, « moi ! moi ! ») puis se tourne vers la
    // maîtresse pour répondre.
    if (track.started) {
      rt.animator.setLookTarget(c === classe_ecoute ? LOOK.tableau : c === classe_regarde ? LOOK.maitresseClasse : null);
    }
    if (c === classe_leve_main && passed(CLASSE_T.down - 0.3)) rt.animator.setLookTarget(LOOK.maitresseClasse);
    // La maîtresse : montre les lettres au tableau ; se tourne vers lui quand il lève la main ; applaudit son
    // dessin ; rit avec la classe.
    if (c === classe_leve_main) {
      cue(m, maitresse_interroge, tb);
      if (track.started) look(m, LOOK.lapinClasse);
    } else if (c === classe_montre) {
      answer(m, eco_applaudit, tb, 0.7, maitresse_montre);
      if (track.started) look(m, LOOK.lapinClasse);
    } else if (c === classe_rit) {
      answer(m, CLIPS.laugh, tb, 0.15, maitresse_montre);
      if (track.started) look(m, LOOK.lapinClasse);
    } else {
      if (m && m.animator.currentClip !== maitresse_montre) look(m, LOOK.tableau);
      cue(m, maitresse_montre, -1, 0.5);
    }
    // Les copains suivent leur propre leçon… sauf quand le lapin rit (tout le monde rit) ou montre son dessin.
    const t = rt.t;
    if (c === classe_rit) {
      answer(s, classe_rit, tb, 0.2, classe_ecoute);
      answer(f, classe_rit, tb, 0.1, classe_ecoute);
    } else if (c === classe_montre) {
      playLoop(s, SOURIS_CLASSE, t + 3);
      answer(f, applauditAssis, tb, 0.9, classe_regarde);
    } else {
      playLoop(s, SOURIS_CLASSE, t + 3);
      playLoop(f, RENARD_CLASSE, t);
    }
    // Ils se retournent pour le voir lever la main ou montrer son dessin.
    const turn = (c === classe_leve_main && tb > 0.4 && tb < CLASSE_T.down) || (c === classe_montre && tb > 0.3 && tb < DESSIN_T.hide);
    if (turn !== classeState.handUp) {
      classeState.handUp = turn;
      look(s, turn ? LOOK.lapinClasse : LOOK.tableau);
      look(f, turn ? LOOK.lapinClasse : LOOK.tableau);
    }
    // Étoile dorée au-dessus de la patte levée, et quand il montre son dessin.
    if ((c === classe_leve_main && passed(CLASSE_T.star)) || (c === classe_montre && passed(0.7))) {
      (c === classe_montre ? rt.rig.sockets.handR : rt.rig.sockets.handL).getWorldPosition(tmp);
      tmp.y += c === classe_montre ? 0.35 : 0.12;
      rt.fx.emit('etincelle', tmp, SPARK_CLASSE);
    }
    // Crayons dans les pattes de ceux qui écrivent ; feuille de dessin brandie.
    syncPencil('lapin', rt.rig, rt.animator, PENCIL_COLORS.lapin);
    syncPencil('souris', s?.rig, s?.animator, PENCIL_COLORS.souris);
    syncPencil('renard', f?.rig, f?.animator, PENCIL_COLORS.renard);
    drawingUpdate(rt, c === classe_montre ? tb : -1);
  },
  exit(rt) {
    dropPencils();
    drawingExit();
    releaseCast(rt);
  },
};

// ───────────────────────────── RÉCRÉ : ballon au pied, marelle, toboggan ─────────────────────────────

/** Direction (monde, horizontale) de la cour vers la caméra du plan ECOLE_COUR. */
const TOWARD_COUR_CAM = (() => {
  const a = ((SCHOOL_SHOTS_LOCAL.ECOLE_COUR as LocalShot).yaw * Math.PI) / 180 + S.rotY;
  return new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
})();

/** Centre du ballon arrêté devant le pied droit d'un joueur (repère local de l'école). */
function footSpot(local: V3, rotLocal: number, turn: number): V3 {
  const a = rotLocal + turn;
  const [x, , z] = BALLON_PIED;
  return [local[0] + x * Math.cos(a) + z * Math.sin(a), 0.18, local[2] - x * Math.sin(a) + z * Math.cos(a)];
}
const localOf = (p: Place, site: Readonly<Site>): V3 => {
  const c = Math.cos(site.rotY);
  const s = Math.sin(site.rotY);
  const x = p.pos[0] - site.pos[0];
  const z = p.pos[2] - site.pos[2];
  return [x * c - z * s, p.pos[1] - site.pos[1], x * s + z * c];
};

/** Ballon de la cour (partie mobile du village, repère local de l'école). */
const ball = {
  obj: null as THREE.Object3D | null,
  home: new THREE.Vector3(),
  homeQ: new THREE.Quaternion(),
  last: new THREE.Vector3(),
  axis: new THREE.Vector3(),
  a: new THREE.Vector3(),
  b: new THREE.Vector3(),
};
const BALL_R = 0.16;

function ballEnter(rt: StageRuntime): void {
  const o = rt.parts.ecole_ballon ?? null;
  ball.obj = o;
  if (!o) return;
  ball.home.copy(o.position);
  ball.homeQ.copy(o.quaternion);
  ball.last.copy(o.position);
}
function ballExit(): void {
  const o = ball.obj;
  if (o) {
    o.position.copy(ball.home);
    o.quaternion.copy(ball.homeQ);
  }
  ball.obj = null;
}
/** Place le ballon (repère de l'école) et le fait rouler d'après le chemin parcouru. */
function ballTo(x: number, y: number, z: number): void {
  const o = ball.obj;
  if (!o) return;
  o.position.set(x, y, z);
  const dx = x - ball.last.x;
  const dz = z - ball.last.z;
  const d = Math.hypot(dx, dz);
  if (d > 1e-5 && d < 0.5) {
    ball.axis.set(dz / d, 0, -dx / d);
    tmpQ.setFromAxisAngle(ball.axis, d / BALL_R);
    o.quaternion.premultiply(tmpQ);
  }
  ball.last.set(x, y, z);
}

/** Marelle : départ puis les 7 cases (1, 2, 3, 4|5, 6, 7|8, ciel), en monde. */
const MARELLE_PTS: THREE.Vector3[] = (() => {
  const a = schoolAnchor('eco.marelle');
  const pts: V3[] = [a.pos];
  for (let i = 0; i < 6; i++) pts.push([HOPSCOTCH.x0 + i * HOPSCOTCH.cell, a.pos[1], HOPSCOTCH.z]);
  pts.push([HOPSCOTCH.x0 + 5.3 * HOPSCOTCH.cell, a.pos[1], HOPSCOTCH.z]);
  return pts.map((p) => v3(toWorld(S, p)));
})();
/** Caps de la souris à l'aller (vers +x, de ¾) et au retour (vers −x, de ¾). */
const MARELLE_ROT = { aller: 1.05 + S.rotY, retour: -1.05 + S.rotY };

/** Pose la souris sur la marelle d'après le temps de son clip (aucune allocation). */
function placeMarelle(a: Actor): void {
  const M = MARELLE_T;
  const t = a.animator.currentClip === marelle ? a.animator.clipTime : 0;
  const root = a.rig.root;
  const n = M.n;
  let from = 0;
  let to = 0;
  let k = 0;
  let rot = MARELLE_ROT.aller;
  const legOut = M.start + n * M.hop;
  const legBack = M.back + n * M.hop;
  if (t < M.start) {
    from = to = 0;
  } else if (t < legOut) {
    const i = Math.min(n - 1, Math.floor((t - M.start) / M.hop));
    from = i;
    to = i + 1;
    k = smooth(((t - M.start - i * M.hop) / M.hop - 0.2) / 0.65);
  } else if (t < M.back) {
    from = to = n;
    rot = lerp(MARELLE_ROT.aller, MARELLE_ROT.retour, smooth((t - legOut) / M.turn));
  } else if (t < legBack) {
    const i = Math.min(n - 1, Math.floor((t - M.back) / M.hop));
    from = n - i;
    to = n - i - 1;
    k = smooth(((t - M.back - i * M.hop) / M.hop - 0.2) / 0.65);
    rot = MARELLE_ROT.retour;
  } else {
    from = to = 0;
    rot = lerp(MARELLE_ROT.retour, MARELLE_ROT.aller, smooth((t - legBack) / M.turn));
  }
  const pa = MARELLE_PTS[from] as THREE.Vector3;
  const pb = MARELLE_PTS[to] as THREE.Vector3;
  root.position.lerpVectors(pa, pb, k);
  root.rotation.y = rot;
}

/** Toboggan : pied de l'échelle, haut de l'échelle, assis en haut, bas de la glissière, sol, retour (monde). */
const TOBO = (() => {
  const [px, py, pz] = SLIDE.top;
  const [qx, qy] = SLIDE.bottom;
  const L = (p: V3): THREE.Vector3 => v3(toWorld(S, p));
  return {
    foot: L([px - 1.1, 0, pz]),
    top: L([px - 0.3, py, pz]),
    seat: L([px + 0.12, py, pz]),
    bottom: L([qx + 0.15, qy - 0.02, pz]),
    ground: L([qx + 0.5, 0, pz - 0.35]),
    back1: L([qx - 0.6, 0, pz - 0.85]),
    back2: L([px - 0.6, 0, pz - 0.8]),
    /** Pente de la glissière (rad). */
    slope: Math.atan2(py - qy, qx - px - 0.3),
    rotUp: Math.PI / 2 + S.rotY,
    rotSlide: Math.PI / 2 - 0.3 + S.rotY,
  };
})();

/** Pose le renard sur le toboggan d'après le temps de son clip (aucune allocation). */
function placeToboggan(a: Actor): void {
  const T = TOBOGGAN_T;
  const t = a.animator.currentClip === toboggan ? a.animator.clipTime : 0;
  const root = a.rig.root;
  let rx = 0;
  let ry = TOBO.rotUp;
  if (t < T.climb) {
    root.position.lerpVectors(TOBO.foot, TOBO.top, smooth(t / T.climb));
  } else if (t < T.sit) {
    root.position.lerpVectors(TOBO.top, TOBO.seat, smooth((t - T.climb) / (T.sit - T.climb)));
    ry = lerp(TOBO.rotUp, TOBO.rotSlide, smooth((t - T.climb) / (T.sit - T.climb)));
  } else if (t < T.slide) {
    // Glisse : lent au départ, puis de plus en plus vite.
    const k = Math.max(0, (t - T.sit - 0.25) / (T.slide - T.sit - 0.25));
    root.position.lerpVectors(TOBO.seat, TOBO.bottom, k * k);
    rx = TOBO.slope * smooth(k * 4) * (1 - smooth((k - 0.85) / 0.15));
    ry = TOBO.rotSlide;
  } else if (t < T.up) {
    root.position.lerpVectors(TOBO.bottom, TOBO.ground, smooth((t - T.slide) / (T.up - T.slide)));
    ry = lerp(TOBO.rotSlide, -0.4 + S.rotY, smooth((t - T.slide) / (T.up - T.slide)));
  } else if (t < T.cheer) {
    // Saute de joie en bas, face à nous.
    root.position.copy(TOBO.ground);
    ry = -0.4 + S.rotY;
  } else if (t < T.run) {
    // Retour en courant : sol → derrière la glissière → pied de l'échelle (3 segments égaux en temps).
    const k = ((t - T.cheer) / (T.run - T.cheer)) * 3;
    const seg = Math.min(2, Math.floor(k));
    const f = k - seg;
    const a0 = seg === 0 ? TOBO.ground : seg === 1 ? TOBO.back1 : TOBO.back2;
    const a1 = seg === 0 ? TOBO.back1 : seg === 1 ? TOBO.back2 : TOBO.foot;
    root.position.lerpVectors(a0, a1, f);
    ry = Math.atan2(a1.x - a0.x, a1.z - a0.z);
  } else {
    root.position.copy(TOBO.foot);
    ry = lerp(Math.atan2(TOBO.foot.x - TOBO.back2.x, TOBO.foot.z - TOBO.back2.z), TOBO.rotUp, smooth((t - T.run) / (T.duration - T.run)));
  }
  root.rotation.x = rx;
  root.rotation.y = ry;
}

interface RecreSpec {
  /** Partenaire du ballon et sa place ; l'autre copain joue seul (marelle ou toboggan). */
  partner: 'renard' | 'souris';
  partnerPlace: Place;
  bunnyClip: ClipDef;
  turn: number;
  solo: 'souris' | 'renard';
  soloPlace: Place;
  soloClip: ClipDef;
}

function recreStage(r: RecreSpec): Stage {
  const T = BALLON_T;
  const bunnySpot = footSpot(COUR.pos, COUR.rotY, r.turn);
  const partnerLocal = localOf(r.partnerPlace, S);
  const partnerSpot = footSpot(partnerLocal, r.partnerPlace.rotY - S.rotY, 0);
  const at = (k: number, from: V3, to: V3): void => {
    // Le ballon roule en ralentissant (et un tout petit rebond au départ).
    const e = 1 - (1 - k) * (1 - k);
    ballTo(lerp(from[0], to[0], e), 0.18 + 0.05 * Math.sin(Math.min(1, k * 3) * Math.PI) * (1 - k), lerp(from[2], to[2], e));
  };
  return {
    program: [
      { clip: r.bunnyClip, secs: 4 * T.T },
      { clip: ballon_victoire },
    ],
    extras: [
      { who: r.partner, ...r.partnerPlace, program: [{ clip: ballon_copain, secs: 1e6 }] },
      { who: r.solo, ...r.soloPlace, program: [{ clip: r.soloClip, secs: 1e6 }] },
    ],
    enter(rt) {
      grabCast(rt);
      track.clip = null;
      ballEnter(rt);
      ballTo(bunnySpot[0], bunnySpot[1], bunnySpot[2]);
    },
    update(rt) {
      follow(rt);
      const c = track.clip;
      const tb = track.t;
      const partner = cast[r.partner];
      // Le ballon : d'après le temps du clip du lapin.
      if (c === r.bunnyClip) {
        if (tb < T.kick) ballTo(bunnySpot[0], bunnySpot[1], bunnySpot[2]);
        else if (tb < T.stopCopain) at((tb - T.kick) / (T.stopCopain - T.kick), bunnySpot, partnerSpot);
        else if (tb < T.kickCopain) ballTo(partnerSpot[0], partnerSpot[1], partnerSpot[2]);
        else if (tb < T.stop) at((tb - T.kickCopain) / (T.stop - T.kickCopain), partnerSpot, bunnySpot);
        else ballTo(bunnySpot[0], bunnySpot[1], bunnySpot[2]);
        cue(partner, ballon_copain, tb);
      } else {
        ballTo(bunnySpot[0], bunnySpot[1], bunnySpot[2]);
        cue(partner, c === ballon_victoire ? eco_applaudit : ballon_copain, c === ballon_victoire ? tb : -1);
      }
      // Tous les deux suivent le ballon des yeux… sans baisser le nez ni nous tourner le dos : on vise un
      // point au-dessus du ballon, avancé vers la caméra (de loin, le regard suit toujours le ballon).
      const o = ball.obj;
      if (o) {
        o.getWorldPosition(tmp2);
        tmp2.y += 0.45;
        tmp2.addScaledVector(TOWARD_COUR_CAM, 1.1);
        rt.animator.setLookTarget(c === ballon_victoire ? null : tmp2);
        partner?.animator.setLookTarget(c === ballon_victoire ? LOOK.lapinCour : tmp2);
      }
      // L'autre copain joue seul, déplacé d'après son propre clip.
      const solo = cast[r.solo];
      if (solo) {
        cue(solo, r.soloClip);
        if (r.soloClip === marelle) placeMarelle(solo);
        else placeToboggan(solo);
      }
    },
    exit(rt) {
      ballExit();
      releaseCast(rt);
    },
  };
}

/** Récré du matin et de l'après-midi : foot avec le renard, la souris à la marelle. */
const RECRE_BALLON = recreStage({
  partner: 'renard',
  partnerPlace: P.foot_renard,
  bunnyClip: ballon_droite,
  turn: BALLON_TURN.droite,
  solo: 'souris',
  soloPlace: P.marelle_souris,
  soloClip: marelle,
});
/** Récré de la cantine : foot avec la souris, le renard au toboggan. */
const RECRE_TOBOGGAN = recreStage({
  partner: 'souris',
  partnerPlace: P.foot_souris,
  bunnyClip: ballon_gauche,
  turn: BALLON_TURN.gauche,
  solo: 'renard',
  soloPlace: P.toboggan_renard,
  soloClip: toboggan,
});

// ───────────────────────────── CANTINE ─────────────────────────────

/** Le lapin écoute le renard (à sa gauche, côté +x) : même geste que la souris qui l'écoute. */
const ecouteRenard: ClipDef = { ...cantine_ecoute, name: 'cantine_ecoute_renard' };

const CANTINE: Stage = {
  program: [
    { clip: cantine_mange, secs: 12 },
    { clip: cantine_bavarde },
    { clip: cantine_rit },
    { clip: cantine_mange, secs: 12 },
    { clip: ecouteRenard },
    { clip: cantine_rit },
  ],
  extras: [
    { who: 'souris', ...P.cantine_souris, program: [{ clip: cantine_mange, secs: 1e6 }] },
    { who: 'renard', ...P.cantine_renard, program: [{ clip: cantine_mange, secs: 1e6 }] },
  ],
  enter(rt) {
    grabCast(rt);
    track.clip = null;
    // Les copains ne mangent pas au même rythme que le lapin.
    cue(cast.souris, cantine_mange, 2.1, 0);
    cue(cast.renard, cantine_mange, 4.3, 0);
  },
  update(rt) {
    follow(rt);
    const c = track.clip;
    const tb = track.t;
    const s = cast.souris;
    const f = cast.renard;
    if (c === cantine_bavarde) {
      cue(s, cantine_ecoute, tb);
    } else if (c === cantine_rit) {
      cue(s, cantine_rit, tb);
      cue(f, cantine_rit, Math.max(0, tb - 0.15));
    } else if (c === ecouteRenard) {
      cue(f, cantine_raconte, tb);
      cue(s, cantine_ecoute, Math.max(0, tb - 0.3));
    } else {
      cue(s, cantine_mange, s && s.animator.currentClip !== cantine_mange ? 1.4 : -1);
      cue(f, cantine_mange, f && f.animator.currentClip !== cantine_mange ? 3.2 : -1);
    }
    if (track.started) {
      rt.animator.setLookTarget(c === cantine_bavarde ? LOOK.sourisCantine : c === ecouteRenard ? LOOK.renardCantine : null);
      look(s, c === cantine_bavarde || c === cantine_rit ? LOOK.lapinCantine : c === ecouteRenard ? LOOK.renardCantine : null);
      look(f, c === ecouteRenard || c === cantine_rit ? LOOK.lapinCantine : null);
    }
  },
  exit(rt) {
    releaseCast(rt);
  },
};

// ───────────────────────────── ÉGLISE ─────────────────────────────

/** Sur le banc : écoute, chante, main dans la main avec Maman, écoute, se blottit, chante (≈ 56 s). */
const EGLISE: Stage = {
  program: [
    { clip: eglise_ecoute, secs: 12 },
    { clip: eglise_chante, secs: 10 },
    { clip: eglise_main },
    { clip: eglise_ecoute, secs: 8 },
    { clip: eglise_blotti },
    { clip: eglise_chante, secs: 8 },
  ],
  extras: [
    { who: 'papa', ...P.banc_papa, outfit: 'dimanche', program: [{ clip: eglise_ecoute, secs: 1e6 }] },
    { who: 'maman', ...P.banc_maman, outfit: 'dimanche', program: [{ clip: eglise_ecoute, secs: 1e6 }] },
  ],
  enter(rt) {
    grabCast(rt);
    track.clip = null;
    // La cloche sonne quand la famille arrive.
    rt.village?.ringBell(8);
    cue(cast.papa, eglise_ecoute, 3, 0);
    look(cast.papa, LOOK.autel);
    look(cast.maman, LOOK.autel);
  },
  update(rt) {
    follow(rt);
    const c = track.clip;
    const tb = track.t;
    const papa = cast.papa;
    const maman = cast.maman;
    if (c === eglise_chante) {
      cue(papa, eglise_chante, tb);
      cue(maman, eglise_chante, tb);
    } else {
      cue(papa, eglise_ecoute, -1, 0.6);
      cue(maman, c === eglise_main ? eglise_mamanMain : c === eglise_blotti ? eglise_mamanBlotti : eglise_ecoute, c === eglise_main || c === eglise_blotti ? tb : -1, 0.5);
    }
    if (track.started) {
      const close = c === eglise_main || c === eglise_blotti;
      rt.animator.setLookTarget(close ? LOOK.mamanBanc : LOOK.autel);
      look(maman, close ? LOOK.lapinBanc : LOOK.autel);
    }
  },
  exit(rt) {
    releaseCast(rt);
  },
};

/** Aux cierges : il allume un lumignon (une seule fois), puis le regarde, émerveillé ; Maman est à côté. */
const cierge = { level: 0 };
const CIERGES: Stage = {
  program: [{ clip: cierge_allume }, { clip: cierge_admire, secs: 1e5 }],
  extras: [
    { who: 'maman', ...P.cierges_maman, outfit: 'dimanche', program: [{ clip: maman_cierge, secs: 1e6 }] },
    { who: 'papa', ...P.banc_papa, outfit: 'dimanche', program: [{ clip: eglise_ecoute, secs: 1e6 }] },
  ],
  enter(rt) {
    grabCast(rt);
    track.clip = null;
    cierge.level = 0;
    rt.village?.setCandle(0);
    const tp = taper();
    rt.rig.sockets.handR.add(tp);
    tp.visible = false;
    look(cast.maman, LOOK.lapinCierges);
    look(cast.papa, LOOK.autel);
  },
  update(rt) {
    follow(rt);
    const c = track.clip;
    const tb = track.t;
    const tp = taper();
    const fl = taperFlame as THREE.Mesh;
    if (c === cierge_allume) {
      // Le cierge fin apparaît dans sa patte, la mèche prend, allume le lumignon, puis il le souffle et le repose.
      const sIn = smooth((tb - CIERGE_T.take + 0.25) / 0.3);
      const sOut = 1 - smooth((tb - CIERGE_T.put) / 0.3);
      const s = Math.min(sIn, sOut);
      tp.visible = s > 0.02;
      tp.scale.setScalar(Math.max(0.02, s));
      const f = Math.min(smooth((tb - CIERGE_T.catch) / 0.35), 1 - smooth((tb - CIERGE_T.blow) / 0.3));
      fl.visible = f > 0.02;
      fl.scale.set(Math.max(0.02, f), Math.max(0.02, f * (1 + 0.15 * Math.sin(rt.t * 23))), Math.max(0.02, f));
      cierge.level = Math.max(cierge.level, smooth((tb - CIERGE_T.light) / (CIERGE_T.lit - CIERGE_T.light)));
      if (passed(CIERGE_T.lit)) rt.fx.emit('etincelle', CANDLE_NEW, SPARK_CIERGE);
      if (track.started) rt.animator.setLookTarget(CANDLE_NEW);
    } else {
      tp.visible = false;
      // Hors du geste (admiration, rire au toucher) : la flamme reste allumée.
      if (c) cierge.level = 1;
      // Émerveillé, il s'est tourné vers nous (la flamme à côté de lui, sa tête tournée vers elle par le clip ;
      // de temps en temps il lève le nez vers Maman, juste derrière lui) : pas de regard imposé.
      if (c === cierge_admire && track.started) rt.animator.setLookTarget(null);
    }
    rt.village?.setCandle(cierge.level);
  },
  exit(rt) {
    const tp = taper();
    tp.removeFromParent();
    tp.visible = false;
    cierge.level = 0;
    rt.village?.setCandle(0);
    releaseCast(rt);
  },
};

// ───────────────────────────── Table ─────────────────────────────

/** Mise en scène de chaque phase (exportée pour les tests). */
export const DEHORS_STAGES = { ARRIVEE, CLASSE, RECRE_BALLON, SORTIE, CANTINE, RECRE_TOBOGGAN, EGLISE, CIERGES } as const;

/** École (arrivée, classe, récré, sortie), cantine (et sa récré) et église (banc, cierges). */
export const STAGES_DEHORS: StageTable = {
  ecole: ({ target }) =>
    target.phase === 'arrivee' ? ARRIVEE : target.phase === 'recre' ? RECRE_BALLON : target.phase === 'sortie' ? SORTIE : CLASSE,
  cantine: ({ target }) => (target.phase === 'recre' ? RECRE_TOBOGGAN : CANTINE),
  eglise: ({ target }) => (target.anchor === 'egl.cierges' ? CIERGES : EGLISE),
};

/** Toutes les places des autres personnages (tests). */
export function dehorsExtras(): readonly ExtraSpec[] {
  return Object.values(DEHORS_STAGES).flatMap((s) => s.extras ?? []);
}
