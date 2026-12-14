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
}

export type Route = 'ecole' | 'eglise';

export type Step =
  /** Finir le geste en cours (attendre le prochain exitAt du clip, 2 s au plus). */
  | { kind: 'finish' }
  /** Geste d'annonce : regarder la caméra et faire coucou. */
  | { kind: 'wave' }
  /** Ranger les objets de l'activité précédente (retour à leur place). */
  | { kind: 'stowProps' }
  /** Changer de tenue (avec un « pouf » si l'activité ne s'en charge pas elle-même). */
  | { kind: 'outfit'; outfit: OutfitId; backpack: boolean; puff: boolean }
  /** Marcher dans la maison / le jardin le long du graphe de navigation jusqu'à une ancre. */
  | { kind: 'walk'; toAnchor: string }
  /** Petit trajet en ligne droite (dans l'école ou l'église). */
  | { kind: 'hop'; toAnchor: string }
  /** Trajet dehors sur un chemin du village. */
  | { kind: 'travel'; route: Route; direction: 'aller' | 'retour' }
  /** Arriver : clip d'entrée de l'activité, puis ses boucles. */
  | { kind: 'enter'; activity: ActivityId };

/** Ancres de départ des chemins (côté maison) et d'arrivée (côté village). */
export const ROUTE_ENDS: Record<Route, { home: string; away: string }> = {
  ecole: { home: 'ent.porte', away: 'eco.portail' },
  eglise: { home: 'jar.portillon', away: 'egl.porte' },
};

const HOME_ZONES: Zone[] = ['maison', 'jardin'];
const isHome = (z: Zone) => HOME_ZONES.includes(z);
const routeOf = (z: Zone): Route | null => (z === 'ecole' ? 'ecole' : z === 'eglise' ? 'eglise' : null);

/** Activités dont le clip d'entrée change lui-même la tenue (au bon moment du geste). */
const DRESSING: ActivityId[] = ['habiller', 'pyjama'];

export function planTransition(from: Situation, to: Situation, opts: { announce: boolean }): Step[] {
  const steps: Step[] = [{ kind: 'finish' }];
  if (opts.announce) steps.push({ kind: 'wave' });
  steps.push({ kind: 'stowProps' });

  const dressesItself = DRESSING.includes(to.activity);
  const needOutfit = from.outfit !== to.outfit && !dressesItself;
  const fromRoute = routeOf(from.zone);
  const toRoute = routeOf(to.zone);

  // Tenue : on se change à la maison (avant de partir) ; en revenant, après être rentré.
  const outfitStep = (backpack: boolean, puff: boolean): Step => ({ kind: 'outfit', outfit: to.outfit, backpack, puff });

  if (isHome(from.zone) && isHome(to.zone)) {
    if (needOutfit) steps.push(outfitStep(to.backpack, true));
    if (from.anchor !== to.anchor) steps.push({ kind: 'walk', toAnchor: to.anchor });
  } else if (isHome(from.zone) && toRoute) {
    // Départ : tenue, cartable à la patère (école), sortie, chemin.
    if (needOutfit) steps.push(outfitStep(false, true));
    if (to.backpack) {
      steps.push({ kind: 'walk', toAnchor: 'ent.patere' });
      steps.push({ kind: 'outfit', outfit: to.outfit, backpack: true, puff: false });
    }
    steps.push({ kind: 'walk', toAnchor: ROUTE_ENDS[toRoute].home });
    steps.push({ kind: 'travel', route: toRoute, direction: 'aller' });
    steps.push({ kind: 'hop', toAnchor: to.anchor });
  } else if (fromRoute && isHome(to.zone)) {
    // Retour : chemin, cartable raccroché, puis la pièce de destination.
    steps.push({ kind: 'hop', toAnchor: ROUTE_ENDS[fromRoute].away });
    steps.push({ kind: 'travel', route: fromRoute, direction: 'retour' });
    if (from.backpack) {
      steps.push({ kind: 'walk', toAnchor: 'ent.patere' });
      steps.push({ kind: 'outfit', outfit: needOutfit ? to.outfit : from.outfit, backpack: false, puff: false });
    }
    if (needOutfit && !from.backpack) steps.push(outfitStep(false, true));
    if (to.anchor !== (from.backpack ? 'ent.patere' : ROUTE_ENDS[fromRoute].home)) {
      steps.push({ kind: 'walk', toAnchor: to.anchor });
    }
  } else if (fromRoute && toRoute && fromRoute === toRoute) {
    // Même lieu (classe → cantine) : petit déplacement.
    if (needOutfit) steps.push(outfitStep(to.backpack, true));
    if (from.anchor !== to.anchor) steps.push({ kind: 'hop', toAnchor: to.anchor });
  } else if (fromRoute && toRoute) {
    // De l'école à l'église (rare) : on repasse par la maison.
    steps.push({ kind: 'hop', toAnchor: ROUTE_ENDS[fromRoute].away });
    steps.push({ kind: 'travel', route: fromRoute, direction: 'retour' });
    if (needOutfit) steps.push(outfitStep(to.backpack, true));
    steps.push({ kind: 'walk', toAnchor: ROUTE_ENDS[toRoute].home });
    steps.push({ kind: 'travel', route: toRoute, direction: 'aller' });
    steps.push({ kind: 'hop', toAnchor: to.anchor });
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
      case 'travel': ms += 22000; break;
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
export function situationFor(a: ActivityId, outfit: OutfitId, anchorOverride?: string): Situation {
  const def = activity(a);
  return {
    activity: def.id,
    anchor: anchorOverride ?? def.ancre,
    zone: def.zone,
    outfit,
    backpack: def.zone === 'ecole',
  };
}
