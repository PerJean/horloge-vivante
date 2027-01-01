/**
 * Sauvegarde : export et import JSON (logique pure, testée sous Node).
 * Format d'export : { app: 'horloge-vivante', schema: 1, exportedAt, config }.
 */
import type { Config } from '../../core/schedule/types';
import { parseConfig, type Issue } from '../../core/schedule/validate';
import { ymd } from '../../core/time/civil';
import { DAY_SHORT, WEEK_ORDER } from './editPlanning';
import { rangeLabel } from './format';

export const EXPORT_APP = 'horloge-vivante';
export const EXPORT_SCHEMA = 1;

export interface ExportFile {
  filename: string;
  json: string;
}

/** Fichier de sauvegarde : horloge-vivante-sauvegarde-AAAA-MM-JJ.json (date locale). */
export function buildExport(config: Config, now: Date): ExportFile {
  const payload = { app: EXPORT_APP, schema: EXPORT_SCHEMA, exportedAt: now.toISOString(), config };
  return { filename: `horloge-vivante-sauvegarde-${ymd(now)}.json`, json: JSON.stringify(payload, null, 2) };
}

export interface ImportResult {
  config: Config | null;
  issues: Issue[];
}

/** Lit un texte collé ou un fichier : enveloppe d'export ou configuration brute. */
export function readImport(text: string): ImportResult {
  const trimmed = text.trim();
  if (!trimmed) return { config: null, issues: [{ level: 'erreur', message: 'Le texte est vide.' }] };
  let data: unknown;
  try {
    data = JSON.parse(trimmed);
  } catch {
    return {
      config: null,
      issues: [{ level: 'erreur', message: 'Ce n’est pas un fichier de sauvegarde (JSON illisible).' }],
    };
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    return { config: null, issues: [{ level: 'erreur', message: 'Ce n’est pas un fichier de sauvegarde.' }] };
  }
  const obj = data as Record<string, unknown>;
  if ('config' in obj) {
    if (obj.app !== undefined && obj.app !== EXPORT_APP) {
      return { config: null, issues: [{ level: 'erreur', message: 'Ce fichier vient d’une autre application.' }] };
    }
    if (typeof obj.schema === 'number' && obj.schema > EXPORT_SCHEMA) {
      return {
        config: null,
        issues: [{ level: 'erreur', message: 'Ce fichier vient d’une version plus récente : mettez l’app à jour.' }],
      };
    }
    return parseConfig(obj.config);
  }
  return parseConfig(obj);
}

/** Résumé lisible d'une configuration (aperçu avant import). */
export function summarizeConfig(c: Config): { label: string; value: string }[] {
  const tpls = Object.entries(c.planning.templates);
  // Semaine regroupée par modèle : « Jour d'école : lun., mar., jeu., ven. · Dimanche : dim. »
  const groups = new Map<string, string[]>();
  for (const d of WEEK_ORDER) {
    const id = c.planning.week[d];
    groups.set(id, [...(groups.get(id) ?? []), DAY_SHORT[d]]);
  }
  const week = [...groups].map(([id, days]) => `${c.planning.templates[id]?.label ?? id} : ${days.join(' ')}`);
  const updated = new Date(c.updatedAt);
  return [
    { label: 'Nom du lapin', value: c.bunnyName },
    { label: 'Modèles de journée', value: tpls.map(([, t]) => `${t.label} (${t.slots.length})`).join(', ') },
    { label: 'Semaine', value: week.join(' · ') },
    {
      label: 'Exceptions',
      value: c.planning.exceptions.length
        ? c.planning.exceptions
            .map((e) => `${e.label ?? c.planning.templates[e.template]?.label ?? e.template} (${rangeLabel(e.from, e.to).toLowerCase()})`)
            .join(' · ')
        : 'aucune',
    },
    { label: 'Sorties', value: c.planning.sorties?.length ? String(c.planning.sorties.length) : 'aucune' },
    {
      label: 'Voix',
      value: `${c.voice.enabled ? 'activée' : 'coupée'}, volume ${Math.round(c.voice.volume * 100)} %, vitesse ${c.voice.rate.toFixed(2).replace('.', ',')}`,
    },
    {
      label: 'Enregistrée le',
      value: Number.isNaN(updated.getTime()) || updated.getTime() === 0 ? '—' : updated.toLocaleString('fr-FR'),
    },
  ];
}
