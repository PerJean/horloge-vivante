import type { EyeMode, JointName, MouthMode, V3 } from '../scene/contracts';

/**
 * Types du système d'animation (docs/conception.md §6, docs/api-animation.md).
 *
 * Convention : une POSE est un ensemble de DÉCALAGES par rapport à la pose de repos du personnage
 * (debout, bras le long du corps). Pour chaque articulation :
 *   r : rotation ajoutée (radians, Euler XYZ, axes locaux du parent) ;
 *   p : décalage de position (unités du personnage, repère du parent) ;
 *   s : échelle MULTIPLIÉE (1 = inchangée).
 * Les décalages s'additionnent (`r`, `p`) ou se multiplient (`s`) quand on compose des poses.
 */

export type Vec3 = readonly [number, number, number];

export interface JointPose {
  r?: Vec3;
  p?: Vec3;
  s?: Vec3;
}

export interface FacePose {
  eyes?: EyeMode;
  mouth?: MouthMode;
}

export type Pose = { readonly [K in JointName]?: JointPose } & { readonly face?: FacePose };

export type EaseName = 'linear' | 'step' | 'inOutSine' | 'inOutCubic' | 'inQuad' | 'outQuad' | 'outCubic' | 'outBack';

/** Clé de pose : `ease` = courbe utilisée DEPUIS la clé précédente JUSQU'À celle-ci (défaut inOutSine). */
export interface PoseKey {
  t: number;
  pose: Pose;
  ease?: EaseName;
}

/** Clé d'expression : change à l'instant t, sans interpolation. */
export interface FaceKey {
  t: number;
  eyes?: EyeMode;
  mouth?: MouthMode;
}

/** Événement nommé émis quand la lecture passe l'instant t (« bouchee », « mousse », « joie »…). */
export interface ClipEvent {
  t: number;
  name: string;
}

/**
 * Oscillateur : mouvement répétitif ajouté à un canal (brossage, mastication, pieds qui se balancent).
 * valeur = amp · sin(2π·freq·(t − from) + phase) · enveloppe, active entre `from` et `to`
 * (fondu d'entrée et de sortie de `fade` secondes). Sur le canal `s`, la valeur multiplie (1 + v).
 */
export interface Oscillator {
  joint: JointName;
  ch: 'r' | 'p' | 's';
  axis: 0 | 1 | 2;
  amp: number;
  freq: number;
  phase?: number;
  from?: number;
  to?: number;
  fade?: number;
}

/** Couches vivantes ajoutées par l'Animator (toutes actives par défaut). */
export interface ClipLayers {
  /** Respiration : 'awake' (3,2 s), 'sleep' (4,2 s, plus ample) ou false. */
  breath?: 'awake' | 'sleep' | false;
  /** Clignement automatique (seulement quand les yeux sont ouverts). */
  blink?: boolean;
  /** Regard vers la cible (setLookTarget). */
  look?: boolean;
  /** Balancement léger (±1°). */
  sway?: boolean;
  /** Gain du ressort des oreilles (1 = normal, 0 = oreilles figées). */
  ears?: number;
  /** Frémissement du nez de temps en temps. */
  nose?: boolean;
}

export type SocketName = 'handL' | 'handR' | 'back' | 'hat' | 'mouth';

/** Objet de la PropLibrary tenu pendant le clip (attaché au début, rendu à la fin). */
export interface ClipProp {
  name: string;
  socket: SocketName;
  pos?: V3;
  rot?: V3;
}

/** Contexte passé à `drive` à chaque image (objet réutilisé : ne pas le conserver). */
export interface DriveContext {
  /** Temps dans le clip (s). */
  t: number;
  /** Durée du clip (s). */
  duration: number;
  /** Progression du créneau de l'activité ∈ [0, 1] (Animator.setProgress). */
  progress: number;
  dt: number;
  /** Pose en cours de construction : on peut y AJOUTER des décalages (sans allouer). */
  pose: PoseWriter;
  /** Ouverture des paupières (1 = normale) : < 1 pour la somnolence. */
  eyeOpenness: number;
}

/** Écriture sans allocation dans la pose courante. */
export interface PoseWriter {
  addR(joint: JointName, x: number, y: number, z: number): void;
  addP(joint: JointName, x: number, y: number, z: number): void;
  mulS(joint: JointName, x: number, y: number, z: number): void;
  setFace(eyes: EyeMode | null, mouth: MouthMode | null): void;
}

export interface ClipDef {
  name: string;
  /** Durée (s). */
  duration: number;
  /** Boucle (sinon la dernière clé est tenue). */
  loop: boolean;
  /** Posture de base AJOUTÉE à toutes les clés (ex. POSES.sit). */
  base?: Pose;
  keys: PoseKey[];
  /** Expressions (prises en plus des `face` des clés). Sans aucune : yeux ouverts, sourire ω. */
  faceKeys?: FaceKey[];
  osc?: Oscillator[];
  events?: ClipEvent[];
  /** Instants où l'on peut quitter proprement le clip (le Director attend le prochain). */
  exitAt?: number[];
  layers?: ClipLayers;
  props?: ClipProp[];
  /** Modulation libre à chaque image (paramètres pilotés par la progression du créneau…). Sans allocation. */
  drive?: (ctx: DriveContext) => void;
}
