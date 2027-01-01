import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { defaultPlanning } from '../../src/core/schedule/defaults';
import { occurrencesOfDay, outfitAt, resolveAt, slotsInWindow, templateIdFor } from '../../src/core/schedule/resolve';
import type { Planning } from '../../src/core/schedule/types';

const P = defaultPlanning();
// Lundi 11 janvier 2027
const lun = (h: number, m: number, s = 0) => new Date(2027, 0, 11, h, m, s);

describe('resolveAt', () => {
  it('bascule exactement à l’heure du créneau', () => {
    expect(resolveAt(P, lun(7, 14, 59)).current.activity).toBe('reveil');
    expect(resolveAt(P, lun(7, 15, 0)).current.activity).toBe('petit_dej');
  });

  it('le lundi à 20:05, le lapin se brosse les dents', () => {
    const r = resolveAt(P, lun(20, 5));
    expect(r.current.activity).toBe('dents');
    expect(r.next.activity).toBe('histoire');
    expect(r.progress).toBeCloseTo(5 / 15, 5);
  });

  it('mardi 02:00 → dodo commencé lundi à 20:30', () => {
    const r = resolveAt(P, new Date(2027, 0, 12, 2, 0));
    expect(r.current.activity).toBe('dormir');
    expect(r.current.start).toEqual(lun(20, 30));
    expect(r.next.activity).toBe('reveil');
    expect(r.end).toEqual(new Date(2027, 0, 12, 7, 0));
  });

  it('dimanche soir → réveil du lundi à 07:00', () => {
    const r = resolveAt(P, new Date(2027, 0, 10, 23, 0));
    expect(r.current.activity).toBe('dormir');
    expect(r.next.start).toEqual(lun(7, 0));
  });

  it('mercredi : déjeuner à la maison à 12:00', () => {
    const r = resolveAt(P, new Date(2027, 0, 13, 12, 15));
    expect(r.current.activity).toBe('dejeuner');
  });

  it('dimanche 09:45 → église ; samedi 09:45 → jouer', () => {
    expect(resolveAt(P, new Date(2027, 0, 17, 9, 45)).current.activity).toBe('eglise');
    expect(resolveAt(P, new Date(2027, 0, 16, 9, 45)).current.activity).toBe('jouer');
  });

  it('lundi 12:30 → cantine', () => {
    expect(resolveAt(P, lun(12, 30)).current.activity).toBe('cantine');
  });

  it('exceptions par plage de dates (vacances)', () => {
    const p: Planning = { ...P, exceptions: [{ from: '2027-01-11', to: '2027-01-12', template: 'vacances' }] };
    expect(templateIdFor(p, lun(9, 0))).toBe('vacances');
    expect(resolveAt(p, lun(9, 0)).current.activity).toBe('jouer');
    expect(resolveAt(p, new Date(2027, 0, 13, 9, 0)).current.template).toBe('maison');
    expect(resolveAt(p, new Date(2027, 0, 14, 9, 0)).current.activity).toBe('ecole');
  });

  it('nuit du passage à l’heure d’été (27→28 mars 2027) : progression juste', () => {
    // Samedi 27/03 20:30 → dimanche 28/03 08:00, la nuit ne dure que 10 h 30 réelles.
    const r = resolveAt(P, new Date(2027, 2, 28, 1, 0));
    expect(r.current.activity).toBe('dormir');
    const span = r.end.getTime() - r.current.start.getTime();
    expect(span).toBe(10.5 * 3_600_000);
  });

  it('nuit du passage à l’heure d’hiver (30→31 octobre 2027) : 12 h 30 réelles', () => {
    const r = resolveAt(P, new Date(2027, 9, 31, 4, 0));
    expect(r.current.activity).toBe('dormir');
    expect(r.end.getTime() - r.current.start.getTime()).toBe(12.5 * 3_600_000);
  });

  it('un créneau à 02:30 le jour du passage à l’heure d’été ne casse pas l’ordre', () => {
    const p = structuredClone(P);
    (p.templates.dimanche as { slots: { t: string; a: string }[] }).slots.unshift(
      { t: '02:30', a: 'temps_libre' },
      { t: '03:00', a: 'dormir' },
    );
    const occ = occurrencesOfDay(p, new Date(2027, 2, 28));
    for (let i = 1; i < occ.length; i++) {
      expect(occ[i]!.start.getTime()).toBeGreaterThan(occ[i - 1]!.start.getTime());
    }
  });

  it('propriétés : start ≤ now < end, 0 ≤ progress < 1, next suit current', () => {
    const t0 = new Date(2026, 0, 1).getTime();
    const t1 = new Date(2028, 0, 1).getTime();
    fc.assert(
      fc.property(fc.integer({ min: t0, max: t1 }), (t) => {
        const now = new Date(t);
        const r = resolveAt(P, now);
        expect(r.current.start.getTime()).toBeLessThanOrEqual(t);
        expect(r.end.getTime()).toBeGreaterThan(t);
        expect(r.progress).toBeGreaterThanOrEqual(0);
        expect(r.progress).toBeLessThan(1);
        expect(r.next.start.getTime()).toBe(r.end.getTime());
      }),
      { numRuns: 3000 },
    );
  });
});

describe('outfitAt', () => {
  it('pyjama au réveil, habits après s’être habillé, dimanche le dimanche, pyjama le soir', () => {
    expect(outfitAt(P, lun(7, 20))).toBe('pyjama');
    expect(outfitAt(P, lun(8, 0))).toBe('jour');
    expect(outfitAt(P, lun(17, 30))).toBe('jour');
    expect(outfitAt(P, new Date(2027, 0, 17, 10, 0))).toBe('dimanche');
    expect(outfitAt(P, new Date(2027, 0, 17, 15, 0))).toBe('dimanche');
    expect(outfitAt(P, lun(19, 50))).toBe('pyjama');
    expect(outfitAt(P, lun(23, 0))).toBe('pyjama');
  });

  it('le bain ne déshabille que pendant son créneau', () => {
    const p = structuredClone(P);
    const slots = p.templates.ecole!.slots;
    slots.splice(slots.findIndex((s) => s.t === '18:00'), 1, { t: '18:00', a: 'bain' }, { t: '18:30', a: 'lire' });
    expect(outfitAt(p, lun(17, 59))).toBe('jour');
    expect(outfitAt(p, lun(18, 0))).toBe('bain');
    expect(outfitAt(p, lun(18, 29, 59))).toBe('bain');
    expect(outfitAt(p, lun(18, 30))).toBe('jour');
  });
});

describe('slotsInWindow', () => {
  it('couvre exactement la fenêtre, sans trou', () => {
    const from = lun(6, 30);
    const to = lun(18, 30);
    const s = slotsInWindow(P, from, to);
    expect(s[0]!.start).toEqual(from);
    expect(s[s.length - 1]!.end).toEqual(to);
    for (let i = 1; i < s.length; i++) expect(s[i]!.start).toEqual(s[i - 1]!.end);
  });
});
