import { getCurrentSpan } from '@elysia/opentelemetry';
import { SpanStatusCode, trace } from '@opentelemetry/api';

const tracer = trace.getTracer('nutrilink-api');

export type ExternalOperationName =
  | 'external.mailer.send'
  | 'external.storage.delete'
  | 'external.storage.get'
  | 'external.storage.head'
  | 'external.storage.put';

export function recordExternalOperation<T>(
  name: ExternalOperationName,
  operation: () => Promise<T>,
  isFailure?: (result: T) => boolean,
): Promise<T> {
  if (!getCurrentSpan()) return operation();

  return tracer.startActiveSpan(name, async (span) => {
    try {
      const result = await operation();
      if (isFailure?.(result)) span.setStatus({ code: SpanStatusCode.ERROR });
      return result;
    } catch (error) {
      span.setStatus({ code: SpanStatusCode.ERROR });
      throw error;
    } finally {
      span.end();
    }
  });
}
