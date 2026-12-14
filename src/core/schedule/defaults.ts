import type { Config, Planning, Slot, Template } from './types';

const SOIREE: Slot[] = [
  { t: '19:00', a: 'diner' },
  { t: '19:45', a: 'pyjama' },
  { t: '20:00', a: 'dents' },
  { t: '20:15', a: 'histoire' },
  { t: '20:30', a: 'dormir' },
];

const ECOLE: Template = {
  label: 'Jour d’école',
  slots: [
    { t: '07:00', a: 'reveil' },
    { t: '07:15', a: 'petit_dej' },
    { t: '07:40', a: 'habiller', tenue: 'jour' },
    { t: '08:10', a: 'ecole' },
    { t: '12:00', a: 'cantine', annonce: false },
    { t: '13:30', a: 'ecole', annonce: false },
    { t: '16:30', a: 'gouter' },
    { t: '17:00', a: 'jouer' },
    { t: '18:00', a: 'lire' },
    ...SOIREE,
  ],
};

const MAISON: Template = {
  label: 'Mercredi / samedi',
  slots: [
    { t: '07:30', a: 'reveil' },
    { t: '07:45', a: 'petit_dej' },
    { t: '08:15', a: 'habiller', tenue: 'jour' },
    { t: '08:45', a: 'jouer' },
    { t: '10:00', a: 'lire' },
    { t: '10:45', a: 'jouer' },
    { t: '12:00', a: 'dejeuner' },
    { t: '13:00', a: 'jouer_dehors' },
    { t: '16:30', a: 'gouter' },
    { t: '17:00', a: 'jouer' },
    { t: '18:00', a: 'lire' },
    ...SOIREE,
  ],
};

const DIMANCHE: Template = {
  label: 'Dimanche',
  slots: [
    { t: '08:00', a: 'reveil' },
    { t: '08:15', a: 'petit_dej' },
    { t: '08:45', a: 'habiller', tenue: 'dimanche' },
    { t: '09:30', a: 'eglise' },
    { t: '11:15', a: 'jouer' },
    { t: '12:00', a: 'dejeuner', variante: 'famille' },
    { t: '13:30', a: 'jouer_dehors' },
    { t: '16:30', a: 'gouter' },
    { t: '17:00', a: 'jouer' },
    { t: '18:00', a: 'lire' },
    ...SOIREE,
  ],
};

export function defaultPlanning(): Planning {
  // Copie profonde : l'éditeur parent peut modifier sans toucher aux constantes.
  return structuredClone({
    week: { lun: 'ecole', mar: 'ecole', mer: 'maison', jeu: 'ecole', ven: 'ecole', sam: 'maison', dim: 'dimanche' },
    templates: {
      ecole: ECOLE,
      maison: MAISON,
      dimanche: DIMANCHE,
      vacances: { label: 'Vacances', slots: MAISON.slots },
    },
    exceptions: [],
  } satisfies Planning);
}

export const DEFAULT_BUNNY_NAME = 'Lapinou';

export function defaultConfig(): Config {
  return {
    schema: 1,
    bunnyName: DEFAULT_BUNNY_NAME,
    planning: defaultPlanning(),
    voice: { enabled: true, volume: 0.8, voiceURI: null, rate: 0.95, reminder5min: true, announceWake: true },
    display: { nightDim: 0.4, showDigital: true, showMinuteNumbers: false, quality: 'auto' },
    updatedAt: new Date(0).toISOString(),
  };
}
