import { describe, expect, it } from 'bun:test';

const apiRoot = new URL('../..', import.meta.url).pathname;

const tracingScript = `
const spans = [];
const requestLogs = [];
const { configure } = await import('@logtape/logtape');
await configure({
  sinks: { test: (record) => requestLogs.push(record) },
  loggers: [{ category: ['elysia'], sinks: ['test'], lowestLevel: 'info' }],
});
const exporter = {
  export(batch, callback) {
    spans.push(...batch);
    callback({ code: 0 });
  },
  async shutdown() {},
};
const { createObservabilityPlugin } = await import('./src/plugins/observability.plugin.ts');
const observability = createObservabilityPlugin({ traceExporter: exporter });
const { Elysia } = await import('elysia');
const app = new Elysia()
  .use(observability.plugin)
  .get('/health', () => ({ status: 'ok' }))
  .post('/patients/:patientId', ({ set }) => {
    set.status = 418;
    return { accepted: true };
  });

const healthResponse = await app.handle(
  new Request('https://api.example.test/health'),
);
await healthResponse.text();
const response = await app.handle(
  new Request(
    'https://api.example.test/patients/fake-patient-123?token=fake-query-secret',
    {
      method: 'POST',
      headers: {
        authorization: 'Bearer fake-header-secret',
        cookie: 'session=fake-cookie-secret',
        'content-type': 'application/json',
        'user-agent': 'fake-sensitive-agent',
      },
      body: JSON.stringify({ patientName: 'Fictional Person' }),
    },
  ),
);
await response.text();
await observability.shutdown();

console.log(
  'OBSERVABILITY_RESULT:' +
    JSON.stringify({
      healthStatus: healthResponse.status,
      responseStatus: response.status,
      requestLogs: requestLogs.map((record) => ({
        message: record.message,
        properties: record.properties,
      })),
      spans: spans.map((span) => ({
        name: span.name,
        spanId: span.spanContext().spanId,
        parentSpanId: span.parentSpanContext?.spanId,
        attributes: span.attributes,
        status: span.status,
        events: span.events,
        links: span.links,
      })),
    }),
);
`;

describe('observabilityPlugin HTTP tracing', () => {
  it('exporte les spans du serveur assemblé avec route, statut et données assainies', async () => {
    const childEnv = { ...process.env };
    for (const key of Object.keys(childEnv)) {
      if (key.startsWith('AXIOM_')) delete childEnv[key];
    }

    const child = Bun.spawn([process.execPath, '-e', tracingScript], {
      cwd: apiRoot,
      env: childEnv,
      stderr: 'pipe',
      stdout: 'pipe',
    });
    const [stdout, stderr] = await Promise.all([
      new Response(child.stdout).text(),
      new Response(child.stderr).text(),
    ]);
    const exitCode = await child.exited;

    expect(exitCode, stderr).toBe(0);
    const resultMarker = 'OBSERVABILITY_RESULT:';
    const resultStart = stdout.lastIndexOf(resultMarker);
    const result = JSON.parse(
      stdout.slice(resultStart + resultMarker.length).trim(),
    ) as {
      healthStatus: number;
      responseStatus: number;
      requestLogs: Array<{ properties: Record<string, unknown> }>;
      spans: Array<{
        name: string;
        spanId: string;
        parentSpanId?: string;
        attributes: Record<string, unknown>;
        status: { code: number };
        events: unknown[];
        links: unknown[];
      }>;
    };
    const routeSpan = result.spans.find(
      (span) => span.attributes['http.route'] === '/patients/:patientId',
    );
    const exportedSpans = JSON.stringify(result.spans);

    expect(result.healthStatus).toBe(200);
    expect(result.responseStatus).toBe(418);
    expect(
      result.requestLogs.some((log) => log.properties.url === '/health'),
    ).toBe(false);
    expect(
      result.requestLogs.some(
        (log) => log.properties.url === '/patients/fake-patient-123',
      ),
    ).toBe(true);
    expect(routeSpan?.attributes['http.request.method']).toBe('POST');
    expect(routeSpan?.attributes['http.response.status_code']).toBe(418);
    expect(
      result.spans.some((span) =>
        result.spans.some((parent) => parent.spanId === span.parentSpanId),
      ),
    ).toBe(true);
    expect(exportedSpans).not.toContain('fake-patient-123');
    expect(exportedSpans).not.toContain('fake-query-secret');
    expect(exportedSpans).not.toContain('fake-header-secret');
    expect(exportedSpans).not.toContain('fake-cookie-secret');
    expect(exportedSpans).not.toContain('Fictional Person');
    expect(exportedSpans).not.toContain('fake-sensitive-agent');
    expect(result.spans.every((span) => span.events.length === 0)).toBe(true);
    expect(result.spans.every((span) => span.links.length === 0)).toBe(true);
  }, 15_000);
});
