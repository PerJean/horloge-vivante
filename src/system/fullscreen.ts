/**
 * Plein écran : inutile dans l'app installée (manifeste « fullscreen » sur Android, « standalone »
 * sur iPad) ; utile dans un onglet (Android, ou iPad où l'API Fullscreen existe).
 */

type FsElement = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };
type FsDocument = Document & { webkitFullscreenElement?: Element | null };

/** L'app tourne-t-elle installée sur l'écran d'accueil ? */
export function isStandalone(win: Window = window): boolean {
  const nav = win.navigator as Navigator & { standalone?: boolean };
  try {
    if (nav.standalone === true) return true;
    return ['fullscreen', 'standalone', 'minimal-ui'].some((m) => win.matchMedia?.(`(display-mode: ${m})`).matches);
  } catch {
    return false;
  }
}

export function isFullscreen(doc: Document = document): boolean {
  const d = doc as FsDocument;
  return Boolean(d.fullscreenElement ?? d.webkitFullscreenElement);
}

/**
 * À appeler SYNCHRONEMENT dans le gestionnaire d'un toucher. Ne fait rien dans l'app installée
 * ou si l'API manque. Les refus sont silencieux.
 */
export function requestFullscreenInGesture(doc: Document = document, win: Window = window): void {
  if (isStandalone(win) || isFullscreen(doc)) return;
  const el = doc.documentElement as FsElement;
  try {
    if (typeof el.requestFullscreen === 'function') {
      void el.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
    } else if (typeof el.webkitRequestFullscreen === 'function') {
      void Promise.resolve(el.webkitRequestFullscreen()).catch(() => {});
    }
  } catch {
    /* refus silencieux */
  }
}
