/** Temporal.Instant -> string ISO 8601 */
export function iso(instant: Temporal.Instant): string {
  return instant.toString();
}

/** Version nullable de iso(). */
export function isoOrNull(
  instant: Temporal.Instant | null | undefined,
): string | null {
  return instant ? instant.toString() : null;
}
