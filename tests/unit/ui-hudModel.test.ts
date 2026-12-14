import { describe, expect, it } from 'vitest';
import { dialArcs } from '../../src/core/dial';
import { defaultPlanning } from '../../src/core/schedule/defaults';
import { resolveAt } from '../../src/core/schedule/resolve';
import {
  badgeBackground,
  badgeModel,
  bubbleModel,
  burnInOffset,
  computeFreeRect,
  inscribedArea,
  isNightMode,
  nightColor,
  nightDimOpacity,
  polar,
  ringPictos,
  sectorPath,
  type Rect,
} from '../../src/ui/hudModel';

const P = defaultPlanning();
const at = (y: number, mo: number, d: number, h: number, mi: number, s = 0) => new Date(y, mo - 1, d, h, mi, s);
// Lundi 11 janvier 2027.
const MON = (h: number, mi: number, s = 0) => at(2027, 1, 11, h, mi, s);

describe('bulle « Ensuite »', () => {
  it('lundi 20:05 : dents en cours, ensuite histoire dans 10 min, jauge au tiers', () => {
    const now = MON(20, 5);
    const m = bubbleModel(resolveAt(P, now), now);
    expect(m.id).toBe('histoire');
    expect(m.mot).toBe('Histoire');
    expect(m.delay).toBe('dans 10 min');
    expect(m.progress).toBeCloseTo(5 / 15, 5);
    expect(m.pulse).toBe(false);
    expect(m.night).toBe(false);
  });

  it('pulse pendant les 5 dernières minutes', () => {
    const now = MON(20, 11);
    expect(bubbleModel(resolveAt(P, now), now).pulse).toBe(true);
    const before = MON(20, 9, 59);
    expect(bubbleModel(resolveAt(P, before), before).pulse).toBe(false);
  });

  it('la nuit : le réveil, et la jauge mesure la nuit', () => {
    const now = MON(23, 0);
    const m = bubbleModel(resolveAt(P, now), now);
    expect(m.night).toBe(true);
    expect(m.id).toBe('reveil');
    expect(m.delay).toBe('dans 8 h');
    // 20:30 → 07:00 = 10 h 30 ; 2 h 30 écoulées.
    expect(m.progress).toBeCloseTo(2.5 / 10.5, 5);
  });

  it('dans la dernière minute : « maintenant ! »', () => {
    const now = MON(20, 14, 30);
    expect(bubbleModel(resolveAt(P, now), now).delay).toBe('maintenant !');
  });

  it('long délai : « dans 1 h 30 »', () => {
    const now = at(2027, 1, 17, 9, 45); // dimanche, église jusqu'à 11:15
    expect(bubbleModel(resolveAt(P, now), now).delay).toBe('dans 1 h 30');
  });
});

describe('badge « Maintenant »', () => {
  it('donne le picto, le mot et la couleur du registre', () => {
    const b = badgeModel(resolveAt(P, MON(20, 5)));
    expect(b).toEqual({ id: 'dents', mot: 'Dents', color: '#4FC3D9' });
  });

  it('fond : 25 % de la couleur dans le crème (le jour), sombre la nuit', () => {
    expect(badgeBackground('#000000', false)).toBe('#BFBBB4');
    expect(badgeBackground('#FFFFFF', true)).not.toBe(badgeBackground('#FFFFFF', false));
  });

  it('mode nuit seulement pendant « dormir »', () => {
    expect(isNightMode(resolveAt(P, MON(23, 0)))).toBe(true);
    expect(isNightMode(resolveAt(P, MON(20, 20)))).toBe(false);
    expect(isNightMode(resolveAt(P, at(2027, 1, 12, 6, 59)))).toBe(true);
    expect(isNightMode(resolveAt(P, at(2027, 1, 12, 7, 0)))).toBe(false);
  });
});

describe('cadran', () => {
  it('polar : 0° = midi en haut, 90° = 3 h à droite', () => {
    const top = polar(0, 50);
    expect(top.x).toBeCloseTo(100);
    expect(top.y).toBeCloseTo(50);
    const right = polar(90, 50);
    expect(right.x).toBeCloseTo(150);
    expect(right.y).toBeCloseTo(100);
  });

  it('sectorPath : tracé fermé, grand arc au-delà de 180°', () => {
    expect(sectorPath(0, 90, 74, 96)).toMatch(/^M.* A96 96 0 0 1 .* L.* A74 74 0 0 0 .* Z$/);
    expect(sectorPath(0, 200, 74, 96)).toContain('A96 96 0 1 1');
  });

  it('pictos seulement sur les secteurs à venir d’au moins 30 min', () => {
    const now = MON(17, 30);
    const arcs = dialArcs(P, now);
    const ids = ringPictos(arcs).map((p) => p.id);
    // 17:30 → 05:30 : jouer (30 min restantes), lire, dîner (45 min), dodo ; pas pyjama, dents, histoire (15 min).
    expect(ids).toContain('lire');
    expect(ids).toContain('diner');
    expect(ids).toContain('dormir');
    expect(ids).not.toContain('pyjama');
    expect(ids).not.toContain('dents');
    expect(ids).not.toContain('histoire');
    for (const p of ringPictos(arcs)) expect(Math.hypot(p.x - 100, p.y - 100)).toBeCloseTo(85, 5);
  });

  it('couleurs de nuit plus sourdes', () => {
    expect(nightColor('#E8574B')).not.toBe('#E8574B');
    expect(nightColor('#808080')).toBe('#646464');
  });
});

describe('zone libre pour la 3D', () => {
  const overlap = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

  it('paysage 1180 × 820 : à droite de l’horloge et au-dessus de la bulle', () => {
    const view = { w: 1180, h: 820 };
    const clock: Rect = { x: 20, y: 472, w: 328, h: 328 };
    const bubble: Rect = { x: 799, y: 616, w: 361, h: 184 };
    const badge: Rect = { x: 465, y: 30, w: 250, h: 90 };
    const r = computeFreeRect(view, { clock, bubble, badge });
    for (const w of [clock, bubble, badge]) expect(overlap(r, w)).toBe(false);
    expect(r.x).toBeGreaterThanOrEqual(clock.x + clock.w);
    expect(r.y + r.h).toBeLessThanOrEqual(bubble.y);
    // Bien plus grand que la simple bande au-dessus de l'horloge.
    const band: Rect = { x: 0, y: 132, w: 1180, h: 472 - 12 - 132 };
    expect(inscribedArea(r, 1.35)).toBeGreaterThan(inscribedArea(band, 1.35) * 1.3);
  });

  it('portrait 820 × 1180 : toute la largeur entre le badge et la bande du bas', () => {
    const view = { w: 820, h: 1180 };
    const clock: Rect = { x: 20, y: 800, w: 361, h: 361 };
    const bubble: Rect = { x: 400, y: 955, w: 400, h: 205 };
    const badge: Rect = { x: 290, y: 30, w: 240, h: 90 };
    const r = computeFreeRect(view, { clock, bubble, badge });
    expect(r.x).toBe(0);
    expect(r.w).toBe(820);
    expect(r.y).toBeGreaterThanOrEqual(120);
    expect(r.y + r.h).toBeLessThanOrEqual(800);
  });

  it('sans widgets : tout l’écran', () => {
    expect(computeFreeRect({ w: 1000, h: 700 }, {})).toEqual({ x: 0, y: 0, w: 1000, h: 700 });
  });

  it('écran recouvert : repli sur la moitié haute plutôt que rien', () => {
    const r = computeFreeRect({ w: 400, h: 300 }, { clock: { x: 0, y: 0, w: 400, h: 300 } });
    expect(r.h).toBeGreaterThan(0);
  });
});

describe('nuit et anti-marquage', () => {
  it('voile : nul le jour ou HUD rallumé, réglable la nuit (≤ 0,8)', () => {
    expect(nightDimOpacity(false, false, 0.4, 1)).toBe(0);
    expect(nightDimOpacity(true, true, 0.4, 1)).toBe(0);
    expect(nightDimOpacity(true, false, 0.4, 1)).toBeCloseTo(0.4);
    expect(nightDimOpacity(true, false, 0.9, 1)).toBeCloseTo(0.8);
    expect(nightDimOpacity(true, false, 0.4, 0.6)).toBeLessThan(0.4); // aube : plus léger
  });

  it('décalage de ±4 px au plus, qui change toutes les 5 min', () => {
    const seen = new Set<string>();
    for (let k = 0; k < 18; k++) {
      const o = burnInOffset(new Date(MON(0, 0).getTime() + k * 5 * 60_000));
      expect(Math.abs(o.x)).toBeLessThanOrEqual(4);
      expect(Math.abs(o.y)).toBeLessThanOrEqual(4);
      seen.add(`${o.x},${o.y}`);
    }
    expect(seen.size).toBe(9);
    expect(burnInOffset(MON(10, 1))).toEqual(burnInOffset(MON(10, 4)));
  });
});

describe('heure numérique', () => {
  it('en bas, sauf si une aiguille y passe : alors là où il n’y a pas d’aiguille', async () => {
    const { digitalSpot } = await import('../../src/ui/hudModel');
    const { handAngles } = await import('../../src/core/dial');
    const spot = (h: number, m: number) => {
      const a = handAngles(new Date(2027, 0, 11, h, m));
      return digitalSpot(a.hour, a.minute).id;
    };
    expect(spot(7, 20)).toBe('haut'); // l'aiguille des heures frôle le bas
    expect(spot(8, 20)).toBe('bas');
    expect(spot(10, 10)).toBe('bas');
    expect(spot(17, 30)).toBe('haut'); // les deux aiguilles en bas
    expect(spot(12, 0)).toBe('bas');
    expect(spot(6, 0)).toBe('droite'); // une aiguille en haut, une en bas
    expect(spot(9, 15)).toBe('bas');
  });
});
