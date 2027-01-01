/**
 * Vue « Sorties », carte « Calendrier » : relie l'horloge à des calendriers de Home Assistant.
 * Contrairement aux sorties saisies à la main, tout s'applique tout de suite (pas de brouillon).
 */
import { ficheOf } from '../../../core/activities/sorties';
import type { Ignore } from '../../../core/schedule/calendrier';
import { parseLocal } from '../../../core/time/civil';
import type { PanelCtx } from '../ctx';
import { button, h, icon, ICONS, toggle } from '../dom';
import { shortDateFr } from '../format';
import { pictoBadge } from '../picto';
import { adresseHA, ErreurCalendrier, listerCalendriers } from '../../../system/homeAssistant';
import { setting } from './settingsTabs';
import { sortieLabel } from './sortiesView';

const MONTRES = 8;
const RAISONS: Record<Ignore['raison'], string> = {
  titre: 'titre non reconnu',
  journee: 'journée entière, sans heure',
  scolaire: 'vacances scolaires',
};

export function calendrierCard(ctx: PanelCtx): HTMLElement | null {
  const cal = ctx.deps.calendrier;
  if (!cal) return null;
  const { reglages } = cal.etat();
  return h('section', { class: 'pp-card pp-cal' }, [
    h('h3', { class: 'pp-h3', text: 'Calendrier Home Assistant' }),
    ...(reglages && !ctx.ui.cal.edition ? resume(ctx, cal) : formulaire(ctx, cal)),
  ]);
}

type Cal = NonNullable<PanelCtx['deps']['calendrier']>;

/** Lance une opération réseau : bouton bloqué pendant ce temps, message d'erreur lisible ensuite. */
function lancer(ctx: PanelCtx, fn: () => Promise<void>): void {
  const u = ctx.ui.cal;
  if (u.occupe) return;
  u.occupe = true;
  u.erreur = '';
  ctx.render();
  fn()
    .catch((e: unknown) => {
      u.erreur = e instanceof ErreurCalendrier ? e.message : 'La connexion a échoué.';
    })
    .finally(() => {
      u.occupe = false;
      ctx.render();
    });
}

function resume(ctx: PanelCtx, cal: Cal): Node[] {
  const u = ctx.ui.cal;
  const e = cal.etat();
  const t = ctx.now().getTime();
  const avenir = e.sorties.filter((s) => (parseLocal(s.a)?.getTime() ?? 0) > t);
  const ignores = e.ignores.filter((i) => i.de.getTime() > t);
  const lu = e.lu ? `Lu le ${shortDateFr(e.lu)} à ${e.lu.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}.` : 'Pas encore lu.';
  const nodes: (Node | null)[] = [
    h('p', { class: 'pp-muted', text: `${lu} Relu toutes les 15 minutes. Ces sorties se modifient dans le calendrier.` }),
    e.erreur ? h('p', { class: 'pp-field-err', text: `${e.erreur}${e.lu ? ' Les dernières sorties lues sont gardées.' : ''}` }) : null,
    avenir.length
      ? h('ul', { class: 'pp-exc-list' }, avenir.slice(0, MONTRES).map((s) => {
          const f = ficheOf({ activity: 'sortie', sortie: s });
          return h('li', { class: 'pp-exc' }, [
            pictoBadge(f.picto),
            h('div', { class: 'pp-exc-main' }, [
              h('div', { class: 'pp-exc-dates', text: f.mot }),
              h('div', { class: 'pp-exc-sub', text: sortieLabel(s) }),
            ]),
          ]);
        }))
      : h('p', { class: 'pp-empty', text: 'Aucune sortie dans les 60 prochains jours.' }),
    avenir.length > MONTRES ? h('p', { class: 'pp-muted', text: `Et ${avenir.length - MONTRES} de plus ensuite.` }) : null,
    ignores.length
      ? h('details', { class: 'pp-cal-ignores' }, [
          h('summary', { text: `${ignores.length} événement${ignores.length > 1 ? 's' : ''} laissé${ignores.length > 1 ? 's' : ''} de côté` }),
          h('ul', {}, ignores.slice(0, 20).map((i) =>
            h('li', { text: `${i.titre || 'Sans titre'}, ${shortDateFr(i.de)} (${RAISONS[i.raison]})` }))),
        ])
      : null,
    h('div', { class: 'pp-row' }, [
      button(u.occupe ? 'Lecture…' : 'Relire maintenant', () => lancer(ctx, () => cal.actualiser()), 'pp-btn', { disabled: u.occupe }),
      button('Régler', () => {
        const r = cal.etat().reglages;
        Object.assign(u, { edition: true, erreur: '', url: r?.url ?? '', cle: '', liste: null, choix: r?.calendriers ?? [], tout: r?.tout ?? false });
        ctx.render();
      }, 'pp-btn', { disabled: u.occupe }),
    ]),
  ];
  return nodes.filter((n): n is Node => n !== null);
}

function formulaire(ctx: PanelCtx, cal: Cal): Node[] {
  const u = ctx.ui.cal;
  const reglages = cal.etat().reglages;
  const champ = (label: string, k: 'url' | 'cle', attrs: Record<string, string>): HTMLElement => {
    const input = h('input', { class: 'pp-input', attrs: { autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', ...attrs } });
    input.value = u[k];
    input.addEventListener('input', () => {
      u[k] = input.value;
      // Ce qui a été listé venait peut-être d'une autre adresse.
      if (u.liste) {
        u.liste = null;
        ctx.render();
      }
    });
    return h('label', { class: 'pp-field' }, [h('span', { class: 'pp-field-label', text: label }), input]);
  };
  /** Clé vide : on garde celle déjà enregistrée, mais seulement pour la même adresse. */
  const acces = (): { url: string; cle: string } => {
    const url = adresseHA(u.url);
    if (!url) throw new ErreurCalendrier('L’adresse doit commencer par https://');
    const cle = u.cle.trim() || (reglages?.url === url ? reglages.cle : '');
    if (!cle) throw new ErreurCalendrier('Collez la clé d’accès créée dans Home Assistant.');
    return { url, cle };
  };
  const liste = u.liste;
  const nodes: (Node | null)[] = [
    h('p', { class: 'pp-muted', text: 'Les sorties du calendrier arrivent toutes seules sur l’horloge. L’adresse et la clé restent sur cette tablette, et ne sont pas dans la sauvegarde.' }),
    h('ol', { class: 'pp-cal-aide' }, [
      h('li', { text: `Dans Home Assistant, Paramètres > Système > Réseau > Serveur HTTP, autorisez l’origine ${location.origin}` }),
      h('li', { text: 'Dans votre profil, onglet Sécurité, créez un jeton d’accès longue durée et collez-le ici.' }),
    ]),
    h('div', { class: 'pp-cal-form' }, [
      champ('Adresse', 'url', { type: 'url', inputmode: 'url', placeholder: 'https://maison.exemple.fr' }),
      champ('Clé d’accès', 'cle', { type: 'password', placeholder: reglages ? 'Inchangée' : 'Jeton longue durée' }),
    ]),
    u.erreur ? h('p', { class: 'pp-field-err', text: u.erreur, attrs: { role: 'alert' } }) : null,
  ];
  if (liste) {
    nodes.push(
      h('div', { class: 'pp-field-label', text: 'Calendriers à lire' }),
      liste.length
        ? h('div', { class: 'pp-cal-choix' }, liste.map((c) =>
            setting(c.nom, null, toggle(u.choix.includes(c.id), (on) => {
              u.choix = on ? [...u.choix, c.id] : u.choix.filter((x) => x !== c.id);
              ctx.render();
            }, c.nom, { showLabel: false }))))
        : h('p', { class: 'pp-empty', text: 'Aucun calendrier dans Home Assistant.' }),
      setting(
        'Reprendre tous les événements',
        'Sinon, seuls les titres qui nomment une sortie sont repris : courses, docteur, papi, piscine, vacances… À activer pour un calendrier réservé aux enfants.',
        toggle(u.tout, (on) => {
          u.tout = on;
        }, 'Reprendre tous les événements', { showLabel: false }),
      ),
    );
  }
  const choisis = liste ? u.choix.filter((id) => liste.some((c) => c.id === id)) : [];
  nodes.push(
    h('div', { class: 'pp-row' }, [
      liste
        ? button(u.occupe ? 'Lecture…' : 'Utiliser ces calendriers', () => lancer(ctx, async () => {
            await cal.enregistrer({ ...acces(), calendriers: choisis, tout: u.tout });
            Object.assign(u, { edition: false, cle: '', liste: null });
          }), 'pp-btn pp-btn-primary', { disabled: u.occupe || choisis.length === 0 })
        : button(u.occupe ? 'Connexion…' : 'Se connecter', () => lancer(ctx, async () => {
            const { url, cle } = acces();
            const l = await listerCalendriers(url, cle);
            u.url = url;
            u.liste = l;
            if (l.length === 1 && u.choix.length === 0) u.choix = [l[0]!.id];
          }), 'pp-btn pp-btn-primary', { disabled: u.occupe }),
      reglages
        ? button('Revenir', () => {
            Object.assign(u, { edition: false, cle: '', liste: null, erreur: '' });
            ctx.render();
          }, 'pp-btn', { disabled: u.occupe })
        : null,
      reglages
        ? button('Ne plus utiliser', () => lancer(ctx, async () => {
            await cal.enregistrer(null);
            Object.assign(u, { edition: false, url: '', cle: '', liste: null, choix: [] });
            ctx.toast('Calendrier oublié, clé effacée de la tablette.');
          }), 'pp-btn', { disabled: u.occupe })
        : null,
    ]),
  );
  return nodes.filter((n): n is Node => n !== null);
}

