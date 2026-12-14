import { describe, expect, it } from 'vitest';
import {
  diagnosticReport,
  diagnosticRows,
  formatUptime,
  frNumber,
  longDateFr,
  nextWeekdayAt,
  parseYmd,
  previewLabel,
  rangeDays,
  rangeLabel,
  rangeStatus,
  sanitizeName,
  shortDateFr,
  sortVoices,
} from '../../src/ui/parent/format';
import type { DiagnosticInfo } from '../../src/ui/parent/types';

describe('présentation', () => {
  it('libellé du bandeau d’aperçu', () => {
    expect(previewLabel(new Date(2026, 11, 16, 12, 0))).toBe('mer. 12:00');
    expect(previewLabel(new Date(2026, 11, 20, 7, 5))).toBe('dim. 07:05');
  });

  it('prochain jour de la semaine, aujourd’hui compris', () => {
    const lundi = new Date(2026, 11, 14, 19, 30);
    expect(nextWeekdayAt(lundi, 'lun', '08:00')).toEqual(new Date(2026, 11, 14, 8, 0));
    expect(nextWeekdayAt(lundi, 'mer', '12:00')).toEqual(new Date(2026, 11, 16, 12, 0));
    expect(nextWeekdayAt(lundi, 'dim', '09:45')).toEqual(new Date(2026, 11, 20, 9, 45));
    // Semaine du passage à l'heure d'été : jours civils, pas ±24 h.
    expect(nextWeekdayAt(new Date(2027, 2, 26, 23, 0), 'lun', '07:00')).toEqual(new Date(2027, 2, 29, 7, 0));
  });

  it('nom du lapin : 12 caractères, espaces nettoyés', () => {
    expect(sanitizeName('  Pompon   le  Lapin  ')).toBe('Pompon le La');
    expect(sanitizeName('   ')).toBe('');
  });

  it('dates en français, sans Intl', () => {
    expect(parseYmd('2026-02-30')).toBeNull();
    expect(parseYmd('14/12/2026')).toBeNull();
    const d = parseYmd('2027-01-01');
    expect(d && shortDateFr(d)).toBe('ven. 1er janv.');
    expect(d && longDateFr(d)).toBe('vendredi 1er janvier');
    expect(rangeLabel('2026-12-14', '2026-12-14')).toBe('Le lun. 14 déc.');
    expect(rangeLabel('2026-12-19', '2027-01-03')).toBe('Du sam. 19 déc. au dim. 3 janv.');
    expect(rangeLabel('2026-10-17', '2026-11-01')).toBe('Du sam. 17 oct. au dim. 1er nov.');
    expect(rangeDays('2026-12-19', '2027-01-03')).toBe(16);
    expect(rangeDays('2027-03-27', '2027-03-29')).toBe(3); // nuit du changement d'heure
  });

  it('état d’une période', () => {
    const t = new Date(2026, 11, 14, 23, 59);
    expect(rangeStatus('2026-12-01', '2026-12-13', t)).toBe('passee');
    expect(rangeStatus('2026-12-14', '2026-12-14', t)).toBe('en_cours');
    expect(rangeStatus('2026-12-15', '2026-12-20', t)).toBe('a_venir');
  });

  it('nombres et durées', () => {
    expect(frNumber(0.95)).toBe('0,95');
    expect(formatUptime(12 * 60_000)).toBe('12 min');
    expect(formatUptime((2 * 60 + 5) * 60_000)).toBe('2 h 05');
    expect(formatUptime((3 * 1440 + 4 * 60) * 60_000)).toBe('3 j 4 h');
  });

  it('voix : françaises d’abord (fr-FR en tête), puis les autres', () => {
    const r = sortVoices([
      { uri: '1', name: 'Daniel', lang: 'en-GB' },
      { uri: '2', name: 'Amélie', lang: 'fr-CA' },
      { uri: '3', name: 'Thomas', lang: 'fr-FR' },
      { uri: '4', name: 'Audrey', lang: 'fr_FR' },
    ]);
    expect(r.french.map((v) => v.uri)).toEqual(['4', '3', '2']);
    expect(r.others.map((v) => v.uri)).toEqual(['1']);
  });
});

describe('diagnostic', () => {
  const base: DiagnosticInfo = {
    standalone: true,
    wakeLock: { supported: true, active: true },
    frenchVoices: [{ name: 'Amélie', lang: 'fr-FR', local: true }],
    offlineReady: true,
    version: '0.1.0+abc',
    persistentStorage: true,
    timeZone: 'Europe/Paris',
    fps: 23.6,
    renderer: { calls: 74, triangles: 61_480, geometries: 48, textures: 3 },
    memory: null,
    uptimeMs: 3_600_000,
    log: [{ t: new Date(2026, 11, 14, 7, 0, 5).getTime(), msg: 'activity:change reveil', level: 'info' }],
  };

  it('tout va bien : lignes vertes, valeurs lisibles', () => {
    const rows = diagnosticRows(base);
    const by = Object.fromEntries(rows.map((r) => [r.label, r]));
    expect(by['Écran toujours allumé']?.state).toBe('ok');
    expect(by['Voix françaises']?.value).toBe('Amélie (fr-FR, locale)');
    expect(by['Rendu 3D']?.value).toContain('74 appels de dessin');
    expect(by['Rendu 3D']?.value).toContain('61,5 k triangles');
    expect(by['Images par seconde']?.value).toBe('24');
    expect(by['Mémoire']?.value).toContain('Non disponible');
    expect(rows.some((r) => r.state === 'bad')).toBe(false);
  });

  it('problèmes : conseils affichés', () => {
    const rows = diagnosticRows({ ...base, standalone: false, frenchVoices: [], wakeLock: { supported: true, active: false } });
    const by = Object.fromEntries(rows.map((r) => [r.label, r]));
    expect(by['Voix françaises']?.state).toBe('bad');
    expect(by['Voix françaises']?.hint).toContain('Contenu énoncé');
    expect(by['Mode application']?.hint).toContain('écran d’accueil');
    expect(by['Écran toujours allumé']?.state).toBe('warn');
  });

  it('rapport texte à copier', () => {
    const txt = diagnosticReport(base, new Date(2026, 11, 14, 8, 0));
    expect(txt).toContain('Version : 0.1.0+abc');
    expect(txt).toContain('14/12 07:00:05 [info] activity:change reveil');
  });
});
