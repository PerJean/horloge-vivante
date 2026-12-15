import * as THREE from 'three';
import {
  CH_T,
  armoire_ferme,
  armoire_ferme_doudou,
  armoire_fouille,
  armoire_ouvre,
  DOUDOU_BRANDI,
  DOUDOU_HUG,
  baille_pyjama,
  baille_lit,
  bonnet_ajuste,
  calin_doudou,
  dodo_cote,
  dodo_dos,
  dodo_vers_cote,
  dodo_vers_dos,
  doudou_trouve,
  etire_lit,
  frotte_yeux,
  histoire_ecoute,
  miroir_admire,
  parent_bisou,
  parent_lit,
  parent_veille,
  reveil_eveille,
  reveil_sonne,
  sourire_matin,
  tada,
} from '../../anim/clips/chambre';
import type { ClipDef } from '../../anim/types';
import type { V3 } from '../contracts';
import { idle, type CastId, type Stage, type StageContext, type StageRuntime, type StageTable } from './types';

/**
 * Chambre : réveil, s'habiller, pyjama, histoire, dodo.
 *
 * Le décor vit avec le lapin : le réveil sonne et saute sur la table de chevet, les rideaux s'ouvrent
 * le matin, les portes de l'armoire s'ouvrent et se ferment, le parent lit l'histoire dans le fauteuil
 * (le livre tourne ses pages) puis fait un bisou, la couette se soulève au rythme du sommeil.
 * Tout est remis exactement en place dans exit(). Aucune allocation par image (vecteurs du module).
 */

// ───────────────────────────── Outils (état du module, réutilisé) ─────────────────────────────

const tmp = new THREE.Vector3();
const tmp2 = new THREE.Vector3();

/** Rideaux fermés : échelle x des deux pans (house/rooms/chambre.ts). */
const CURTAIN_CLOSED = 2.1;
/** Portes de l'armoire grandes ouvertes (rotation y de la porte gauche ; la droite est opposée). */
const DOOR_OPEN = -1.9;

const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (x: number): number => {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
};
/** Ouverture avec un petit rebond en fin de course. */
const outBack = (x: number): number => {
  const t = clamp01(x) - 1;
  const k = 1.4;
  return 1 + (k + 1) * t * t * t + k * t * t;
};

/** Le clip courant est-il `c`, et à quel instant : renvoie l'instant ou −1. */
function clipTime(rt: StageRuntime, c: ClipDef): number {
  return rt.animator.currentClip === c ? rt.animator.clipTime : -1;
}

/** Détecte le passage d'un instant donné dans un clip (entre deux images). */
class Crossing {
  private clip: ClipDef | null = null;
  private last = -1;
  /** Vrai à l'image où `clip` passe l'instant `at`. */
  check(rt: StageRuntime, c: ClipDef, at: number): boolean {
    const cur = rt.animator.currentClip;
    const t = rt.animator.clipTime;
    const hit = cur === c && this.clip === c && this.last < at && t >= at;
    this.clip = cur;
    this.last = t;
    return hit;
  }
  reset(): void {
    this.clip = null;
    this.last = -1;
  }
}

function setCurtains(rt: StageRuntime, sx: number): void {
  const g = rt.parts.rideauG;
  const d = rt.parts.rideauD;
  if (g) g.scale.x = sx;
  if (d) d.scale.x = sx;
}

function setDoors(rt: StageRuntime, k: number): void {
  const g = rt.parts.armoire_porteG;
  const d = rt.parts.armoire_porteD;
  if (g) g.rotation.y = DOOR_OPEN * k;
  if (d) d.rotation.y = -DOOR_OPEN * k;
}

/** Position monde au-dessus de la tête du lapin (étincelles). */
function aboveHead(rt: StageRuntime, out: THREE.Vector3, dy = 0.35): THREE.Vector3 {
  rt.rig.joints.head.getWorldPosition(out);
  out.y += dy;
  return out;
}

// ───────────────────────────── RÉVEIL ─────────────────────────────

/** Le réveil (objet de la maison) : place d'origine retenue pour le remettre pile en place. */
const alarm = { ring: 0, spark: 0, curtain: 0, opening: false };

function alarmHome(rt: StageRuntime, o: THREE.Object3D): void {
  const h = rt.props.homeOf('reveil');
  const p = h?.pos;
  const r = h?.rot;
  o.position.set(p?.[0] ?? 0, p?.[1] ?? 0, p?.[2] ?? 0);
  o.rotation.set(r?.[0] ?? 0, r?.[1] ?? 0, r?.[2] ?? 0);
}

const reveil: Stage = {
  program: [
    { clip: reveil_sonne },
    { clip: frotte_yeux },
    { clip: etire_lit },
    { clip: sourire_matin },
    { clip: baille_lit },
    // Le reste du créneau : éveillé dans son lit (boucle variée de 16 s).
    { clip: reveil_eveille, secs: 3600 },
  ],
  enter(rt) {
    alarm.ring = 0;
    alarm.spark = 0;
    alarm.curtain = 0;
    alarm.opening = false;
    setCurtains(rt, CURTAIN_CLOSED);
  },
  update(rt) {
    const o = rt.props.get('reveil');
    // Le réveil sonne (secoué, petits sauts, étincelles) jusqu'au « bip » de la patte.
    const ct = clipTime(rt, reveil_sonne);
    const ringing = ct >= CH_T.ringFrom && ct < CH_T.boop;
    if (o) {
      alarmHome(rt, o);
      if (ringing) {
        alarm.ring += rt.dt;
        const r = alarm.ring;
        o.rotation.z += 0.2 * Math.sin(r * Math.PI * 2 * 18);
        o.rotation.y += 0.12 * Math.sin(r * Math.PI * 2 * 7);
        o.position.y += 0.02 * Math.abs(Math.sin(r * Math.PI * 2 * 9));
        o.position.x += 0.01 * Math.sin(r * Math.PI * 2 * 5);
        alarm.spark -= rt.dt;
        if (alarm.spark <= 0) {
          alarm.spark = 0.35;
          o.getWorldPosition(tmp);
          tmp.y += 0.3;
          rt.fx.emit('etincelle', tmp, { count: 2, scale: 0.7 });
        }
      }
    }
    // Les rideaux s'ouvrent quand il s'étire (et restent ouverts).
    if (!alarm.opening && (rt.animator.currentClip === etire_lit || rt.t > 20)) alarm.opening = true;
    if (alarm.opening && alarm.curtain < 1) {
      alarm.curtain = Math.min(1, alarm.curtain + rt.dt / 2.2);
      setCurtains(rt, CURTAIN_CLOSED + (1 - CURTAIN_CLOSED) * smooth(alarm.curtain));
    }
  },
  exit(rt) {
    setCurtains(rt, 1);
    rt.props.returnHome('reveil');
  },
};

// ───────────────────────────── ARMOIRE (habits, pyjama) ─────────────────────────────

const wardrobe = { dust: 0, hugGrip: false };
const tadaHit = new Crossing();
const closeHit = new Crossing();
const findHit = new Crossing();

/** Ouverture des portes (0 fermé → 1 grand ouvert) d'après le clip en cours. */
function doorsFor(rt: StageRuntime): number {
  const c = rt.animator.currentClip;
  const t = rt.animator.clipTime;
  if (c === armoire_ouvre) return outBack((t - CH_T.doorsOpenFrom) / (CH_T.doorsOpenTo - CH_T.doorsOpenFrom));
  if (c === armoire_ferme || c === armoire_ferme_doudou) return 1 - smooth((t - CH_T.doorsCloseFrom) / (CH_T.doorsCloseTo - CH_T.doorsCloseFrom));
  if (c === armoire_fouille || c === tada || c === miroir_admire || c === doudou_trouve) return 1;
  return 0;
}

function wardrobeEnter(rt: StageRuntime): void {
  wardrobe.dust = 0;
  wardrobe.hugGrip = false;
  tadaHit.reset();
  closeHit.reset();
  findHit.reset();
  setDoors(rt, 0);
}

function wardrobeUpdate(rt: StageRuntime): void {
  setDoors(rt, doorsFor(rt));
  // Fouille : petits nuages qui s'échappent de l'armoire (habits remués).
  if (rt.animator.currentClip === armoire_fouille && rt.animator.clipTime < 3.4) {
    wardrobe.dust -= rt.dt;
    if (wardrobe.dust <= 0) {
      wardrobe.dust = 0.7;
      rt.rig.joints.head.getWorldPosition(tmp);
      tmp.z -= 0.25;
      tmp.y += 0.05;
      rt.fx.emit('pouf', tmp, { count: 1, scale: 0.35 });
    }
  }
  // Ta-da : étincelles au-dessus de la tête.
  if (tadaHit.check(rt, tada, CH_T.tada)) rt.fx.emit('etincelle', aboveHead(rt, tmp, 0.4), { count: 8 });
  // Doudou retrouvé : étincelles. Puis il cesse de le brandir et le cale contre son ventre.
  if (findHit.check(rt, doudou_trouve, 1.2)) rt.fx.emit('etincelle', aboveHead(rt, tmp, 0.3), { count: 6 });
  const ft = clipTime(rt, doudou_trouve);
  const hug = ft >= CH_T.doudouHug;
  if (ft >= 0 && hug !== wardrobe.hugGrip) rt.props.attach('doudou', rt.rig.sockets.handR, hug ? DOUDOU_HUG : DOUDOU_BRANDI);
  wardrobe.hugGrip = ft >= 0 && hug;
  // Clac ! un petit nuage de poussière quand les portes se ferment.
  const closing = rt.animator.currentClip === armoire_ferme_doudou ? armoire_ferme_doudou : armoire_ferme;
  if (closeHit.check(rt, closing, CH_T.doorsCloseTo)) {
    const g = rt.parts.armoire_porteG;
    if (g) {
      g.getWorldPosition(tmp);
      tmp.x += 0.5;
      tmp.y += 0.2;
      tmp.z += 0.1;
      rt.fx.emit('pouf', tmp, { count: 2, scale: 0.5 });
    }
  }
}

function wardrobeExit(rt: StageRuntime): void {
  setDoors(rt, 0);
  rt.animator.dropProp('doudou');
}

const habiller: Stage = {
  program: [
    { clip: armoire_ouvre },
    { clip: armoire_fouille, secs: 7 },
    { clip: tada },
    { clip: miroir_admire, secs: 18 },
    { clip: armoire_ferme },
    idle('stand', 6),
  ],
  enter: wardrobeEnter,
  update: wardrobeUpdate,
  exit: wardrobeExit,
};

/**
 * Pyjama (le metteur en scène l'a déjà habillé, bonnet compris, d'un « pouf ») : face à nous, il ajuste
 * son bonnet, bâille en s'étirant, puis va chercher son doudou au fond de l'armoire, le brandit, le serre
 * contre son ventre, referme l'armoire et se balance en câlin jusqu'à l'histoire.
 */
const pyjama: Stage = {
  program: [
    { clip: bonnet_ajuste },
    { clip: baille_pyjama },
    { clip: armoire_ouvre },
    { clip: armoire_fouille, secs: 4.5 },
    { clip: doudou_trouve },
    { clip: armoire_ferme_doudou },
    // Le reste du créneau : câlin au doudou, de plus en plus endormi.
    { clip: calin_doudou, secs: 3600 },
  ],
  enter: wardrobeEnter,
  update: wardrobeUpdate,
  exit: wardrobeExit,
};

// ───────────────────────────── HISTOIRE ─────────────────────────────

/**
 * Le parent s'assoit dans le fauteuil bas de la chambre (house/rooms/chambre.ts : centre (5,4 ; −1,0),
 * assise à 0,33 au-dessus du sol, cap −1,2), nettement tourné vers la caméra (« ouvert au public » comme
 * au théâtre) : on voit son visage de trois quarts et les images du livre de face.
 */
const ARMCHAIR_SEAT: V3 = [5.36, 3.13, -0.98];
const ARMCHAIR_ROTY = -0.6;
/**
 * Livre d'images ouvert devant le buste du parent (repère du buste), pages tournées vers le lapin et vers
 * nous (réglé numériquement : bien devant le ventre, les pattes en tiennent les bords) ; un peu plus petit
 * que nature (le parent est grand : échelle 0,7).
 */
const BOOK_SHOW = { pos: [0, -0.1, 0.31] as V3, rot: [-0.2, 0, 0] as V3 };
const BOOK_SCALE = 0.7;
/** Livre fermé posé à plat sur les genoux (repère du bassin) : reliure en travers, couverture vers le haut. */
const BOOK_ON_LAP = { pos: [0.115, -0.03, 0.24] as V3, rot: [0, 0, Math.PI / 2] as V3 };
/** Ouverture du livre pendant la lecture (V bien ouvert). */
const BOOK_OPEN = 0.88;

type StoryPhase = 'lit' | 'ferme' | 'bisou' | 'veille';
const story = { phase: 'lit' as StoryPhase, spread: 0, turning: false, asleep: false, kissed: false, looked: false };

function storyStage(who: CastId): Stage {
  const parent = (rt: StageRuntime) => rt.extra(who);
  const holdOpenBook = (rt: StageRuntime): void => {
    const e = parent(rt);
    if (!e) return;
    rt.props.attach('livre', e.rig.joints.chest, BOOK_SHOW);
    rt.props.get('livre')?.scale.setScalar(BOOK_SCALE);
    rt.props.book.setOpen(BOOK_OPEN);
  };
  /** Le lapin regarde le livre (centre de la double page). */
  const lookAtBook = (rt: StageRuntime): void => {
    const b = rt.props.get('livre');
    if (!b) return;
    b.updateWorldMatrix(true, false);
    tmp2.set(0, 0.16, 0.05);
    b.localToWorld(tmp2);
    rt.animator.setLookTarget(tmp2);
  };
  return {
    program: [{ clip: histoire_ecoute, secs: 3600 }],
    extras: [{ who, pos: ARMCHAIR_SEAT, rotY: ARMCHAIR_ROTY, program: [{ clip: parent_lit, secs: 1e6 }] }],
    enter(rt) {
      story.phase = 'lit';
      story.turning = false;
      story.asleep = false;
      story.spread = rt.props.book.spread;
      story.kissed = false;
      story.looked = false;
      holdOpenBook(rt);
      lookAtBook(rt);
    },
    update(rt) {
      const e = parent(rt);
      if (!e) return;
      const book = rt.props.book;
      const pa = e.animator;
      // Le parent est maintenant assis : on recale le regard du lapin sur le livre.
      if (!story.looked && rt.t > 0.3) {
        story.looked = true;
        if (!story.asleep) lookAtBook(rt);
      }
      // Le lapin s'endort : il ne suit plus le livre des yeux.
      if (!story.asleep && rt.progress > 0.8) {
        story.asleep = true;
        rt.animator.setLookTarget(null);
      }
      if (story.phase === 'lit') {
        // Page tournée par la patte du parent (synchronisée avec son clip).
        const pt = pa.currentClip === parent_lit ? pa.clipTime : -1;
        if (pt >= CH_T.pageFrom && pt < CH_T.pageTo) {
          book.setTurn((pt - CH_T.pageFrom) / (CH_T.pageTo - CH_T.pageFrom));
          story.turning = true;
        } else if (story.turning) {
          book.setTurn(1);
          story.turning = false;
        }
        // Tout à la fin : le livre se ferme, le parent le pose sur ses genoux et fait un bisou.
        if (rt.progress > 0.9) {
          if (story.turning) {
            book.setTurn(1);
            story.turning = false;
          }
          story.phase = 'ferme';
          pa.play(parent_bisou, { fade: 0.4 });
        }
      } else if (story.phase === 'ferme') {
        // Le livre se referme doucement dans les pattes, puis va sur les genoux.
        const bt = pa.currentClip === parent_bisou ? pa.clipTime : CH_T.bookCloseTo;
        book.setOpen(BOOK_OPEN * (1 - smooth((bt - CH_T.bookCloseFrom) / (CH_T.bookCloseTo - CH_T.bookCloseFrom))));
        if (bt >= CH_T.bookCloseTo) {
          book.setOpen(0);
          rt.props.attach('livre', e.rig.joints.hips, BOOK_ON_LAP);
          rt.props.get('livre')?.scale.setScalar(BOOK_SCALE);
          story.phase = 'bisou';
        }
      } else if (story.phase === 'bisou') {
        if (pa.currentClip === parent_bisou && pa.clipTime >= CH_T.bisou && !story.kissed) {
          story.kissed = true;
          // Petit cœur d'étincelles sur la joue du lapin, ses oreilles frémissent.
          rt.fx.emit('etincelle', aboveHead(rt, tmp, 0.25), { count: 7, scale: 0.8 });
          rt.animator.kickEars(2);
        }
        if (pa.finished) {
          story.phase = 'veille';
          pa.play(parent_veille, { fade: 0.4 });
        }
      } else if (rt.progress < 0.9) {
        // Retour en arrière (horloge recalée) : on reprend la lecture.
        story.phase = 'lit';
        story.kissed = false;
        story.asleep = false;
        holdOpenBook(rt);
        lookAtBook(rt);
        pa.play(parent_lit, { fade: 0.4 });
      }
    },
    exit(rt) {
      const book = rt.props.book;
      book.setTurn(0);
      rt.props.returnHome('livre');
      book.setSpread(story.spread);
      rt.animator.setLookTarget(null);
      story.phase = 'lit';
      story.turning = false;
    },
  };
}

/** Maman les jours pairs, Papa les jours impairs. */
const HISTOIRE: Readonly<Record<'maman' | 'papa', Stage>> = { maman: storyStage('maman'), papa: storyStage('papa') };
const histoire = (ctx: StageContext): Stage => HISTOIRE[ctx.target.dow % 2 === 0 ? 'maman' : 'papa'];

// ───────────────────────────── DODO ─────────────────────────────

const dormir: Stage = {
  program: [
    { clip: dodo_dos, secs: 42 },
    { clip: dodo_vers_cote },
    { clip: dodo_cote, secs: 42 },
    { clip: dodo_vers_dos },
  ],
  fx: [{ kind: 'zzz', every: 3.2, at: 'tete', count: 1 }],
  update(rt) {
    // La couette se soulève doucement au rythme de la respiration de sommeil (4,2 s).
    const c = rt.parts.couette;
    if (c) c.scale.y = 1 + 0.06 * (0.5 + 0.5 * Math.sin((rt.t * Math.PI * 2) / 4.2));
  },
  exit(rt) {
    const c = rt.parts.couette;
    if (c) c.scale.set(1, 1, 1);
  },
};

/** Chambre : réveil, s'habiller, pyjama, histoire, dodo. */
export const STAGES_CHAMBRE: StageTable = {
  reveil,
  habiller,
  pyjama,
  histoire,
  dormir,
};
