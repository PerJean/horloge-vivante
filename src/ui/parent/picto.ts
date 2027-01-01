/**
 * Pictogramme d'une activité dans le panneau parent.
 * Les pictos SVG viennent de src/ui/icons.ts (autre module) s'il existe : on le charge par
 * import.meta.glob, qui renvoie {} tant que le fichier n'existe pas. Sinon : pastille de couleur.
 */
import { activity } from '../../core/activities/registry';
import { ficheSortie, isGenreSortie } from '../../core/activities/sorties';
import { h } from './dom';

interface IconsModule {
  pictoSvg?: (id: string) => string;
  iconSvg?: (id: string, opts?: { size?: number; night?: boolean }) => string;
  bunnyHeadSvg?: (opts?: { size?: number; sleepy?: boolean }) => string;
}

const found = import.meta.glob<IconsModule>('../icons.ts', { eager: true });
const icons: IconsModule | undefined = Object.values(found)[0];

let dotsOnly = false;

/** Vitrine : forcer les pastilles de couleur (vérifier le repli sans pictos). */
export function forcePictoDots(on: boolean): void {
  dotsOnly = on;
}

/** Balisage SVG du picto, ou null si le module d'icônes n'est pas (encore) là. */
function pictoMarkup(id: string): string | null {
  if (dotsOnly) return null;
  try {
    const svg = icons?.pictoSvg?.(id) ?? icons?.iconSvg?.(id, { size: 64 }) ?? null;
    return svg && svg.includes('<svg') ? svg : null;
  } catch {
    return null;
  }
}

export function hasPictos(): boolean {
  return Boolean(icons?.pictoSvg ?? icons?.iconSvg);
}

/** Pastille ronde : picto sur fond teinté, ou simple disque de la couleur de l'activité. */
export function pictoBadge(id: string, cls = 'pp-picto'): HTMLSpanElement {
  const genre = id.startsWith('sortie_') ? id.slice('sortie_'.length) : null;
  const couleur = isGenreSortie(genre) ? ficheSortie(genre).couleur : activity(id).couleur;
  const svg = pictoMarkup(id);
  const el = h('span', {
    class: `${cls}${svg ? ' has-svg' : ' is-dot'}`,
    vars: { '--c': couleur },
    attrs: { 'aria-hidden': 'true' },
  });
  // SVG issu de notre propre code (icons.ts), jamais d'une donnée importée.
  if (svg) el.innerHTML = svg;
  return el;
}

/** Tête de lapin de repli (si le module d'icônes est absent) : formes simples, oreille gauche pliée. */
const FALLBACK_BUNNY = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
<g stroke="#4A4352" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
<path d="M21 28C15 17 15 4 21.5 4S29.5 16 28.5 26" fill="#A8A4AE"/>
<path d="M36 26c0-9 3.5-15 9-15 6 0 12 3 13 9 .5 4-4 4.6-6 1.2-2-3.6-5.8-3.8-8-.8-1.4 2-1.4 5-1 8" fill="#A8A4AE"/>
<ellipse cx="32" cy="40" rx="22" ry="18.5" fill="#A8A4AE"/>
<ellipse cx="32" cy="48" rx="10.5" ry="7.5" fill="#EEEAE6" stroke="none"/>
<ellipse cx="23" cy="40.5" rx="3.6" ry="4.4" fill="#2B2633" stroke="none"/>
<ellipse cx="41" cy="40.5" rx="3.6" ry="4.4" fill="#2B2633" stroke="none"/>
<path d="M27.8 49q2.1 2.8 4.2.2 2.1 2.6 4.2-.2" fill="none" stroke-width="2.1"/>
</g></svg>`;

/** Tête de Lapinou (SVG), du module d'icônes si possible. */
export function bunnyMarkup(): string {
  try {
    const svg = icons?.bunnyHeadSvg?.();
    if (svg && svg.includes('<svg')) return svg;
  } catch {
    /* repli ci-dessous */
  }
  return FALLBACK_BUNNY;
}

/** Élément contenant la tête du lapin. */
export function bunnyArt(cls: string): HTMLSpanElement {
  const el = h('span', { class: cls, attrs: { 'aria-hidden': 'true' } });
  el.innerHTML = bunnyMarkup();
  return el;
}
