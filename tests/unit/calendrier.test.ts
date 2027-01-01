import { afterEach, describe, expect, it, vi } from 'vitest';
import { Calendrier } from '../../src/app/Calendrier';
import { motDe, sortiesDuCalendrier, type Evenement } from '../../src/core/schedule/calendrier';
import { adresseHA, listerCalendriers, parseEvenements } from '../../src/system/homeAssistant';

const evt = (titre: string, de = '2027-01-13T14:00', a = '2027-01-13T15:30'): Evenement => ({ titre, de: new Date(de), a: new Date(a), journee: false });
const jour = (titre: string, de: string, a: string): Evenement => ({ titre, de: new Date(`${de}T00:00`), a: new Date(`${a}T00:00`), journee: true });
const une = (e: Evenement, tout = false) => sortiesDuCalendrier([e], tout).sorties[0];

describe('des événements aux sorties', () => {
  it.each([
    ['Courses de la semaine', 'courses', undefined],
    ['RDV pédiatre', 'docteur', undefined],
    ['Dentiste', 'docteur', 'Dentiste'],
    ['Goûter chez Mamie', 'grands_parents', undefined],
    ['Anniversaire de papi', 'anniversaire', undefined],
    ['Cours de piscine', 'sport', 'Piscine'],
    ['Foot', 'sport', 'Foot'],
    ['Balade en forêt', 'promenade', undefined],
    ['Départ en vacances', 'vacances', undefined],
  ])('« %s » → %s', (titre, genre, mot) => {
    const s = une(evt(titre));
    expect(s).toMatchObject({ genre, de: '2027-01-13T14:00', a: '2027-01-13T15:30' });
    expect(s?.mot).toBe(mot);
  });

  it('laisse de côté un titre inconnu, sauf si on demande tout', () => {
    for (const t of ['Réunion', 'Skis à rendre', 'Parcours client', 'Sportif', '']) {
      expect(sortiesDuCalendrier([evt(t)], false), t).toMatchObject({ sorties: [], ignores: [{ titre: t, raison: 'titre' }] });
    }
    expect(une(evt('Atelier de poterie du mercredi'), true)).toMatchObject({ genre: 'autre', mot: 'Atelier de' });
  });

  it('journées entières : un séjour part à 09:00 et rentre à 18:00 le dernier jour', () => {
    expect(une(jour('Week-end chez mamie', '2027-01-16', '2027-01-18'))).toMatchObject({ genre: 'grands_parents', de: '2027-01-16T09:00', a: '2027-01-17T18:00' });
    expect(une(jour('Camping', '2027-07-10', '2027-07-11'))).toMatchObject({ de: '2027-07-10T09:00', a: '2027-07-10T18:00' });
  });

  it('journées entières : ni anniversaire, ni rendez-vous sans heure, ni vacances scolaires', () => {
    const r = sortiesDuCalendrier(
      [
        jour('Anniversaire de mamie', '2027-01-14', '2027-01-15'),
        jour('Dentiste', '2027-01-15', '2027-01-16'),
        jour('Vacances de Noël', '2026-12-19', '2027-01-04'),
        jour('Vacances scolaires zone B', '2027-02-13', '2027-03-01'),
      ],
      true,
    );
    expect(r.sorties).toEqual([]);
    expect(r.ignores.map((i) => i.raison)).toEqual(['scolaire', 'journee', 'journee', 'scolaire']);
  });

  it('le même événement dans deux calendriers compte une fois, avec un identifiant stable', () => {
    const r = sortiesDuCalendrier([evt('Foot'), evt('Foot')], false).sorties;
    expect(r).toHaveLength(1);
    expect(une(evt('Foot'))?.id).toBe(r[0]?.id);
  });

  it('raccourcit sans couper un mot', () => {
    expect(motDe('  Théâtre ')).toBe('Théâtre');
    expect(motDe('Atelier de poterie du mercredi')).toBe('Atelier de');
    expect(motDe('Anticonstitutionnellement')).toHaveLength(16);
  });
});

describe('réponses de Home Assistant', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('lit heures avec fuseau et journées entières', () => {
    const r = parseEvenements([
      { summary: ' Foot ', start: { dateTime: '2027-01-13T13:00:00+00:00' }, end: { dateTime: '2027-01-13T15:00:00+01:00' } },
      { summary: 'Camping', start: { date: '2027-07-10' }, end: { date: '2027-07-12' } },
      { summary: 'cassé', start: { dateTime: 'x' }, end: null },
      null,
    ]);
    expect(r).toEqual([
      { titre: 'Foot', de: new Date(2027, 0, 13, 14), a: new Date(2027, 0, 13, 15), journee: false },
      { titre: 'Camping', de: new Date(2027, 6, 10), a: new Date(2027, 6, 12), journee: true },
    ]);
  });

  it('n’accepte qu’une adresse https', () => {
    expect(adresseHA(' maison.exemple.fr/lovelace/0 ')).toBe('https://maison.exemple.fr');
    expect(adresseHA('https://maison.exemple.fr:8123')).toBe('https://maison.exemple.fr:8123');
    for (const s of ['http://192.168.1.10:8123', '', 'https://', 'javascript:alert(1)']) expect(adresseHA(s), s).toBeNull();
  });

  it('dit clairement ce qui ne va pas', async () => {
    const repond = (status: number, corps = '[]') => vi.stubGlobal('fetch', vi.fn(async () => new Response(corps, { status })));
    repond(401);
    await expect(listerCalendriers('https://h.test', 'x')).rejects.toThrow(/clé/);
    repond(200, '<html>');
    await expect(listerCalendriers('https://h.test', 'x')).rejects.toThrow(/réponse/);
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))));
    await expect(listerCalendriers('https://h.test', 'x')).rejects.toThrow(/adresse/);
  });
});

describe('lecture régulière', () => {
  afterEach(() => vi.unstubAllGlobals());

  const memoire = () => {
    const m = new Map<string, string>();
    return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
  };
  const FOOT = JSON.stringify([{ summary: 'Foot', start: { dateTime: '2027-01-13T14:00:00+01:00' }, end: { dateTime: '2027-01-13T15:00:00+01:00' } }]);
  const reglages = { url: 'https://h.test', cle: 'secret', calendriers: ['calendar.a'], tout: false };
  const creer = (kv: ReturnType<typeof memoire>, onChange = vi.fn(), log = vi.fn()) => ({
    c: new Calendrier({ kv, now: () => new Date(2027, 0, 11, 12), onChange, log }), onChange, log,
  });

  it('garde les sorties connues quand le réseau tombe, même après un redémarrage', async () => {
    const kv = memoire();
    const { c, onChange, log } = creer(kv);
    const f = vi.fn(async (_u: string, _o: RequestInit) => new Response(FOOT));
    vi.stubGlobal('fetch', f);
    await c.enregistrer(reglages);
    expect(f.mock.calls[0]![0]).toContain('https://h.test/api/calendars/calendar.a?start=');
    expect(f.mock.calls[0]![1].headers).toEqual({ Authorization: 'Bearer secret' });
    expect(c.sorties).toHaveLength(1);
    await c.actualiser();
    expect(onChange).toHaveBeenCalledTimes(1);

    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('hors ligne'))));
    await c.actualiser();
    await c.actualiser();
    expect(c.etat()).toMatchObject({ sorties: [{ genre: 'sport' }], erreur: expect.stringMatching(/répond pas/) });
    expect(log.mock.calls.filter((x) => x[1] === 'warn')).toHaveLength(1);
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/secret|h\.test/);
    expect(creer(kv).c.sorties).toEqual(c.sorties);
  });

  it('oublier efface la clé et les sorties', async () => {
    const kv = memoire();
    const { c } = creer(kv);
    vi.stubGlobal('fetch', vi.fn(async () => new Response(FOOT)));
    await c.enregistrer(reglages);
    await c.enregistrer(null);
    expect(c.sorties).toEqual([]);
    expect(kv.m.size).toBe(0);
  });

  it('une réponse arrivée après un oubli est ignorée', async () => {
    const kv = memoire();
    const { c } = creer(kv);
    let fin = (_r: Response): void => undefined;
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((ok) => (fin = ok))));
    const lecture = c.enregistrer(reglages);
    await c.enregistrer(null);
    fin(new Response(FOOT));
    await lecture;
    expect(c.sorties).toEqual([]);
    expect(kv.m.size).toBe(0);
  });
});
