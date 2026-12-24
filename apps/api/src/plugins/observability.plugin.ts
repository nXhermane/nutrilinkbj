import { opentelemetry } from '@elysia/opentelemetry';
import { serverTiming } from '@elysia/server-timing';
import { elysiaLogger } from '@logtape/elysia';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-proto';
import { resourceFromAttributes } from '@opentelemetry/resources';
import {
  AlwaysOffSampler,
  BatchSpanProcessor,
  NodeTracerProvider,
} from '@opentelemetry/sdk-trace-node';
import { Elysia } from 'elysia';

import { getAxiomTraceExporterOptions } from '../lib/axiom-trace-exporter';
import { env } from '../lib/env';
import { createPrivacyFilteringTraceExporter } from '../lib/privacy-filtering-span-exporter';
import { scrubQueryString } from '../utils/scrub-query-string';

type TraceExporter = Pick<OTLPTraceExporter, 'export' | 'shutdown'>;

export interface ObservabilityPluginOptions {
  traceExporter?: TraceExporter;
}

export function createObservabilityPlugin(
  options: ObservabilityPluginOptions = {},
) {
  const traceExporterOptions = options.traceExporter
    ? undefined
    : getAxiomTraceExporterOptions(env);
  const traceExporter =
    options.traceExporter ??
    (traceExporterOptions
      ? new OTLPTraceExporter(traceExporterOptions)
      : undefined);
  const spanProcessors = traceExporter
    ? [
        new BatchSpanProcessor(
          createPrivacyFilteringTraceExporter(traceExporter),
        ),
      ]
    : [];
  const traceProvider = new NodeTracerProvider({
    resource: resourceFromAttributes({ 'service.name': 'nutrilink-api' }),
    sampler: traceExporter ? undefined : new AlwaysOffSampler(),
    spanProcessors,
  });

  traceProvider.register();

  const plugin = new Elysia({ name: 'observability' })
    .use(
      opentelemetry({
        serviceName: 'nutrilink-api',
        spanProcessors: [],
      }),
    )
    .use(
      serverTiming({
        enabled: env.NODE_ENV !== 'production',
      }),
    )
    .use(
      elysiaLogger({
        skip: (ctx) => ctx.path === '/health',
        format: (ctx, responseTime) => {
          const appCtx = ctx as typeof ctx & {
            requestId?: string;
            ip?: string;
            userAgent?: string;
          };
          return {
            method: ctx.request.method,
            url: scrubQueryString(ctx.request.url),
            responseTime: Math.round(responseTime * 100) / 100,
            requestId:
              appCtx.requestId ?? String(ctx.set.headers['x-request-id'] ?? ''),
            ip: appCtx.ip,
            userAgent: appCtx.userAgent,
          };
        },
      }),
    );

  return {
    plugin,
    shutdown: () => traceProvider.shutdown(),
  };
}
