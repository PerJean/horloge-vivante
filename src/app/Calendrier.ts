/**
 * Calendrier externe : relit les événements toutes les 15 minutes et garde les dernières sorties connues,
 * pour que l'horloge marche sans réseau. L'adresse et la clé restent sur la tablette, hors de la
 * configuration : l'onglet Sauvegarde ne les exporte donc pas.
 */
import { sortiesDuCalendrier, type Ignore } from '../core/schedule/calendrier';
import { STORAGE_PREFIX, type KV } from '../core/schedule/storage';
import type { Sortie } from '../core/schedule/types';
import { parseSorties } from '../core/schedule/validate';
import { addDays, startOfDay } from '../core/time/civil';
import { lireEvenements } from '../system/homeAssistant';

const REGLAGES = `${STORAGE_PREFIX}calendrier`;
const CACHE = `${STORAGE_PREFIX}calendrier:sorties`;
const PERIODE_MS = 15 * 60_000;
const JOURS = 60;

export interface ReglagesCalendrier {
  url: string;
  cle: string;
  calendriers: string[];
  /** Reprendre tous les événements, même ceux dont le titre n'est pas reconnu. */
  tout: boolean;
}

export interface EtatCalendrier {
  reglages: ReglagesCalendrier | null;
  sorties: readonly Sortie[];
  ignores: readonly Ignore[];
  /** Dernière lecture réussie. */
  lu: Date | null;
  erreur: string | null;
}

interface Options {
  kv: KV | null;
  now(): Date;
  /** Les sorties ont changé. */
  onChange(): void;
  log(msg: string, level?: 'info' | 'warn' | 'error'): void;
}

export class Calendrier {
  private reglages: ReglagesCalendrier | null;
  private liste: Sortie[] = [];
  private ignores: Ignore[] = [];
  private lu: Date | null = null;
  private erreur: string | null = null;
  /** Une lecture lancée avec d'anciens réglages ne doit rien écrire. */
  private tour = 0;

  constructor(private readonly o: Options) {
    this.reglages = lireReglages(this.lireCle(REGLAGES));
    const c = this.lireCle(CACHE) as { lu?: unknown; sorties?: unknown } | null;
    if (this.reglages && c) {
      this.liste = parseSorties(c.sorties);
      const d = typeof c.lu === 'string' ? new Date(c.lu) : null;
      this.lu = d && !Number.isNaN(d.getTime()) ? d : null;
    }
  }

  get sorties(): readonly Sortie[] {
    return this.liste;
  }

  etat(): EtatCalendrier {
    return { reglages: this.reglages, sorties: this.liste, ignores: this.ignores, lu: this.lu, erreur: this.erreur };
  }

  start(): void {
    void this.actualiser();
    setInterval(() => void this.actualiser(), PERIODE_MS);
    window.addEventListener('online', () => void this.actualiser());
  }

  /** null : oublier l'adresse, la clé et les sorties lues. */
  async enregistrer(r: ReglagesCalendrier | null): Promise<void> {
    this.reglages = r;
    this.erreur = null;
    this.tour++;
    if (!r) {
      this.o.kv?.removeItem(REGLAGES);
      this.o.kv?.removeItem(CACHE);
      this.lu = null;
      this.ignores = [];
      this.poser([]);
      return;
    }
    this.ecrireCle(REGLAGES, r);
    await this.actualiser();
  }

  async actualiser(): Promise<void> {
    const r = this.reglages;
    if (!r) return;
    const tour = ++this.tour;
    const debut = startOfDay(this.o.now());
    try {
      const lots = await Promise.all(r.calendriers.map((id) => lireEvenements(r.url, r.cle, id, addDays(debut, -1), addDays(debut, JOURS))));
      if (tour !== this.tour) return;
      const res = sortiesDuCalendrier(lots.flat(), r.tout);
      this.ignores = res.ignores;
      this.lu = new Date();
      this.erreur = null;
      this.ecrireCle(CACHE, { lu: this.lu.toISOString(), sorties: res.sorties });
      this.poser(res.sorties);
    } catch (e) {
      if (tour !== this.tour) return;
      const msg = e instanceof Error ? e.message : String(e);
      // Le journal ne garde qu'une ligne par panne, pas une par essai.
      if (msg !== this.erreur) this.o.log(`calendrier : ${msg}`, 'warn');
      this.erreur = msg;
    }
  }

  private poser(s: Sortie[]): void {
    if (JSON.stringify(s) === JSON.stringify(this.liste)) return;
    this.liste = s;
    this.o.log(`calendrier : ${s.length} sortie(s)`);
    this.o.onChange();
  }

  private lireCle(k: string): unknown {
    try {
      const raw = this.o.kv?.getItem(k);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  private ecrireCle(k: string, v: unknown): void {
    try {
      this.o.kv?.setItem(k, JSON.stringify(v));
    } catch {
      this.o.log('calendrier : enregistrement impossible', 'warn');
    }
  }
}

function lireReglages(x: unknown): ReglagesCalendrier | null {
  if (typeof x !== 'object' || x === null) return null;
  const r = x as Partial<Record<keyof ReglagesCalendrier, unknown>>;
  if (typeof r.url !== 'string' || typeof r.cle !== 'string' || !Array.isArray(r.calendriers)) return null;
  return { url: r.url, cle: r.cle, calendriers: r.calendriers.filter((c): c is string => typeof c === 'string'), tout: r.tout === true };
}
