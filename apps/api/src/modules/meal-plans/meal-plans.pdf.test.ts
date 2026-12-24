import { describe, expect, it } from 'bun:test';
import { createHash } from 'node:crypto';

import { ValidationError } from '../../lib/errors';
import {
  MAX_MEAL_PLAN_FILE_SIZE_BYTES,
  MIN_MEAL_PLAN_FILE_SIZE_BYTES,
  PassthroughMealPlanPdfProcessor,
  validatePdfUploadBytes,
  type MealPlanPdfProcessor,
} from './meal-plans.pdf';

function buildValidPdfBytes(totalSize = 2048): Uint8Array {
  const header = '%PDF-1.4\n1 0 obj\n<<>>\nendobj\n';
  const footer = '\n%%EOF\n';
  const paddingSize = Math.max(0, totalSize - header.length - footer.length);
  const content = `${header}${'A'.repeat(paddingSize)}${footer}`;
  return new TextEncoder().encode(content);
}

describe('validatePdfUploadBytes', () => {
  it('valide un PDF conforme et calcule son empreinte SHA-256 côté serveur', () => {
    const bytes = buildValidPdfBytes(2048);
    const expectedSha = createHash('sha256').update(bytes).digest('hex');

    const result = validatePdfUploadBytes(bytes);

    expect(result.sizeBytes).toBe(2048);
    expect(result.sha256Hex).toBe(expectedSha);
  });

  it('rejette un fichier vide ou inférieur à 1 Ko', () => {
    expect(() => validatePdfUploadBytes(new Uint8Array(0))).toThrow(
      ValidationError,
    );
    expect(() =>
      validatePdfUploadBytes(
        buildValidPdfBytes(MIN_MEAL_PLAN_FILE_SIZE_BYTES - 1),
      ),
    ).toThrow(ValidationError);
  });

  it('rejette un fichier dépassant 10 Mo', () => {
    const oversized = new Uint8Array(MAX_MEAL_PLAN_FILE_SIZE_BYTES + 1);
    oversized.set(new TextEncoder().encode('%PDF-1.4\n'), 0);
    oversized.set(
      new TextEncoder().encode('\n%%EOF'),
      oversized.byteLength - 6,
    );

    expect(() => validatePdfUploadBytes(oversized)).toThrow(ValidationError);
  });
});

describe('PassthroughMealPlanPdfProcessor', () => {
  it('retourne les octets validés sans filigranage en MVP (Option A)', async () => {
    const processor: MealPlanPdfProcessor =
      new PassthroughMealPlanPdfProcessor();
    const bytes = buildValidPdfBytes(2048);

    const result = await processor.process(bytes, {
      missionId: 'mis_1',
      planNumber: 'PLN-2026-23457',
      version: 1,
      qrHmacSignature: 'a'.repeat(64),
    });

    expect(result.isWatermarked).toBe(false);
    expect(result.rawBytes).toEqual(bytes);
    expect(result.watermarkedBytes).toEqual(bytes);
    expect(result.rawSha256Hex).toBe(result.watermarkedSha256Hex);
  });
});
