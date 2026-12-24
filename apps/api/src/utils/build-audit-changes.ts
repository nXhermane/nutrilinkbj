import type {
  AuditFieldPolicy,
  AuditScalar,
  UpdateAuditMetadata,
} from '../modules/audit/audit.types';
import type { DetectedChanges } from './detecte-changes';

/**
 * Filtre les changements selon la politique d'audit.
 * Retourne null si aucun champ audité n'a changé (pas d'entrée de journal).
 */
export function buildAuditChanges<T extends object>(
  changes: DetectedChanges<T>,
  policy: AuditFieldPolicy<T>,
): UpdateAuditMetadata | null {
  const changedFields: string[] = [];
  const values: Record<string, { from: AuditScalar; to: AuditScalar }> = {};

  for (const [field, change] of Object.entries(changes)) {
    const mode = policy[field as keyof T];
    if (!mode) continue;

    changedFields.push(field);
    if (mode === 'values') {
      values[field] = change as { from: AuditScalar; to: AuditScalar };
    }
  }

  return changedFields.length > 0 ? { changedFields, values } : null;
}
