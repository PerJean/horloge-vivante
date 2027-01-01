/**
 * Onglet « Tester une heure » : choisir un jour et une heure, puis « Voir ».
 * Le panneau se ferme, l'app simule l'horloge (deps.onPreview) et un bandeau
 * « APERÇU — mer. 12:00 — Revenir » permet de revenir (retour automatique après 2 min).
 */
import { activity } from '../../../core/activities/registry';
import { ficheOf } from '../../../core/activities/sorties';
import { resolveAt, templateIdFor } from '../../../core/schedule/resolve';
import type { DayKey } from '../../../core/schedule/types';
import { formatHHMM, ymd } from '../../../core/time/civil';
import type { PanelCtx, TabView } from '../ctx';
import { button, h, icon, ICONS, toggle } from '../dom';
import { DAY_SHORT, WEEK_ORDER, DAY_LABELS } from '../editPlanning';
import { longDateFr, nextWeekdayAt, templateColor } from '../format';
import { pictoBadge } from '../picto';
import { openTimePicker } from '../sheets';

const PIECES: Record<string, string> = {
  entree: 'dans l’entrée',
  cuisine: 'dans la cuisine',
  salon: 'dans le salon',
  sdb: 'dans la salle de bain',
  chambre: 'dans sa chambre',
  jardin: 'dans le jardin',
  ecole_classe: 'en classe',
  ecole_cantine: 'à la cantine',
  ecole_cour: 'dans la cour',
  eglise: 'à l’église',
  route: 'en voiture',
};

export function testerTab(ctx: PanelCtx): TabView {
  const st = ctx.ui.tester;
  const saved = ctx.saved();
  const planning = saved.planning;
  const today = ctx.now();
  const date = nextWeekdayAt(today, st.day, st.t);
  const tplId = templateIdFor(planning, date);
  const tpl = planning.templates[tplId];

  const days = h(
    'div',
    { class: 'pp-days', attrs: { role: 'radiogroup', 'aria-label': 'Jour' } },
    WEEK_ORDER.map((d: DayKey) => {
      const dd = nextWeekdayAt(today, d, st.t);
      const tid = templateIdFor(planning, dd);
      const b = button(
        [h('span', { text: DAY_SHORT[d] }), h('small', { text: planning.templates[tid]?.label ?? tid })],
        () => {
          st.day = d;
          ctx.render();
        },
        st.day === d ? 'is-on' : '',
        { role: 'radio', 'aria-checked': st.day === d ? 'true' : 'false', 'aria-label': DAY_LABELS[d] },
      );
      b.style.setProperty('--c', templateColor(tid));
      return b;
    }),
  );

  const timeBtn = button([icon(ICONS.horloge), h('span', { text: st.t })], () =>
    openTimePicker(ctx.sheets, {
      title: 'Quelle heure ?',
      value: st.t,
      onPick: (t) => {
        st.t = t;
        ctx.render();
      },
    }),
  'pp-btn pp-btn-big pp-time-pick', { 'aria-label': `Heure : ${st.t}. Changer` });

  // Raccourcis : les débuts de créneaux de ce jour (+ 2 min pour voir l'activité installée).
  const chips = h(
    'div',
    { class: 'pp-slot-chips' },
    (tpl?.slots ?? []).map((s) =>
      button(
        [pictoBadge(s.a), h('span', {}, [h('b', { text: s.t }), h('span', { class: 'pp-w', text: activity(s.a).mot })])],
        () => {
          st.t = s.t;
          ctx.render();
        },
        `pp-slot-chip${s.t === st.t ? ' is-on' : ''}`,
      ),
    ),
  );

  const r = resolveAt(planning, date);
  const cur = ficheOf(r.current);
  const next = ficheOf(r.next);

  const fast = toggle(st.fast, (on) => {
    st.fast = on;
  }, 'Accéléré ×60');

  const go = button([icon(ICONS.oeil), 'Voir'], () => ctx.startPreview(nextWeekdayAt(ctx.now(), st.day, st.t), st.fast ? 60 : 1), 'pp-btn pp-btn-primary pp-btn-big pp-go');

  // Le résultat ET l'action principale dans la même carte : « Voir » reste visible sans défiler.
  const what = h('div', { class: 'pp-card pp-preview-card' }, [
    h('div', { class: 'pp-preview-what' }, [
      pictoBadge(cur.picto),
      h('div', { class: 'pp-preview-text' }, [
        h('div', { class: 'pp-muted', text: `${capitalize(longDateFr(date))} à ${st.t}${ymd(date) === ymd(today) ? ' (aujourd’hui)' : ''}` }),
        h('strong', { text: `${saved.bunnyName} : ${cur.mot}` }),
        h('div', { class: 'pp-muted', text: `${PIECES[activity(r.current.activity).piece] ?? ''} · depuis ${formatHHMM(r.current.start)} · ensuite ${next.mot} à ${formatHHMM(r.next.start)}` }),
      ]),
    ]),
    h('div', { class: 'pp-preview-go' }, [fast, go]),
  ]);

  const nodes: Node[] = [
    h('div', {}, [
      h('h2', { class: 'pp-h2', text: 'Tester une heure' }),
      h('p', { class: 'pp-lead', text: `Voir ce que fait ${saved.bunnyName} à n’importe quel moment de la semaine, sans attendre.` }),
    ]),
    h('section', {}, [h('p', { class: 'pp-time-label', text: 'Jour' }), days]),
    h('section', {}, [
      h('p', { class: 'pp-time-label', text: 'Heure' }),
      h('div', { class: 'pp-row' }, [timeBtn, h('span', { class: 'pp-muted', text: 'ou touchez une activité :' })]),
      h('div', { class: 'pp-chips-gap' }, [chips]),
    ]),
    what,
  ];
  if (ctx.isDirty()) {
    nodes.push(
      h('p', { class: 'pp-issue is-warn' }, [
        icon(ICONS.attention),
        h('span', { text: 'Le planning modifié n’est pas encore enregistré : l’aperçu montre le planning enregistré.' }),
      ]),
    );
  }
  nodes.push(
    h('ul', { class: 'pp-notes' }, [
      h('li', { text: '«\u00a0Voir\u00a0» ferme le panneau. Un bandeau «\u00a0APERÇU\u00a0» en haut de l’écran permet de revenir ; retour automatique à l’heure réelle après 2 minutes.' }),
      h('li', { text: 'Accéléré ×60 : une minute passe en une seconde, pratique pour regarder les déplacements, par exemple de la maison à l’école.' }),
      h('li', { text: 'Les annonces vocales sont jouées pendant l’aperçu.' }),
    ]),
  );
  return { nodes };
}

function capitalize(s: string): string {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}
