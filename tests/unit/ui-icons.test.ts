import { describe, expect, it } from 'vitest';
import { ACTIVITY_IDS } from '../../src/core/activities/types';
import { GENRES_SORTIE, pictoSortie } from '../../src/core/activities/sorties';
import { bunnyHeadSvg, pictoInner, pictoSvg } from '../../src/ui/icons';

const PICTOS = [...ACTIVITY_IDS, ...GENRES_SORTIE.map(pictoSortie)];

// Plages Unicode des emoji et pictogrammes : aucun ne doit apparaître dans les dessins.
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{1F000}-\u{1F2FF}]/u;

describe('pictogrammes', () => {
  it.each(PICTOS.map((id) => [id]))('%s a un picto SVG fait main (viewBox 64, contour 3,5, sans texte)', (id) => {
    const svg = pictoSvg(id);
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg).toContain('viewBox="0 0 64 64"');
    expect(svg).toContain('stroke-width="3.5"');
    expect(svg).toContain('stroke-linecap="round"');
    expect(svg).not.toMatch(/<text|<image|<foreignObject|<script/i);
    expect(svg).not.toMatch(EMOJI);
    // Un vrai dessin : plusieurs formes, et au moins une couleur franche.
    expect((svg.match(/<(path|circle|ellipse|rect)\b/g) ?? []).length).toBeGreaterThanOrEqual(2);
    expect(svg).toMatch(/fill="#[0-9A-Fa-f]{6}"/);
    expect(svg).not.toContain('NaN');
    expect(svg).not.toContain('undefined');
  });

  it('chaque activité, chaque sortie a un dessin différent', () => {
    const drawings = new Set(PICTOS.map((id) => pictoInner(id)));
    expect(drawings.size).toBe(PICTOS.length);
  });

  it('une activité inconnue retombe sur « temps libre »', () => {
    expect(pictoInner('inconnue')).toBe(pictoInner('temps_libre'));
  });

  it('taille et texte accessible optionnels', () => {
    expect(pictoSvg('dents', { size: 24 })).toContain('width="24" height="24"');
    expect(pictoSvg('dents', { title: 'Dents "brossées"' })).toContain('aria-label="Dents &quot;brossées&quot;"');
    expect(pictoSvg('dents')).toContain('aria-hidden="true"');
  });

  it('la tête du lapin existe éveillée et endormie', () => {
    const awake = bunnyHeadSvg();
    const sleepy = bunnyHeadSvg({ sleepy: true });
    expect(awake).toContain('#A8A4AE'); // fourrure grise
    expect(awake).not.toBe(sleepy);
    expect(sleepy).not.toContain('<ellipse cx="23" cy="40.5"'); // yeux fermés
  });
});
