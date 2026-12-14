/**
 * Stockage persistant : demande au navigateur de ne pas effacer le planning (localStorage) ni le
 * cache hors-ligne quand l'espace manque. Safari efface les données d'un onglet après 7 jours sans
 * visite ; l'app installée sur l'écran d'accueil en est exemptée.
 */

type StorageApi = { persist?: () => Promise<boolean>; persisted?: () => Promise<boolean> };

function api(): StorageApi | null {
  return typeof navigator !== 'undefined' ? ((navigator as Navigator & { storage?: StorageApi }).storage ?? null) : null;
}

/** À appeler dans un toucher (certains navigateurs l'exigent). Résout à true si accordé, null si non pris en charge. */
export function requestPersist(): Promise<boolean | null> {
  const s = api();
  if (!s?.persist) return Promise.resolve(null);
  try {
    return s.persist().catch(() => false);
  } catch {
    return Promise.resolve(false);
  }
}

/** État actuel (Diagnostic) : true, false, ou null si non pris en charge. */
export function isPersisted(): Promise<boolean | null> {
  const s = api();
  if (!s?.persisted) return Promise.resolve(null);
  try {
    return s.persisted().catch(() => null);
  } catch {
    return Promise.resolve(null);
  }
}
