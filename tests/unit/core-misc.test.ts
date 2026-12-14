import { describe, expect, it } from 'vitest';
import { defaultConfig, defaultPlanning } from '../../src/core/schedule/defaults';
import { resolveAt } from '../../src/core/schedule/resolve';
import { schoolPhase } from '../../src/core/schedule/schoolDay';
import { parseConfig } from '../../src/core/schedule/validate';
import { loadConfig, saveConfig, restorePrevious, type KV } from '../../src/core/schedule/storage';
import { sayDelay, sayTime, shortDelay } from '../../src/core/sayTime';
import { dialArcs, handAngles } from '../../src/core/dial';
import { skyAt } from '../../src/core/sky';
import { activity, allActivities } from '../../src/core/activities/registry';
import { ACTIVITY_IDS } from '../../src/core/activities/types';
import { TimeSource } from '../../src/core/time/TimeSource';

const P = defaultPlanning();
const lun = (h: number, m: number) => new Date(2027, 0, 11, h, m);

describe('sayTime', () => {
  it.each([
    [0, 0, 'Il est minuit.'],
    [12, 30, 'Il est midi et demi.'],
    [7, 45, 'Il est huit heures moins le quart.'],
    [13, 5, 'Il est une heure cinq.'],
    [7, 15, 'Il est sept heures et quart.'],
    [19, 30, 'Il est sept heures et demie.'],
    [8, 40, 'Il est neuf heures moins vingt.'],
    [9, 21, 'Il est neuf heures vingt et un.'],
    [11, 55, 'Il est midi moins cinq.'],
    [23, 50, 'Il est minuit moins dix.'],
  ])('%i:%i → %s', (h, m, s) => {
    expect(sayTime(new Date(2027, 0, 11, h, m))).toBe(s);
  });

  it('délais', () => {
    expect(sayDelay(20 * 60_000)).toBe('dans vingt minutes');
    expect(sayDelay(60_000)).toBe('dans une minute');
    expect(sayDelay(75 * 60_000)).toBe('dans une heure et quart');
    expect(shortDelay(75 * 60_000)).toBe('dans 1 h 15');
    expect(shortDelay(20 * 60_000)).toBe('dans 20 min');
  });
});

describe('école', () => {
  it('récré à 10:05, classe à 9:00, arrivée à 8:15 depuis la maison, sortie à 16:20', () => {
    const at = (h: number, m: number, prev: string | null) => schoolPhase(resolveAt(P, lun(h, m)), lun(h, m), prev);
    expect(at(10, 5, 'maison')).toBe('recre');
    expect(at(9, 0, 'maison')).toBe('classe');
    expect(at(8, 15, 'maison')).toBe('arrivee');
    expect(at(16, 20, 'ecole')).toBe('sortie');
    expect(at(12, 30, 'ecole')).toBe('cantine');
    expect(at(13, 10, 'ecole')).toBe('recre');
    expect(at(13, 40, 'ecole')).toBe('classe'); // retour de cantine : on ne « réarrive » pas
    expect(at(17, 30, 'ecole')).toBeNull();
  });
});

describe('cadran', () => {
  it('aiguilles', () => {
    expect(handAngles(lun(3, 0))).toEqual({ hour: 90, minute: 0 });
    expect(handAngles(lun(15, 30)).hour).toBeCloseTo(105);
  });
  it('secteurs : moins de 358°, passé marqué, couleurs du registre', () => {
    const arcs = dialArcs(P, lun(20, 5));
    const total = arcs.reduce((s, a) => s + (a.a1 - a.a0), 0);
    expect(total).toBeLessThanOrEqual(358.0001);
    expect(arcs.some((a) => a.past)).toBe(true);
    expect(arcs.find((a) => a.activity === 'dents' && !a.past)?.color).toBe(activity('dents').couleur);
  });
});

describe('ciel', () => {
  it('nuit au milieu de la nuit, jour à midi, soirée après le dîner, aube avant le réveil', () => {
    expect(skyAt(P, lun(2, 0)).phase).toBe('nuit');
    expect(skyAt(P, lun(2, 0)).night).toBe(1);
    expect(skyAt(P, lun(12, 0)).phase).toBe('jour');
    expect(skyAt(P, lun(12, 0)).night).toBe(0);
    expect(skyAt(P, lun(20, 5)).lamps).toBeGreaterThan(0.8);
    expect(skyAt(P, lun(21, 0)).phase).toBe('nuit');
    const aube = skyAt(P, lun(6, 45));
    expect(aube.night).toBeGreaterThan(0.2);
    expect(aube.night).toBeLessThan(1);
  });
});

describe('registre', () => {
  it('chaque activité est complète', () => {
    expect(allActivities().map((a) => a.id).sort()).toEqual([...ACTIVITY_IDS].sort());
    for (const a of allActivities()) {
      expect(a.mot.length).toBeGreaterThan(0);
      expect(a.couleur).toMatch(/^#[0-9A-F]{6}$/i);
      expect(a.ancre).toBeTruthy();
      expect(a.plan).toBeTruthy();
      expect(a.phrase.length).toBeGreaterThan(5);
    }
  });
  it('identifiant inconnu → temps libre', () => {
    expect(activity('nimporte').id).toBe('temps_libre');
  });
});

describe('configuration', () => {
  class Mem implements KV {
    m = new Map<string, string>();
    getItem(k: string) { return this.m.get(k) ?? null; }
    setItem(k: string, v: string) { this.m.set(k, v); }
    removeItem(k: string) { this.m.delete(k); }
  }
  it('aller-retour, défaut si vide, annulation', () => {
    const kv = new Mem();
    expect(loadConfig(kv).source).toBe('défaut');
    const c = defaultConfig();
    c.bunnyName = 'Pompon';
    saveConfig(kv, c);
    expect(loadConfig(kv).config.bunnyName).toBe('Pompon');
    c.bunnyName = 'Caramel';
    saveConfig(kv, c);
    expect(restorePrevious(kv)).toBe(true);
    expect(loadConfig(kv).config.bunnyName).toBe('Pompon');
  });
  it('config abîmée → défaut avec message', () => {
    const kv = new Mem();
    kv.setItem('horloge-vivante:config', '{pas du json');
    const r = loadConfig(kv);
    expect(r.source).toBe('défaut');
    expect(r.issues.length).toBeGreaterThan(0);
  });
  it('refuse deux activités à la même heure', () => {
    const c = defaultConfig();
    c.planning.templates.ecole!.slots.push({ t: '07:00', a: 'jouer' });
    expect(parseConfig(c).config).toBeNull();
  });
  it('accepte une config partielle (champs par défaut)', () => {
    const r = parseConfig({ planning: defaultPlanning() });
    expect(r.config?.voice.enabled).toBe(true);
    expect(r.config?.bunnyName).toBe('Lapinou');
  });
});

describe('TimeSource', () => {
  it('décalage, vitesse, gel', () => {
    let real = 1_000_000;
    const ts = new TimeSource(() => real);
    ts.set(new Date(2027, 0, 11, 7, 0));
    real += 1000;
    expect(ts.now().getSeconds()).toBe(1);
    ts.setSpeed(60);
    real += 1000;
    expect(ts.now().getMinutes()).toBe(1);
    ts.freeze(true);
    real += 60_000;
    expect(ts.now().getMinutes()).toBe(1);
  });
});
