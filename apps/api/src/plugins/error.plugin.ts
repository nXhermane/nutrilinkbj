import { Elysia, NotFound, ValidationError } from 'elysia';

import { env } from '../lib/env';
import { AppError, type ErrorDetails } from '../lib/errors';
import { logger } from '../lib/logger';
import { sanitizeRequestId, securityPlugin } from './security.plugin';

export interface ErrorResponseBody {
  error: {
    code: string;
    message: string;
    details?: ErrorDetails;
    requestId: string;
  };
}

const MAX_VALIDATION_FIELDS = 20;

export const errorPlugin = new Elysia({ name: 'error' })
  .use(securityPlugin)
  .onError('global', ({ error, set, request }): ErrorResponseBody => {
    const reqId = sanitizeRequestId(request.headers.get('x-request-id'));
    if (error instanceof AppError) {
      set.status = error.statusCode;
      return {
        error: {
          code: error.code,
          message: error.message,
          ...(error.details === undefined ? {} : { details: error.details }),
          requestId: reqId,
        },
      };
    }

    if (error instanceof NotFound) {
      set.status = 404;
      return {
        error: {
          code: 'NOT_FOUND',
          message: 'Ressource introuvable',
          requestId: reqId,
        },
      };
    }

    if (error instanceof ValidationError) {
      set.status = 422;
      return {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Données de requête invalides',
          details: buildValidationDetails(error),
          requestId: reqId,
        },
      };
    }

    logger.error('Unhandled internal server error', {
      requestId: reqId,
      method: request.method,
      url: request.url,
      error:
        error instanceof Error
          ? {
              name: error.name,
              message: error.message,
              stack: error.stack,
              ...(error.cause ? { cause: error.cause } : {}),
            }
          : error,
    });

    set.status = 500;

    const devDetails: ErrorDetails | undefined =
      env.NODE_ENV === 'development' && error instanceof Error
        ? { message: error.message }
        : undefined;

    return {
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Erreur interne du serveur',
        ...(devDetails === undefined ? {} : { details: devDetails }),
        requestId: reqId,
      },
    };
  });

function buildValidationDetails(error: unknown): ErrorDetails {
  if (error instanceof ValidationError) {
    return {
      location: error.type,
      fields: error.all.slice(0, MAX_VALIDATION_FIELDS).map((issue) => ({
        path: issue.path,
        message: issue.message ?? 'Valeur invalide',
      })),
    };
  }

  return { fields: [] };
}
