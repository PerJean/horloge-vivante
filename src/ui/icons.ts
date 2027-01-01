import { isActivityId } from '../core/activities/registry';
import { GENRES_SORTIE, pictoSortie, type PictoId } from '../core/activities/sorties';
import type { ActivityId } from '../core/activities/types';

/**
 * Pictogrammes faits main (aucun emoji : rendu variable selon les appareils et glyphes absents
 * des vieux Android). Format commun : viewBox 64 × 64, contour encre de 3,5 arrondi, aplats de
 * couleurs franches, aucun texte. Ils doivent rester lisibles à 24 px.
 *
 * Les dessins sont des chaînes SVG : on les insère tels quels (innerHTML) dans le HUD,
 * ou dans le cadran (un <svg> imbriqué).
 */

export const INK = '#3A3A4A';
const WHITE = '#FFFFFF';
const SUN = '#FFC94A';
const MOON = '#FFD45C';
const LEAF = '#7DBA62';
const WOOD = '#B07A4F';
const RED = '#EE6B5A';

// ───────────────────────── petits outils de géométrie ─────────────────────────

const r1 = (n: number): string => String(Math.round(n * 10) / 10);

/** Étoile à 5 branches centrée en (cx, cy). */
function star(cx: number, cy: number, r: number, fill: string, sw = 2.5): string {
  const pts: string[] = [];
  for (let k = 0; k < 10; k++) {
    const rad = k % 2 === 0 ? r : r * 0.48;
    const a = -Math.PI / 2 + (k * Math.PI) / 5;
    pts.push(`${r1(cx + rad * Math.cos(a))} ${r1(cy + rad * Math.sin(a))}`);
  }
  return `<path d="M${pts.join(' L')} Z" fill="${fill}" stroke-width="${sw}"/>`;
}

/**
 * Croissant de lune : disque (cx, cy, r) dont on retire le disque (ox, oy, or).
 * Les deux arcs sont calculés à partir des intersections des cercles.
 */
function crescentPath(cx: number, cy: number, r: number, ox: number, oy: number, or: number): string {
  const dx = ox - cx;
  const dy = oy - cy;
  const d = Math.hypot(dx, dy);
  const a = (r * r - or * or + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, r * r - a * a));
  const px = cx + (a * dx) / d;
  const py = cy + (a * dy) / d;
  const i1 = { x: px + (h * -dy) / d, y: py + (h * dx) / d };
  const i2 = { x: px - (h * -dy) / d, y: py - (h * dx) / d };
  // Arc extérieur (le grand, côté opposé au disque retiré), puis arc intérieur (dans le disque).
  const outer = `M${r1(i1.x)} ${r1(i1.y)} A${r} ${r} 0 1 1 ${r1(i2.x)} ${r1(i2.y)}`;
  const inner = `A${or} ${or} 0 0 0 ${r1(i1.x)} ${r1(i1.y)} Z`;
  // Le sens dépend de l'orientation des intersections : on choisit celui qui passe loin du disque retiré.
  const cross = dx * (i1.y - cy) - dy * (i1.x - cx);
  return cross > 0 ? `${outer} ${inner}` : `M${r1(i1.x)} ${r1(i1.y)} A${r} ${r} 0 1 0 ${r1(i2.x)} ${r1(i2.y)} A${or} ${or} 0 0 1 ${r1(i1.x)} ${r1(i1.y)} Z`;
}

/** Petit soleil à rayons (coin des pictos « dehors », « déjeuner »). */
function smallSun(cx: number, cy: number, r: number): string {
  const rays: string[] = [];
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4;
    const c = Math.cos(a);
    const s = Math.sin(a);
    rays.push(`M${r1(cx + c * (r + 3))} ${r1(cy + s * (r + 3))} L${r1(cx + c * (r + 6))} ${r1(cy + s * (r + 6))}`);
  }
  return `<path d="${rays.join(' ')}" fill="none" stroke-width="3"/><circle cx="${cx}" cy="${cy}" r="${r}" fill="${SUN}"/>`;
}

/** « z » dessiné (jamais de texte dans les pictos). */
function zee(x: number, y: number, s: number, color: string, sw = 3.5): string {
  return `<path d="M${x} ${y} H${x + s} L${x} ${y + s} H${x + s}" fill="none" stroke="${color}" stroke-width="${sw}"/>`;
}

// ───────────────────────────────── les dessins ─────────────────────────────────

const VOITURE = `
    <path d="M5 45 V37 Q5 32 11 32 H20 L24 41 H37 L41 31 L56 34 Q60 35 60 40 V45 Q60 48 57 48 H8 Q5 48 5 45 Z" fill="#E86A5A"/>
    <path d="M41 31 L36 22" fill="none"/>
    <circle cx="18" cy="48" r="8" fill="${INK}"/><circle cx="18" cy="48" r="3" fill="${WHITE}" stroke="none"/>
    <circle cx="46" cy="48" r="8" fill="${INK}"/><circle cx="46" cy="48" r="3" fill="${WHITE}" stroke="none"/>
    <path d="M55 39 H59" fill="none" stroke="${SUN}" stroke-width="4"/>`;

const DRAW: Record<PictoId, () => string> = {
  // Demi-soleil qui se lève sur l'horizon, 5 rayons.
  reveil: () => `
    <path d="M32 21 V14 M18.5 27 L14.5 22 M45.5 27 L49.5 22 M11 38.5 L5.5 36.5 M53 38.5 L58.5 36.5" fill="none"/>
    <path d="M14 46 A18 18 0 0 1 50 46 Z" fill="${SUN}"/>
    <path d="M25 37 Q27 35 29 37 M35 37 Q37 35 39 37" fill="none" stroke-width="2.5"/>
    <path d="M5 46 H59" fill="none"/>
    <path d="M13 54 H27 M35 54 H51" fill="none" stroke="#E0B23A"/>`,

  // Bol de chocolat fumant avec une cuillère.
  petit_dej: () => `
    <path d="M25 25 C21 21 29 18 25 13 M36 25 C32 21 40 18 36 13" fill="none"/>
    <path d="M46 31 L55 15" fill="none"/>
    <path d="M7 31 H57 C57 45 47 54 32 54 C17 54 7 45 7 31 Z" fill="#F2A65A"/>
    <path d="M13 42 H51" fill="none" stroke="${WHITE}" stroke-width="4"/>
    <path d="M7 31 H57 C57 45 47 54 32 54 C17 54 7 45 7 31 Z" fill="none"/>
    <ellipse cx="32" cy="31" rx="25" ry="4.5" fill="#8B5A3C"/>
    <path d="M23 57.5 H41" fill="none"/>`,

  // Tee-shirt marinière (comme celui de Lapinou).
  habiller: () => `
    <path d="M23 9 Q32 17 41 9 L54 14 L60 27 L50 32 L47 27 V54 Q47 57 44 57 H20 Q17 57 17 54 V27 L14 32 L4 27 L10 14 Z" fill="#5B8DD6"/>
    <path d="M19.5 37 H44.5 M19.5 46.5 H44.5" fill="none" stroke="${WHITE}" stroke-width="4"/>
    <path d="M23 9 Q32 17 41 9 L54 14 L60 27 L50 32 L47 27 V54 Q47 57 44 57 H20 Q17 57 17 54 V27 L14 32 L4 27 L10 14 Z" fill="none"/>
    <path d="M23 9 Q32 17 41 9" fill="none" stroke="${WHITE}" stroke-width="2"/>`,

  // Cartable : poignée, corps au dessus arrondi, rabat à bord courbe et deux fermoirs dorés.
  ecole: () => `
    <path d="M23 16 V11 Q23 6 28 6 H36 Q41 6 41 11 V16" fill="none"/>
    <path d="M7 27 Q7 16 18 16 H46 Q57 16 57 27 V52 Q57 58 51 58 H13 Q7 58 7 52 Z" fill="#E8574B"/>
    <path d="M7 27 Q7 16 18 16 H46 Q57 16 57 27 V34 Q32 46 7 34 Z" fill="#C8443A"/>
    <rect x="16" y="35" width="9" height="12" rx="3" fill="#FFD45C"/>
    <rect x="39" y="35" width="9" height="12" rx="3" fill="#FFD45C"/>
    <path d="M14 23 Q16 20 20 20" fill="none" stroke="#F08A7E" stroke-width="2.5"/>`,

  // Plateau de cantine vu de trois quarts : rebord, assiette (purée, carottes, petits pois), yaourt.
  cantine: () => `
    <path d="M3 44 H61 V48 Q61 53 56 53 H8 Q3 53 3 48 Z" fill="#C96E22"/>
    <path d="M13 21 H51 L61 44 H3 Z" fill="#F28C38"/>
    <path d="M16.5 25.5 H47.5 L54.5 40 H9.5 Z" fill="#FFB36B" stroke="none"/>
    <ellipse cx="24" cy="33" rx="13.5" ry="6.8" fill="${WHITE}"/>
    <path d="M15.5 33.5 Q18 26.5 22.5 26.5 Q27 26.5 29 33.5 Z" fill="#FFD45C" stroke-width="2.4"/>
    <circle cx="18" cy="35.4" r="2.2" fill="${LEAF}" stroke-width="1.8"/>
    <circle cx="28.8" cy="35.6" r="2.4" fill="#F2A65A" stroke-width="1.8"/>
    <path d="M41 23.5 H51.5 L50.2 34 Q50 36 48 36 H44.5 Q42.5 36 42.3 34 Z" fill="${WHITE}"/>
    <path d="M40.5 23.5 H52" fill="none" stroke="#F4A7B9" stroke-width="4"/>`,

  // Pomme avec sa feuille, et un biscuit rond.
  gouter: () => `
    <path d="M24 19 Q25 12 29 9" fill="none"/>
    <path d="M27 14 Q34 6 41 10 Q35 18 27 14 Z" fill="${LEAF}" stroke-width="3"/>
    <path d="M24 19 C17 14 6 17 6 29 C6 42 14 51 21 51 C23 51 24 50 25.5 50 C27 50 28 51 30 51 C37 51 43 42 43 30 C43 17 31 14 24 19 Z" fill="${RED}"/>
    <path d="M13 26 Q14 22 18 21" fill="none" stroke="${WHITE}" stroke-width="3"/>
    <circle cx="45" cy="45" r="13" fill="#E3AE6B"/>
    <circle cx="40" cy="41" r="1.9" fill="${INK}" stroke="none"/>
    <circle cx="48" cy="39.5" r="1.9" fill="${INK}" stroke="none"/>
    <circle cx="44" cy="48" r="1.9" fill="${INK}" stroke="none"/>
    <circle cx="51" cy="47" r="1.9" fill="${INK}" stroke="none"/>`,

  // Ballon et cube de jeu.
  jouer: () => `
    <path d="M29 24 L36 17 H58 L51 24 Z" fill="#FFE08A"/>
    <path d="M51 24 L58 17 V41 L51 48 Z" fill="#E0A830"/>
    <rect x="29" y="24" width="22" height="24" rx="1.5" fill="${SUN}"/>
    <circle cx="40" cy="36" r="4.5" fill="#E8574B" stroke-width="2.5"/>
    <circle cx="21" cy="43" r="15" fill="#5FB3A9"/>
    <path d="M7.5 38 Q21 47 34.5 38" fill="none" stroke="${WHITE}" stroke-width="4.5"/>
    <circle cx="21" cy="43" r="15" fill="none"/>
    <path d="M13 34 Q16 30 20 30" fill="none" stroke="${WHITE}" stroke-width="2.5"/>`,

  // Arbre rond (avec des pommes) et petit soleil.
  jouer_dehors: () => `
    ${smallSun(50, 14, 6)}
    <path d="M23 42 V57 H31 V42" fill="${WOOD}"/>
    <circle cx="27" cy="28" r="17" fill="${LEAF}"/>
    <circle cx="20" cy="24" r="2.6" fill="${RED}" stroke="none"/>
    <circle cx="33" cy="31" r="2.6" fill="${RED}" stroke="none"/>
    <circle cx="25" cy="35" r="2.6" fill="${RED}" stroke="none"/>
    <path d="M5 57 H59" fill="none"/>`,

  // Livre ouvert.
  lire: () => `
    <path d="M4 18 V52 Q18 50 32 56 Q46 50 60 52 V18" fill="#B07FD6"/>
    <path d="M32 17 Q21 11 9 14 V48 Q21 46 32 52 Z" fill="${WHITE}"/>
    <path d="M32 17 Q43 11 55 14 V48 Q43 46 32 52 Z" fill="${WHITE}"/>
    <path d="M14 23 Q20 22 26 24 M14 30 Q20 29 26 31 M14 37 Q20 36 26 38 M38 24 Q44 22 50 23 M38 31 Q44 29 50 30" fill="none" stroke="#B07FD6" stroke-width="3"/>`,

  // Assiette, fourchette et petit soleil : repas du midi.
  dejeuner: () => `
    ${smallSun(52, 12, 5.5)}
    <path d="M9 22 V30 Q9 34 12 34 Q15 34 15 30 V22 M12 22 V53" fill="none"/>
    <circle cx="35" cy="39" r="18" fill="${WHITE}"/>
    <circle cx="35" cy="39" r="10.5" fill="#F2B84B"/>`,

  // Assiette, fourchette et petite lune : repas du soir.
  diner: () => `
    <path d="${crescentPath(51, 13, 9, 56, 8, 7.5)}" fill="${MOON}" stroke-width="3"/>
    <path d="M9 22 V30 Q9 34 12 34 Q15 34 15 30 V22 M12 22 V53" fill="none"/>
    <circle cx="35" cy="39" r="18" fill="${WHITE}"/>
    <circle cx="35" cy="39" r="10.5" fill="#E8794B"/>`,

  // Haut de pyjama à étoiles et boutons.
  pyjama: () => `
    <path d="M23 9 Q32 15 41 9 L53 13 L60 44 L51 46 L47 29 V55 Q47 57 45 57 H19 Q17 57 17 55 V29 L13 46 L4 44 L11 13 Z" fill="#8FB0E0"/>
    <path d="M32 15 V57" fill="none" stroke-width="2.5"/>
    ${star(24, 37, 6.5, MOON)}
    ${star(41.5, 25, 5.5, MOON)}
    ${star(40.5, 46, 5, MOON)}`,

  // Dent qui brille et brosse à dents avec son dentifrice.
  dents: () => `
    <path d="M7 24 C7 16 12 13 17 14 C19 14.5 20 15.5 21.5 15.5 C23 15.5 24 14.5 26 14 C31 13 36 16 36 24 C36 30 33 33 32 38 C31 44 30 53 26.5 53 C23.5 53 23.5 43 21.5 43 C19.5 43 19.5 53 16.5 53 C13 53 12 44 11 38 C10 33 7 30 7 24 Z" fill="${WHITE}"/>
    <path d="M12 22 Q13 19 16 18.5" fill="none" stroke="#9AD7E6" stroke-width="2.5"/>
    <g transform="rotate(32 47 34)">
      <rect x="43.5" y="26" width="7" height="34" rx="3.5" fill="#4FC3D9"/>
      <rect x="41" y="10" width="12" height="15" rx="2.5" fill="${WHITE}"/>
      <path d="M41.5 10 Q44 3 47 7 Q50 3 52.5 10 Z" fill="#9AE0EE" stroke-width="2.5"/>
    </g>`,

  // Livre fermé avec une lune sur la couverture : l'histoire du soir.
  histoire: () => `
    <path d="M15 11 H49 Q53 11 53 15 V53 Q53 57 49 57 H15 Z" fill="${WHITE}"/>
    <path d="M47 16 V52" fill="none" stroke="#D8CCEC" stroke-width="2.5"/>
    <path d="M11 7 H44 Q48 7 48 11 V49 Q48 53 44 53 H11 Q8 53 8 50 V10 Q8 7 11 7 Z" fill="#9C7FD6"/>
    <path d="M15 7 V53" fill="none"/>
    <path d="${crescentPath(31, 30, 11, 36, 24, 9)}" fill="${MOON}" stroke-width="3"/>
    ${star(57, 30, 4, MOON, 2)}`,

  // Grosse lune et « z » sur un disque de nuit.
  dormir: () => `
    <circle cx="32" cy="32" r="29" fill="#2E3A78"/>
    <path d="${crescentPath(27, 35, 17, 35, 27, 14)}" fill="${MOON}" stroke-width="3"/>
    ${zee(38, 13, 9, WHITE, 3.2)}
    ${zee(50, 25, 6, WHITE, 2.8)}`,

  // Petite chapelle : clocher, cloche, croix et porte en arc.
  eglise: () => `
    <path d="M32 3.5 V11 M29 6.5 H35" fill="none" stroke-width="3"/>
    <path d="M25 26 V15 L32 10 L39 15 V26 Z" fill="#FFF3DC"/>
    <path d="M22.5 17 L32 9.5 L41.5 17" fill="none"/>
    <path d="M29.5 23 Q29.5 18.5 32 18.5 Q34.5 18.5 34.5 23 Z" fill="${SUN}" stroke-width="2.5"/>
    <path d="M10 33 V57 H54 V33" fill="#FFF3DC"/>
    <path d="M5 35 L18 25 H46 L59 35 Z" fill="#D9A84E"/>
    <path d="M27 57 V48 A5 5 0 0 1 37 48 V57" fill="${WOOD}"/>
    <circle cx="18" cy="45" r="3.5" fill="#BFE6F2" stroke-width="2.5"/>
    <circle cx="46" cy="45" r="3.5" fill="#BFE6F2" stroke-width="2.5"/>`,

  // Petit lapin gris assis (oreille pliée, comme Lapinou).
  temps_libre: () => `
    <path d="M24 27 C19 17 19 5 24 5 C29 5 30 16 29 25" fill="#C9C2B8"/>
    <path d="M35 25 C35 15 38 9 43 9 C49 9 55 12 56 18 C56.5 22 52.5 22.5 50.5 19 C48.5 16 45 16 43 19 C41.5 21 41.5 24 41.5 27" fill="#C9C2B8"/>
    <ellipse cx="32" cy="47" rx="16" ry="12" fill="#C9C2B8"/>
    <ellipse cx="32" cy="32" rx="13" ry="11" fill="#C9C2B8"/>
    <ellipse cx="32" cy="49" rx="7" ry="6" fill="#EEEAE6" stroke="none"/>
    <circle cx="27" cy="31.5" r="2.2" fill="${INK}" stroke="none"/>
    <circle cx="37" cy="31.5" r="2.2" fill="${INK}" stroke="none"/>
    <path d="M30.5 35 H33.5" fill="none" stroke="#E98AA0" stroke-width="3"/>
    <ellipse cx="23" cy="57" rx="6" ry="3" fill="#EEEAE6"/>
    <ellipse cx="41" cy="57" rx="6" ry="3" fill="#EEEAE6"/>`,

  // Baignoire pleine de mousse, avec des bulles.
  bain: () => `
    <circle cx="20" cy="12" r="4.5" fill="${WHITE}" stroke-width="2.5"/>
    <circle cx="33" cy="8" r="3" fill="${WHITE}" stroke-width="2.5"/>
    <circle cx="45" cy="13" r="3.5" fill="${WHITE}" stroke-width="2.5"/>
    <path d="M10 31 Q9 24 16 24.5 Q18 18 25 20.5 Q30 15 36 19.5 Q42 16 45 22.5 Q52 21.5 53 29" fill="${WHITE}"/>
    <path d="M5 30 H59 V35 Q59 51 44 51 H20 Q5 51 5 35 Z" fill="#F4A7B9"/>
    <path d="M17 51 L14 58 M47 51 L50 58" fill="none"/>`,

  // Nuage tout doux et « z » : la sieste.
  sieste: () => `
    <path d="M15 49 Q5 49 5.5 40.5 Q6 32 15 33 Q16 22 28 22 Q38 21.5 41.5 30 Q50 27 54.5 35 Q60 37 59 43.5 Q58 49 51 49 Z" fill="#DCE3FF"/>
    ${zee(36, 6, 9, '#6F7FC0', 3.5)}
    ${zee(49, 13, 6, '#6F7FC0', 3)}
    <path d="M24 40 Q27 43 30 40 M36 40 Q39 43 42 40" fill="none" stroke-width="2.5"/>`,

  // Petite voiture rouge, décapotable, comme dans la scène.
  sortie: () => VOITURE,
  sortie_autre: () => `
    <path d="M44 27 V6" fill="none"/>
    <path d="M44 6 H58 L53 11.5 L58 17 H44 Z" fill="#9A7BC8"/>
    ${VOITURE}`,

  // Panier à provisions : baguette, carotte, pomme.
  sortie_courses: () => `
    <path d="M17 33 L11 9 Q14 4 18 7 L27 32" fill="#E3AE6B"/>
    <path d="M14 14 L18 12 M16 21 L20.5 19" fill="none" stroke-width="2.5"/>
    <path d="M44 33 L50 15 Q55 13 56 18 L52 33 Z" fill="#F28C38"/>
    <path d="M52 15 L50 7 M53 15 L57 8" fill="none" stroke="${LEAF}" stroke-width="4"/>
    <circle cx="35" cy="26" r="9" fill="${RED}"/>
    <path d="M35 17 V12" fill="none"/>
    <path d="M5 32 H59 L54 55 Q53 58 50 58 H14 Q11 58 10 55 Z" fill="#3FA66B"/>
    <path d="M20 39 L22 51 M32 39 V51 M44 39 L42 51" fill="none" stroke="${WHITE}" stroke-width="3.5"/>`,

  // Trousse du docteur à croix rouge, et stéthoscope.
  sortie_docteur: () => `
    <path d="M23 21 V16 Q23 12 27 12 H37 Q41 12 41 16 V21" fill="none"/>
    <rect x="6" y="21" width="52" height="36" rx="7" fill="#4A90C2"/>
    <circle cx="32" cy="39" r="13" fill="${WHITE}"/>
    <path d="M28.5 30 H35.5 V35.5 H41 V42.5 H35.5 V48 H28.5 V42.5 H23 V35.5 H28.5 Z" fill="#E8574B" stroke-width="2.5"/>`,

  // Maison avec un grand cœur.
  sortie_grands_parents: () => `
    <path d="M45 18 V8 H52 V24" fill="#C2604F"/>
    <path d="M11 30 V57 H53 V30" fill="#FFF3DC"/>
    <path d="M4 33 L32 8 L60 33 Z" fill="#D9778F"/>
    <path d="M32 54 C18 46 18 35 25.5 35 C29 35 31 37 32 39.5 C33 37 35 35 38.5 35 C46 35 46 46 32 54 Z" fill="#E8574B"/>`,

  // Gâteau à trois bougies.
  sortie_anniversaire: () => `
    <path d="M20 27 V16 M32 27 V16 M44 27 V16" fill="none" stroke="#5B8DD6" stroke-width="5"/>
    <path d="M20 12 Q16.5 8 20 3.5 Q23.5 8 20 12 Z M32 12 Q28.5 8 32 3.5 Q35.5 8 32 12 Z M44 12 Q40.5 8 44 3.5 Q47.5 8 44 12 Z" fill="${SUN}" stroke-width="2.5"/>
    <path d="M9 56 V33 Q9 27 15 27 H49 Q55 27 55 33 V56 Z" fill="#E06FB0"/>
    <path d="M9 36 Q14 44 20.5 37 Q26 46 32 37 Q38 46 43.5 37 Q50 44 55 36 V33 Q55 27 49 27 H15 Q9 27 9 33 Z" fill="${WHITE}"/>
    <path d="M4 57 H60" fill="none"/>`,

  // Ballon de football et basket.
  sortie_sport: () => `
    <circle cx="25" cy="23" r="18" fill="${WHITE}"/>
    <path d="M25 15 L32.5 20.5 L29.7 29.5 H20.3 L17.5 20.5 Z" fill="${INK}"/>
    <path d="M25 15 V5.5 M32.5 20.5 L42 17 M29.7 29.5 L35 37.5 M20.3 29.5 L15 37.5 M17.5 20.5 L8 17" fill="none" stroke-width="2.5"/>
    <path d="M23 40 Q29 46 36 38 Q41 47 54 48 Q60 49 60 55 H23 Z" fill="#F0803C"/>
    <path d="M22 57 H60" fill="none" stroke="${INK}" stroke-width="5"/>
    <path d="M36 46 L40 42 M41 49 L45 45" fill="none" stroke="${WHITE}" stroke-width="3"/>`,

  // Chemin qui serpente entre les collines, et un sapin.
  sortie_promenade: () => `
    ${smallSun(15, 14, 6)}
    <path d="M4 57 V42 Q18 27 34 38 Q46 25 60 36 V57 Z" fill="#8BB84A"/>
    <path d="M22 57 Q36 51 28 45 Q22 40 31 36.5 L35 38 Q30 41 37 45 Q46 51 40 57 Z" fill="#F1DDA6" stroke-width="2.5"/>
    <path d="M49 47 V40" fill="none" stroke="${WOOD}" stroke-width="5"/>
    <path d="M49 10 L59 27 H54 L60 40 H38 L44 27 H39 Z" fill="#4E9A5E"/>`,

  // Parasol, mer et soleil.
  sortie_vacances: () => `
    ${smallSun(51, 13, 5.5)}
    <path d="M4 44 Q11 39 18 44 T32 44 T46 44 T60 44 V58 H4 Z" fill="#2FB5C4"/>
    <path d="M4 52 Q32 44 60 54 V59 H4 Z" fill="#F1DDA6"/>
    <path d="M25 18 L33 54" fill="none" stroke="${WOOD}" stroke-width="4.5"/>
    <path d="M4 30 Q5 11 23 8 Q40 7 47 21 Z" fill="${RED}"/>
    <path d="M15 27.5 Q14 14 23 8 Q32 12 35 23 Z" fill="${WHITE}"/>`,
};

/** Dessin (sans la balise <svg>) d'une activité, pour l'imbriquer dans un autre SVG. */
const SORTIES: ReadonlySet<string> = new Set(GENRES_SORTIE.map(pictoSortie));

export function pictoInner(id: ActivityId | string): string {
  const key: PictoId = isActivityId(id) || SORTIES.has(id) ? (id as PictoId) : 'temps_libre';
  return `<g stroke="${INK}" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round">${DRAW[key]().trim()}</g>`;
}

/** Pictogramme SVG autonome d'une activité (une activité inconnue retombe sur « temps libre »). */
export function pictoSvg(id: ActivityId | string, opts: { size?: number; title?: string } = {}): string {
  const size = opts.size ? ` width="${opts.size}" height="${opts.size}"` : '';
  const a11y = opts.title ? ` role="img" aria-label="${escapeAttr(opts.title)}"` : ' aria-hidden="true"';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"${size}${a11y} focusable="false">${pictoInner(id)}</svg>`;
}

function escapeAttr(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

// ─────────────────────────── icônes de l'interface ───────────────────────────

/** Fourrure et détails du lapin (docs/conception.md §4). */
export const BUNNY = {
  fur: '#A8A4AE',
  light: '#EEEAE6',
  tuft: '#FAF8F5',
  earInner: '#F4B6C2',
  nose: '#E98AA0',
  eye: '#2B2633',
  line: '#4A4352',
} as const;

/**
 * Tête de Lapinou (viewBox 64) : oreille gauche du lapin PLIÉE (à droite pour qui le regarde),
 * mèche blanche, gros yeux bas et écartés, bouche en ω, joues roses.
 * Sert de curseur de jauge, de bouton de démarrage et de base pour l'icône de l'application.
 */
export function bunnyHeadInner(opts: { sleepy?: boolean } = {}): string {
  const B = BUNNY;
  const eyes = opts.sleepy
    ? `<path d="M19.5 41 Q23 44 26.5 41 M37.5 41 Q41 44 44.5 41" fill="none" stroke="${B.eye}" stroke-width="2.6"/>`
    : `<ellipse cx="23" cy="40.5" rx="3.6" ry="4.4" fill="${B.eye}" stroke="none"/>
       <ellipse cx="41" cy="40.5" rx="3.6" ry="4.4" fill="${B.eye}" stroke="none"/>
       <circle cx="24.3" cy="38.8" r="1.4" fill="${WHITE}" stroke="none"/>
       <circle cx="42.3" cy="38.8" r="1.4" fill="${WHITE}" stroke="none"/>`;
  return `<g stroke="${B.line}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
    <path d="M20.5 28 C14.5 17 14.5 3 21.5 3 C28.5 3 29.5 16 28.5 26" fill="${B.fur}"/>
    <path d="M21 24 C18 16 18.5 8 21.7 8 C25 8 25.3 16 24.8 23" fill="${B.earInner}" stroke="none"/>
    <path d="M35.5 26 C35.5 16.5 39 10.5 44.5 10.5 C51 10.5 57.5 13.5 58.5 20 C59 24 54.5 24.6 52.6 21.2 C50.6 17.6 46.8 17.4 44.6 20.4 C43.2 22.4 43.2 25.5 43.5 28.5" fill="${B.fur}"/>
    <path d="M45.5 14.5 C50 14 54.5 16 55.5 19.5 C53.5 17 49.5 15.5 45.5 16.8 Z" fill="${B.earInner}" stroke="none"/>
    <ellipse cx="32" cy="40" rx="22" ry="18.5" fill="${B.fur}"/>
    <ellipse cx="32" cy="48" rx="10.5" ry="7.5" fill="${B.light}" stroke="none"/>
    <circle cx="28.5" cy="23.5" r="3.6" fill="${B.tuft}" stroke-width="2"/>
    <circle cx="33.5" cy="22" r="4.1" fill="${B.tuft}" stroke-width="2"/>
    <circle cx="37.5" cy="24.8" r="3.2" fill="${B.tuft}" stroke-width="2"/>
    <ellipse cx="15.5" cy="47.5" rx="4.2" ry="2.8" fill="${B.earInner}" stroke="none" opacity="0.9"/>
    <ellipse cx="48.5" cy="47.5" rx="4.2" ry="2.8" fill="${B.earInner}" stroke="none" opacity="0.9"/>
    ${eyes}
    <path d="M29.6 44.2 Q32 42.8 34.4 44.2 Q33.6 46.6 32 46.8 Q30.4 46.6 29.6 44.2 Z" fill="${B.nose}" stroke="none"/>
    <path d="M27.8 49 Q29.9 51.8 32 49.2 Q34.1 51.8 36.2 49" fill="none" stroke-width="2.1"/>
  </g>`;
}

export function bunnyHeadSvg(opts: { size?: number; sleepy?: boolean } = {}): string {
  const size = opts.size ? ` width="${opts.size}" height="${opts.size}"` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"${size} aria-hidden="true" focusable="false">${bunnyHeadInner(opts)}</svg>`;
}

/** Flèche « ensuite ». */
export function arrowSvg(color = INK): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" aria-hidden="true" focusable="false"><path d="M12 32 H50 M36 17 L51 32 L36 47" fill="none" stroke="${color}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

/** Haut-parleur barré (son bloqué : « touchez-moi »). */
export function speakerOffSvg(color = INK): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" aria-hidden="true" focusable="false"><g fill="none" stroke="${color}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 25 H18 L32 13 V51 L18 39 H8 Z" fill="${color}"/><path d="M42 24 L56 40 M56 24 L42 40"/></g></svg>`;
}

/** Haut-parleur (son actif). */
export function speakerSvg(color = INK): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" aria-hidden="true" focusable="false"><g fill="none" stroke="${color}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 25 H18 L32 13 V51 L18 39 H8 Z" fill="${color}"/><path d="M41 24 Q46 32 41 40 M48 18 Q57 32 48 46"/></g></svg>`;
}

/** Main qui touche (écran de démarrage). */
export function handSvg(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" aria-hidden="true" focusable="false"><g stroke="${INK}" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><path d="M24 34 V12 Q24 7 28.5 7 Q33 7 33 12 V29 L33 26 Q33 22 37 22 Q41 22 41 26 V30 Q41 26 45 26 Q49 26 49 30 V33 Q49 29 52.5 29 Q56 29 56 33 V44 Q56 58 42 58 H36 Q28 58 23 51 L13 39 Q10.5 35.5 13.5 33.5 Q16.5 31.5 19.5 34.5 Z" fill="${WHITE}"/><path d="M16 12 L11 8 M14 21 H8 M20 4 V1" fill="none" stroke="#FF8A3D"/></g></svg>`;
}
