import { describe, expect, it } from 'vitest';
import { Ticker, type AppEvents, type ChangeEvt } from '../../src/app/Ticker';
import { decide } from '../../src/audio/announcer';
import { Emitter } from '../../src/core/events';
import { annuler, avancer, loadAvances, peutAnnuler, saveAvances } from '../../src/core/schedule/avance';
import { defaultConfig, defaultPlanning } from '../../src/core/schedule/defaults';
import { outfitAt, resolveAt, slotsInWindow } from '../../src/core/schedule/resolve';
import type { Planning, Sortie } from '../../src/core/schedule/types';
import { dayMarks } from '../../src/core/sky';
import { TimeSource } from '../../src/core/time/TimeSource';
import { targetAt } from '../../src/scene/staging';

const d = (iso: string): Date => new Date(iso);
const base = (...sorties: Sortie[]): Planning => ({ ...defaultPlanning(), sorties });
const suite = (p: Planning, iso: string): Planning => {
  const avances = avancer(p, d(iso));
  if (!avances) throw new Error(`avance refusée à ${iso}`);
  return { ...p, avances };
};
const revient = (p: Planning, iso: string): Planning => ({ ...p, avances: annuler(p.avances ?? [], d(iso)) });
const act = (p: Planning, iso: string) => resolveAt(p, d(iso)).current.activity;

// Lundi 11 janvier 2027 : lire 18:00, dîner 19:00, pyjama 19:45, dents 20:00, histoire 20:15, dormir 20:30.
describe('passer à la suite', () => {
  it('avance l’activité suivante, garde son heure de fin, puis la journée reprend', () => {
    const p = suite(base(), '2027-01-11T18:40:00');
    const r = resolveAt(p, d('2027-01-11T18:40:00'));
    expect(r.current).toMatchObject({ activity: 'diner', start: d('2027-01-11T18:40:00') });
    expect(r.end).toEqual(d('2027-01-11T19:45:00'));
    // Pas de second début à l'heure prévue, ni de dîner avancé le lendemain.
    expect(resolveAt(p, d('2027-01-11T19:00:00')).current.start).toEqual(d('2027-01-11T18:40:00'));
    expect(act(p, '2027-01-11T19:45:00')).toBe('pyjama');
    expect(act(p, '2027-01-12T18:41:00')).toBe('lire');
    expect(act(p, '2027-01-11T18:39:00')).toBe('lire');
  });

  it('s’enchaîne plusieurs fois, sans perdre la tenue d’une activité traversée', () => {
    let p = suite(base(), '2027-01-11T07:20:00');
    expect(act(p, '2027-01-11T07:20:00')).toBe('habiller');
    p = suite(p, '2027-01-11T07:21:00');
    expect(act(p, '2027-01-11T07:21:00')).toBe('ecole');
    expect(outfitAt(p, d('2027-01-11T07:25:00'))).toBe('jour');
    expect(resolveAt(p, d('2027-01-11T08:30:00')).end).toEqual(d('2027-01-11T12:00:00'));
  });

  it('se voit sur le cadran', () => {
    const p = suite(base(), '2027-01-11T18:40:00');
    const s = slotsInWindow(p, d('2027-01-11T18:00:00'), d('2027-01-11T20:00:00'));
    expect(s.find((x) => x.activity === 'diner')?.start).toEqual(d('2027-01-11T18:40:00'));
  });

  it('coucher avancé : le ciel suit ; dîner avancé : le ciel ne saute pas', () => {
    let p = suite(base(), '2027-01-11T18:10:00');
    expect(dayMarks(p, d('2027-01-11T00:00:00')).D).toBe(d('2027-01-11T19:00:00').getTime());
    p = suite(base(), '2027-01-11T20:20:00');
    expect(dayMarks(p, d('2027-01-11T00:00:00')).B).toBe(d('2027-01-11T20:20:00').getTime());
  });

  it('la nuit, seulement dans l’heure avant le réveil', () => {
    expect(avancer(base(), d('2027-01-11T21:00:00'))).toBeNull();
    expect(avancer(base(), d('2027-01-12T05:59:00'))).toBeNull();
    const p = suite(base(), '2027-01-12T06:15:00');
    expect(act(p, '2027-01-12T06:16:00')).toBe('reveil');
    expect(resolveAt(p, d('2027-01-12T06:16:00')).end).toEqual(d('2027-01-12T07:15:00'));
  });
});

describe('revenir à l’activité prévue', () => {
  it('annule toute la suite d’avances', () => {
    const p = suite(suite(base(), '2027-01-11T18:40:00'), '2027-01-11T18:41:00');
    expect(act(p, '2027-01-11T18:42:00')).toBe('pyjama');
    expect(peutAnnuler(p.avances!, d('2027-01-11T18:42:00'))).toBe(true);
    expect(act(revient(p, '2027-01-11T18:42:00'), '2027-01-11T18:42:00')).toBe('lire');
    expect(act(revient(p, '2027-01-11T19:10:00'), '2027-01-11T19:10:00')).toBe('diner');
  });

  it('n’est plus possible une fois l’heure prévue arrivée', () => {
    const p = suite(base(), '2027-01-11T18:40:00');
    expect(peutAnnuler(p.avances!, d('2027-01-11T19:00:00'))).toBe(false);
    expect(annuler(p.avances!, d('2027-01-11T19:00:00'))).toEqual(p.avances);
  });
});

describe('pendant une sortie', () => {
  // Mercredi 13 janvier 2027 : jeux dehors de 13:00 à 16:30, goûter, jeux de 17:00 à 18:00.
  const courses: Sortie = { id: 's1', genre: 'courses', de: '2027-01-13T14:00', a: '2027-01-13T17:10' };

  it('rentre plus tôt et retrouve l’activité de cette heure', () => {
    const p = suite(base(courses), '2027-01-13T15:00:00');
    expect(act(p, '2027-01-13T15:00:00')).toBe('jouer_dehors');
    expect(act(p, '2027-01-13T16:30:00')).toBe('gouter');
    expect(act(p, '2027-01-13T17:10:00')).toBe('jouer');
  });

  it('rentre de vacances avant la date, et ne repart pas par erreur les jours suivants', () => {
    const p = suite(base({ id: 'v', genre: 'vacances', de: '2027-02-13T09:00', a: '2027-02-27T18:00' }), '2027-02-16T10:30:00');
    expect(act(p, '2027-02-16T10:30:00')).not.toBe('sortie');
    expect(act(p, '2027-02-18T19:10:00')).toBe('diner');
    expect(peutAnnuler(p.avances!, d('2027-02-18T19:10:00'))).toBe(false);
  });

  it('annuler un goûter avancé au retour ne renvoie pas en voiture', () => {
    let p = suite(suite(base(courses), '2027-01-13T15:00:00'), '2027-01-13T15:10:00');
    expect(act(p, '2027-01-13T15:11:00')).toBe('gouter');
    p = revient(p, '2027-01-13T15:11:00');
    expect(act(p, '2027-01-13T15:11:00')).toBe('jouer_dehors');
    expect(act(revient(p, '2027-01-13T15:12:00'), '2027-01-13T15:12:00')).toBe('sortie');
  });

  it('une sortie avancée roule dès le départ', () => {
    const p = suite(base(courses), '2027-01-13T13:30:00');
    const ancre = (iso: string) => targetAt(p, resolveAt(p, d(iso)), d(iso)).anchor;
    expect(ancre('2027-01-13T13:31:00')).toBe('rte.volant');
    expect(ancre('2027-01-13T13:50:00')).toBe('rte.arret');
  });

  it('une sortie déplacée depuis n’est pas raccourcie', () => {
    const p = suite(base(courses), '2027-01-13T15:00:00');
    const q = { ...p, sorties: [{ ...courses, de: '2027-01-20T14:00', a: '2027-01-20T16:00' }] };
    expect(act(q, '2027-01-20T15:00:00')).toBe('sortie');
  });
});

describe('branchement', () => {
  it('annonce l’activité une seule fois, et aussi le retour', () => {
    let t = d('2027-01-11T18:40:00').getTime();
    let p = base();
    const bus = new Emitter<AppEvents>();
    const vus: ChangeEvt[] = [];
    let sauts = 0;
    bus.on('activity:change', (e) => void vus.push(e));
    bus.on('clock:jump', () => void sauts++);
    const ticker = new Ticker(new TimeSource(() => t), () => p, bus, () => t);
    const pas = (reason: 'tick' | 'avance') => {
      ticker.refresh(reason);
      ticker.stop();
    };
    pas('tick');
    p = suite(p, '2027-01-11T18:40:00');
    pas('avance');
    t += 1000;
    pas('tick');
    expect(vus.map((e) => e.current.activity)).toEqual(['diner']);
    expect(decide({ type: 'activity:change', ...vus[0]! }, defaultConfig(), new Date(t)).why).toBe('annonce');
    p = revient(p, '2027-01-11T18:40:01');
    pas('avance');
    expect(vus[1]?.current.activity).toBe('lire');
    expect(decide({ type: 'activity:change', ...vus[1]! }, defaultConfig(), new Date(t)).why).toBe('annonce');
    expect(sauts).toBe(0);
  });

  it('s’enregistre à part et supporte un stockage abîmé', () => {
    const m = new Map<string, string>();
    const kv = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
    const a = avancer(base(), d('2027-01-11T18:40:00'))!;
    saveAvances(kv, a);
    expect(loadAvances(kv)).toEqual(a);
    m.set('horloge-vivante:avances', '[{"de":"x"},3,null]');
    expect(loadAvances(kv)).toEqual([]);
    m.set('horloge-vivante:avances', '{');
    expect(loadAvances(kv)).toEqual([]);
    saveAvances(kv, []);
    expect(m.size).toBe(0);
  });
});
