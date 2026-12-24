export interface ErrorResponseBody {
  error: {
    code: string;
    message: string;
    details?: Record<string, string>;
    requestId: string;
  };
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly requestId?: string,
    public readonly details?: ErrorResponseBody['error']['details'],
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

function isErrorBody(v: unknown): v is ErrorResponseBody {
  return (
    typeof v === 'object' &&
    v !== null &&
    'error' in v &&
    typeof v.error === 'object' &&
    v.error !== null &&
    'code' in v.error &&
    typeof v.error.code === 'string'
  );
}

type EdenError = { status: unknown; value: unknown };

export function unwrap<T>(
  res: { data: T; error: null } | { data: null; error: EdenError },
): T {
  if (res.error) {
    const { status, value } = res.error;
    if (isErrorBody(value)) {
      const { code, message, details, requestId } = value.error;
      throw new ApiError(Number(status), code, message, requestId, details);
    }
    throw new ApiError(
      Number(status) || 520,
      'UNKNOWN',
      typeof value === 'string' && value
        ? value
        : 'Réponse inattendue du serveur',
    );
  }
  return res.data;
}

export const getErrorMessage = (e: unknown, fallback: string) => {
  if (e instanceof ApiError || e instanceof Error) return e.message;

  return fallback;
};
