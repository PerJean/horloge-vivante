import { activity } from '../core/activities/registry';
import type { ActivityId, OutfitId, RoomId, Zone } from '../core/activities/types';
import { outfitAt, previousOccurrence } from '../core/schedule/resolve';
import type { GenreSortie } from '../core/activities/sorties';
import { schoolPhase, type SchoolPhase } from '../core/schedule/schoolDay';
import type { Planning, Resolved } from '../core/schedule/types';
import { isWinterMonth } from '../core/season';
import { parseLocal } from '../core/time/civil';
import type { Posture } from './contracts';
import { STAGES_BAIN } from './stages/bain';
import { STAGES_CHAMBRE } from './stages/chambre';
import { STAGES_CUISINE } from './stages/cuisine';
import { STAGES_DEHORS } from './stages/dehors';
import { STAGES_JEUX } from './stages/jeux';
import { STAGES_SORTIE } from './stages/sortie';
import { idle, type Stage, type StageTable } from './stages/types';

export { idleFor, onPosture } from './stages/types';
export type { ExtraSpec, FxSpec, ProgramItem, Stage, StageContext, StageRuntime, CastId } from './stages/types';

/**
 * MISE EN SCÈNE : où est le lapin et ce qu'il fait (ancre, plan, programme de clips, objets posés,
 * particules, autres personnages). Tout se déduit de (heure, planning) : aucune mémoire cachée.
 *
 * Les mises en scène sont rangées par groupe dans scene/stages/ (chambre, bain, cuisine, jeux, dehors, sortie) ;
 * leurs clips dans anim/clips/ (fichier du même nom).
 */

/** Cible du lapin à un instant donné. */
export interface Target {
  /** Clé stable : change seulement quand le lapin doit aller ailleurs ou faire autre chose. */
  key: string;
  activity: ActivityId;
  anchor: string;
  zone: Zone;
  room: RoomId;
  outfit: OutfitId;
  backpack: boolean;
  /** Bonnet et écharpe à cet endroit : dehors (jardin, cour de l'école, voiture découverte), en hiver. */
  winter: boolean;
  /** C'est l'hiver : bonnet et écharpe aussi sur les chemins. */
  cold: boolean;
  shot: string;
  /** Images par seconde conseillées pendant l'activité. */
  fps: number;
  /** Phase de la journée d'école (null hors école). */
  phase: SchoolPhase | null;
  /** Ce que montre la pancarte de la voiture (null hors sortie). */
  sortie: GenreSortie | null;
  /** Jour de la semaine (0 = dimanche) et mois (0 = janvier) : famille le dimanche, saisons. */
  dow: number;
  month: number;
}

// ───────────────────────────── Mises en scène par activité ─────────────────────────────

const TABLES: StageTable[] = [STAGES_CHAMBRE, STAGES_BAIN, STAGES_CUISINE, STAGES_JEUX, STAGES_DEHORS, STAGES_SORTIE];

/** Mise en scène d'une activité (repli : repos dans la posture de l'ancre). */
export function stageOf(target: Target, posture: Posture): Stage {
  for (const t of TABLES) {
    const e = t[target.activity];
    if (e) return typeof e === 'function' ? e({ target, posture }) : e;
  }
  return { program: [idle(posture)] };
}

// ───────────────────────────── Cible à un instant donné ─────────────────────────────

/** Ancre et plan de chaque phase de la journée d'école. */
const SCHOOL: Record<SchoolPhase, { anchor: string; shot: string; room: RoomId }> = {
  arrivee: { anchor: 'eco.cour', shot: 'ECOLE_COUR', room: 'ecole_cour' },
  classe: { anchor: 'eco.pupitre', shot: 'ECOLE_CLASSE', room: 'ecole_classe' },
  recre: { anchor: 'eco.cour', shot: 'ECOLE_COUR', room: 'ecole_cour' },
  sortie: { anchor: 'eco.cour', shot: 'ECOLE_COUR', room: 'ecole_cour' },
  cantine: { anchor: 'eco.cantine', shot: 'ECOLE_CANTINE', room: 'ecole_cantine' },
};

/** Une sortie commence et finit en voiture : 10 min au plus, un tiers du temps pour une sortie courte. */
const ROULE_MIN = 10;
function etapeSortie(r: Resolved, now: Date): { anchor: string; shot: string } {
  if (r.nuit) return { anchor: 'rte.dodo', shot: 'ROUTE_VOITURE' };
  const s = r.current.sortie;
  const prevu = (s && parseLocal(s.de)) ?? r.current.start;
  // Parti en avance (appui long) : il roule dès maintenant.
  const de = prevu < r.current.start ? prevu : r.current.start;
  const a = (s && parseLocal(s.a)) ?? r.end;
  const roule = Math.min(ROULE_MIN * 60_000, (a.getTime() - de.getTime()) / 3);
  const t = now.getTime();
  if (t - de.getTime() < roule || a.getTime() - t <= roule) return { anchor: 'rte.volant', shot: 'ROUTE_VOITURE' };
  return { anchor: 'rte.arret', shot: 'ROUTE_ARRET' };
}

/** Jeux dehors : on change de coin du jardin toutes les 15 minutes (balançoire, potager, bac à sable). */
const JARDIN_MIN = 15;
const JARDIN_COINS: readonly { anchor: string; shot: string }[] = [
  { anchor: 'jar.balancoire', shot: 'JARDIN_BALANCOIRE' },
  { anchor: 'jar.potager', shot: 'JARDIN_POTAGER' },
  { anchor: 'jar.bac_sable', shot: 'JARDIN_SABLE' },
];
function coinDuJardin(r: Resolved, now: Date): { anchor: string; shot: string } {
  const bloc = JARDIN_MIN * 60_000;
  const total = r.end.getTime() - r.current.start.getTime();
  // Un dernier morceau de moins de 5 minutes ne vaut pas un déplacement : il reste où il est.
  const blocs = Math.max(1, Math.floor((total + bloc - 5 * 60_000) / bloc));
  const i = Math.floor((now.getTime() - r.current.start.getTime()) / bloc);
  return JARDIN_COINS[Math.min(blocs - 1, Math.max(0, i)) % JARDIN_COINS.length]!;
}

/** Où doit être le lapin, et que doit-il faire, à l'instant `now`. */
export function targetAt(planning: Planning, r: Resolved, now: Date): Target {
  const def = activity(r.current.activity);
  const prev = previousOccurrence(planning, r.current);
  const prevZone = prev ? activity(prev.activity).zone : null;
  const phase = schoolPhase(r, now, prevZone);
  const school = phase ? SCHOOL[phase] : null;
  // Église : dans les 12 dernières minutes (créneau d'au moins 40 min), il va allumer un lumignon.
  const slotMs = r.end.getTime() - r.current.start.getTime();
  const cierges = def.id === 'eglise' && slotMs >= 40 * 60_000 && r.remainingMs <= 12 * 60_000;
  const coin = def.id === 'jouer_dehors' ? coinDuJardin(r, now) : null;
  const etape = def.id === 'sortie' ? etapeSortie(r, now) : null;
  const anchor = etape?.anchor ?? school?.anchor ?? coin?.anchor ?? (cierges ? 'egl.cierges' : def.ancre);
  // À table, plan plus serré quand il mange seul ; plan large le dimanche midi et au dîner, en famille.
  const seul = def.id === 'petit_dej' || def.id === 'gouter' || (def.id === 'dejeuner' && now.getDay() !== 0);
  const shot = etape?.shot ?? school?.shot ?? coin?.shot ?? (cierges ? 'EGLISE_CIERGES' : seul ? 'CUISINE_SEUL' : def.plan);
  const room = school?.room ?? def.piece;
  const cold = isWinterMonth(now.getMonth());
  return {
    // Deux sorties à la suite : même ancre, mais la pancarte change.
    key: `${def.id}|${anchor}${r.current.sortie && etape ? `|${r.current.sortie.id}` : ''}`,
    activity: def.id,
    anchor,
    zone: def.zone,
    room,
    // Le bain se prend toujours sans habits, même forcé par l'URL hors de son créneau.
    outfit: def.tenue === 'bain' ? 'bain' : outfitAt(planning, now),
    backpack: def.zone === 'ecole' && phase !== 'cantine' && phase !== 'classe' && phase !== 'recre',
    winter: cold && (room === 'jardin' || room === 'ecole_cour' || room === 'route'),
    cold,
    shot,
    fps: def.fps,
    phase,
    sortie: etape ? (r.current.sortie?.genre ?? 'autre') : null,
    dow: now.getDay(),
    month: now.getMonth(),
  };
}

