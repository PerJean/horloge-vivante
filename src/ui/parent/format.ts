/** Petites fonctions de présentation, pures (testées sous Node). */
import type { DayKey } from '../../core/schedule/types';
import { DAY_KEYS } from '../../core/schedule/types';
import { addDays, atTime, formatHHMM, startOfDay, ymd } from '../../core/time/civil';
import { DAY_SHORT } from './editPlanning';
import type { DiagnosticInfo, LogEntry, VoiceChoice } from './types';

export const NAME_MAX = 12;

const MOIS_COURT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const MOIS = [
  'janvier', 'février', 'mars', 'avril', 'mai', 'juin',
  'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre',
];
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];

/** « 2026-12-21 » → date locale à minuit, ou null si illisible. */
export function parseYmd(s: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.getMonth() === Number(m[2]) - 1 ? d : null;
}

/** « lun. 21 déc. » (sans dépendre d'Intl : identique partout). */
export function shortDateFr(d: Date): string {
  const day = d.getDate() === 1 ? '1er' : String(d.getDate());
  return `${DAY_SHORT[DAY_KEYS[d.getDay()] as DayKey]} ${day} ${MOIS_COURT[d.getMonth()] as string}`;
}

/** « lundi 21 décembre » */
export function longDateFr(d: Date): string {
  return `${JOURS[d.getDay()] as string} ${d.getDate() === 1 ? '1er' : d.getDate()} ${MOIS[d.getMonth()] as string}`;
}

/** « Le lun. 14 déc. » ou « Du sam. 19 déc. au dim. 3 janv. » */
export function rangeLabel(from: string, to: string): string {
  const a = parseYmd(from);
  const b = parseYmd(to);
  if (!a || !b) return `${from} → ${to}`;
  if (from === to) return `Le ${shortDateFr(a)}`;
  return `Du ${shortDateFr(a)} au ${shortDateFr(b)}`;
}

export type RangeStatus = 'passee' | 'en_cours' | 'a_venir';

/** Où en est une période par rapport à aujourd'hui ? */
export function rangeStatus(from: string, to: string, today: Date): RangeStatus {
  const key = ymd(today);
  if (to < key) return 'passee';
  if (from > key) return 'a_venir';
  return 'en_cours';
}

/** Nombre de jours d'une période (bornes incluses). */
export function rangeDays(from: string, to: string): number {
  const a = parseYmd(from);
  const b = parseYmd(to);
  if (!a || !b) return 0;
  return Math.round((b.getTime() - a.getTime()) / 86_400_000) + 1;
}

/** « mer. 12:00 » : libellé du bandeau d'aperçu. */
export function previewLabel(d: Date): string {
  return `${DAY_SHORT[DAY_KEYS[d.getDay()] as DayKey]} ${formatHHMM(d)}`;
}

/** Prochain jour `day` à partir d'aujourd'hui (aujourd'hui compris), à l'heure `t`. */
export function nextWeekdayAt(today: Date, day: DayKey, t: string): Date {
  const base = startOfDay(today);
  const delta = (DAY_KEYS.indexOf(day) - base.getDay() + 7) % 7;
  return atTime(addDays(base, delta), t);
}

/** Nom du lapin : espaces superflus retirés, 12 caractères au plus. */
export function sanitizeName(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);
}

/** Couleur d'un modèle de journée (pastilles des jours). */
export function templateColor(id: string): string {
  const fixed: Record<string, string> = {
    ecole: '#E8574B',
    maison: '#5FB3A9',
    dimanche: '#D9A84E',
    vacances: '#7DBA62',
  };
  const f = fixed[id];
  if (f) return f;
  const palette = ['#B07FD6', '#5B8DD6', '#F2A65A', '#4FC3D9', '#E07FA6', '#8C9C3E'];
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return palette[h % palette.length] as string;
}

/** « 0,95 » */
export function frNumber(n: number, digits = 2): string {
  return n.toFixed(digits).replace('.', ',');
}

/** « 3 j 4 h », « 2 h 05 », « 12 min ». */
export function formatUptime(ms: number): string {
  const min = Math.floor(Math.max(0, ms) / 60000);
  const d = Math.floor(min / 1440);
  const h = Math.floor((min % 1440) / 60);
  const m = min % 60;
  if (d > 0) return `${d} j ${h} h`;
  if (h > 0) return `${h} h ${String(m).padStart(2, '0')}`;
  return `${m} min`;
}

/** Voix triées pour le sélecteur : françaises (fr-FR d'abord) puis les autres, par nom. */
export function sortVoices(voices: readonly VoiceChoice[]): { french: VoiceChoice[]; others: VoiceChoice[] } {
  const isFr = (v: VoiceChoice): boolean => /^fr([-_]|$)/i.test(v.lang);
  const byName = (a: VoiceChoice, b: VoiceChoice): number => a.name.localeCompare(b.name, 'fr');
  const french = voices
    .filter(isFr)
    .sort((a, b) => Number(/^fr[-_]FR$/i.test(b.lang)) - Number(/^fr[-_]FR$/i.test(a.lang)) || byName(a, b));
  const others = voices.filter((v) => !isFr(v)).sort(byName);
  return { french, others };
}

export type DiagState = 'ok' | 'warn' | 'bad' | 'info';

export interface DiagRow {
  label: string;
  value: string;
  state: DiagState;
  /** Conseil affiché sous la ligne quand ça ne va pas. */
  hint?: string;
}

/** Lignes lisibles du Diagnostic. */
export function diagnosticRows(info: DiagnosticInfo): DiagRow[] {
  const rows: DiagRow[] = [];
  rows.push({
    label: 'Mode application',
    value: info.standalone ? 'Oui (installée sur l’écran d’accueil)' : 'Non (onglet du navigateur)',
    state: info.standalone ? 'ok' : 'warn',
    ...(info.standalone ? {} : { hint: 'Installez-la : Partager > Sur l’écran d’accueil (iPad), ou menu > Installer (Android).' }),
  });
  rows.push({
    label: 'Écran toujours allumé',
    value: !info.wakeLock.supported ? 'Non pris en charge' : info.wakeLock.active ? 'Actif' : 'Inactif',
    state: !info.wakeLock.supported ? 'warn' : info.wakeLock.active ? 'ok' : 'warn',
    ...(info.wakeLock.active ? {} : { hint: 'Touchez l’écran une fois, et vérifiez les réglages de la tablette ci-dessous.' }),
  });
  const fv = info.frenchVoices;
  rows.push({
    label: 'Voix françaises',
    value: fv.length ? fv.map((v) => `${v.name} (${v.lang}${v.local ? ', locale' : ', réseau'})`).join(' · ') : 'Aucune',
    state: fv.length ? 'ok' : 'bad',
    ...(fv.length
      ? {}
      : {
          hint: 'iPad : Réglages > Accessibilité > Contenu énoncé > Voix > Français. Android : Réglages > Synthèse vocale > Google > Installer les données vocales > Français (France).',
        }),
  });
  if (info.voiceBlocked !== undefined) {
    rows.push({
      label: 'Voix bloquée',
      value: info.voiceBlocked ? 'Oui : elle attend un toucher' : 'Non',
      state: info.voiceBlocked ? 'warn' : 'ok',
    });
  }
  rows.push({
    label: 'Prêt hors-ligne',
    value: info.offlineReady ? 'Oui' : 'Pas encore',
    state: info.offlineReady ? 'ok' : 'warn',
    ...(info.offlineReady ? {} : { hint: 'Ouvrez l’app une fois avec Internet, puis attendez une minute.' }),
  });
  rows.push({ label: 'Version', value: info.version, state: 'info' });
  if (info.serviceWorker !== undefined) {
    rows.push({ label: 'Service worker', value: info.serviceWorker ?? '—', state: 'info' });
  }
  rows.push({
    label: 'Stockage persistant',
    value: info.persistentStorage === null ? 'Inconnu' : info.persistentStorage ? 'Oui' : 'Non',
    state: info.persistentStorage ? 'ok' : 'warn',
  });
  if (info.online !== undefined) {
    rows.push({ label: 'En ligne', value: info.online ? 'Oui' : 'Non (normal : l’app marche sans Internet)', state: 'info' });
  }
  rows.push({
    label: 'Fuseau horaire',
    value: info.timeZone,
    state: info.timeZone === 'Europe/Paris' ? 'ok' : 'warn',
  });
  rows.push({
    label: 'Images par seconde',
    value: info.fps === null ? '—' : `${Math.round(info.fps)}`,
    state: 'info',
  });
  rows.push({
    label: 'Rendu 3D',
    value: info.renderer
      ? `${info.renderer.calls} appels de dessin · ${frNumber(info.renderer.triangles / 1000, 1)} k triangles · ${info.renderer.geometries} géométries · ${info.renderer.textures} textures`
      : '—',
    state: 'info',
  });
  rows.push({
    label: 'Mémoire',
    value: info.memory
      ? `${Math.round(info.memory.usedMB)} Mo${info.memory.limitMB ? ` sur ${Math.round(info.memory.limitMB)} Mo` : ''}`
      : 'Non disponible sur cet appareil',
    state: 'info',
  });
  rows.push({ label: 'Allumée depuis', value: formatUptime(info.uptimeMs), state: 'info' });
  if (info.lastSoftRestart !== undefined) {
    rows.push({
      label: 'Dernier redémarrage doux',
      value: info.lastSoftRestart ? new Date(info.lastSoftRestart).toLocaleString('fr-FR') : 'Aucun',
      state: 'info',
    });
  }
  return rows;
}

/** « 14/12 20:05:12 » pour le journal. */
export function formatLogTime(t: LogEntry['t']): string {
  const d = new Date(t);
  if (Number.isNaN(d.getTime())) return String(t);
  const p = (n: number): string => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

/** Rapport texte complet (à copier pour un message). */
export function diagnosticReport(info: DiagnosticInfo, now: Date): string {
  const lines = [`Horloge vivante — diagnostic du ${now.toLocaleString('fr-FR')}`, ''];
  for (const r of diagnosticRows(info)) lines.push(`${r.label} : ${r.value}`);
  lines.push('', `Journal (${info.log.length} événements) :`);
  for (const e of info.log) lines.push(`${formatLogTime(e.t)} ${e.level ? `[${e.level}] ` : ''}${e.msg}`);
  return lines.join('\n');
}
