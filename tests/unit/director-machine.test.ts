import { describe, expect, it } from 'vitest';
import { estimateMs, planTransition, shouldSnap, situationFor } from '../../src/core/director/machine';

const kinds = (s: { kind: string }[]) => s.map((x) => x.kind).join(',');

describe('planTransition', () => {
  it('petit-déj → s’habiller : marche, pas de pouf (le clip s’en charge)', () => {
    const s = planTransition(situationFor('petit_dej', 'pyjama'), situationFor('habiller', 'jour'), { announce: true });
    expect(kinds(s)).toBe('finish,wave,stowProps,walk,enter');
  });

  it('jouer → dents (même tenue) : marche vers le lavabo', () => {
    const s = planTransition(situationFor('jouer', 'pyjama'), situationFor('dents', 'pyjama'), { announce: true });
    expect(s).toContainEqual({ kind: 'walk', toAnchor: 'sdb.lavabo' });
    expect(s.some((x) => x.kind === 'outfit')).toBe(false);
  });

  it('maison → école : cartable à la patère, porte, chemin, pupitre', () => {
    const s = planTransition(situationFor('habiller', 'jour'), situationFor('ecole', 'jour'), { announce: true });
    expect(kinds(s)).toBe('finish,wave,stowProps,walk,outfit,walk,travel,hop,enter');
    expect(s).toContainEqual({ kind: 'travel', route: 'ecole', direction: 'aller' });
    expect(s).toContainEqual({ kind: 'outfit', outfit: 'jour', backpack: true, puff: false });
  });

  it('école → goûter : retour, cartable raccroché, cuisine', () => {
    const s = planTransition(situationFor('ecole', 'jour'), situationFor('gouter', 'jour'), { announce: true });
    expect(kinds(s)).toBe('finish,wave,stowProps,hop,travel,walk,outfit,walk,enter');
    expect(s).toContainEqual({ kind: 'travel', route: 'ecole', direction: 'retour' });
    expect(s[s.length - 2]).toEqual({ kind: 'walk', toAnchor: 'cui.chaise' });
  });

  it('école → cantine : petit saut dans l’école', () => {
    const s = planTransition(situationFor('ecole', 'jour'), situationFor('cantine', 'jour'), { announce: false });
    expect(kinds(s)).toBe('finish,stowProps,hop,enter');
  });

  it('s’habiller (dimanche) → église : par le jardin', () => {
    const s = planTransition(situationFor('habiller', 'dimanche'), situationFor('eglise', 'dimanche'), { announce: true });
    expect(s).toContainEqual({ kind: 'walk', toAnchor: 'jar.portillon' });
    expect(s).toContainEqual({ kind: 'travel', route: 'eglise', direction: 'aller' });
  });

  it('lire → dîner sans changer de tenue, histoire → dodo sans marcher loin', () => {
    const s = planTransition(situationFor('histoire', 'pyjama'), situationFor('dormir', 'pyjama'), { announce: true });
    expect(s).toContainEqual({ kind: 'walk', toAnchor: 'ch.dodo' });
  });

  it('changement de tenue imprévu → pouf', () => {
    const s = planTransition(situationFor('jouer', 'jour'), situationFor('dents', 'pyjama'), { announce: true });
    expect(s).toContainEqual({ kind: 'outfit', outfit: 'pyjama', backpack: false, puff: true });
  });
});

describe('snap', () => {
  it('créneau trop court ou saut d’horloge → placement direct', () => {
    const steps = planTransition(situationFor('habiller', 'jour'), situationFor('ecole', 'jour'), { announce: true });
    const est = estimateMs(steps);
    expect(est).toBeGreaterThan(20_000);
    expect(shouldSnap({ remainingMs: 10_000, estimateMs: est, jumped: false, hiddenMs: 0, force: false })).toBe(true);
    expect(shouldSnap({ remainingMs: 3_600_000, estimateMs: est, jumped: false, hiddenMs: 0, force: false })).toBe(false);
    expect(shouldSnap({ remainingMs: 3_600_000, estimateMs: est, jumped: true, hiddenMs: 0, force: false })).toBe(true);
    expect(shouldSnap({ remainingMs: 3_600_000, estimateMs: est, jumped: false, hiddenMs: 120_000, force: false })).toBe(true);
  });
});
