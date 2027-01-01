/**
 * Planning, vue « Sorties » : des activités datées hors de la maison (courses, docteur, vacances…).
 * Comme le reste du planning, elles restent dans le brouillon jusqu'à « Enregistrer ».
 */
import { ficheOf, ficheSortie, GENRES_SORTIE, MOT_SORTIE_MAX, pictoSortie, type GenreSortie } from '../../../core/activities/sorties';
import type { Planning, Sortie } from '../../../core/schedule/types';
import { formatHHMM, parseLocal, ymd } from '../../../core/time/civil';
import type { PanelCtx } from '../ctx';
import { button, h, icon, ICONS } from '../dom';
import { addSortie, removeSortie, sortieError } from '../editPlanning';
import { longDateFr, parseYmd, shortDateFr } from '../format';
import { pictoBadge } from '../picto';
import { openTimePicker } from '../sheets';
import { calendrierCard } from './calendrierCard';

/** « Lun. 11 janv., de 14:00 à 16:00 » ou « Du sam. 13 févr. à 09:00 au sam. 20 févr. à 18:00 ». */
export function sortieLabel(s: Sortie): string {
  const de = parseLocal(s.de);
  const a = parseLocal(s.a);
  if (!de || !a) return '';
  if (ymd(de) === ymd(a)) return `${capitalize(shortDateFr(de))}, de ${formatHHMM(de)} à ${formatHHMM(a)}`;
  return `Du ${shortDateFr(de)} à ${formatHHMM(de)} au ${shortDateFr(a)} à ${formatHHMM(a)}`;
}

export function sortiesView(ctx: PanelCtx, p: Planning): Node[] {
  const now = ctx.now();
  const items = p.sorties ?? [];
  const list = items.length
    ? h(
        'ul',
        { class: 'pp-exc-list' },
        items.map((s) => {
          const t = now.getTime();
          const de = parseLocal(s.de)?.getTime() ?? 0;
          const a = parseLocal(s.a)?.getTime() ?? 0;
          const st = a <= t ? 'passee' : de <= t ? 'en_cours' : 'a_venir';
          const f = ficheOf({ activity: 'sortie', sortie: s });
          return h('li', { class: `pp-exc${st === 'passee' ? ' is-past' : ''}${st === 'en_cours' ? ' is-now' : ''}` }, [
            pictoBadge(f.picto),
            h('div', { class: 'pp-exc-main' }, [
              h('div', { class: 'pp-exc-dates', text: f.mot }),
              h('div', { class: 'pp-exc-sub', text: sortieLabel(s) }),
            ]),
            h('span', { class: `pp-exc-status is-${st}`, text: st === 'passee' ? 'passée' : st === 'en_cours' ? 'en cours' : 'à venir' }),
            button(icon(ICONS.poubelle), () => {
              const before = ctx.draft();
              ctx.setDraft(removeSortie(before, s.id));
              ctx.toast('Sortie retirée. Pensez à enregistrer.', { label: 'Annuler', run: () => ctx.setDraft(before) });
            }, 'pp-icon-btn is-danger', { 'aria-label': `Supprimer ${f.mot}, ${sortieLabel(s)}` }),
          ]);
        }),
      )
    : h('p', { class: 'pp-empty', text: 'Aucune sortie prévue. Ajoutez-en une ci-dessous.' });
  return [
    h('p', {
      class: 'pp-muted',
      text: `Pendant une sortie, ${ctx.saved().bunnyName} part en voiture avec une pancarte qui montre où il va. Elle passe devant le planning du jour, école comprise, puis la journée reprend.`,
    }),
    h('section', { class: 'pp-section' }, [h('h3', { class: 'pp-h3', text: 'Sorties prévues' }), list]),
    sortieForm(ctx),
    calendrierCard(ctx),
  ].filter((n): n is HTMLElement => n !== null);
}

function sortieForm(ctx: PanelCtx): HTMLElement {
  const f = ctx.ui.sortie;
  const err = h('p', { class: 'pp-field-err', attrs: { 'aria-live': 'polite' } });
  const de = (): string => `${f.from}T${f.t0}`;
  const a = (): string => `${f.to}T${f.t1}`;

  const choix = h(
    'div',
    { class: 'pp-act-grid', attrs: { role: 'radiogroup', 'aria-label': 'Quelle sortie ?' } },
    GENRES_SORTIE.map((g: GenreSortie) =>
      button([pictoBadge(pictoSortie(g)), h('span', { class: 'pp-act-tile-word', text: g === 'autre' ? 'Autre' : ficheSortie(g).mot })], () => {
        f.genre = g;
        ctx.render();
      }, `pp-act-tile${f.genre === g ? ' is-on' : ''}`, { role: 'radio', 'aria-checked': f.genre === g ? 'true' : 'false' }),
    ),
  );

  const mot = h('input', {
    class: 'pp-input',
    attrs: { type: 'text', maxlength: MOT_SORTIE_MAX, placeholder: ficheSortie(f.genre).mot, enterkeyhint: 'done', autocomplete: 'off' },
  });
  mot.value = f.mot;
  mot.addEventListener('input', () => {
    f.mot = mot.value;
  });

  const add = button([icon(ICONS.plus), 'Ajouter la sortie'], () => {
    const s = { genre: f.genre, mot: f.mot, de: de(), a: a() };
    ctx.setDraft(addSortie(ctx.draft(), s, ctx.now()));
    ctx.toast(`«\u00a0${f.mot.trim() || ficheSortie(f.genre).mot}\u00a0» ajoutée. Pensez à enregistrer.`);
    f.mot = '';
    ctx.render();
  }, 'pp-btn pp-btn-primary pp-btn-big');

  const champ = (bout: 'de' | 'a'): HTMLElement => {
    const depart = bout === 'de';
    const date = h('input', { class: 'pp-input', attrs: { type: 'date', 'aria-label': depart ? 'Date de départ' : 'Date de retour' } });
    date.value = depart ? f.from : f.to;
    if (!depart) date.min = f.from;
    date.addEventListener('change', () => {
      if (depart) {
        f.from = date.value;
        if (f.to < f.from) f.to = f.from;
      } else f.to = date.value;
      ctx.render();
    });
    const t = depart ? f.t0 : f.t1;
    const heure = button([icon(ICONS.horloge), h('span', { text: t })], () =>
      openTimePicker(ctx.sheets, {
        title: depart ? 'Heure de départ' : 'Heure de retour',
        value: t,
        onPick: (v) => {
          if (depart) f.t0 = v;
          else f.t1 = v;
          ctx.render();
        },
      }),
    'pp-btn pp-btn-big pp-time-pick', { 'aria-label': `${depart ? 'Heure de départ' : 'Heure de retour'} : ${t}. Changer` });
    const d = parseYmd(date.value);
    return h('div', { class: 'pp-field' }, [
      h('span', { class: 'pp-field-label', text: depart ? 'Départ' : 'Retour' }),
      date,
      h('span', { class: 'pp-date-echo', text: d ? capitalize(longDateFr(d)) : '' }),
      heure,
    ]);
  };

  const msg = sortieError(de(), a(), ctx.now());
  err.textContent = msg ?? '';
  add.disabled = Boolean(msg);
  return h('section', { class: 'pp-card pp-exc-card' }, [
    h('h3', { class: 'pp-h3', text: 'Ajouter une sortie' }),
    choix,
    h('div', { class: 'pp-exc-form' }, [
      champ('de'),
      champ('a'),
      h('label', { class: 'pp-field is-wide' }, [
        h('span', { class: 'pp-field-label', text: 'Mot affiché et prononcé (facultatif)' }),
        mot,
      ]),
    ]),
    err,
    h('div', { class: 'pp-row' }, [add]),
  ]);
}

function capitalize(s: string): string {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}
