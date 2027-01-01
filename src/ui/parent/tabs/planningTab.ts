/**
 * Onglet Planning : modèles de journée, semaine, exceptions et vacances.
 * Les sorties datées sont dans sortiesView.ts.
 * Toutes les modifications passent par les fonctions pures d'editPlanning.ts et restent
 * dans le brouillon jusqu'à « Enregistrer » (sauf « Aujourd'hui pas d'école », immédiat).
 */
import { activity } from '../../../core/activities/registry';
import type { Planning, Template } from '../../../core/schedule/types';
import { ymd } from '../../../core/time/civil';
import type { PanelCtx, TabView } from '../ctx';
import { button, h, icon, ICONS, toggle } from '../dom';
import {
  activityHasReminder,
  addException,
  addSlot,
  assignDay,
  conflictingSlots,
  copyTemplate,
  createTemplate,
  DAY_LABELS,
  deleteTemplate,
  formatDuration,
  hasDefaultTemplate,
  isSchoolDay,
  newTemplateId,
  noSchoolIndex,
  noSchoolTemplate,
  noSchoolToday,
  removeException,
  removePastExceptions,
  removeSlot,
  renameTemplate,
  restoreDefaultTemplate,
  setSlotActivity,
  setSlotFlag,
  setSlotTime,
  slotAnnounces,
  slotDurations,
  slotIndexAt,
  slotReminds,
  templateIdOn,
  templateUsage,
  validatePlanning,
  WEEK_ORDER,
  type Issue,
} from '../editPlanning';
import { longDateFr, nextWeekdayAt, parseYmd, rangeDays, rangeLabel, rangeStatus, shortDateFr, templateColor } from '../format';
import { pictoBadge } from '../picto';
import { openActivityPicker, openConfirm, openTimePicker, slotConflict } from '../sheets';
import type { PlanningView } from '../types';
import { sortiesView } from './sortiesView';

/** Ordre d'affichage des modèles : ceux d'origine d'abord, puis les autres par nom. */
export function templateOrder(p: Planning): string[] {
  const base = ['ecole', 'maison', 'dimanche', 'vacances'].filter((id) => p.templates[id]);
  const rest = Object.keys(p.templates)
    .filter((id) => !base.includes(id))
    .sort((a, b) => (p.templates[a]?.label ?? a).localeCompare(p.templates[b]?.label ?? b, 'fr'));
  return [...base, ...rest];
}

export function issueList(issues: readonly Issue[], okText?: string): HTMLElement | null {
  if (issues.length === 0) {
    return okText ? h('ul', { class: 'pp-issues' }, [h('li', { class: 'pp-issue is-ok' }, [icon(ICONS.ok), h('span', { text: okText })])]) : null;
  }
  const sorted = [...issues].sort((a, b) => Number(a.level === 'attention') - Number(b.level === 'attention'));
  return h(
    'ul',
    { class: 'pp-issues', attrs: { 'aria-live': 'polite' } },
    sorted.map((i) =>
      h('li', { class: `pp-issue ${i.level === 'erreur' ? 'is-err' : 'is-warn'}` }, [
        icon(i.level === 'erreur' ? ICONS.erreur : ICONS.attention),
        h('span', { text: i.message }),
      ]),
    ),
  );
}

function dot(color: string): HTMLSpanElement {
  return h('span', { class: 'pp-dot', vars: { '--c': color } });
}

function tplLabel(p: Planning, id: string): string {
  return p.templates[id]?.label ?? id;
}

export function planningTab(ctx: PanelCtx): TabView {
  const p = ctx.draft();
  const v = validatePlanning(p);

  const tplFlags = Object.values(v.templates).flat();
  const views: { id: PlanningView; label: string; errors: number; warns: number }[] = [
    {
      id: 'modeles',
      label: 'Modèles de journée',
      errors: tplFlags.filter((i) => i.level === 'erreur').length,
      warns: tplFlags.filter((i) => i.level === 'attention').length,
    },
    { id: 'semaine', label: 'Semaine', errors: 0, warns: 0 },
    { id: 'sorties', label: 'Sorties', errors: 0, warns: 0 },
    {
      id: 'exceptions',
      label: 'Vacances et exceptions',
      errors: v.general.filter((i) => i.level === 'erreur').length,
      warns: v.general.filter((i) => i.level === 'attention').length,
    },
  ];
  const seg = h(
    'div',
    { class: 'pp-seg pp-seg-wide', attrs: { role: 'tablist', 'aria-label': 'Parties du planning' } },
    views.map((x) =>
      button(
        [
          x.label,
          x.errors ? h('span', { class: 'pp-flag', text: String(x.errors) }) : null,
          !x.errors && x.warns ? h('span', { class: 'pp-flag is-warn', text: String(x.warns) }) : null,
        ],
        () => {
          ctx.ui.planningView = x.id;
          ctx.render();
        },
        x.id === ctx.ui.planningView ? 'is-on' : '',
        { role: 'tab', 'aria-selected': x.id === ctx.ui.planningView ? 'true' : 'false' },
      ),
    ),
  );

  let body: Node[];
  if (ctx.ui.planningView === 'semaine') body = weekView(ctx, p);
  else if (ctx.ui.planningView === 'sorties') body = sortiesView(ctx, p);
  else if (ctx.ui.planningView === 'exceptions') body = exceptionsView(ctx, p, v.general);
  else body = templatesView(ctx, p, v.templates);
  return { nodes: [seg, ...body] };
}

// ---------------------------------------------------------------------------
// Modèles de journée

function templatesView(ctx: PanelCtx, p: Planning, issues: Record<string, Issue[]>): Node[] {
  const order = templateOrder(p);
  if (!p.templates[ctx.ui.tplId]) ctx.ui.tplId = order[0] ?? '';
  const id = ctx.ui.tplId;
  const tpl = p.templates[id];
  if (!tpl) return [h('p', { text: 'Aucun modèle de journée.' })];

  const chips = h(
    'div',
    { class: 'pp-chips', attrs: { role: 'tablist', 'aria-label': 'Modèles de journée' } },
    [
      ...order.map((tid) => {
        const iss = issues[tid] ?? [];
        const errs = iss.filter((i) => i.level === 'erreur').length;
        const warns = iss.length - errs;
        return button(
          [
            dot(templateColor(tid)),
            h('span', { class: 'pp-chip-text', text: tplLabel(p, tid) }),
            errs ? h('span', { class: 'pp-flag', text: String(errs), attrs: { 'aria-label': `${errs} erreur(s)` } }) : null,
            !errs && warns ? h('span', { class: 'pp-flag is-warn', text: String(warns), attrs: { 'aria-label': `${warns} avertissement(s)` } }) : null,
          ],
          () => {
            ctx.ui.tplId = tid;
            ctx.render();
          },
          `pp-chip${tid === id ? ' is-on' : ''}`,
          { role: 'tab', 'aria-selected': tid === id ? 'true' : 'false' },
        );
      }),
      button([icon(ICONS.plus), 'Nouveau'], () => openNewTemplate(ctx), 'pp-chip is-add', { 'aria-label': 'Nouveau modèle de journée' }),
    ],
  );

  // Nom du modèle : modifié en direct dans le brouillon, sans redessiner (le clavier reste ouvert).
  const nameInput = h('input', {
    class: 'pp-input pp-tpl-name',
    attrs: { type: 'text', maxlength: 40, 'aria-label': 'Nom du modèle', enterkeyhint: 'done', autocomplete: 'off' },
  });
  nameInput.value = tpl.label;
  nameInput.addEventListener('input', () => {
    ctx.setDraft(renameTemplate(ctx.draft(), id, nameInput.value), false);
    const chip = chips.querySelector('.pp-chip.is-on .pp-chip-text');
    if (chip) chip.textContent = nameInput.value || id;
  });
  nameInput.addEventListener('change', () => {
    if (!nameInput.value.trim()) ctx.setDraft(renameTemplate(ctx.draft(), id, id), false);
    ctx.render();
  });

  const usage = templateUsage(p, id);
  const usageText =
    usage.days.length || usage.exceptions
      ? `Utilisé ${usage.days.length ? `le ${usage.days.map((d) => DAY_LABELS[d].toLowerCase()).join(', ')}` : ''}${usage.days.length && usage.exceptions ? ' et ' : ''}${usage.exceptions ? `dans ${usage.exceptions} période${usage.exceptions > 1 ? 's' : ''} de vacances ou d’exception` : ''}.`
      : 'Ce modèle n’est utilisé par aucun jour pour l’instant (voir «\u00a0Semaine\u00a0»).';

  const otherCount = Object.keys(p.templates).length - 1;
  const actions = h('div', { class: 'pp-row pp-tpl-actions' }, [
    button([icon(ICONS.copier), 'Copier vers…'], () => openCopyTo(ctx, id), 'pp-btn', { disabled: otherCount < 1 }),
    hasDefaultTemplate(id)
      ? button([icon(ICONS.retour), 'Rétablir l’original'], () =>
          openConfirm(ctx.sheets, {
            title: 'Rétablir l’original ?',
            text: `Les activités de «\u00a0${tpl.label}\u00a0» reviendront à celles d’origine. Vos changements sur ce modèle seront perdus.`,
            confirmLabel: 'Rétablir',
            onConfirm: () => ctx.setDraft(restoreDefaultTemplate(ctx.draft(), id)),
          }),
        'pp-btn')
      : null,
    usage.days.length === 0 && usage.exceptions === 0 && otherCount >= 1
      ? button([icon(ICONS.poubelle), 'Supprimer ce modèle'], () =>
          openConfirm(ctx.sheets, {
            title: 'Supprimer ce modèle ?',
            text: `«\u00a0${tpl.label}\u00a0» et ses ${tpl.slots.length} activités seront supprimés.`,
            confirmLabel: 'Supprimer',
            danger: true,
            onConfirm: () => {
              ctx.setDraft(deleteTemplate(ctx.draft(), id));
            },
          }),
        'pp-btn pp-btn-danger')
      : null,
  ]);

  const head = h('div', { class: 'pp-tpl-card' }, [
    h('div', { class: 'pp-tpl-head' }, [
      h('label', { class: 'pp-tpl-namefield' }, [icon(ICONS.crayon, 'pp-ico pp-tpl-pen'), nameInput]),
      actions,
    ]),
    h('p', { class: 'pp-usage', text: usageText }),
  ]);

  const tplIssues = issues[id] ?? [];
  return [
    chips,
    head,
    issueList(tplIssues) ?? h('span', { attrs: { hidden: true } }),
    slotList(ctx, id, tpl),
    h('p', {
      class: 'pp-slots-note',
      text: 'Annonce : carillon et phrase au début de l’activité. Rappel : «\u00a0Dans cinq minutes…\u00a0», seulement pour les activités de 30 min ou plus. Touchez l’heure ou l’activité pour la changer.',
    }),
    h('div', { class: 'pp-add-row' }, [
      button([icon(ICONS.plus), 'Ajouter une activité'], () => addFlow(ctx, id), 'pp-btn pp-btn-primary pp-btn-big', {
        disabled: tpl.slots.length >= 30,
      }),
      tpl.slots.length >= 30 ? h('span', { class: 'pp-muted', text: '30 activités au plus par journée.' }) : null,
    ]),
  ];
}

function slotList(ctx: PanelCtx, id: string, tpl: Template): HTMLElement {
  const durations = slotDurations(tpl);
  const conflicts = conflictingSlots(tpl);
  const list = h('ol', { class: 'pp-slots', attrs: { 'aria-label': `Activités de «\u00a0${tpl.label}\u00a0»` } });
  list.append(
    h('li', { class: 'pp-slot-head', attrs: { 'aria-hidden': 'true' } }, [
      h('span', { text: 'Heure' }),
      h('span', { text: 'Activité' }),
      h('span', { text: 'Annonce' }),
      h('span', { text: 'Rappel' }),
      h('span'),
    ]),
  );
  tpl.slots.forEach((s, i) => {
    const def = activity(s.a);
    const dur = durations[i] ?? 0;
    const last = i === tpl.slots.length - 1;
    const next = tpl.slots[i + 1];
    const durText = last ? `jusqu’au lendemain · ${formatDuration(dur)}` : `jusqu’à ${next?.t ?? ''} · ${formatDuration(dur)}`;

    const time = button(s.t, () =>
      openTimePicker(ctx.sheets, {
        title: `Heure de «\u00a0${def.mot}\u00a0»`,
        value: s.t,
        conflict: (t) => slotConflict(tpl.slots, t, i),
        onPick: (t) => {
          ctx.ui.flashSlot = t;
          ctx.setDraft(setSlotTime(ctx.draft(), id, i, t));
        },
      }),
    'pp-time', { 'aria-label': `Heure : ${s.t}. Changer` });

    const act = button(
      [
        pictoBadge(s.a),
        h('span', { class: 'pp-act-text' }, [
          h('span', { class: 'pp-act-word', text: def.mot }),
          h('span', { class: 'pp-act-dur', text: durText }),
        ]),
        h('span', { class: 'pp-act-chev', text: '›', attrs: { 'aria-hidden': 'true' } }),
      ],
      () =>
        openActivityPicker(ctx.sheets, {
          title: `À ${s.t}, ${ctx.saved().bunnyName} fait…`,
          value: s.a,
          onPick: (a) => ctx.setDraft(setSlotActivity(ctx.draft(), id, i, a)),
        }),
      'pp-act',
      { 'aria-label': `Activité : ${def.mot}. Changer` },
    );

    const announces = slotAnnounces(s);
    const canRemind = announces && activityHasReminder(s.a) && dur >= 30;
    const remindHint = !activityHasReminder(s.a)
      ? 'Pas de rappel pour cette activité'
      : !announces
        ? 'Pas de rappel sans annonce'
        : dur < 30
          ? 'Rappel seulement pour les activités de 30 min ou plus'
          : 'Rappel 5 min avant';
    const annonce = toggle(announces, (on) => ctx.setDraft(setSlotFlag(ctx.draft(), id, i, 'annonce', on)), `Annonce de «\u00a0${def.mot}\u00a0»`, {
      showLabel: false,
    });
    const rappel = toggle(canRemind && slotReminds(s), (on) => ctx.setDraft(setSlotFlag(ctx.draft(), id, i, 'rappel', on)), `Rappel 5 min avant «\u00a0${def.mot}\u00a0»`, {
      showLabel: false,
      disabled: !canRemind,
      hint: remindHint,
    });

    const del = button(icon(ICONS.poubelle), () => {
      const before = ctx.draft();
      ctx.setDraft(removeSlot(before, id, i));
      ctx.toast(`«\u00a0${def.mot}\u00a0» (${s.t}) retiré.`, { label: 'Annuler', run: () => ctx.setDraft(before) });
    }, 'pp-icon-btn is-danger', { 'aria-label': `Supprimer «\u00a0${def.mot}\u00a0» de ${s.t}` });

    const cls = `pp-slot${conflicts.has(i) ? ' is-conflict' : ''}${ctx.ui.flashSlot === s.t ? ' is-new' : ''}`;
    list.append(h('li', { class: cls }, [time, act, annonce, rappel, del]));
  });
  ctx.ui.flashSlot = null;
  return list;
}

/** « + Ajouter » : on choisit l'activité, puis l'heure (proposée dans le plus grand trou). */
function addFlow(ctx: PanelCtx, id: string): void {
  openActivityPicker(ctx.sheets, {
    title: 'Quelle activité ajouter ?',
    onPick: (a) => {
      const withNew = addSlot(ctx.draft(), id, { a });
      const tpl = withNew.templates[id];
      // Le nouveau créneau est celui qui n'existait pas : on le retrouve par son heure.
      const before = new Set((ctx.draft().templates[id]?.slots ?? []).map((s) => s.t));
      const added = tpl?.slots.find((s) => !before.has(s.t) && s.a === a);
      if (!tpl || !added) return;
      ctx.ui.flashSlot = added.t;
      ctx.setDraft(withNew);
      const idx = slotIndexAt(withNew, id, added.t);
      openTimePicker(ctx.sheets, {
        title: `À quelle heure, «\u00a0${activity(a).mot}\u00a0» ?`,
        value: added.t,
        conflict: (t) => slotConflict(tpl.slots, t, idx),
        onPick: (t) => {
          ctx.ui.flashSlot = t;
          ctx.setDraft(setSlotTime(ctx.draft(), id, idx, t));
        },
      });
    },
  });
}

function openCopyTo(ctx: PanelCtx, fromId: string): void {
  const p = ctx.draft();
  const from = p.templates[fromId];
  if (!from) return;
  const chosen = new Set<string>();
  const go = button([icon(ICONS.copier), 'Copier'], () => {
    let next = ctx.draft();
    for (const to of chosen) next = copyTemplate(next, fromId, to);
    ctx.sheets.close();
    ctx.setDraft(next);
    const names = [...chosen].map((t) => `«\u00a0${tplLabel(p, t)}\u00a0»`).join(', ');
    ctx.toast(`Copié vers ${names}. Pensez à enregistrer.`);
  }, 'pp-btn pp-btn-primary pp-btn-big', { disabled: true });
  const list = h(
    'div',
    { class: 'pp-check-list' },
    templateOrder(p)
      .filter((t) => t !== fromId)
      .map((t) => {
        const cb = h('input', { attrs: { type: 'checkbox' } });
        cb.addEventListener('change', () => {
          if (cb.checked) chosen.add(t);
          else chosen.delete(t);
          go.disabled = chosen.size === 0;
        });
        return h('label', { class: 'pp-check' }, [cb, dot(templateColor(t)), h('span', { text: tplLabel(p, t) })]);
      }),
  );
  ctx.sheets.open(
    `Copier «\u00a0${from.label}\u00a0» vers…`,
    [
      h('p', { class: 'pp-sheet-text', text: `Les activités des modèles cochés seront remplacées par celles de «\u00a0${from.label}\u00a0» (${from.slots.length} activités). Chaque copie reste ensuite modifiable séparément.` }),
      list,
    ],
    [button('Annuler', () => ctx.sheets.cancel(), 'pp-btn pp-btn-big'), go],
  );
}

function openNewTemplate(ctx: PanelCtx): void {
  const p = ctx.draft();
  let from: string | null = ctx.ui.tplId || null;
  const input = h('input', {
    class: 'pp-input pp-wide-input',
    attrs: { type: 'text', maxlength: 40, placeholder: 'Ex. : Jour de piscine', enterkeyhint: 'done', autocomplete: 'off' },
  });
  const create = button([icon(ICONS.plus), 'Créer le modèle'], () => {
    const label = input.value.trim();
    if (!label) return;
    const cur = ctx.draft();
    const id = newTemplateId(cur, label);
    ctx.sheets.close();
    ctx.ui.tplId = id;
    ctx.setDraft(createTemplate(cur, id, label, from ?? undefined));
    ctx.toast(`Modèle «\u00a0${label}\u00a0» créé. Choisissez ses jours dans «\u00a0Semaine\u00a0».`);
  }, 'pp-btn pp-btn-primary pp-btn-big', { disabled: true });
  input.addEventListener('input', () => {
    create.disabled = !input.value.trim();
  });
  const chips = h('div', { class: 'pp-chips' });
  const options: { id: string | null; label: string; color: string }[] = [
    ...templateOrder(p).map((id) => ({ id, label: tplLabel(p, id), color: templateColor(id) })),
    { id: null, label: 'Journée vide (réveil et dodo)', color: '#C9C2B8' },
  ];
  const drawChips = (): void => {
    chips.replaceChildren(
      ...options.map((o) =>
        button([dot(o.color), o.label], () => {
          from = o.id;
          drawChips();
        }, `pp-chip${o.id === from ? ' is-on' : ''}`, { 'aria-pressed': o.id === from ? 'true' : 'false' }),
      ),
    );
  };
  drawChips();
  ctx.sheets.open(
    'Nouveau modèle de journée',
    [
      h('label', { class: 'pp-field' }, [h('span', { class: 'pp-field-label', text: 'Nom' }), input]),
      h('p', { class: 'pp-time-label', text: 'Partir de' }),
      chips,
    ],
    [button('Annuler', () => ctx.sheets.cancel(), 'pp-btn pp-btn-big'), create],
  );
  input.focus();
}

// ---------------------------------------------------------------------------
// Semaine

function weekView(ctx: PanelCtx, p: Planning): Node[] {
  const today = ctx.now();
  const order = templateOrder(p);
  const rows = WEEK_ORDER.map((d) => {
    const date = nextWeekdayAt(today, d, '12:00');
    const isToday = ymd(date) === ymd(today);
    const actual = templateIdOn(p, date);
    const note =
      actual !== p.week[d]
        ? h('small', { class: 'pp-week-note', text: `${isToday ? 'aujourd’hui' : `le ${shortDateFr(date)}`} : «\u00a0${tplLabel(p, actual)}\u00a0» (exception)` })
        : isToday
          ? h('small', { text: 'aujourd’hui' })
          : null;
    return h('div', { class: `pp-week-row${isToday ? ' is-today' : ''}` }, [
      h('div', { class: 'pp-week-day' }, [DAY_LABELS[d], note]),
      h(
        'div',
        { class: 'pp-chips', attrs: { role: 'radiogroup', 'aria-label': DAY_LABELS[d] } },
        order.map((tid) =>
          button([dot(templateColor(tid)), tplLabel(p, tid)], () => ctx.setDraft(assignDay(ctx.draft(), d, tid)), `pp-chip${p.week[d] === tid ? ' is-on' : ''}`, {
            role: 'radio',
            'aria-checked': p.week[d] === tid ? 'true' : 'false',
          }),
        ),
      ),
    ]);
  });
  return [
    h('p', { class: 'pp-muted', text: 'Le modèle de journée de chaque jour. Vacances et jours sans école : voir «\u00a0Vacances et exceptions\u00a0».' }),
    h('div', { class: 'pp-week' }, rows),
  ];
}

// ---------------------------------------------------------------------------
// Vacances et exceptions

function exceptionsView(ctx: PanelCtx, p: Planning, general: Issue[]): Node[] {
  const today = ctx.now();
  const saved = ctx.saved().planning;
  const noSchoolIdx = noSchoolIndex(saved, today);
  const fallback = noSchoolTemplate(saved);
  const todayTpl = templateIdOn(saved, today);

  // Carte « Aujourd'hui pas d'école » : immédiate (enregistrée tout de suite).
  let todayCard: HTMLElement;
  if (noSchoolIdx >= 0) {
    todayCard = h('div', { class: 'pp-card is-ok pp-today' }, [
      icon(ICONS.ok, 'pp-ico pp-today-ico'),
      h('div', { class: 'pp-today-text' }, [
        h('strong', { text: 'Aujourd’hui, pas d’école.' }),
        h('p', { class: 'pp-muted', text: `${capitalize(longDateFr(today))} suit le modèle «\u00a0${tplLabel(saved, todayTpl)}\u00a0».` }),
      ]),
      button('Remettre l’école aujourd’hui', () => {
        ctx.applyNow((pl) => {
          const i = noSchoolIndex(pl, today);
          return i >= 0 ? removeException(pl, i) : pl;
        }, 'L’école est remise pour aujourd’hui.');
      }, 'pp-btn pp-btn-big'),
    ]);
  } else {
    const school = isSchoolDay(saved, today);
    todayCard = h('div', { class: 'pp-card is-accent pp-today' }, [
      icon(ICONS.soleil, 'pp-ico pp-today-ico'),
      h('div', { class: 'pp-today-text' }, [
        h('strong', { text: `${capitalize(longDateFr(today))} : «\u00a0${tplLabel(saved, todayTpl)}\u00a0»` }),
        h('p', {
          class: 'pp-muted',
          text: school
            ? `Grève, maladie, pont ? Un toucher et ${ctx.saved().bunnyName} reste à la maison aujourd’hui (modèle «\u00a0${fallback ? tplLabel(saved, fallback) : '?'}\u00a0»). C’est enregistré tout de suite.`
            : 'Aujourd’hui n’est pas un jour d’école.',
        }),
      ]),
      button([icon(ICONS.soleil), 'Aujourd’hui pas d’école'], () => {
        ctx.applyNow((pl) => noSchoolToday(pl, today), `C’est noté : aujourd’hui sans école («\u00a0${fallback ? tplLabel(saved, fallback) : ''}\u00a0»).`);
      }, 'pp-btn pp-btn-primary pp-btn-big', { disabled: !school || !fallback }),
    ]);
  }

  // Liste des périodes (affichée par date de début, on garde l'indice réel pour supprimer).
  const items = p.exceptions.map((e, i) => ({ e, i })).sort((a, b) => a.e.from.localeCompare(b.e.from));
  const hasPast = p.exceptions.some((e) => rangeStatus(e.from, e.to, today) === 'passee');
  const list = items.length
    ? h(
        'ul',
        { class: 'pp-exc-list' },
        items.map(({ e, i }) => {
          const st = rangeStatus(e.from, e.to, today);
          const n = rangeDays(e.from, e.to);
          const stText = st === 'passee' ? 'passée' : st === 'en_cours' ? 'en cours' : 'à venir';
          return h('li', { class: `pp-exc${st === 'passee' ? ' is-past' : ''}${st === 'en_cours' ? ' is-now' : ''}` }, [
            dot(templateColor(e.template)),
            h('div', { class: 'pp-exc-main' }, [
              h('div', { class: 'pp-exc-dates', text: rangeLabel(e.from, e.to) }),
              h('div', {
                class: 'pp-exc-sub',
                text: `${e.label ? `${e.label} · ` : ''}modèle «\u00a0${tplLabel(p, e.template)}\u00a0» · ${n} jour${n > 1 ? 's' : ''}`,
              }),
            ]),
            h('span', { class: `pp-exc-status is-${st}`, text: stText }),
            button(icon(ICONS.poubelle), () => {
              const before = ctx.draft();
              ctx.setDraft(removeException(before, i));
              ctx.toast('Période retirée. Pensez à enregistrer.', { label: 'Annuler', run: () => ctx.setDraft(before) });
            }, 'pp-icon-btn is-danger', { 'aria-label': `Supprimer ${rangeLabel(e.from, e.to)}` }),
          ]);
        }),
      )
    : h('p', { class: 'pp-empty', text: 'Aucune période pour l’instant. Ajoutez les vacances scolaires ci-dessous : ces jours-là, le modèle choisi remplace celui de la semaine.' });

  return [
    todayCard,
    h('section', { class: 'pp-section' }, [
      h('div', { class: 'pp-row pp-row-between' }, [
        h('h3', { class: 'pp-h3', text: 'Vacances et jours particuliers' }),
        hasPast
          ? button([icon(ICONS.poubelle), 'Retirer les périodes passées'], () => ctx.setDraft(removePastExceptions(ctx.draft(), today)), 'pp-btn')
          : null,
      ]),
      list,
    ]),
    issueList(general) ?? h('span'),
    excForm(ctx, p),
  ];
}

function excForm(ctx: PanelCtx, p: Planning): HTMLElement {
  const f = ctx.ui.exc;
  if (!p.templates[f.template]) f.template = noSchoolTemplate(p) ?? templateOrder(p)[0] ?? '';
  const fromIn = h('input', { class: 'pp-input', attrs: { type: 'date', 'aria-label': 'Du' } });
  const toIn = h('input', { class: 'pp-input', attrs: { type: 'date', 'aria-label': 'Au' } });
  fromIn.value = f.from;
  toIn.value = f.to;
  toIn.min = f.from;
  const err = h('p', { class: 'pp-field-err', attrs: { 'aria-live': 'polite' } });
  const fromEcho = h('span', { class: 'pp-date-echo' });
  const toEcho = h('span', { class: 'pp-date-echo' });
  const echo = (el: HTMLElement, v: string): void => {
    const d = parseYmd(v);
    el.textContent = d ? capitalize(longDateFr(d)) : '';
  };
  const add = button([icon(ICONS.plus), 'Ajouter la période'], () => {
    ctx.setDraft(addException(ctx.draft(), { from: f.from, to: f.to, template: f.template, label: f.label }));
    ctx.toast(`${rangeLabel(f.from, f.to)} : «\u00a0${tplLabel(p, f.template)}\u00a0». Pensez à enregistrer.`);
    f.label = '';
    ctx.render();
  }, 'pp-btn pp-btn-primary pp-btn-big');
  const check = (): void => {
    const a = parseYmd(f.from);
    const b = parseYmd(f.to);
    let msg = '';
    if (!a || !b) msg = 'Choisissez les deux dates.';
    else if (f.from > f.to) msg = 'La date de fin est avant la date de début.';
    err.textContent = msg;
    add.disabled = Boolean(msg) || !p.templates[f.template];
    echo(fromEcho, f.from);
    echo(toEcho, f.to);
  };
  fromIn.addEventListener('change', () => {
    f.from = fromIn.value;
    if (f.to < f.from) {
      f.to = f.from;
      toIn.value = f.to;
    }
    toIn.min = f.from;
    check();
  });
  toIn.addEventListener('change', () => {
    f.to = toIn.value;
    check();
  });
  const label = h('input', {
    class: 'pp-input',
    attrs: { type: 'text', maxlength: 40, placeholder: 'Ex. : Vacances de Noël', enterkeyhint: 'done', autocomplete: 'off' },
  });
  label.value = f.label;
  label.addEventListener('input', () => {
    f.label = label.value;
  });
  const chips = h(
    'div',
    { class: 'pp-chips', attrs: { role: 'radiogroup', 'aria-label': 'Modèle de journée' } },
    templateOrder(p).map((tid) =>
      button([dot(templateColor(tid)), tplLabel(p, tid)], () => {
        f.template = tid;
        ctx.render();
      }, `pp-chip${f.template === tid ? ' is-on' : ''}`, { role: 'radio', 'aria-checked': f.template === tid ? 'true' : 'false' }),
    ),
  );
  check();
  return h('section', { class: 'pp-card pp-exc-card' }, [
    h('h3', { class: 'pp-h3', text: 'Ajouter une période' }),
    h('div', { class: 'pp-exc-form' }, [
      h('label', { class: 'pp-field' }, [h('span', { class: 'pp-field-label', text: 'Du' }), fromIn, fromEcho]),
      h('label', { class: 'pp-field' }, [h('span', { class: 'pp-field-label', text: 'Au (inclus)' }), toIn, toEcho]),
      h('div', { class: 'pp-field is-wide' }, [h('span', { class: 'pp-field-label', text: 'Ces jours-là, suivre' }), chips]),
      h('label', { class: 'pp-field is-wide' }, [h('span', { class: 'pp-field-label', text: 'Libellé (facultatif)' }), label]),
    ]),
    err,
    h('div', { class: 'pp-row' }, [add]),
  ]);
}

function capitalize(s: string): string {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}
