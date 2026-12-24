import type { Clock } from './clock.interface';

export class FixedClock implements Clock {
  private currentMs: number;

  constructor(now: Date | number) {
    this.currentMs = typeof now === 'number' ? now : now.getTime();
  }

  now(): Date {
    return new Date(this.currentMs);
  }

  /** Recale l'horloge sur une date absolue. */
  set(date: Date | number): void {
    this.currentMs = typeof date === 'number' ? date : date.getTime();
  }

  /** Fait avancer l'horloge d'une durée relative (ms). */
  advanceByMs(ms: number): void {
    this.currentMs += ms;
  }
}
