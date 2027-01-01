import { describe, expect, it } from 'vitest';
import { estimateMs, planTransition, shouldSnap, situationFor, type Situation, type Step } from '../../src/core/director/machine';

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
    expect(s).toContainEqual({ kind: 'outfit', outfit: 'jour', backpack: true, winter: false, puff: false });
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
    expect(s).toContainEqual({ kind: 'outfit', outfit: 'pyjama', backpack: false, winter: false, puff: true });
  });
});

describe('bonnet et écharpe en hiver', () => {
  const DEDANS = { winter: false, cold: true };
  const DEHORS = { winter: true, cold: true };
  /** Suite des étapes à partir de la première marche, avec le bonnet porté à chacune. */
  const bonnets = (steps: Step[], auDepart: boolean): string[] => {
    let porte = auDepart;
    return steps.flatMap((s) => {
      if (s.kind === 'outfit') porte = s.winter;
      return s.kind === 'walk' || s.kind === 'hop' ? [`${s.toAnchor}:${porte}`] : s.kind === 'travel' ? [`chemin:${porte}`] : s.kind === 'enter' ? [`fin:${porte}`] : [];
    });
  };
  const plan = (a: Situation, b: Situation) => bonnets(planTransition(a, b, { announce: false }), a.winter);

  it('déjeuner → jardin : bonnet à la porte, avant de sortir', () => {
    expect(plan(situationFor('dejeuner', 'jour', undefined, DEDANS), situationFor('jouer_dehors', 'jour', undefined, DEHORS))).toEqual([
      'sal.porte:false', 'jar.balancoire:true', 'fin:true',
    ]);
  });

  it('jardin → goûter : retiré à la porte, pas gardé à table', () => {
    expect(plan(situationFor('jouer_dehors', 'jour', undefined, DEHORS), situationFor('gouter', 'jour', undefined, DEDANS))).toEqual([
      'sal.porte:true', 'cui.chaise:false', 'fin:false',
    ]);
  });

  it('maison → école : bonnet et cartable à la patère, gardés dans la cour', () => {
    expect(plan(situationFor('habiller', 'jour', undefined, DEDANS), situationFor('ecole', 'jour', 'eco.cour', DEHORS))).toEqual([
      'ent.patere:false', 'ent.porte:true', 'chemin:true', 'eco.cour:true', 'fin:true',
    ]);
  });

  it('cour → classe → cour : retiré en classe, remis pour la récré', () => {
    const cour = situationFor('ecole', 'jour', 'eco.cour', DEHORS);
    const classe = situationFor('ecole', 'jour', 'eco.pupitre', DEDANS);
    expect(plan(cour, classe)).toEqual(['eco.pupitre:true', 'fin:false']);
    expect(plan(classe, cour)).toEqual(['eco.cour:true', 'fin:true']);
  });

  it('école → goûter : sur le chemin, puis raccroché avec le cartable', () => {
    expect(plan(situationFor('ecole', 'jour', 'eco.cour', DEHORS), situationFor('gouter', 'jour', undefined, DEDANS))).toEqual([
      'eco.portail:true', 'chemin:true', 'ent.patere:true', 'cui.chaise:false', 'fin:false',
    ]);
  });

  it('maison → église → maison : sur le chemin seulement', () => {
    const maison = situationFor('habiller', 'dimanche', undefined, DEDANS);
    const eglise = situationFor('eglise', 'dimanche', undefined, DEDANS);
    expect(plan(maison, eglise)).toEqual(['sal.porte:false', 'jar.portillon:true', 'chemin:true', 'egl.banc:true', 'fin:false']);
    expect(plan(eglise, situationFor('jouer', 'dimanche', undefined, DEDANS))).toEqual([
      'egl.porte:true', 'chemin:true', 'sal.porte:true', 'sal.tapis:false', 'fin:false',
    ]);
  });

  it('en été, jamais de bonnet', () => {
    for (const a of ['jouer_dehors', 'ecole', 'eglise'] as const) {
      const s = planTransition(situationFor('jouer', 'jour'), situationFor(a, 'jour'), { announce: true });
      expect(s.some((x) => x.kind === 'outfit' && x.winter)).toBe(false);
    }
  });
});

describe('bain', () => {
  const tenues = (s: Step[]) => s.flatMap((x) => (x.kind === 'outfit' ? [x.outfit] : x.kind === 'walk' ? [x.toAnchor] : []));

  it('se déshabille devant la baignoire, pas avant', () => {
    expect(tenues(planTransition(situationFor('jouer', 'jour'), situationFor('bain', 'bain'), { announce: true }))).toEqual([
      'sdb.bord_bain', 'bain', 'sdb.bain',
    ]);
    // Même au retour de l'école : il garde ses habits dans l'entrée.
    const s = planTransition(situationFor('ecole', 'jour', 'eco.cour', { winter: true }), situationFor('bain', 'bain', undefined, { cold: true }), { announce: true });
    expect(tenues(s)).toEqual(['ent.patere', 'jour', 'sdb.bord_bain', 'bain', 'sdb.bain']);
  });

  it('se rhabille en sortant, sauf s’il va mettre son pyjama', () => {
    expect(tenues(planTransition(situationFor('bain', 'bain'), situationFor('lire', 'jour'), { announce: true }))).toEqual([
      'sdb.bord_bain', 'jour', 'sal.fauteuil',
    ]);
    expect(tenues(planTransition(situationFor('bain', 'bain'), situationFor('pyjama', 'pyjama'), { announce: true }))).toEqual(['ch.armoire']);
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
