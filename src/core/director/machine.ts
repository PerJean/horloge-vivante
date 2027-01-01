import { activity } from '../activities/registry';
import type { ActivityId, OutfitId, Zone } from '../activities/types';

/**
 * Planificateur PUR des transitions du lapin entre deux activités.
 * Le Director (scene/) exécute ces étapes une à une ; ici on décide seulement QUOI faire.
 */

export interface Situation {
  activity: ActivityId;
  /** Ancre où se trouve (ou doit se trouver) le lapin. */
  anchor: string;
  zone: Zone;
  outfit: OutfitId;
  backpack: boolean;
  /** Bonnet et écharpe sur cette ancre (dehors, en hiver). */
  winter: boolean;
  /** C'est l'hiver : bonnet et écharpe aussi pendant les trajets sur les chemins. */
  cold: boolean;
}

/** Chemins du village, et l'allée jusqu'à la voiture (sorties). */
export type Route = 'ecole' | 'eglise' | 'voiture';

export type Step =
  /** Finir le geste en cours (attendre le prochain exitAt du clip, 2 s au plus). */
  | { kind: 'finish' }
  /** Geste d'annonce : regarder la caméra et faire coucou. */
  | { kind: 'wave' }
  /** Ranger les objets de l'activité précédente (retour à leur place). */
  | { kind: 'stowProps' }
  /** Changer de tenue (avec un « pouf » si l'activité ne s'en charge pas elle-même). */
  | { kind: 'outfit'; outfit: OutfitId; backpack: boolean; winter: boolean; puff: boolean }
  /** Marcher dans la maison / le jardin le long du graphe de navigation jusqu'à une ancre. */
  | { kind: 'walk'; toAnchor: string }
  /** Petit trajet en ligne droite (dans l'école ou l'église). */
  | { kind: 'hop'; toAnchor: string }
  /** Trajet dehors sur un chemin du village. */
  | { kind: 'travel'; route: Route; direction: 'aller' | 'retour' }
  /** En voiture : monter et s'éloigner de la maison, ou y revenir et descendre. */
  | { kind: 'drive'; direction: 'aller' | 'retour' }
  /** Arriver : clip d'entrée de l'activité, puis ses boucles. */
  | { kind: 'enter'; activity: ActivityId };

/** Ancres de départ des chemins (côté maison) et d'arrivée (côté village). */
export const ROUTE_ENDS: Record<Route, { home: string; away: string }> = {
  ecole: { home: 'ent.porte', away: 'eco.portail' },
  eglise: { home: 'jar.portillon', away: 'egl.porte' },
  voiture: { home: 'ent.porte', away: 'rte.volant' },
};

const HOME_ZONES: Zone[] = ['maison', 'jardin'];
const isHome = (z: Zone) => HOME_ZONES.includes(z);
const routeOf = (z: Zone): Route | null => (z === 'ecole' ? 'ecole' : z === 'eglise' ? 'eglise' : z === 'sortie' ? 'voiture' : null);

/** Activités dont le clip d'entrée change lui-même la tenue (au bon moment du geste). */
const DRESSING: ActivityId[] = ['habiller', 'pyjama'];
/** Devant la baignoire : c'est là qu'il se déshabille et se rhabille. */
const BATH_SIDE = 'sdb.bord_bain';
/** À la porte du jardin : c'est là qu'il met et retire bonnet et écharpe (pour l'école, c'est à la patère). */
const GARDEN_DOOR = 'sal.porte';

export function planTransition(from: Situation, to: Situation, opts: { announce: boolean }): Step[] {
  const steps: Step[] = [{ kind: 'finish' }];
  if (opts.announce) steps.push({ kind: 'wave' });
  steps.push({ kind: 'stowProps' });

  const dressesItself = DRESSING.includes(to.activity);
  // Après le bain, il se rhabille devant la baignoire, sauf s'il va justement s'habiller à l'armoire.
  const leavesBath = from.outfit === 'bain' && to.outfit !== 'bain' && !dressesItself;
  // Avant le bain, il garde ses habits jusque devant la baignoire.
  const entersBath = to.outfit === 'bain' && from.outfit !== 'bain';
  const needOutfit = from.outfit !== to.outfit && !leavesBath && !entersBath && !dressesItself;
  const fromRoute = routeOf(from.zone);
  const toRoute = routeOf(to.zone);
  /** Habits portés au départ (en sortant du bain, il se rhabille avant toute chose). */
  const worn = leavesBath ? to.outfit : from.outfit;

  // Tenue : on se change à la maison (avant de partir) ; en revenant, après être rentré.
  // Bonnet et écharpe : mis avant de sortir, retirés une fois arrivé à l'intérieur.
  const outfit = (o: OutfitId, backpack: boolean, winter: boolean, puff = true): void => {
    steps.push({ kind: 'outfit', outfit: o, backpack, winter, puff });
  };
  const walk = (toAnchor: string): void => void steps.push({ kind: 'walk', toAnchor });
  const hop = (toAnchor: string): void => void steps.push({ kind: 'hop', toAnchor });
  const travel = (route: Route, direction: 'aller' | 'retour'): void => void steps.push({ kind: 'travel', route, direction });
  /** Sur la route, il est déjà au volant (ou y dort). */
  const auVolant = (a: string): boolean => a === 'rte.volant' || a === 'rte.dodo';
  /** Du lieu d'une activité jusqu'à la maison. */
  const rentrer = (route: Route): void => {
    if (!auVolant(from.anchor)) hop(ROUTE_ENDS[route].away);
    if (route === 'voiture') steps.push({ kind: 'drive', direction: 'retour' });
    travel(route, 'retour');
  };
  /** De la maison jusqu'à l'ancre de l'activité. */
  const partir = (route: Route): void => {
    walk(ROUTE_ENDS[route].home);
    travel(route, 'aller');
    if (route === 'voiture') steps.push({ kind: 'drive', direction: 'aller' });
    if (!auVolant(to.anchor)) hop(to.anchor);
  };
  /** Se déshabiller devant la baignoire (bonnet d'hiver compris). */
  const undress = (): void => {
    walk(BATH_SIDE);
    outfit('bain', false, false);
  };

  if (leavesBath) {
    walk(BATH_SIDE);
    outfit(to.outfit, false, false);
  }

  if (isHome(from.zone) && isHome(to.zone)) {
    if (from.winter !== to.winter) {
      walk(GARDEN_DOOR);
      outfit(needOutfit ? to.outfit : worn, to.backpack, to.winter);
    } else if (needOutfit) outfit(to.outfit, to.backpack, to.winter);
    if (entersBath) undress();
    if (from.anchor !== to.anchor) walk(to.anchor);
  } else if (isHome(from.zone) && toRoute) {
    // Départ : tenue, bonnet, cartable à la patère (école), sortie, chemin.
    const wrapUp = to.cold && !to.backpack && !from.winter;
    if (wrapUp && toRoute === 'eglise') walk(GARDEN_DOOR);
    if (wrapUp && toRoute === 'voiture') walk('ent.patere');
    if (needOutfit || wrapUp) outfit(to.outfit, false, from.winter || wrapUp);
    if (to.backpack) {
      walk('ent.patere');
      outfit(to.outfit, true, to.cold, false);
    }
    partir(toRoute);
    if (to.cold && !to.winter) outfit(to.outfit, to.backpack, false);
  } else if (fromRoute && isHome(to.zone)) {
    // Retour : bonnet, chemin, cartable raccroché, puis la pièce de destination.
    if (to.cold && !from.winter) outfit(worn, from.backpack, true);
    rentrer(fromRoute);
    if (from.backpack) {
      walk('ent.patere');
      outfit(needOutfit ? to.outfit : worn, false, to.winter, false);
    } else if (needOutfit || (to.cold && !to.winter)) {
      if (to.cold && !to.winter && fromRoute === 'eglise') walk(GARDEN_DOOR);
      if (to.cold && !to.winter && fromRoute === 'voiture') walk('ent.patere');
      outfit(needOutfit ? to.outfit : worn, false, to.winter);
    }
    if (entersBath) undress();
    if (to.anchor !== (from.backpack ? 'ent.patere' : ROUTE_ENDS[fromRoute].home)) walk(to.anchor);
  } else if (fromRoute && toRoute && fromRoute === toRoute) {
    // Même lieu (classe → cantine, cour → classe) : petit déplacement.
    if (needOutfit || (to.winter && !from.winter)) outfit(to.outfit, to.backpack, from.winter || to.winter);
    if (from.anchor !== to.anchor && !(auVolant(from.anchor) && auVolant(to.anchor))) hop(to.anchor);
    if (from.winter && !to.winter) outfit(to.outfit, to.backpack, false);
  } else if (fromRoute && toRoute) {
    // D'un lieu à l'autre (docteur pendant l'école) : on repasse par la maison, où reste le cartable.
    if (to.cold && !from.winter) outfit(worn, from.backpack, true);
    rentrer(fromRoute);
    if (from.backpack !== to.backpack) {
      walk('ent.patere');
      outfit(to.outfit, to.backpack, to.cold, needOutfit);
    } else if (needOutfit) outfit(to.outfit, to.backpack, to.cold);
    partir(toRoute);
    if (to.cold && !to.winter) outfit(to.outfit, to.backpack, false);
  }

  steps.push({ kind: 'enter', activity: to.activity });
  return steps;
}

/** Durée estimée (ms) d'une suite d'étapes ; `walkMs` = estimation fournie par le graphe de navigation. */
export function estimateMs(steps: Step[], walkMs: (toAnchor: string) => number = () => 8000): number {
  let ms = 0;
  for (const s of steps) {
    switch (s.kind) {
      case 'finish': ms += 1000; break;
      case 'wave': ms += 1300; break;
      case 'stowProps': ms += 400; break;
      case 'outfit': ms += s.puff ? 900 : 700; break;
      case 'walk': ms += walkMs(s.toAnchor); break;
      case 'hop': ms += 2500; break;
      case 'travel': ms += s.route === 'voiture' ? 6000 : 22000; break;
      case 'drive': ms += 7000; break;
      case 'enter': ms += 1500; break;
    }
  }
  return ms;
}

/** Faut-il placer le lapin directement (sans le faire marcher) ? */
export function shouldSnap(ctx: {
  remainingMs: number;
  estimateMs: number;
  jumped: boolean;
  hiddenMs: number;
  force: boolean;
}): boolean {
  return ctx.force || ctx.jumped || ctx.hiddenMs > 60_000 || ctx.remainingMs < ctx.estimateMs + 5000;
}

/** Situation cible d'une activité (zone et ancre du registre). */
export function situationFor(a: ActivityId, outfit: OutfitId, anchorOverride?: string, saison: { winter?: boolean; cold?: boolean } = {}): Situation {
  const def = activity(a);
  return {
    activity: def.id,
    anchor: anchorOverride ?? def.ancre,
    zone: def.zone,
    outfit,
    backpack: def.zone === 'ecole',
    winter: saison.winter ?? false,
    cold: saison.cold ?? saison.winter ?? false,
  };
}
