import type { SpanContext } from '@opentelemetry/api';
import type { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-proto';
import { resourceFromAttributes } from '@opentelemetry/resources';

type SpanBatch = Parameters<OTLPTraceExporter['export']>[0];
type ReadableSpan = SpanBatch[number];
type ExportResultCallback = Parameters<OTLPTraceExporter['export']>[1];
type TraceExporter = Pick<OTLPTraceExporter, 'export' | 'shutdown'>;

const HTTP_METHODS = new Set([
  'CONNECT',
  'DELETE',
  'GET',
  'HEAD',
  'OPTIONS',
  'PATCH',
  'POST',
  'PUT',
  'TRACE',
]);

const ALLOWED_SPAN_NAMES = new Set([
  'AfterHandle',
  'AfterResponse',
  'BeforeHandle',
  'Error',
  'external.mailer.send',
  'external.storage.delete',
  'external.storage.get',
  'external.storage.head',
  'external.storage.put',
  'Handle',
  'MapResponse',
  'Parse',
  'Request',
  'Transform',
]);

const RESOURCE_ATTRIBUTES = new Set([
  'service.name',
  'service.version',
  'telemetry.sdk.language',
  'telemetry.sdk.name',
  'telemetry.sdk.version',
]);

export function createPrivacyFilteringTraceExporter(
  exporter: TraceExporter,
): TraceExporter {
  return {
    export(spans: SpanBatch, callback: ExportResultCallback) {
      let callbackCalled = false;
      const complete = (result: Parameters<ExportResultCallback>[0]) => {
        if (callbackCalled) return;
        callbackCalled = true;
        callback(result);
      };

      try {
        exporter.export(spans.map(sanitizeSpan), complete);
      } catch {
        complete({ code: 1 } as Parameters<ExportResultCallback>[0]);
      }
    },
    shutdown() {
      return exporter.shutdown();
    },
  };
}

function sanitizeSpan(span: ReadableSpan): ReadableSpan {
  const attributes: typeof span.attributes = {};
  const method = normalizeMethod(span.attributes['http.request.method']);
  const statusCode = span.attributes['http.response.status_code'];
  const route = getNormalizedRoute(
    span.attributes['http.route'],
    span.attributes['url.path'],
  );

  if (method) attributes['http.request.method'] = method;
  if (
    typeof statusCode === 'number' &&
    Number.isInteger(statusCode) &&
    statusCode >= 100 &&
    statusCode <= 599
  ) {
    attributes['http.response.status_code'] = statusCode;
  }
  if (route) attributes['http.route'] = route;

  return {
    name: normalizeSpanName(span.name, method, route),
    kind: span.kind,
    spanContext: () => sanitizeSpanContext(span.spanContext()),
    parentSpanContext: span.parentSpanContext
      ? sanitizeSpanContext(span.parentSpanContext)
      : undefined,
    startTime: span.startTime,
    endTime: span.endTime,
    duration: span.duration,
    ended: span.ended,
    droppedAttributesCount: span.droppedAttributesCount,
    droppedEventsCount: span.droppedEventsCount,
    droppedLinksCount: span.droppedLinksCount,
    attributes,
    events: [],
    links: [],
    status: { code: span.status.code },
    resource: sanitizeResource(span.resource),
    instrumentationScope: { name: 'nutrilink-api' },
  };
}

function normalizeMethod(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;

  const method = value.toUpperCase();
  return HTTP_METHODS.has(method) ? method : 'OTHER';
}

function getNormalizedRoute(route: unknown, path: unknown): string | undefined {
  if (
    typeof route !== 'string' ||
    typeof path !== 'string' ||
    route === path ||
    !route.startsWith('/')
  ) {
    return undefined;
  }

  const segments = route.slice(1).split('/');
  const hasParameter = segments.some((segment) => segment.startsWith(':'));
  const isRouteTemplate = segments.every(
    (segment) =>
      /^:[A-Za-z][A-Za-z0-9_]*$/.test(segment) ||
      /^[A-Za-z0-9._~-]+$/.test(segment) ||
      segment === '*',
  );

  return hasParameter && isRouteTemplate ? route : undefined;
}

function normalizeSpanName(
  name: string,
  method: string | undefined,
  route: string | undefined,
): string {
  const safeMethod = method ?? 'OTHER';

  if (name.startsWith('pg.query')) return 'database.query';

  if (name === 'Root') {
    return route ? `${safeMethod} ${route}` : `HTTP ${safeMethod}`;
  }

  if (/^(GET|HEAD|POST|PUT|PATCH|DELETE|OPTIONS|CONNECT|TRACE)\s/.test(name)) {
    return route ? `${safeMethod} ${route}` : `HTTP ${safeMethod}`;
  }

  return ALLOWED_SPAN_NAMES.has(name) ? name : 'operation';
}

function sanitizeResource(resource: ReadableSpan['resource']) {
  const attributes: typeof resource.attributes = {};

  for (const key of RESOURCE_ATTRIBUTES) {
    const value = resource.attributes[key];
    if (typeof value === 'string') attributes[key] = value;
  }

  return resourceFromAttributes(attributes);
}

function sanitizeSpanContext(context: SpanContext): SpanContext {
  return {
    traceId: context.traceId,
    spanId: context.spanId,
    traceFlags: context.traceFlags,
  };
}
