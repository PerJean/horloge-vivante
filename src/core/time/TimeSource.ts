/**
 * Seul endroit qui lit l'heure réelle. En debug ou en test, l'heure peut être simulée
 * (décalée, accélérée ou figée) sans que le reste du code le sache.
 */
export class TimeSource {
  private anchorReal: number;
  private anchorSim: number;
  private speed = 1;
  private frozen = false;
  private simulated = false;

  constructor(private readonly realNow: () => number = () => Date.now()) {
    this.anchorReal = realNow();
    this.anchorSim = this.anchorReal;
  }

  now(): Date {
    return new Date(this.nowMs());
  }

  nowMs(): number {
    if (this.frozen) return this.anchorSim;
    return this.anchorSim + (this.realNow() - this.anchorReal) * this.speed;
  }

  /** Va à une date précise (l'heure continue ensuite d'avancer à la vitesse courante). */
  set(date: Date): void {
    this.anchorReal = this.realNow();
    this.anchorSim = date.getTime();
    this.simulated = true;
  }

  setSpeed(speed: number): void {
    const cur = this.nowMs();
    this.anchorReal = this.realNow();
    this.anchorSim = cur;
    this.speed = Math.max(0, speed);
    if (speed !== 1) this.simulated = true;
  }

  getSpeed(): number {
    return this.speed;
  }

  freeze(on: boolean): void {
    const cur = this.nowMs();
    this.anchorReal = this.realNow();
    this.anchorSim = cur;
    this.frozen = on;
  }

  isFrozen(): boolean {
    return this.frozen;
  }

  /** Revient à l'heure réelle. */
  reset(): void {
    this.anchorReal = this.realNow();
    this.anchorSim = this.anchorReal;
    this.speed = 1;
    this.frozen = false;
    this.simulated = false;
  }

  isSimulated(): boolean {
    return this.simulated;
  }
}
