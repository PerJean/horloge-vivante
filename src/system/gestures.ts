/**
 * Anti-gestes (enfants) : pas de zoom (pincement, double toucher), pas de menu contextuel,
 * pas de sélection de texte, pas de rebond de défilement. docs/conception-tablette.md §1.10.
 *
 * Les éléments marqués `.parent-panel` ou `[data-allow-gestures]` (champs de l'écran parent)
 * gardent la sélection de texte et le menu contextuel.
 */

const STYLE_ID = 'hv-gesture-guards';

const CSS = `
html, body { overscroll-behavior: none; touch-action: manipulation; color-scheme: light;
  -webkit-text-size-adjust: 100%; }
body, body * { -webkit-user-select: none; user-select: none; -webkit-touch-callout: none;
  -webkit-tap-highlight-color: transparent; }
canvas { touch-action: none; }
.parent-panel, .parent-panel *, .pp-root *, [data-allow-gestures], [data-allow-gestures] *,
input, textarea, [contenteditable="true"] { -webkit-user-select: text; user-select: text;
  -webkit-touch-callout: default; }
`;

function allowed(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    Boolean(target.closest('.parent-panel, .pp-root, .pp-gate, .pp-banner, [data-allow-gestures], input, textarea, select'))
  );
}

/** Installe les protections. Renvoie la fonction qui les retire. */
export function installGestureGuards(doc: Document = document): () => void {
  if (!doc.getElementById(STYLE_ID)) {
    const style = doc.createElement('style');
    style.id = STYLE_ID;
    style.textContent = CSS;
    doc.head.appendChild(style);
  }
  const prevent = (e: Event) => {
    if (!allowed(e.target)) e.preventDefault();
  };
  // Pincement : gesturestart (Safari) et touchmove à plusieurs doigts.
  const onTouchMove = (e: TouchEvent) => {
    if (e.touches.length > 1 && !allowed(e.target)) e.preventDefault();
  };
  // Le double toucher pour zoomer est neutralisé par `touch-action: manipulation` (pas de bricolage
  // sur touchend : il avalerait les touchers rapides des enfants et du pavé numérique parent).
  const opts: AddEventListenerOptions = { passive: false };
  doc.addEventListener('gesturestart', prevent, opts);
  doc.addEventListener('gesturechange', prevent, opts);
  doc.addEventListener('dblclick', prevent, opts);
  doc.addEventListener('contextmenu', prevent, opts);
  doc.addEventListener('selectstart', prevent, opts);
  doc.addEventListener('touchmove', onTouchMove, opts);
  return () => {
    doc.removeEventListener('gesturestart', prevent);
    doc.removeEventListener('gesturechange', prevent);
    doc.removeEventListener('dblclick', prevent);
    doc.removeEventListener('contextmenu', prevent);
    doc.removeEventListener('selectstart', prevent);
    doc.removeEventListener('touchmove', onTouchMove);
    doc.getElementById(STYLE_ID)?.remove();
  };
}
