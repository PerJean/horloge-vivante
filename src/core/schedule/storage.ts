import { defaultConfig } from './defaults';
import type { Config } from './types';
import { parseConfig, type Issue } from './validate';

export const STORAGE_PREFIX = 'horloge-vivante:';
const KEY = `${STORAGE_PREFIX}config`;
const PREV = `${STORAGE_PREFIX}config:prev`;

export interface KV {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

export interface Loaded {
  config: Config;
  source: 'stockage' | 'fichier' | 'défaut';
  issues: Issue[];
}

/** Ordre : stockage local, puis planning.json (optionnel), puis valeurs par défaut. */
export function loadConfig(kv: KV | null, fileJson?: unknown): Loaded {
  const issues: Issue[] = [];
  if (kv) {
    const raw = safeGet(kv, KEY);
    if (raw) {
      try {
        const r = parseConfig(JSON.parse(raw));
        if (r.config) return { config: r.config, source: 'stockage', issues: r.issues };
        issues.push(...r.issues);
      } catch {
        issues.push({ level: 'erreur', message: 'La configuration enregistrée est abîmée.' });
      }
    }
  }
  if (fileJson !== undefined) {
    const r = parseConfig(fileJson);
    if (r.config) return { config: r.config, source: 'fichier', issues: [...issues, ...r.issues] };
    issues.push(...r.issues);
  }
  return { config: defaultConfig(), source: 'défaut', issues };
}

export function saveConfig(kv: KV, config: Config): void {
  const prev = safeGet(kv, KEY);
  if (prev) kv.setItem(PREV, prev);
  kv.setItem(KEY, JSON.stringify({ ...config, updatedAt: new Date().toISOString() }));
}

/** Annule la dernière sauvegarde (après une réinitialisation par erreur). */
export function restorePrevious(kv: KV): boolean {
  const prev = safeGet(kv, PREV);
  if (!prev) return false;
  kv.setItem(KEY, prev);
  return true;
}

function safeGet(kv: KV, k: string): string | null {
  try {
    return kv.getItem(k);
  } catch {
    return null;
  }
}
