import { describe, expect, it } from 'bun:test';

import { SpanKind } from '@opentelemetry/api';
import type { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-proto';
import { resourceFromAttributes } from '@opentelemetry/resources';
import { BatchSpanProcessor } from '@opentelemetry/sdk-trace-node';

import { createPrivacyFilteringTraceExporter } from '../lib/privacy-filtering-span-exporter';
import { runShutdownActions } from '../lib/run-shutdown-actions';

type SpanBatch = Parameters<OTLPTraceExporter['export']>[0];
type ExportResultCallback = Parameters<OTLPTraceExporter['export']>[1];

const createSensitiveSpan = (): SpanBatch[number] =>
  ({
    name: 'GET /v1/patients/patient-fake-123',
    attributes: {
      'http.request.method': 'GET',
      'http.response.status_code': 500,
      'http.route': '/v1/patients/:patientId',
      'url.path': '/v1/patients/patient-fake-123',
      'url.full':
        'https://api.example.test/v1/patients/patient-fake-123?token=fake-secret',
      'url.query': 'token=fake-secret',
      'http.request.id': 'request-fake-123',
      'http.request.header.authorization': 'Bearer fake-token',
      'http.request.cookie': 'session=fake-cookie',
      'http.request.body': '{"patientName":"Fictional Person"}',
      'client.address': '203.0.113.20',
      'user_agent.original': 'Fictional browser',
      'error.type': 'Error',
    },
    events: [
      {
        name: 'exception',
        attributes: {
          'exception.message': 'Fictional patient data',
          'exception.stacktrace': 'Fictional stack trace',
        },
      },
    ],
    kind: SpanKind.SERVER,
    startTime: [1, 0],
    endTime: [2, 0],
    duration: [1, 0],
    ended: true,
    droppedAttributesCount: 0,
    droppedEventsCount: 0,
    droppedLinksCount: 0,
    links: [],
    status: { code: 2, message: 'Fictional patient data' },
    resource: resourceFromAttributes({
      'service.name': 'nutrilink-api',
      'host.name': 'instance-fake-123',
      'host.ip': '203.0.113.20',
    }),
    instrumentationScope: { name: 'Elysia' },
    spanContext: () => ({
      traceId: '0123456789abcdef0123456789abcdef',
      spanId: '0123456789abcdef',
      traceFlags: 1,
      traceState: { serialize: () => 'private=value' },
      internalContextState: 'must-not-be-exported',
    }),
    parentSpanContext: {
      traceId: 'abcdef0123456789abcdef0123456789',
      spanId: 'abcdef0123456789',
      traceFlags: 1,
      traceState: { serialize: () => 'private=value' },
      internalContextState: 'must-not-be-exported',
    },
    internalSdkState: 'must-not-be-exported',
  }) as unknown as SpanBatch[number];

describe('privacy-filtering trace exporter', () => {
  it('ne transmet que les attributs opérationnels normalisés et vide les spans au shutdown', async () => {
    let exportedSpans: SpanBatch = [];
    let exporterShutdown = false;

    const delegate = {
      export(spans: SpanBatch, callback: ExportResultCallback) {
        exportedSpans = spans;
        callback({ code: 0 } as Parameters<ExportResultCallback>[0]);
      },
      async shutdown() {
        exporterShutdown = true;
      },
    } as unknown as Pick<OTLPTraceExporter, 'export' | 'shutdown'>;

    const processor = new BatchSpanProcessor(
      createPrivacyFilteringTraceExporter(delegate),
      { scheduledDelayMillis: 60_000 },
    );
    processor.onEnd(createSensitiveSpan());

    await processor.shutdown();

    expect(exportedSpans).toHaveLength(1);
    expect(exportedSpans[0]?.name).toBe('GET /v1/patients/:patientId');
    expect(exportedSpans[0]?.attributes).toEqual({
      'http.request.method': 'GET',
      'http.response.status_code': 500,
      'http.route': '/v1/patients/:patientId',
    });
    expect(exportedSpans[0]?.events).toEqual([]);
    expect(exportedSpans[0]?.links).toEqual([]);
    expect(exportedSpans[0]?.status).toEqual({ code: 2 });
    expect(exportedSpans[0]?.resource.attributes).toEqual({
      'service.name': 'nutrilink-api',
    });
    expect(exportedSpans[0]?.instrumentationScope.name).toBe('nutrilink-api');
    expect(exportedSpans[0]?.spanContext().traceState).toBeUndefined();
    expect(exportedSpans[0]?.parentSpanContext?.traceState).toBeUndefined();
    expect(Object.keys(exportedSpans[0]?.spanContext() ?? {}).sort()).toEqual([
      'spanId',
      'traceFlags',
      'traceId',
    ]);
    expect(
      Object.keys(exportedSpans[0]?.parentSpanContext ?? {}).sort(),
    ).toEqual(['spanId', 'traceFlags', 'traceId']);
    expect(Object.keys(exportedSpans[0] ?? {}).sort()).toEqual(
      [
        'attributes',
        'droppedAttributesCount',
        'droppedEventsCount',
        'droppedLinksCount',
        'duration',
        'endTime',
        'ended',
        'events',
        'instrumentationScope',
        'kind',
        'links',
        'name',
        'parentSpanContext',
        'resource',
        'spanContext',
        'startTime',
        'status',
      ].sort(),
    );
    expect(exportedSpans[0]).not.toHaveProperty('internalSdkState');
    expect(exporterShutdown).toBe(true);
  });

  it('signale un échec si un span ne peut pas être assaini', () => {
    let callbackCalls = 0;
    let resultCode: number | undefined;
    let delegateCalled = false;
    const delegate = {
      export() {
        delegateCalled = true;
      },
      async shutdown() {},
    } as unknown as Pick<OTLPTraceExporter, 'export' | 'shutdown'>;
    const exporter = createPrivacyFilteringTraceExporter(delegate);
    const malformedSpan = Object.defineProperty(
      createSensitiveSpan(),
      'attributes',
      {
        get() {
          throw new Error('fake malformed span');
        },
      },
    ) as SpanBatch[number];

    expect(() =>
      exporter.export([malformedSpan], (result) => {
        callbackCalls += 1;
        resultCode = result.code;
      }),
    ).not.toThrow();

    expect(callbackCalls).toBe(1);
    expect(resultCode).toBe(1);
    expect(delegateCalled).toBe(false);
  });

  it('ne garde pas un chemin brut utilisé comme route de repli', () => {
    let exportedSpans: SpanBatch = [];
    const delegate = {
      export(spans: SpanBatch) {
        exportedSpans = spans;
      },
      async shutdown() {},
    } as unknown as Pick<OTLPTraceExporter, 'export' | 'shutdown'>;
    const exporter = createPrivacyFilteringTraceExporter(delegate);

    exporter.export(
      [
        {
          ...createSensitiveSpan(),
          name: 'POST /patients/private-record-123',
          attributes: {
            'http.request.method': 'POST',
            'http.route': '/patients/private-record-123',
            'url.path': '/patients/private-record-123',
          },
        } as SpanBatch[number],
      ],
      () => {},
    );

    expect(exportedSpans[0]?.name).toBe('HTTP POST');
    expect(exportedSpans[0]?.attributes).toEqual({
      'http.request.method': 'POST',
    });
  });

  it('ne bloque pas la fin du span si l’exporteur échoue', async () => {
    let exportAttempted = false;
    let databaseClosed = false;
    let logtapeDisposed = false;
    const errors: unknown[] = [];
    const delegate = {
      export(_spans: SpanBatch, callback: ExportResultCallback) {
        exportAttempted = true;
        callback({
          code: 1,
          error: new Error('Fake OTLP export failure'),
        } as Parameters<ExportResultCallback>[0]);
      },
      async shutdown() {},
    } as unknown as Pick<OTLPTraceExporter, 'export' | 'shutdown'>;
    const processor = new BatchSpanProcessor(
      createPrivacyFilteringTraceExporter(delegate),
      { scheduledDelayMillis: 60_000 },
    );

    expect(() => processor.onEnd(createSensitiveSpan())).not.toThrow();
    expect(exportAttempted).toBe(false);

    await runShutdownActions(
      [
        async () => processor.shutdown(),
        async () => {
          databaseClosed = true;
        },
        async () => {
          logtapeDisposed = true;
        },
      ],
      (error) => errors.push(error),
    );

    expect(exportAttempted).toBe(true);
    expect(databaseClosed).toBe(true);
    expect(logtapeDisposed).toBe(true);
    expect(errors).toHaveLength(1);
  });
});
