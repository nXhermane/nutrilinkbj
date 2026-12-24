import { isEqual } from 'lodash';
export type FieldChange<T = unknown> = {
  from: T;
  to: T;
};

export type DetectedChanges<T extends object> = Partial<{
  [K in keyof T]: FieldChange<T[K]>;
}>;

export function detectChanges<T extends object>(
  before: T,
  patch: Partial<T>,
): DetectedChanges<T> {
  const changes: DetectedChanges<T> = {};

  for (const key of Object.keys(patch) as (keyof T)[]) {
    const to = patch[key];

    if (to === undefined) continue;

    const from = before[key];

    if (!isEqual(from, to)) {
      changes[key] = { from, to } as FieldChange<T[keyof T]>;
    }
  }

  return changes;
}
