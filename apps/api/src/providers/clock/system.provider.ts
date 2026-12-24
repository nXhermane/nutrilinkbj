import type { Clock } from './clock.interface';

export class SystemClock implements Clock {
  now(): Date {
    return new Date();
  }
}
