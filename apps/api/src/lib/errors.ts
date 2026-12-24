export type ErrorDetails = Record<string, unknown>;

export abstract class AppError extends Error {
  abstract readonly statusCode: number;
  abstract readonly code: string;

  readonly details?: ErrorDetails;

  constructor(message: string, details?: ErrorDetails) {
    super(message);
    this.details = details;
  }
}

export class UnauthorizedError extends AppError {
  readonly statusCode = 401;
  readonly code = 'UNAUTHORIZED';

  constructor(message?: string, details?: ErrorDetails) {
    super(message ?? 'Session invalide ou expirée', details);
    this.name = 'UnauthorizedError';
  }
}

export class NotFoundError extends AppError {
  readonly statusCode = 404;
  readonly code = 'NOT_FOUND';

  constructor(resource: string, details?: ErrorDetails) {
    super(`Ressource introuvable : ${resource}`, details);
    this.name = 'NotFoundError';
  }
}

export class ForbiddenError extends AppError {
  readonly statusCode = 403;
  readonly code = 'FORBIDDEN';

  constructor(reason?: string, details?: ErrorDetails) {
    super(reason ?? 'Accès refusé', details);
    this.name = 'ForbiddenError';
  }
}

export class BusinessRuleViolation extends AppError {
  readonly statusCode = 422;
  readonly code = 'BUSINESS_RULE_VIOLATION';

  constructor(message: string, details?: ErrorDetails & { rule: string }) {
    super(message, details);
    this.name = 'BusinessRuleViolation';
  }
}

export class ValidationError extends AppError {
  readonly statusCode = 422;
  readonly code = 'VALIDATION_ERROR';

  constructor(message: string, details?: ErrorDetails) {
    super(message, details);
    this.name = 'ValidationError';
  }
}

export class ConflictError extends AppError {
  readonly statusCode = 409;
  readonly code = 'CONFLICT';

  constructor(message: string, details?: ErrorDetails) {
    super(message, details);
    this.name = 'ConflictError';
  }
}

export class ExternalServiceError extends AppError {
  readonly statusCode = 502;
  readonly code = 'EXTERNAL_SERVICE_ERROR';

  constructor(service: string, message: string, details?: ErrorDetails) {
    super(`Échec du service externe (${service}) : ${message}`, details);
    this.name = 'ExternalServiceError';
  }
}
