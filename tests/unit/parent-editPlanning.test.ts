import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { ACTIVITY_IDS } from '../../src/core/activities/types';
import { defaultPlanning } from '../../src/core/schedule/defaults';
import { resolveAt, templateIdFor } from '../../src/core/schedule/resolve';
import type { Planning } from '../../src/core/schedule/types';
import { minutesOf } from '../../src/core/time/civil';
import {
  addException,
  addSlot,
  assignDay,
  clonePlanning,
  conflictingSlots,
  copyTemplate,
  createTemplate,
  deleteTemplate,
  hhmm,
  isSchoolDay,
  newTemplateId,
  noSchoolIndex,
  noSchoolTemplate,
  noSchoolToday,
  normalizePlanning,
  removeException,
  removePastExceptions,
  removeSlot,
  renameTemplate,
  restoreDefaultTemplate,
  roundTo5,
  samePlanning,
  setSlotActivity,
  setSlotFlag,
  setSlotTime,
  slotDurations,
  slotReminds,
  suggestTime,
  templateUsage,
  validatePlanning,
} from '../../src/ui/parent/editPlanning';

/** Gèle tout le planning : la moindre mutation lèvera une erreur (mode strict des modules). */
function deepFreeze<T>(o: T): T {
  if (o && typeof o === 'object') {
    for (const v of Object.values(o)) deepFreeze(v);
    Object.freeze(o);
  }
  return o;
}

function frozen(): Planning {
  return deepFreeze(normalizePlanning(defaultPlanning()));
}

const isSorted = (p: Planning, id: string): boolean => {
  const m = (p.templates[id]?.slots ?? []).map((s) => minutesOf(s.t));
  return m.every((x, i) => i === 0 || (m[i - 1] as number) <= x);
};

describe('immutabilité', () => {
  it('aucune fonction d’édition ne mute le planning reçu', () => {
    const p = frozen();
    const snapshot = JSON.stringify(p);
    const today = new Date(2026, 11, 14, 9, 0);
    // Toutes ces opérations lèveraient sur un objet gelé si elles mutaient.
    setSlotTime(p, 'ecole', 3, '08:20');
    setSlotActivity(p, 'ecole', 0, 'bain');
    setSlotFlag(p, 'ecole', 4, 'annonce', true);
    setSlotFlag(p, 'ecole', 3, 'rappel', false);
    addSlot(p, 'ecole', { a: 'bain' });
    removeSlot(p, 'ecole', 2);
    renameTemplate(p, 'ecole', 'École');
    createTemplate(p, 'piscine', 'Piscine', 'maison');
    copyTemplate(p, 'maison', 'vacances');
    deleteTemplate(createTemplate(p, 'x', 'X'), 'x');
    restoreDefaultTemplate(p, 'ecole');
    assignDay(p, 'mer', 'ecole');
    addException(p, { from: '2026-12-19', to: '2027-01-03', template: 'vacances', label: 'Noël' });
    removeException(addException(p, { from: '2026-12-19', to: '2026-12-20', template: 'vacances' }), 0);
    removePastExceptions(p, today);
    noSchoolToday(p, today);
    expect(JSON.stringify(p)).toBe(snapshot);
  });

  it('les modèles non touchés sont partagés, le modèle modifié est neuf', () => {
    const p = frozen();
    const q = setSlotTime(p, 'ecole', 0, '06:45');
    expect(q).not.toBe(p);
    expect(q.templates.maison).toBe(p.templates.maison);
    expect(q.templates.ecole).not.toBe(p.templates.ecole);
    expect(q.templates.ecole?.slots[0]?.t).toBe('06:45');
  });

  it('une opération impossible rend le planning tel quel', () => {
    const p = frozen();
    expect(setSlotTime(p, 'ecole', 0, '25:00')).toBe(p);
    expect(setSlotTime(p, 'ecole', 99, '08:00')).toBe(p);
    expect(removeSlot(p, 'inconnu', 0)).toBe(p);
    expect(assignDay(p, 'lun', 'inconnu')).toBe(p);
    expect(addException(p, { from: '19/12/2026', to: '2026-12-20', template: 'vacances' })).toBe(p);
    expect(addException(p, { from: '2026-12-19', to: '2026-12-20', template: 'inconnu' })).toBe(p);
    expect(createTemplate(p, 'ecole', 'Doublon')).toBe(p);
  });
});

describe('tri des créneaux', () => {
  it('déplacer un créneau (changer son heure) retrie la liste', () => {
    const p = frozen();
    // Le goûter (16:30) passe à 06:30 : il devient le premier.
    const i = p.templates.ecole?.slots.findIndex((s) => s.a === 'gouter') ?? -1;
    const q = setSlotTime(p, 'ecole', i, '06:30');
    expect(q.templates.ecole?.slots[0]).toMatchObject({ t: '06:30', a: 'gouter' });
    expect(isSorted(q, 'ecole')).toBe(true);
  });

  it('ajouter un créneau l’insère à sa place', () => {
    const q = addSlot(frozen(), 'ecole', { t: '18:30', a: 'bain' });
    const slots = q.templates.ecole?.slots ?? [];
    const k = slots.findIndex((s) => s.a === 'bain');
    expect(slots[k - 1]?.t).toBe('18:00');
    expect(slots[k + 1]?.t).toBe('19:00');
    expect(isSorted(q, 'ecole')).toBe(true);
  });

  it('propriété : toute suite d’éditions garde chaque modèle trié', () => {
    const op = fc.oneof(
      fc.record({ k: fc.constant('time' as const), i: fc.nat(20), m: fc.integer({ min: 0, max: 287 }) }),
      fc.record({ k: fc.constant('add' as const), m: fc.integer({ min: 0, max: 287 }), a: fc.constantFrom(...ACTIVITY_IDS) }),
      fc.record({ k: fc.constant('del' as const), i: fc.nat(20) }),
      fc.record({ k: fc.constant('act' as const), i: fc.nat(20), a: fc.constantFrom(...ACTIVITY_IDS) }),
    );
    fc.assert(
      fc.property(fc.array(op, { maxLength: 25 }), (ops) => {
        let p: Planning = normalizePlanning(defaultPlanning());
        for (const o of ops) {
          if (o.k === 'time') p = setSlotTime(p, 'ecole', o.i, hhmm(o.m * 5));
          else if (o.k === 'add') p = addSlot(p, 'ecole', { t: hhmm(o.m * 5), a: o.a });
          else if (o.k === 'del') p = removeSlot(p, 'ecole', o.i);
          else p = setSlotActivity(p, 'ecole', o.i, o.a);
        }
        return isSorted(p, 'ecole');
      }),
    );
  });
});

describe('validation après édition', () => {
  it('le planning par défaut est valide', () => {
    const v = validatePlanning(defaultPlanning());
    expect(v.errorCount).toBe(0);
    expect(v.warningCount).toBe(0);
  });

  it('deux activités à la même heure : erreur bloquante, lignes en conflit', () => {
    const p = frozen();
    const q = setSlotTime(p, 'ecole', 2, '07:15');
    const v = validatePlanning(q);
    expect(v.errorCount).toBeGreaterThan(0);
    expect(v.templates.ecole?.some((i) => i.level === 'erreur')).toBe(true);
    const tpl = q.templates.ecole;
    expect(tpl && [...conflictingSlots(tpl)].map((k) => tpl.slots[k]?.t)).toEqual(['07:15', '07:15']);
  });

  it('moins de 5 minutes d’écart : erreur', () => {
    const q = addSlot(frozen(), 'ecole', { t: '07:02', a: 'bain' });
    expect(validatePlanning(q).errorCount).toBeGreaterThan(0);
  });

  it('retirer « Dodo » : simple avertissement (enregistrable)', () => {
    const p = frozen();
    const i = p.templates.ecole?.slots.findIndex((s) => s.a === 'dormir') ?? -1;
    const v = validatePlanning(removeSlot(p, 'ecole', i));
    expect(v.errorCount).toBe(0);
    expect(v.warningCount).toBe(1);
  });

  it('un créneau entre 02:00 et 03:00 : avertissement de changement d’heure', () => {
    const v = validatePlanning(addSlot(frozen(), 'vacances', { t: '02:30', a: 'temps_libre' }));
    expect(v.errorCount).toBe(0);
    expect(v.templates.vacances?.some((i) => i.message.includes('changement d’heure'))).toBe(true);
  });

  it('modèle vide : erreur', () => {
    let p: Planning = frozen();
    const n = p.templates.dimanche?.slots.length ?? 0;
    for (let k = 0; k < n; k++) p = removeSlot(p, 'dimanche', 0);
    expect(validatePlanning(p).templates.dimanche?.some((i) => i.level === 'erreur')).toBe(true);
  });

  it('exceptions qui se chevauchent : avertissement', () => {
    let p = addException(frozen(), { from: '2026-12-19', to: '2027-01-03', template: 'vacances', label: 'Noël' });
    p = addException(p, { from: '2026-12-24', to: '2026-12-26', template: 'dimanche', label: 'Réveillon' });
    const v = validatePlanning(p);
    expect(v.errorCount).toBe(0);
    expect(v.general.some((i) => i.level === 'attention')).toBe(true);
  });
});

describe('interrupteurs annonce et rappel', () => {
  it('la valeur explicite n’est gardée que si elle diffère du défaut', () => {
    const p = frozen();
    const cantine = p.templates.ecole?.slots.findIndex((s) => s.a === 'cantine') ?? -1;
    const on = setSlotFlag(p, 'ecole', cantine, 'annonce', true);
    expect(on.templates.ecole?.slots[cantine]?.annonce).toBe(true);
    const back = setSlotFlag(on, 'ecole', cantine, 'annonce', false);
    expect(back.templates.ecole?.slots[cantine]).not.toHaveProperty('annonce');
  });

  it('rappel coupé puis rallumé', () => {
    const p = frozen();
    const off = setSlotFlag(p, 'ecole', 3, 'rappel', false);
    expect(slotReminds(off.templates.ecole?.slots[3] ?? { t: '00:00', a: 'jouer' })).toBe(false);
    const on = setSlotFlag(off, 'ecole', 3, 'rappel', true);
    expect(on.templates.ecole?.slots[3]).not.toHaveProperty('rappel');
  });

  it('changer d’activité oublie tenue et variante', () => {
    const p = frozen();
    const i = p.templates.dimanche?.slots.findIndex((s) => s.variante === 'famille') ?? -1;
    const q = setSlotActivity(p, 'dimanche', i, 'gouter');
    expect(q.templates.dimanche?.slots[i]).toEqual({ t: '12:00', a: 'gouter' });
  });
});

describe('modèles de journée', () => {
  it('« Copier vers » : copie profonde et indépendante', () => {
    const p = frozen();
    const q = copyTemplate(p, 'maison', 'vacances');
    expect(q.templates.vacances?.slots).toEqual(p.templates.maison?.slots);
    expect(q.templates.vacances?.slots).not.toBe(q.templates.maison?.slots);
    expect(q.templates.vacances?.slots[0]).not.toBe(q.templates.maison?.slots[0]);
    expect(q.templates.vacances?.label).toBe('Vacances');
    // Modifier la copie ne touche pas la source.
    const r = setSlotTime(q, 'vacances', 0, '09:00');
    expect(r.templates.maison?.slots[0]?.t).toBe('07:30');
    expect(r.templates.vacances?.slots[0]?.t).not.toBe('07:30');
  });

  it('le planning par défaut : « Vacances » n’est pas partagé avec « Mercredi / samedi »', () => {
    const p = normalizePlanning(defaultPlanning());
    const q = setSlotTime(p, 'vacances', 0, '09:00');
    expect(q.templates.maison?.slots[0]?.t).toBe('07:30');
  });

  it('nouveau modèle : identifiant lisible et unique, copie indépendante', () => {
    const p = frozen();
    const id = newTemplateId(p, 'Jour de piscine !');
    expect(id).toBe('jour-de-piscine');
    const q = createTemplate(p, id, 'Jour de piscine', 'ecole');
    expect(q.templates[id]?.slots).toEqual(p.templates.ecole?.slots);
    expect(q.templates[id]?.slots[0]).not.toBe(p.templates.ecole?.slots[0]);
    expect(newTemplateId(q, 'Jour de piscine')).toBe('jour-de-piscine-2');
    expect(newTemplateId(p, 'École')).toBe('ecole-2');
    const empty = createTemplate(p, 'vide', 'Vide');
    expect(empty.templates.vide?.slots.map((s) => s.a)).toEqual(['reveil', 'dormir']);
  });

  it('supprimer : seulement un modèle inutilisé', () => {
    const p = createTemplate(frozen(), 'piscine', 'Piscine', 'ecole');
    expect(deleteTemplate(p, 'ecole')).toBe(p);
    expect(deleteTemplate(p, 'piscine').templates.piscine).toBeUndefined();
    const used = addException(p, { from: '2027-02-01', to: '2027-02-01', template: 'piscine' });
    expect(deleteTemplate(used, 'piscine')).toBe(used);
    expect(templateUsage(used, 'piscine')).toEqual({ days: [], exceptions: 1 });
    expect(templateUsage(p, 'ecole').days).toEqual(['lun', 'mar', 'jeu', 'ven']);
  });

  it('« Rétablir l’original » garde le nom choisi', () => {
    let p = renameTemplate(frozen(), 'ecole', 'École de Léa');
    p = removeSlot(p, 'ecole', 0);
    const q = restoreDefaultTemplate(p, 'ecole');
    expect(q.templates.ecole?.label).toBe('École de Léa');
    expect(q.templates.ecole?.slots).toEqual(defaultPlanning().templates.ecole?.slots);
  });

  it('affecter un jour', () => {
    const q = assignDay(frozen(), 'mer', 'ecole');
    expect(q.week.mer).toBe('ecole');
    expect(templateIdFor(q, new Date(2026, 11, 16))).toBe('ecole');
  });
});

describe('exceptions et « Aujourd’hui pas d’école »', () => {
  it('l’exception porte la date LOCALE (YYYY-MM-DD), même juste après minuit', () => {
    // 00:30 à Paris le mardi 15/12 = 23:30 UTC le 14/12 : toISOString() donnerait le mauvais jour.
    const nuit = new Date(2026, 11, 15, 0, 30);
    expect(nuit.toISOString().slice(0, 10)).toBe('2026-12-14');
    const q = noSchoolToday(frozen(), nuit);
    expect(q.exceptions[0]).toEqual({ from: '2026-12-15', to: '2026-12-15', template: 'vacances', label: 'Pas d’école' });
  });

  it('l’exception d’aujourd’hui remplace l’école, pas le lendemain', () => {
    const lundi = new Date(2026, 11, 14, 7, 5);
    const p = frozen();
    expect(isSchoolDay(p, lundi)).toBe(true);
    const q = noSchoolToday(p, lundi);
    expect(templateIdFor(q, lundi)).toBe('vacances');
    expect(isSchoolDay(q, lundi)).toBe(false);
    expect(templateIdFor(q, new Date(2026, 11, 15))).toBe('ecole');
    // À 10:00, plus d'école : le lapin joue à la maison.
    expect(resolveAt(q, new Date(2026, 11, 14, 10, 0)).current.activity).not.toBe('ecole');
    expect(resolveAt(p, new Date(2026, 11, 14, 10, 0)).current.activity).toBe('ecole');
  });

  it('deux appuis le même jour ne créent pas de doublon, et l’exception passe devant les autres', () => {
    const lundi = new Date(2026, 11, 14, 8, 0);
    let p = addException(frozen(), { from: '2026-12-01', to: '2026-12-31', template: 'dimanche', label: 'Décembre' });
    p = noSchoolToday(p, lundi);
    p = noSchoolToday(p, lundi);
    expect(p.exceptions.filter((e) => e.label === 'Pas d’école')).toHaveLength(1);
    expect(templateIdFor(p, lundi)).toBe('vacances');
    expect(noSchoolIndex(p, lundi)).toBe(0);
    expect(noSchoolIndex(removeException(p, 0), lundi)).toBe(-1);
  });

  it('modèle de repli : un modèle sans école', () => {
    const p = frozen();
    expect(noSchoolTemplate(p)).toBe('vacances');
    const sansVacances = deleteTemplate(copyTemplate(p, 'ecole', 'vacances'), 'vacances');
    // « vacances » contient maintenant l'école : on prend « maison ».
    expect(noSchoolTemplate(copyTemplate(p, 'ecole', 'vacances'))).toBe('maison');
    expect(sansVacances.templates.vacances).toBeUndefined();
    expect(noSchoolTemplate(sansVacances)).toBe('maison');
  });

  it('ajouter une période : dates remises dans l’ordre, la plus récente en tête', () => {
    let p = addException(frozen(), { from: '2027-01-03', to: '2026-12-19', template: 'vacances', label: '  Noël  ' });
    expect(p.exceptions[0]).toEqual({ from: '2026-12-19', to: '2027-01-03', template: 'vacances', label: 'Noël' });
    p = addException(p, { from: '2027-02-13', to: '2027-02-28', template: 'vacances' });
    expect(p.exceptions[0]?.from).toBe('2027-02-13');
    expect(p.exceptions[0]).not.toHaveProperty('label');
  });

  it('retirer les périodes passées', () => {
    let p = addException(frozen(), { from: '2026-10-17', to: '2026-11-01', template: 'vacances', label: 'Toussaint' });
    p = addException(p, { from: '2026-12-19', to: '2027-01-03', template: 'vacances', label: 'Noël' });
    const q = removePastExceptions(p, new Date(2026, 11, 14));
    expect(q.exceptions.map((e) => e.label)).toEqual(['Noël']);
    expect(removePastExceptions(q, new Date(2026, 11, 14))).toBe(q);
  });
});

describe('outils', () => {
  it('heures au pas de 5 minutes', () => {
    expect(hhmm(0)).toBe('00:00');
    expect(hhmm(1439)).toBe('23:59');
    expect(hhmm(1440 + 65)).toBe('01:05');
    expect(roundTo5('07:13')).toBe('07:15');
    expect(roundTo5('23:58')).toBe('23:55');
  });

  it('heure proposée : dans le plus grand trou, libre, au pas de 5 min', () => {
    const p = frozen();
    const t = suggestTime(p.templates.ecole ?? { label: '', slots: [] });
    expect(t).toBe('10:05');
    expect(minutesOf(t) % 5).toBe(0);
    expect(suggestTime({ label: '', slots: [] })).toBe('08:00');
  });

  it('durées : jusqu’au suivant, le dernier jusqu’au premier du lendemain', () => {
    const d = slotDurations(frozen().templates.ecole ?? { label: '', slots: [] });
    expect(d[0]).toBe(15);
    expect(d[d.length - 1]).toBe(10 * 60 + 30);
  });

  it('comparaison de plannings insensible à l’ordre de saisie', () => {
    const p = defaultPlanning();
    const shuffled = clonePlanning(p);
    shuffled.templates.ecole?.slots.reverse();
    expect(samePlanning(p, shuffled)).toBe(true);
    expect(samePlanning(p, setSlotTime(normalizePlanning(p), 'ecole', 0, '06:55'))).toBe(false);
  });
});
