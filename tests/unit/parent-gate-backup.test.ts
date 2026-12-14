import { describe, expect, it } from 'vitest';
import { defaultConfig } from '../../src/core/schedule/defaults';
import { buildExport, readImport, summarizeConfig } from '../../src/ui/parent/backup';
import {
  eraseDigit,
  GATE_LOCK_MS,
  isLocked,
  lockSecondsLeft,
  newGate,
  submitGate,
  typeDigit,
  unlockIfDue,
  type GateState,
} from '../../src/ui/parent/gateLogic';

/** Générateur pseudo-aléatoire rejouable. */
function seq(...values: number[]): () => number {
  let i = 0;
  return () => values[i++ % values.length] as number;
}

function typeAll(s: GateState, digits: string, now: number): GateState {
  let out = s;
  for (const d of digits) out = typeDigit(out, Number(d), now);
  return out;
}

describe('barrière enfants', () => {
  it('facteurs toujours entre 6 et 9', () => {
    for (const r of [0, 0.249, 0.25, 0.5, 0.75, 0.999999]) {
      const g = newGate(() => r);
      expect(g.a).toBeGreaterThanOrEqual(6);
      expect(g.a).toBeLessThanOrEqual(9);
    }
    expect(newGate(seq(0, 0.99))).toMatchObject({ a: 6, b: 9 });
  });

  it('bonne réponse → ok', () => {
    const g = typeAll(newGate(seq(0.3, 0.6)), '56', 0); // 7 × 8
    expect(submitGate(g, 0).result).toBe('ok');
  });

  it('pavé : deux chiffres au plus, effacer, rien de vide', () => {
    let g = newGate(seq(0));
    g = typeAll(g, '361', 0);
    expect(g.input).toBe('36');
    expect(eraseDigit(g).input).toBe('3');
    expect(submitGate(newGate(seq(0)), 0).result).toBe('vide');
  });

  it('deux erreurs → 30 s de pause, puis une nouvelle question', () => {
    const rng = seq(0, 0, 0.9, 0.9, 0.5, 0.5);
    let g = newGate(rng); // 6 × 6
    let r = submitGate(typeAll(g, '12', 0), 0, rng);
    expect(r.result).toBe('faux');
    expect(r.state.triesLeft).toBe(1);
    expect(r.state.input).toBe('');
    g = r.state;
    r = submitGate(typeAll(g, '12', 1000), 1000, rng);
    expect(r.result).toBe('pause');
    g = r.state;
    expect(isLocked(g, 1000)).toBe(true);
    expect(lockSecondsLeft(g, 1000)).toBe(30);
    // Pendant la pause : on ne peut ni taper ni valider.
    expect(typeDigit(g, 5, 2000)).toBe(g);
    expect(submitGate(g, 2000).result).toBe('pause');
    expect(unlockIfDue(g, 1000 + GATE_LOCK_MS - 1)).toBe(g);
    const after = unlockIfDue(g, 1000 + GATE_LOCK_MS, rng);
    expect(isLocked(after, 1000 + GATE_LOCK_MS)).toBe(false);
    expect(after.triesLeft).toBe(2);
  });
});

describe('sauvegarde : export et import', () => {
  it('nom de fichier à la date LOCALE', () => {
    // 00:30 le 15/12 à Paris = encore le 14/12 en UTC.
    const f = buildExport(defaultConfig(), new Date(2026, 11, 15, 0, 30));
    expect(f.filename).toBe('horloge-vivante-sauvegarde-2026-12-15.json');
    const data = JSON.parse(f.json) as Record<string, unknown>;
    expect(data.app).toBe('horloge-vivante');
    expect(data.schema).toBe(1);
  });

  it('aller-retour : ce qui est exporté se réimporte à l’identique', () => {
    const c = defaultConfig();
    c.bunnyName = 'Pompon';
    c.voice.rate = 0.85;
    c.planning.exceptions.push({ from: '2026-12-19', to: '2027-01-03', template: 'vacances', label: 'Noël' });
    const r = readImport(buildExport(c, new Date(2026, 11, 14)).json);
    expect(r.issues.filter((i) => i.level === 'erreur')).toEqual([]);
    expect(r.config).toEqual(c);
  });

  it('accepte aussi une configuration brute (sans enveloppe)', () => {
    const r = readImport(JSON.stringify(defaultConfig()));
    expect(r.config?.bunnyName).toBe('Lapinou');
  });

  it('refuse proprement, avec un message en français', () => {
    expect(readImport('   ').issues[0]?.message).toContain('vide');
    expect(readImport('{pas du json').issues[0]?.message).toContain('JSON');
    expect(readImport('[1,2]').config).toBeNull();
    expect(readImport(JSON.stringify({ app: 'autre', config: defaultConfig() })).issues[0]?.message).toContain('autre application');
    expect(readImport(JSON.stringify({ app: 'horloge-vivante', schema: 2, config: defaultConfig() })).issues[0]?.message).toContain('plus récente');
    const broken = defaultConfig();
    broken.planning.templates.ecole = { label: 'École', slots: [] };
    const r = readImport(JSON.stringify({ app: 'horloge-vivante', schema: 1, config: broken }));
    expect(r.config).toBeNull();
    expect(r.issues.some((i) => i.level === 'erreur')).toBe(true);
  });

  it('résumé lisible avant import', () => {
    const c = defaultConfig();
    c.planning.exceptions.push({ from: '2026-12-19', to: '2027-01-03', template: 'vacances', label: 'Noël' });
    const rows = Object.fromEntries(summarizeConfig(c).map((r) => [r.label, r.value]));
    expect(rows['Nom du lapin']).toBe('Lapinou');
    expect(rows.Semaine).toContain('Jour d’école : lun. mar. jeu. ven.');
    expect(rows.Exceptions).toBe('Noël (du sam. 19 déc. au dim. 3 janv.)');
    expect(rows.Voix).toContain('80 %');
    expect(rows['Enregistrée le']).toBe('—');
  });
});
