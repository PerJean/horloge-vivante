import fc from 'fast-check';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { announceText, reminderText } from '../../src/audio/phrases.fr';
import { ficheOf, GENRES_SORTIE, MOT_SORTIE_MAX } from '../../src/core/activities/sorties';
import { planTransition, situationFor } from '../../src/core/director/machine';
import { defaultConfig, defaultPlanning } from '../../src/core/schedule/defaults';
import { outfitAt, resolveAt, shouldAnnounce, slotsInWindow, timeline } from '../../src/core/schedule/resolve';
import type { Planning, Sortie } from '../../src/core/schedule/types';
import { parseConfig } from '../../src/core/schedule/validate';
import { nightsBetween, parseLocal } from '../../src/core/time/civil';
import { createRoute } from '../../src/scene/route/Route';
import { ROUTE_ANCHORS, ROUTE_SHOTS } from '../../src/scene/route/layout';
import { STAGES_SORTIE } from '../../src/scene/stages/sortie';
import { targetAt } from '../../src/scene/staging';
import { addSortie, clonePlanning, normalizePlanning, removeSortie, samePlanning, sortieError } from '../../src/ui/parent/editPlanning';

const d = (iso: string): Date => new Date(iso);
const avec = (...s: Omit<Sortie, 'id'>[]): Planning => ({ ...defaultPlanning(), sorties: s.map((x, i) => ({ id: `s${i + 1}`, ...x })) });
const cible = (p: Planning, iso: string) => targetAt(p, resolveAt(p, d(iso)), d(iso));

// Mercredi 13 janvier 2027, à la maison ; jeux dehors de 13:00 à 16:30.
const COURSES = avec({ genre: 'courses', de: '2027-01-13T14:00', a: '2027-01-13T16:00' });
const VACANCES = avec({ genre: 'vacances', de: '2027-02-13T09:00', a: '2027-02-20T18:00' });

describe('une sortie dans la journée', () => {
  it('remplace le planning du départ au retour, à la minute près', () => {
    expect(resolveAt(COURSES, d('2027-01-13T13:59:59')).current.activity).toBe('jouer_dehors');
    const r = resolveAt(COURSES, d('2027-01-13T14:00:00'));
    expect(r.current).toMatchObject({ activity: 'sortie', start: d('2027-01-13T14:00:00') });
    expect(r.end).toEqual(d('2027-01-13T16:00:00'));
    expect(resolveAt(COURSES, d('2027-01-13T15:59:59')).current.activity).toBe('sortie');
  });

  it('reprend au retour l’activité en cours, sans l’annoncer', () => {
    const r = resolveAt(COURSES, d('2027-01-13T16:00:00'));
    expect(r.current).toMatchObject({ activity: 'jouer_dehors', start: d('2027-01-13T16:00:00') });
    expect(shouldAnnounce(r.current)).toBe(false);
    expect(shouldAnnounce(resolveAt(COURSES, d('2027-01-13T14:00:00')).current)).toBe(true);
  });

  it('passe devant l’école, qui reprend ensuite', () => {
    const p = avec({ genre: 'docteur', de: '2027-01-11T10:00', a: '2027-01-11T11:00' });
    expect(cible(p, '2027-01-11T09:59:00').activity).toBe('ecole');
    expect(cible(p, '2027-01-11T10:30:00')).toMatchObject({ activity: 'sortie', sortie: 'docteur', room: 'route' });
    // Il arrive de nouveau par la cour, puis retourne en classe.
    expect(cible(p, '2027-01-11T11:05:00')).toMatchObject({ activity: 'ecole', anchor: 'eco.cour', sortie: null });
    expect(cible(p, '2027-01-11T11:20:00').anchor).toBe('eco.pupitre');
  });

  it('roule au départ et au retour, s’arrête entre les deux', () => {
    expect(cible(COURSES, '2027-01-13T14:05:00').anchor).toBe('rte.volant');
    expect(cible(COURSES, '2027-01-13T15:00:00').anchor).toBe('rte.arret');
    expect(cible(COURSES, '2027-01-13T15:55:00').anchor).toBe('rte.volant');
  });

  it('change de clé entre deux sorties qui se suivent', () => {
    const p = avec(
      { genre: 'courses', de: '2027-01-13T14:00', a: '2027-01-13T15:00' },
      { genre: 'docteur', de: '2027-01-13T15:00', a: '2027-01-13T16:00' },
    );
    expect(cible(p, '2027-01-13T14:59:00').key).not.toBe(cible(p, '2027-01-13T15:01:00').key);
  });
});

describe('plusieurs jours', () => {
  it('dure jusqu’au retour, et dort dans la voiture la nuit', () => {
    for (const iso of ['2027-02-13T09:00:00', '2027-02-16T12:00:00', '2027-02-20T17:59:00']) {
      const r = resolveAt(VACANCES, d(iso));
      expect(r.current.activity, iso).toBe('sortie');
      expect(r.end, iso).toEqual(d('2027-02-20T18:00:00'));
    }
    expect(cible(VACANCES, '2027-02-15T23:00:00').anchor).toBe('rte.dodo');
    expect(cible(VACANCES, '2027-02-16T03:00:00').anchor).toBe('rte.dodo');
    expect(cible(VACANCES, '2027-02-16T12:00:00').anchor).toBe('rte.arret');
    expect(resolveAt(VACANCES, d('2027-02-20T18:30:00')).current.activity).not.toBe('sortie');
  });

  it('une sortie pendant les vacances passe devant, puis les vacances reprennent sans annonce', () => {
    const p: Planning = { ...VACANCES, sorties: [...VACANCES.sorties!, { id: 's9', genre: 'anniversaire', de: '2027-02-15T14:00', a: '2027-02-15T17:00' }] };
    expect(resolveAt(p, d('2027-02-15T15:00:00')).current.sortie?.id).toBe('s9');
    const r = resolveAt(p, d('2027-02-15T17:00:00'));
    expect(r.current.sortie?.id).toBe('s1');
    expect(shouldAnnounce(r.current)).toBe(false);
  });

  it('traverse le changement d’heure', () => {
    const p = avec({ genre: 'vacances', de: '2027-03-27T09:00', a: '2027-03-29T09:00' });
    expect(resolveAt(p, d('2027-03-28T12:00:00')).end).toEqual(d('2027-03-29T09:00:00'));
    expect(nightsBetween(d('2027-03-27T20:00:00'), d('2027-03-29T01:00:00'))).toBe(2);
  });
});

describe('sorties : propriétés', () => {
  const minute = fc.integer({ min: 0, max: 14 * 24 * 60 });
  const iso = (m: number): string => {
    const x = new Date(2027, 0, 11, 0, m);
    const p = (n: number): string => String(n).padStart(2, '0');
    return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}T${p(x.getHours())}:${p(x.getMinutes())}`;
  };
  const sorties = fc.array(fc.tuple(minute, fc.integer({ min: 1, max: 5000 }), fc.constantFrom(...GENRES_SORTIE)), { maxLength: 4 });

  it('à tout instant : une sortie est en cours si et seulement si une sortie couvre cet instant', () => {
    fc.assert(
      fc.property(sorties, minute, (xs, m) => {
        const p = avec(...xs.map(([de, dur, genre]) => ({ genre, de: iso(de), a: iso(de + dur) })));
        const now = d(iso(m));
        const r = resolveAt(p, now);
        const attendu = p.sorties!.some((s) => parseLocal(s.de)! <= now && now < parseLocal(s.a)!);
        expect(r.current.activity === 'sortie').toBe(attendu);
        expect(r.current.start <= now && now < r.end).toBe(true);
      }),
      { numRuns: 300 },
    );
  });

  it('les créneaux sont strictement croissants', () => {
    fc.assert(
      fc.property(sorties, (xs) => {
        const p = avec(...xs.map(([de, dur, genre]) => ({ genre, de: iso(de), a: iso(de + dur) })));
        const t = timeline(p, d('2027-01-12T00:00:00'), d('2027-01-16T00:00:00')).map((o) => o.start.getTime());
        for (let i = 1; i < t.length; i++) expect(t[i]!).toBeGreaterThan(t[i - 1]!);
      }),
      { numRuns: 150 },
    );
  });
});

describe('tenue et trajet', () => {
  it('jamais en pyjama dehors, mais en pyjama s’il rentre à l’heure du dodo', () => {
    const tot = avec({ genre: 'vacances', de: '2027-01-13T06:00', a: '2027-01-13T10:00' });
    expect(outfitAt(tot, d('2027-01-13T07:00:00'))).toBe('jour');
    const tard = avec({ genre: 'grands_parents', de: '2027-01-13T18:00', a: '2027-01-13T22:00' });
    expect(outfitAt(tard, d('2027-01-13T21:30:00'))).toBe('jour');
    expect(resolveAt(tard, d('2027-01-13T22:05:00')).current.activity).toBe('dormir');
    expect(outfitAt(tard, d('2027-01-13T22:05:00'))).toBe('pyjama');
    expect(outfitAt(tard, d('2027-01-14T03:00:00'))).toBe('pyjama');
  });

  it('bonnet sur la route en hiver, pas en été', () => {
    expect(cible(COURSES, '2027-01-13T15:00:00').winter).toBe(true);
    expect(cible(avec({ genre: 'vacances', de: '2027-07-13T09:00', a: '2027-07-20T18:00' }), '2027-07-15T12:00:00').winter).toBe(false);
  });

  it('part et revient en voiture', () => {
    const jeu = situationFor('jouer', 'jour');
    const route = situationFor('sortie', 'jour', 'rte.volant');
    const aller = planTransition(jeu, route, { announce: true });
    expect(aller).toContainEqual({ kind: 'travel', route: 'voiture', direction: 'aller' });
    expect(aller).toContainEqual({ kind: 'drive', direction: 'aller' });
    const retour = planTransition(route, jeu, { announce: false });
    expect(retour.findIndex((s) => s.kind === 'drive')).toBeLessThan(retour.findIndex((s) => s.kind === 'travel'));
  });
});

describe('textes', () => {
  it.each(GENRES_SORTIE.map((g) => [g]))('%s : mot, phrase et rappel complets', (genre) => {
    const o = { activity: 'sortie' as const, sortie: { id: 'x', genre, de: '', a: '' } };
    expect(ficheOf(o).mot.length).toBeLessThanOrEqual(MOT_SORTIE_MAX);
    const dit = `${announceText(o, 'Lapinou')} ${reminderText(o, { activity: 'jouer' }, 'Lapinou')}`;
    expect(dit).not.toMatch(/undefined|null|\{/);
  });

  it('le mot des parents remplace le mot du genre, à l’écran et à la voix', () => {
    const o = { activity: 'sortie' as const, sortie: { id: 'x', genre: 'autre' as const, mot: 'Piscine', de: '', a: '' } };
    expect(ficheOf(o).mot).toBe('Piscine');
    expect(announceText(o, 'Lapinou')).toContain('Piscine');
  });

  it('annonce une seule fois le départ dans une fenêtre d’annonces', () => {
    const w = slotsInWindow(COURSES, d('2027-01-13T13:50:00'), d('2027-01-13T15:50:00'));
    expect(w.filter((o) => o.activity === 'sortie')).toHaveLength(1);
  });
});

describe('enregistrement', () => {
  const now = d('2027-01-11T12:00:00');

  it('survit au rechargement, et ignore ce qui est illisible', () => {
    const c = defaultConfig();
    c.planning.sorties = [{ id: 's1', genre: 'docteur', mot: 'Dentiste', de: '2027-01-13T14:00', a: '2027-01-13T15:00' }];
    const lu = parseConfig(JSON.parse(JSON.stringify(c)));
    expect(lu.config?.planning.sorties).toEqual(c.planning.sorties);
    const sale = JSON.parse(JSON.stringify(c)) as { planning: { sorties: unknown[] } };
    sale.planning.sorties.push({ id: 's2', genre: 'lune', de: 'x', a: 'y' }, 12, null);
    expect(parseConfig(sale).config?.planning.sorties).toHaveLength(1);
  });

  it('copier ou normaliser un planning garde ses sorties, sans les partager', () => {
    const c = clonePlanning(COURSES);
    expect(c.sorties).toEqual(COURSES.sorties);
    expect(c.sorties![0]).not.toBe(COURSES.sorties![0]);
    expect(normalizePlanning(COURSES).sorties).toEqual(COURSES.sorties);
    expect(samePlanning(COURSES, defaultPlanning())).toBe(false);
  });

  it('ajoute dans l’ordre des dates et retire, sans modifier l’original', () => {
    const p = defaultPlanning();
    const un = addSortie(p, { genre: 'vacances', de: '2027-02-13T09:00', a: '2027-02-20T18:00' }, now);
    const deux = addSortie(un, { genre: 'docteur', mot: '  Dentiste ', de: '2027-01-13T14:00', a: '2027-01-13T15:00' }, now);
    expect(deux.sorties!.map((s) => s.genre)).toEqual(['docteur', 'vacances']);
    expect(deux.sorties![0]!.mot).toBe('Dentiste');
    expect(new Set(deux.sorties!.map((s) => s.id)).size).toBe(2);
    expect(p.sorties).toBeUndefined();
    const vide = removeSortie(removeSortie(deux, 's1'), 's2');
    expect(vide.sorties).toEqual([]);
    expect(samePlanning(vide, p)).toBe(true);
  });

  it('refuse un retour avant le départ ou une sortie déjà finie', () => {
    expect(sortieError('2027-01-13T14:00', '2027-01-13T14:00', now)).toMatch(/après le départ/);
    expect(sortieError('2027-01-10T14:00', '2027-01-10T15:00', now)).toMatch(/passée/);
    expect(sortieError('T14:00', '2027-01-13T15:00', now)).toMatch(/Choisissez/);
    expect(sortieError('2027-01-13T14:00', '2027-01-13T15:00', now)).toBeNull();
  });
});

describe('décor de la route', () => {
  it('chaque étape a son ancre, son plan et sa mise en scène', () => {
    for (const [p, iso] of [[COURSES, '2027-01-13T14:03:00'], [COURSES, '2027-01-13T15:00:00'], [VACANCES, '2027-02-15T23:00:00']] as const) {
      const t = cible(p, iso);
      expect(ROUTE_ANCHORS[t.anchor], t.anchor).toBeDefined();
      expect(ROUTE_SHOTS[t.shot], t.shot).toBeDefined();
    }
    expect(Object.keys(STAGES_SORTIE).length).toBeGreaterThan(0);
  });

  it('tient dans le budget de la tablette', () => {
    const route = createRoute(() => null);
    let meshes = 0;
    route.group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) meshes++;
    });
    const s = route.stats();
    console.info('route', s, meshes);
    expect(s.triangles).toBeLessThanOrEqual(16000);
    expect(meshes).toBeLessThanOrEqual(50);
    route.dispose();
  });
});
