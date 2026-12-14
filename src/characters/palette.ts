/**
 * Couleurs et paramètres des personnages (docs/conception.md §4 et §5).
 * Tous les personnages sont produits par la même fabrique `createCritter(params)` :
 * seuls ces paramètres changent (couleurs, oreilles, queue, échelle, vêtements).
 */

export type Species = 'lapin' | 'souris' | 'renard';
export type EarStyle = 'long' | 'round' | 'triangle';
export type TailStyle = 'pompon' | 'thin' | 'fox';

export interface CritterColors {
  fur: string;
  /** Museau, bout des pattes, ventre. */
  furLight: string;
  tail: string;
  earInner: string;
  nose: string;
  cheeks: string;
  eyes: string;
  /** Croissant plus clair en bas de l'œil (profondeur). */
  eyeShine: string;
  mouth: string;
  /** Coussinets sous les pieds. */
  pads: string;
  /** Mèche sur le front (héros). */
  tuft: string;
}

/** Garde-robe « de tous les jours » propre au personnage (tenue `jour`). */
export interface ClothesDef {
  /** Haut : couleur unie, ou fond si `topStripe` (marinière) / `topDots`. */
  top: string;
  topStripe?: string;
  topDots?: string;
  /** Bas (short, pantalon, jupe). Absent → le haut descend jusqu'en bas (robe, pull long). */
  bottom?: string;
  /** Le bas s'évase en jupe. */
  skirt?: boolean;
  /** Manches courtes (sinon pas de manches). */
  sleeves: boolean;
  /** Tablier (devant du corps) : couleur de fond et pois. */
  apron?: { color: string; dots: string };
}

export interface CritterParams {
  name: string;
  species: Species;
  /** Échelle globale (héros = 1 → 1,15 u sans les oreilles). */
  scale: number;
  /** Proportions d'adulte : tête plus petite, corps et cou plus longs. */
  adult: boolean;
  colors: CritterColors;
  ears: EarStyle;
  /** Oreille gauche pliée vers l'avant : signature du héros. */
  earFold: boolean;
  /** Mèche blanche (3 petites sphères). */
  tuft: boolean;
  tail: TailStyle;
  clothes: ClothesDef;
  /** Contour par coque inversée (héros seulement ; désactivable en qualité éco). */
  outline: boolean;
  /** Ombre de contact sous les pieds. */
  shadow: boolean;
  /** Lunettes rondes (couleur de la monture). */
  glasses?: string;
  /** Cils (Maman, maîtresse). */
  lashes?: boolean;
  /** Nœud sur la tête (souris). */
  headBow?: string;
  /** Écharpe permanente (renardeau). */
  scarf?: string;
}

/** Palette du héros (docs/conception-scene.md §1.1). */
export const HERO_COLORS: CritterColors = {
  fur: '#A8A4AE',
  furLight: '#EEEAE6',
  tail: '#FAF8F5',
  earInner: '#F4B6C2',
  nose: '#E98AA0',
  cheeks: '#F6B3C1',
  eyes: '#2B2633',
  eyeShine: '#5E5574',
  mouth: '#5A4652',
  pads: '#F4B6C2',
  tuft: '#FAF8F5',
};

/** Couleurs des vêtements et accessoires (docs/conception-scene.md §1.1). */
export const CLOTHES = {
  mariniere: '#FFFFFF',
  mariniereRayure: '#4A6FB5',
  short: '#E86A5A',
  pyjama: '#B7D3F2',
  pyjamaEtoile: '#FFD25A',
  bonnetNuit: '#8FB0E0',
  pompon: '#FFD25A',
  chaussons: '#F4A7B9',
  chaussonsPompon: '#FFFFFF',
  noeudPapillon: '#C94F6D',
  cartable: '#E8574B',
  cartableRabat: '#C8433A',
  cartableBoucle: '#FFD25A',
  echarpe: '#E2A93B',
  echarpeRayure: '#FFF1C9',
  bonnetHiver: '#E86A5A',
  bonnetHiverBord: '#FFF8EE',
  paille: '#E8C48C',
  pailleRuban: '#E86A5A',
} as const;

export const OUTLINE_COLOR = '#4A4352';
export const OUTLINE_WIDTH = 0.012;

function base(over: Partial<CritterParams> & { name: string; colors: CritterColors; clothes: ClothesDef }): CritterParams {
  return {
    species: 'lapin',
    scale: 1,
    adult: false,
    ears: 'long',
    earFold: false,
    tuft: false,
    tail: 'pompon',
    outline: false,
    shadow: true,
    ...over,
  };
}

/** Lapinou, le héros. */
export const HERO: CritterParams = base({
  name: 'Lapinou',
  colors: HERO_COLORS,
  earFold: true,
  tuft: true,
  outline: true,
  clothes: { top: CLOTHES.mariniere, topStripe: CLOTHES.mariniereRayure, bottom: CLOTHES.short, sleeves: true },
});

/** Maman : lapine plus claire, ×1,3, robe crème et tablier rouge à pois. */
export const MAMAN: CritterParams = base({
  name: 'Maman',
  scale: 1.3,
  adult: true,
  lashes: true,
  colors: { ...HERO_COLORS, fur: '#C9C4CC', furLight: '#F4F0EE', cheeks: '#F7B0C0' },
  clothes: { top: '#FBE7C6', skirt: true, sleeves: true, apron: { color: '#E86A5A', dots: '#FFF8EE' } },
});

/** Papa : lapin plus foncé, ×1,35, pull vert, lunettes rondes. */
export const PAPA: CritterParams = base({
  name: 'Papa',
  scale: 1.35,
  adult: true,
  glasses: '#3E3A48',
  colors: { ...HERO_COLORS, fur: '#8A8594', furLight: '#E4DFDC', cheeks: '#E9A8B6' },
  clothes: { top: '#4E8F6E', bottom: '#5A6478', sleeves: true },
});

/** Copine souris : crème, grandes oreilles rondes, nœud rouge. */
export const SOURIS: CritterParams = base({
  name: 'Souris',
  species: 'souris',
  scale: 0.95,
  ears: 'round',
  tail: 'thin',
  headBow: '#E8574B',
  colors: {
    ...HERO_COLORS,
    fur: '#F0DCC0',
    furLight: '#FFF6EA',
    tail: '#E9C3A6',
    earInner: '#F7B9C4',
    nose: '#E8798F',
    cheeks: '#F8B0BC',
    tuft: '#F0DCC0',
  },
  clothes: { top: '#F2B84B', bottom: '#5FB3A9', skirt: true, sleeves: true },
});

/** Copain renardeau : orange, oreilles triangulaires, queue touffue à bout crème, écharpe bleue. */
export const RENARD: CritterParams = base({
  name: 'Renardeau',
  species: 'renard',
  scale: 1,
  ears: 'triangle',
  tail: 'fox',
  scarf: '#7FA7E0',
  colors: {
    ...HERO_COLORS,
    fur: '#E8894A',
    furLight: '#FFF3E6',
    tail: '#E8894A',
    earInner: '#FFE3CF',
    nose: '#5A4040',
    cheeks: '#F6A58C',
    tuft: '#E8894A',
  },
  clothes: { top: '#7DBA62', bottom: '#8C5A3C', sleeves: true },
});

/** Maîtresse : lapine rousse, gilet violet, lunettes. */
export const MAITRESSE: CritterParams = base({
  name: 'Maîtresse',
  scale: 1.3,
  adult: true,
  lashes: true,
  glasses: '#8C5A3C',
  colors: { ...HERO_COLORS, fur: '#D8B48C', furLight: '#FFF3E3', cheeks: '#F2A8A8' },
  clothes: { top: '#B07FD6', bottom: '#5A6478', skirt: true, sleeves: true },
});
