import { createHash } from 'node:crypto';

import { ValidationError } from '../../lib/errors';
import { MAX_FILE_SIZE_BYTES, MIN_FILE_SIZE_BYTES } from './meal-plans.types';

export const MIN_MEAL_PLAN_FILE_SIZE_BYTES = MIN_FILE_SIZE_BYTES;
export const MAX_MEAL_PLAN_FILE_SIZE_BYTES = MAX_FILE_SIZE_BYTES;

export interface ValidatedPdfInfo {
  sha256Hex: string;
  sizeBytes: number;
}

export interface MealPlanPdfWatermarkContext {
  missionId: string;
  planNumber: string;
  version: number;
  qrHmacSignature: string;
}

export interface ProcessedMealPlanPdf {
  rawBytes: Uint8Array;
  rawSha256Hex: string;
  rawSizeBytes: number;
  watermarkedBytes: Uint8Array;
  watermarkedSha256Hex: string;
  watermarkedSizeBytes: number;
  isWatermarked: boolean;
}

/**
 * Contrat d'extension pour le traitement, l'assainissement et le filigranage PDF.
 * Permet de brancher ultérieurement un processeur complet (filigrane + QR code)
 * sans modifier le service métier.
 */
export interface MealPlanPdfProcessor {
  process(
    bytes: Uint8Array,
    context: MealPlanPdfWatermarkContext,
  ): Promise<ProcessedMealPlanPdf>;
}

export function computeSha256Hex(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

/**
 * Valide la taille du fichier et calcule son empreinte SHA-256 côté serveur.
 * Le type MIME et la signature binaire sont validés par Elysia via le détecteur
 * `file-type` enregistré dans `plugins/file-type.plugin.ts`.
 */
export function validatePdfUploadBytes(bytes: Uint8Array): ValidatedPdfInfo {
  if (bytes.byteLength === 0) {
    throw new ValidationError('Le fichier téléversé est vide', {
      file: 'empty_file',
    });
  }

  if (bytes.byteLength < MIN_MEAL_PLAN_FILE_SIZE_BYTES) {
    throw new ValidationError(
      'Le fichier PDF est inférieur à la taille minimale autorisée (1 Ko)',
      { file: 'file_too_small' },
    );
  }

  if (bytes.byteLength > MAX_MEAL_PLAN_FILE_SIZE_BYTES) {
    throw new ValidationError(
      'Le fichier dépasse la taille maximale autorisée de 10 Mo',
      { file: 'file_too_large' },
    );
  }

  return {
    sha256Hex: computeSha256Hex(bytes),
    sizeBytes: bytes.byteLength,
  };
}

// TODO(security): Brancher un scan antivirus et un assainissement CDR PDF
// (suppression des scripts/actions embarqués) dans l'implémentation complète du processeur.

/**
 * Implémentation MVP (Option A) : valide le PDF et calcule son empreinte SHA-256
 * sans transformation visuelle ni génération d'un fichier filigrané distinct.
 */
export class PassthroughMealPlanPdfProcessor implements MealPlanPdfProcessor {
  async process(
    bytes: Uint8Array,
    _context: MealPlanPdfWatermarkContext,
  ): Promise<ProcessedMealPlanPdf> {
    const validated = validatePdfUploadBytes(bytes);

    return {
      rawBytes: bytes,
      rawSha256Hex: validated.sha256Hex,
      rawSizeBytes: validated.sizeBytes,
      watermarkedBytes: bytes,
      watermarkedSha256Hex: validated.sha256Hex,
      watermarkedSizeBytes: validated.sizeBytes,
      isWatermarked: false,
    };
  }
}

export const defaultMealPlanPdfProcessor: MealPlanPdfProcessor =
  new PassthroughMealPlanPdfProcessor();
