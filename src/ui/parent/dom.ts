/** Mini-outils DOM du panneau parent (pas de framework). */

type Child = Node | string | null | undefined | false;

export interface Props {
  class?: string;
  text?: string;
  /** Attributs HTML (aria-*, type, role…). */
  attrs?: Record<string, string | number | boolean | undefined>;
  /** Variables CSS (posées via CSSOM : compatible avec une CSP sans 'unsafe-inline'). */
  vars?: Record<string, string>;
  on?: Partial<{ [K in keyof HTMLElementEventMap]: (e: HTMLElementEventMap[K]) => void }>;
}

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props | null = null,
  children: Child[] = [],
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (props) {
    if (props.class) el.className = props.class;
    if (props.text !== undefined) el.textContent = props.text;
    if (props.attrs) {
      for (const [k, v] of Object.entries(props.attrs)) {
        if (v === undefined || v === false) continue;
        el.setAttribute(k, v === true ? '' : String(v));
      }
    }
    if (props.vars) for (const [k, v] of Object.entries(props.vars)) el.style.setProperty(k, v);
    if (props.on) {
      for (const [type, fn] of Object.entries(props.on)) el.addEventListener(type, fn as EventListener);
    }
  }
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    el.append(typeof c === 'string' ? document.createTextNode(c) : c);
  }
  return el;
}

/** Bouton (type=button, pour ne jamais soumettre de formulaire). */
export function button(
  label: Child | Child[],
  onClick: (e: MouseEvent) => void,
  cls = 'pp-btn',
  attrs: Props['attrs'] = {},
): HTMLButtonElement {
  const kids = Array.isArray(label) ? label : [label];
  return h('button', { class: cls, attrs: { type: 'button', ...attrs }, on: { click: onClick } }, kids);
}

/** Interrupteur accessible (checkbox stylée), ≥ 44 px de haut. */
export function toggle(
  checked: boolean,
  onChange: (on: boolean) => void,
  label: string,
  opts: { disabled?: boolean; showLabel?: boolean; hint?: string } = {},
): HTMLLabelElement {
  const input = h('input', {
    class: 'pp-switch-input',
    attrs: { type: 'checkbox', role: 'switch', 'aria-label': label, disabled: opts.disabled },
  });
  input.checked = checked;
  input.addEventListener('change', () => onChange(input.checked));
  return h('label', { class: `pp-switch${opts.disabled ? ' is-disabled' : ''}`, attrs: { title: opts.hint } }, [
    input,
    h('span', { class: 'pp-switch-track', attrs: { 'aria-hidden': 'true' } }, [h('span', { class: 'pp-switch-knob' })]),
    opts.showLabel === false ? null : h('span', { class: 'pp-switch-label', text: label }),
  ]);
}

/** Petite icône SVG de trait (24×24) depuis une liste de chemins. Contenu statique du code. */
export function icon(paths: string, cls = 'pp-ico'): SVGSVGElement {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', cls);
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = paths;
  return svg;
}

/** Icônes de trait maison (pas d'emoji). */
export const ICONS = {
  calendrier:
    '<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/><circle cx="8.5" cy="14.5" r="1.2" class="f"/><circle cx="12" cy="14.5" r="1.2" class="f"/>',
  voix: '<path d="M4 10v4h3.5l4.5 4V6L7.5 10z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
  lapin:
    '<path d="M9 10C7.5 6 7.5 2.8 9 2.6s2.2 3.4 2.2 7M14.2 10c1.2-3.6 2.6-6 3.8-5.4 1.3.6-.2 3.8-2 6.2"/><circle cx="12" cy="15" r="6"/><circle cx="10" cy="14.3" r=".9" class="f"/><circle cx="14" cy="14.3" r=".9" class="f"/>',
  ecran: '<rect x="3" y="4.5" width="18" height="12.5" rx="2.5"/><path d="M9 20.5h6M12 17v3.5"/><path d="M14.5 8.5a3 3 0 1 0 0 4.5 3.6 3.6 0 0 1 0-4.5z"/>',
  horloge: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/>',
  sauvegarde: '<path d="M12 4v10M8 10.5 12 14.5l4-4"/><path d="M4.5 15.5v2a2.5 2.5 0 0 0 2.5 2.5h10a2.5 2.5 0 0 0 2.5-2.5v-2"/>',
  diagnostic: '<path d="M3 12h4l2-5 3.5 10 2.5-6.5 1.5 1.5H21"/>',
  fermer: '<path d="M6 6l12 12M18 6 6 18"/>',
  poubelle: '<path d="M4.5 7h15M9.5 7V4.8h5V7M6.5 7l1 12.2h9l1-12.2M10.2 10.5v5.5M13.8 10.5v5.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  copier: '<rect x="8.5" y="8.5" width="11" height="11" rx="2.5"/><path d="M15.5 8.5V6.5A2 2 0 0 0 13.5 4.5h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2"/>',
  retour: '<path d="M9 7 4.5 11.5 9 16"/><path d="M5 11.5h9a5 5 0 0 1 0 10h-2"/>',
  effacer: '<path d="M9 5h10.5v14H9L3.5 12z"/><path d="M12 9.5l4.5 5M16.5 9.5l-4.5 5"/>',
  ok: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  attention: '<path d="M12 4 21 19.5H3z"/><path d="M12 10v4.5"/><circle cx="12" cy="17" r=".6" class="f"/>',
  erreur: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v5.5"/><circle cx="12" cy="16.3" r=".6" class="f"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5"/><circle cx="12" cy="7.8" r=".6" class="f"/>',
  ecouter: '<path d="M4 10v4h3.5l4.5 4V6L7.5 10z"/><path d="M15.5 9a4 4 0 0 1 0 6"/>',
  oeil: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  partager: '<path d="M12 3.5v11M8 7.5l4-4 4 4"/><path d="M6.5 11H5.5v9h13v-9h-1"/>',
  fichier: '<path d="M6 3.5h8l4 4V20.5H6z"/><path d="M14 3.5v4h4"/>',
  coller: '<rect x="5" y="5" width="14" height="16" rx="2.5"/><path d="M9 3.5h6v3H9z"/>',
  maj: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 4v4h-4"/>',
  crayon: '<path d="M4.5 19.5l1-4.5L15.8 4.7a2.1 2.1 0 0 1 3 0l.5.5a2.1 2.1 0 0 1 0 3L9 18.5z"/><path d="M13.5 7l3.5 3.5"/>',
  soleil: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/>',
} as const;
