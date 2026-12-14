import { describe, expect, it, vi } from 'vitest';
import { Ticker, type AppEvents } from '../../src/app/Ticker';
import { Emitter } from '../../src/core/events';
import { defaultPlanning } from '../../src/core/schedule/defaults';
import { TimeSource } from '../../src/core/time/TimeSource';

describe('Ticker', () => {
  it('init puis changement puis rappel', () => {
    vi.useFakeTimers();
    let real = new Date(2027, 0, 11, 7, 9, 0).getTime();
    vi.setSystemTime(real);
    const time = new TimeSource(() => real);
    const bus = new Emitter<AppEvents>();
    const log: string[] = [];
    bus.on('activity:init', (e) => log.push(`init:${e.resolved.current.activity}`));
    bus.on('activity:change', (e) => log.push(`change:${e.prev?.activity}->${e.current.activity}:${e.reason}`));
    bus.on('activity:reminder', (e) => log.push(`rappel:${e.next.activity}`));
    const ticker = new Ticker(time, () => defaultPlanning(), bus, () => real);
    ticker.start();
    // avance seconde par seconde jusqu'à 07:16
    for (let i = 0; i < 7 * 60; i++) {
      real += 1000;
      vi.advanceTimersByTime(1000);
    }
    ticker.stop();
    vi.useRealTimers();
    expect(log[0]).toBe('init:reveil');
    expect(log).toContain('change:reveil->petit_dej:tick');
    // réveil 07:00–07:15 ne dure que 15 min : pas de rappel pour le petit-déjeuner
    expect(log.some((l) => l.startsWith('rappel'))).toBe(false);
  });

  it('rappel 5 min avant si le créneau dure ≥ 30 min', () => {
    vi.useFakeTimers();
    let real = new Date(2027, 0, 11, 18, 54, 50).getTime();
    vi.setSystemTime(real);
    const time = new TimeSource(() => real);
    const bus = new Emitter<AppEvents>();
    const log: string[] = [];
    bus.on('activity:reminder', (e) => log.push(`rappel:${e.next.activity}`));
    const ticker = new Ticker(time, () => defaultPlanning(), bus, () => real);
    ticker.start();
    for (let i = 0; i < 30; i++) {
      real += 1000;
      vi.advanceTimersByTime(1000);
    }
    ticker.stop();
    vi.useRealTimers();
    expect(log).toEqual(['rappel:diner']);
  });

  it('saut d’horloge → resume', () => {
    vi.useFakeTimers();
    let real = new Date(2027, 0, 11, 7, 0, 0).getTime();
    vi.setSystemTime(real);
    const time = new TimeSource(() => real);
    const bus = new Emitter<AppEvents>();
    const log: string[] = [];
    bus.on('activity:change', (e) => log.push(`${e.current.activity}:${e.reason}`));
    const ticker = new Ticker(time, () => defaultPlanning(), bus, () => real);
    ticker.start();
    real += 1000;
    vi.advanceTimersByTime(1000);
    // la tablette dort 2 heures
    real += 2 * 3600_000;
    vi.advanceTimersByTime(1000);
    ticker.stop();
    vi.useRealTimers();
    expect(log).toEqual(['ecole:resume']);
  });
});
