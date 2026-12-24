export interface Clock {
  /** Instant courant, exprimé en `Date` */
  now(): Date;
}
