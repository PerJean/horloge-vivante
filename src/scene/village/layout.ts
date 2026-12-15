/**
 * Plan du village (données PURES, sans three) : emplacements de l'école et de l'église,
 * ancres et plans de caméra en repère LOCAL de chaque bâtiment, points de contrôle des chemins.
 *
 * Repère monde : y vers le haut, la façade ouverte de la maison regarde +z, 1 u ≈ hauteur du lapin.
 * Repère local d'un bâtiment : façade ouverte vers +z local ; monde = pos + Ry(rotY)·local.
 * Voir docs/conception.md §8 et docs/conception-scene.md §2.3 à §2.5.
 *
 * Ce module n'importe que des types : il peut être lu par les tests sous Node (et par core/nav si besoin).
 */
import type { RoomId } from '../../core/activities/types';
import type { Posture } from '../contracts';

export type V3 = [number, number, number];

export interface Site {
  pos: V3;
  rotY: number;
}

/** École : à GAUCHE de la maison, façade tournée vers la maison. */
export const SCHOOL_SITE: Readonly<Site> = { pos: [-25, 0, -6], rotY: 0.35 };
/** Église : à DROITE de la maison, façade tournée vers la maison. */
export const CHURCH_SITE: Readonly<Site> = { pos: [24, 0, -8], rotY: -0.35 };

// ───────────────────────────── Transformations ─────────────────────────────

/** Point local → monde (même convention que Object3D.rotation.y). */
export function toWorld(site: Readonly<Site>, p: Readonly<V3>): V3 {
  const c = Math.cos(site.rotY);
  const s = Math.sin(site.rotY);
  return [site.pos[0] + p[0] * c + p[2] * s, site.pos[1] + p[1], site.pos[2] - p[0] * s + p[2] * c];
}

/** Point monde → local. */
export function toLocal(site: Readonly<Site>, p: Readonly<V3>): V3 {
  const c = Math.cos(site.rotY);
  const s = Math.sin(site.rotY);
  const x = p[0] - site.pos[0];
  const z = p[2] - site.pos[2];
  return [x * c - z * s, p[1] - site.pos[1], x * s + z * c];
}

export const RAD2DEG = 180 / Math.PI;

// ───────────────────────────── Ancres et plans (repère local) ─────────────────────────────

export interface LocalAnchor {
  pos: V3;
  rotY: number;
  room: RoomId;
  posture: Posture;
}

export interface LocalShot {
  center: V3;
  w: number;
  h: number;
  /** degrés, 0 = de face depuis +z local */
  yaw: number;
  /** degrés vers le bas */
  pitch: number;
}

/** Ancre locale → ancre monde (le cap s'ajoute à la rotation du bâtiment). */
export function anchorToWorld(site: Readonly<Site>, a: Readonly<LocalAnchor>): LocalAnchor {
  return { pos: toWorld(site, a.pos), rotY: a.rotY + site.rotY, room: a.room, posture: a.posture };
}

/** Plan local → plan monde (le lacet s'ajoute à la rotation du bâtiment, en degrés). */
export function shotToWorld(site: Readonly<Site>, s: Readonly<LocalShot>): LocalShot {
  return { center: toWorld(site, s.center), w: s.w, h: s.h, yaw: s.yaw + site.rotY * RAD2DEG, pitch: s.pitch };
}

// ───────────────────────────── École : dimensions ─────────────────────────────

/** Dimensions de l'école (repère local). */
export const SCHOOL = {
  /** faces extérieures des murs de côté */
  x0: -5.0,
  x1: 5.0,
  /** face extérieure du mur du fond */
  zBack: -2.2,
  /** façade ouverte (bord avant des dalles) */
  zFront: 2.0,
  wall: 0.15,
  /** dessus du plancher (la dalle avant forme une petite marche crème) */
  floorY: 0.12,
  /** dessous du plafond */
  ceilY: 2.9,
  /** dessus de la dalle de plafond = base du toit */
  roofBaseY: 3.08,
  /** faîtage (toit à deux pans, faîtage selon x) */
  ridgeY: 4.35,
  ridgeZ: -0.1,
  /** cloison classe | cantine (centre, épaisseur 0,12) */
  partX: 0.6,
  /** hauteur d'assise des chaises et du banc */
  seatH: 0.5,
  /** hauteur des pupitres et de la table de cantine */
  deskH: 0.7,
} as const;

/** Cap des élèves en classe (de ¾ entre le tableau à gauche et la caméra). */
export const PUPIL_ROT = -0.5;
/** Tableau noir sur le mur gauche : centre (z, y) et taille. */
export const BOARD = { z: 0.45, y: 1.55, w: 1.9, h: 0.95 } as const;
/** Portail de la cour, dans le pan coupé avant droit ; normale sortante (0,707 ; 0,707). */
export const GATE = { center: [3.5, 0, 6.6] as V3, width: 1.3 } as const;
/** Cour : contour (pan coupé avant droit où se trouve le portail). Les coins du pan coupé sont en (x, z). */
export const YARD = {
  x0: -7.0,
  x1: 4.8,
  zFrontWall: 2.0,
  z1: 7.9,
  chamferA: [2.2, 7.9] as readonly [number, number],
  chamferB: [4.8, 5.3] as readonly [number, number],
} as const;
/** Marelle peinte (cases le long de x, de x0 vers la droite, centrée en z). */
export const HOPSCOTCH = { x0: -4.6, z: 4.05, cell: 0.5 } as const;
/**
 * Toboggan (avant gauche de la cour, hors des couloirs de caméra de la classe et de la cantine) :
 * plateforme en haut de l'échelle (échelle côté −x) et bas de la glissière (vers +x).
 */
export const SLIDE = { top: [-4.6, 1.0, 6.95] as V3, bottom: [-2.6, 0.22, 6.95] as V3 } as const;
/** Arbre de la cour (tronc, arrière gauche) ; le banc est dessous, le long du muret gauche. */
export const YARD_TREE: V3 = [-6.05, 0, 3.3];

const seat = SCHOOL.floorY + SCHOOL.seatH;

/** Places assises en classe : rang avant (z 0,35) et rang arrière (z −1,0), décalés pour ne pas se masquer. */
export const PUPIL_SEATS: Readonly<Record<string, V3>> = {
  'eco.copain1': [-3.35, seat, 0.35],
  'eco.pupitre': [-2.05, seat, 0.35],
  'eco.copain2': [-0.75, seat, 0.35],
  'eco.copain3': [-2.85, seat, -1.0],
  'eco.copain4': [-1.55, seat, -1.0],
};

/** Places au banc de la cantine (derrière la table, face caméra). */
export const CANTEEN_SEATS: Readonly<Record<string, V3>> = {
  'eco.cantine_copain1': [1.45, seat, -1.35],
  'eco.cantine': [2.3, seat, -1.35],
  'eco.cantine_copain2': [3.15, seat, -1.35],
  'eco.cantine_copain3': [4.0, seat, -1.35],
};

export const SCHOOL_ANCHORS_LOCAL: Readonly<Record<string, LocalAnchor>> = {
  // Classe
  ...Object.fromEntries(
    Object.entries(PUPIL_SEATS).map(([k, p]) => [k, { pos: p, rotY: PUPIL_ROT, room: 'ecole_classe', posture: 'sit' } as LocalAnchor]),
  ),
  // Debout au bout du tableau, devant son bureau : hors de l'axe caméra des élèves du premier rang
  'eco.maitresse': { pos: [-4.4, SCHOOL.floorY, -0.78], rotY: 0.95, room: 'ecole_classe', posture: 'stand' },
  // Cantine
  ...Object.fromEntries(
    Object.entries(CANTEEN_SEATS).map(([k, p]) => [k, { pos: p, rotY: 0, room: 'ecole_cantine', posture: 'sit' } as LocalAnchor]),
  ),
  // Cour
  // Au bout de la marelle, les copains de part et d'autre (tout le jeu tient dans le plan ECOLE_COUR)
  'eco.cour': { pos: [-1.0, 0, 4.75], rotY: 0, room: 'ecole_cour', posture: 'stand' },
  'eco.cour_copain1': { pos: [-2.5, 0, 5.55], rotY: 0.5, room: 'ecole_cour', posture: 'stand' },
  'eco.cour_copain2': { pos: [0.6, 0, 5.45], rotY: -0.5, room: 'ecole_cour', posture: 'stand' },
  // Départ de la marelle (case 1), tourné vers les cases (+x) mais de ¾ vers la caméra
  'eco.marelle': { pos: [-5.05, 0.02, 4.05], rotY: 0.9, room: 'ecole_cour', posture: 'stand' },
  // Pied de l'échelle du toboggan (tourné vers l'échelle) et arrivée en bas de la glissière
  'eco.toboggan': { pos: [-5.75, 0, 6.95], rotY: Math.PI / 2, room: 'ecole_cour', posture: 'stand' },
  'eco.toboggan_bas': { pos: [-2.0, 0, 6.55], rotY: 0.5, room: 'ecole_cour', posture: 'stand' },
  // Juste derrière le portail, face caméra (arrivée / sortie)
  'eco.portail': { pos: [2.95, 0, 6.05], rotY: 0, room: 'ecole_cour', posture: 'stand' },
};

/**
 * Plans de l'école. Les plans d'activité (classe, cantine, cour) cadrent la pièce active entière (tableau et
 * bibliothèque compris pour la classe) ; le lapin à son ancre fait ≈ ⅓ de la hauteur de l'image en plein
 * écran et ≈ ¼ avec le HUD réel en paysage 1180 × 820 (zone libre à droite de l'horloge, au-dessus de la
 * bulle : le plan y est centré). La caméra de la classe et de la cantine reste SOUS le plafond (y < 2,9) et
 * passe au-dessus du muret : ni toit, ni cour au premier plan.
 */
export const SCHOOL_SHOTS_LOCAL: Readonly<Record<string, LocalShot>> = {
  ECOLE_CLASSE: { center: [-2.6, 1.2, -0.2], w: 5.7, h: 3.05, yaw: 18, pitch: 8 },
  ECOLE_CANTINE: { center: [2.72, 1.2, -0.9], w: 4.5, h: 2.5, yaw: 4, pitch: 7 },
  // yaw −10 : la caméra sort de l'axe de l'arbre de l'île en (−21 ; 7,2) monde, qui masquait le portail
  ECOLE_COUR: { center: [-2.2, 0.9, 4.9], w: 6.6, h: 3.5, yaw: -10, pitch: 14 },
  ECOLE_DEHORS: { center: [-0.6, 2.0, 3.4], w: 14, h: 7.5, yaw: 16, pitch: 12 },
};

// ───────────────────────────── Église : dimensions ─────────────────────────────

export const CHURCH = {
  x0: -3.6,
  x1: 3.6,
  zBack: -2.3,
  zFront: 1.9,
  wall: 0.18,
  floorY: 0.15,
  wallTop: 3.4,
  roofBaseY: 3.55,
  ridgeY: 5.15,
  ridgeZ: -0.2,
  /** clocher (arrière droit) */
  tower: { x0: 3.6, x1: 5.2, z0: -2.6, z1: -1.0, top: 5.7, spire: 2.4 },
  /** porte sur le mur droit (centre z, largeur, hauteur au-dessus du plancher) */
  door: { z: -0.15, w: 1.0, h: 2.0 },
  pewSeatH: 0.46,
  cushionH: 0.1,
} as const;

/** Cap des fidèles : bancs « en épi », tournés vers l'autel (à gauche) et de ¾ vers la caméra. */
export const PEW_ROT = -0.85;
const pf: V3 = [Math.sin(PEW_ROT), 0, Math.cos(PEW_ROT)];
const pu: V3 = [Math.cos(PEW_ROT), 0, -Math.sin(PEW_ROT)];
/** Banc de la famille (premier rang). */
export const FAMILY_PEW = { center: [-0.55, 0, -0.4] as V3, length: 3.1 } as const;
/** Bancs : centre, longueur (axe = PEW_U), cap PEW_ROT. */
export const PEWS: readonly { center: V3; length: number }[] = [
  FAMILY_PEW,
  { center: [-0.55 - 1.15 * pf[0] + 0.25 * pu[0], 0, -0.4 - 1.15 * pf[2] + 0.25 * pu[2]], length: 2.4 },
  { center: [-0.55 - 2.3 * pf[0] + 0.9 * pu[0], 0, -0.4 - 2.3 * pf[2] + 0.9 * pu[2]], length: 1.6 },
];
/** Direction « devant » des fidèles et axe des bancs. */
export const PEW_F = pf;
export const PEW_U = pu;

const pewSeat = CHURCH.floorY + CHURCH.pewSeatH;
const fc = FAMILY_PEW.center;
/** Espacement des places sur le banc (les parents sont grands : on évite qu'ils masquent le lapin). */
export const FAMILY_SPACING = 1.0;

/** Porte-cierges (près de l'avant droit, bas pour que le lapin y arrive). */
export const CANDLE_STAND = { pos: [2.55, CHURCH.floorY, 1.3] as V3, count: 8, lit: 3 } as const;
/** Parvis (dehors, devant la porte du mur droit) : arrivée du chemin. */
export const PARVIS_LOCAL: V3 = [4.45, 0, CHURCH.door.z];

export const CHURCH_ANCHORS_LOCAL: Readonly<Record<string, LocalAnchor>> = {
  'egl.banc': { pos: [fc[0], pewSeat + CHURCH.cushionH, fc[2]], rotY: PEW_ROT, room: 'eglise', posture: 'sit' },
  'egl.papa': {
    pos: [fc[0] - FAMILY_SPACING * pu[0], pewSeat, fc[2] - FAMILY_SPACING * pu[2]],
    rotY: PEW_ROT, room: 'eglise', posture: 'sit',
  },
  'egl.maman': {
    pos: [fc[0] + FAMILY_SPACING * pu[0], pewSeat, fc[2] + FAMILY_SPACING * pu[2]],
    rotY: PEW_ROT, room: 'eglise', posture: 'sit',
  },
  // À gauche du porte-cierges (et non derrière : on le voit en entier), tourné vers le lumignon neuf, de ¾
  'egl.cierges': { pos: [1.8, CHURCH.floorY, 1.25], rotY: 1.05, room: 'eglise', posture: 'stand' },
  'egl.cierges_maman': { pos: [1.0, CHURCH.floorY, 0.7], rotY: 0.8, room: 'eglise', posture: 'stand' },
  // Juste à l'intérieur de la porte, tourné vers la nef
  'egl.porte': { pos: [3.0, CHURCH.floorY, CHURCH.door.z], rotY: -Math.PI / 2, room: 'eglise', posture: 'stand' },
  // Dehors, au bout du chemin, tourné vers la porte
  'egl.parvis': { pos: PARVIS_LOCAL, rotY: -Math.PI / 2, room: 'eglise', posture: 'stand' },
};

/**
 * Plans de l'église. EGLISE : la famille sur son banc, l'autel, la rosace (lapin ≈ ⅓ de la hauteur en plein
 * écran, ≈ ¼ avec le HUD) ; la caméra, décalée vers −x (yaw −15°), voit les fidèles de ¾ et reste sous la
 * voûte. EGLISE_BANC (gros plan de la famille) et EGLISE_CIERGES (le lapin à côté du porte-cierges, Maman
 * derrière) sont des plans de détail ; EGLISE_DEHORS montre toute l'église, clocher compris, et le parvis.
 */
export const CHURCH_SHOTS_LOCAL: Readonly<Record<string, LocalShot>> = {
  EGLISE: { center: [-1.45, 1.22, -0.45], w: 5.0, h: 2.8, yaw: -15, pitch: 8 },
  EGLISE_BANC: { center: [-0.6, 1.05, -0.4], w: 3.8, h: 2.3, yaw: -15, pitch: 8 },
  EGLISE_CIERGES: { center: [1.6, 1.05, 0.75], w: 5.6, h: 3.1, yaw: -8, pitch: 10 },
  EGLISE_DEHORS: { center: [1.5, 3.7, 0.2], w: 11.5, h: 9.2, yaw: 22, pitch: 10 },
};

/**
 * Lampe principale de chaque pièce (repère local du bâtiment) : la lumière ponctuelle mobile de env/ s'y
 * place le soir (comme lampPositions de la maison). Entre les deux suspensions de la pièce, un peu plus bas.
 * La cour n'a pas de lampe (dehors).
 */
export const SCHOOL_LAMPS_LOCAL: Readonly<Partial<Record<RoomId, V3>>> = {
  ecole_classe: [-2.1, SCHOOL.ceilY - 0.55, -0.1],
  ecole_cantine: [2.75, SCHOOL.ceilY - 0.55, -0.5],
};
export const CHURCH_LAMPS_LOCAL: Readonly<Partial<Record<RoomId, V3>>> = {
  eglise: [0.55, CHURCH.wallTop - 0.8, -0.3],
};

// ───────────────────────────── Chemins (repère monde) ─────────────────────────────

const round2 = (p: V3): V3 => [Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100, Math.round(p[2] * 100) / 100];
const schoolAnchor = (id: string): LocalAnchor => SCHOOL_ANCHORS_LOCAL[id] as LocalAnchor;
const churchAnchor = (id: string): LocalAnchor => CHURCH_ANCHORS_LOCAL[id] as LocalAnchor;

/** Portail de l'école et parvis de l'église, en monde. */
export const GATE_WORLD: V3 = round2(toWorld(SCHOOL_SITE, GATE.center));
export const PARVIS_WORLD: V3 = round2(toWorld(CHURCH_SITE, PARVIS_LOCAL));

/**
 * Bouts des chemins. Côté maison : l'ancre `ent.porte` (dans l'entrée, devant la porte) et le portillon du
 * jardin (côté jardin, nœud `jar_portillon_in` de core/nav). Côté village : les ancres `eco.portail` (juste
 * derrière le portail de la cour) et `egl.porte` (juste derrière la porte de l'église), c'est-à-dire
 * ROUTE_ENDS.away de core/director/machine.ts : le trajet se termine exactement là où l'activité reprend.
 */
export const PATH_ENDS = {
  ecole: { home: [-5.5, 0, -0.3] as V3, away: round2(toWorld(SCHOOL_SITE, schoolAnchor('eco.portail').pos)) },
  eglise: { home: [13.75, 0, 0.5] as V3, away: round2(toWorld(CHURCH_SITE, churchAnchor('egl.porte').pos)) },
} as const;

/** Seuil de la porte d'entrée de la maison et portillon du jardin (x 14,2 ; z 0 → 1). */
export const HOUSE_DOOR: V3 = [-6.4, 0, -0.3];
export const PORTILLON: V3 = [14.2, 0, 0.5];

/**
 * Dernières dalles déjà posées par la maison (amorces de scene/house/island.ts et dalles du jardin) :
 * les dalles du village commencent juste après, sur la même courbe.
 */
export const AMORCE_END: Readonly<{ ecole: V3; eglise: V3 }> = { ecole: [-11.5, 0, 1.75], eglise: [16.9, 0, -0.35] };

/**
 * Points de contrôle (Catmull-Rom centripète) : ent.porte → seuil → amorce de l'île → (−15,6 ; 0,8) →
 * 0,8 u devant le portail (de face) → portail → eco.portail (≈ 15,8 u).
 */
export const P_ECOLE: readonly V3[] = [
  PATH_ENDS.ecole.home,
  HOUSE_DOOR,
  [-8.2, 0, 0.95],
  [-11.5, 0, 1.75],
  [-15.6, 0, 0.8],
  round2(toWorld(SCHOOL_SITE, [GATE.center[0] + 0.57, 0, GATE.center[2] + 0.57])),
  GATE_WORLD,
  PATH_ENDS.ecole.away,
];

/**
 * Portillon du jardin → amorce de l'île → devant l'église (≈ 3,5 u devant la nef ouverte) → contourne son
 * angle avant droit → parvis → 2 marches → egl.porte (≈ 19 u). Le tracé ne traverse jamais la nef.
 * (Le graphe de core/nav va en ligne droite de egl_2 au parvis, à travers la nef : suivre plutôt ces points.)
 */
export const P_EGLISE: readonly V3[] = [
  PATH_ENDS.eglise.home,
  PORTILLON,
  [15.4, 0, 0.35],
  AMORCE_END.eglise,
  [19.5, 0, -1.3],
  [23.5, 0, -2.6],
  round2(toWorld(CHURCH_SITE, [4.7, 0, 2.7])),
  round2(toWorld(CHURCH_SITE, [4.95, 0, 1.0])),
  PARVIS_WORLD,
  round2(toWorld(CHURCH_SITE, [CHURCH.x1, CHURCH.floorY, CHURCH.door.z])),
  PATH_ENDS.eglise.away,
];

/** Plans de caméra des chemins (repère monde). */
export const PATH_SHOTS: Readonly<Record<string, LocalShot>> = {
  // Assez plongeants (≈ 27°) pour que les arbres de l'île devant les chemins passent SOUS le chemin à l'image.
  CHEMIN_ECOLE: { center: [-13.5, 1.0, 0.3], w: 16, h: 7.5, yaw: 4, pitch: 27 },
  CHEMIN_EGLISE: { center: [21.8, 1.7, -2.7], w: 17, h: 8.3, yaw: -6, pitch: 27 },
};

/** Couloir de la caméra devant la maison : ni arbre, ni panneau, ni fleur haute. */
export const CAMERA_CORRIDOR = { x0: -8, x1: 8, z0: 2.2, z1: 20 } as const;
