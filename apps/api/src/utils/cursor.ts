import { ValidationError } from '../lib/errors';
import { iso } from './dates';

export interface CursorPayload {
  createdAt: Temporal.Instant;
  id: string;
}

export function encodeCursor(payload: CursorPayload): string {
  return Buffer.from(
    JSON.stringify({ c: iso(payload.createdAt), i: payload.id }),
  ).toString('base64url');
}

export function decodeCursor(raw: string): CursorPayload {
  try {
    const parsed = JSON.parse(Buffer.from(raw, 'base64url').toString()) as {
      c?: unknown;
      i?: unknown;
    };

    if (typeof parsed.c !== 'string' || typeof parsed.i !== 'string') {
      throw new Error('curseur incomplet');
    }

    return { createdAt: Temporal.Instant.from(parsed.c), id: parsed.i };
  } catch {
    throw new ValidationError('Curseur invalide');
  }
}
