import { describe, expect, it } from 'bun:test';

import { isDatabaseAvailable } from './db-availability';

const databaseAvailable = await isDatabaseAvailable();
const describeDatabase = databaseAvailable ? describe : describe.skip;
const apiRoot = new URL('../..', import.meta.url).pathname;

const tracingScript = `
const spans = [];
const exporter = {
  export(batch, callback) {
    spans.push(...batch);
    callback({ code: 0 });
  },
  async shutdown() {},
};
const { BatchSpanProcessor, NodeTracerProvider } = await import('@opentelemetry/sdk-trace-node');
const provider = new NodeTracerProvider({
  spanProcessors: [
    new BatchSpanProcessor(
      (await import('./src/lib/privacy-filtering-span-exporter.ts'))
        .createPrivacyFilteringTraceExporter(exporter),
    ),
  ],
});
provider.register();

const { context, trace } = await import('@opentelemetry/api');
const parent = trace.getTracer('postgres-tracing-test').startSpan('HTTP GET /test');
const parentSpanId = parent.spanContext().spanId;
const { createDb } = await import('@nutrilink/database');
const db = createDb({ url: process.env.TEST_DATABASE_URL });

await context.with(trace.setSpan(context.active(), parent), () =>
  db.orm.public.User.where({ id: 'otel-tracing-fake-user' }).first(),
);
const { RecipientType, SplitStatus } = await import('@nutrilink/database');
await context.with(trace.setSpan(context.active(), parent), async () => {
  try {
    await db.orm.public.RevenueSplit.create({
      id: 'split_otel_fake-error',
      paymentId: 'pay_otel_fake-missing-parent',
      recipientType: RecipientType.EXECUTOR,
      recipientId: 'user_otel_fake-recipient',
      amount: 1,
      status: SplitStatus.DUE,
      paidAt: null,
      transferReference: null,
      processedById: null,
      createdAt: Temporal.Instant.fromEpochMilliseconds(Date.now()),
    });
  } catch {}
});
parent.end();

await db.close();
await provider.forceFlush();
await provider.shutdown();

console.log(
  JSON.stringify({
    parentSpanId,
    spans: spans.map((span) => ({
      name: span.name,
      parentSpanId: span.parentSpanContext?.spanId,
      attributes: span.attributes,
      status: span.status,
      events: span.events,
      links: span.links,
    })),
  }),
);
`;

describeDatabase('PostgreSQL Prisma OpenTelemetry instrumentation', () => {
  it('crée un span enfant Prisma/pg et supprime le SQL et ses valeurs avant export', async () => {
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
    const result = JSON.parse(stdout.trim()) as {
      parentSpanId: string;
      spans: Array<{
        name: string;
        parentSpanId?: string;
        attributes: Record<string, unknown>;
        status: { code: number; message?: string };
        events: unknown[];
        links: unknown[];
      }>;
    };
    const databaseQuerySpans = result.spans.filter(
      (span) => span.name === 'database.query',
    );
    const failedDatabaseQuerySpan = databaseQuerySpans.find(
      (span) => span.status.code === 2,
    );

    expect(databaseQuerySpans.length).toBeGreaterThan(0);
    expect(failedDatabaseQuerySpan?.parentSpanId).toBe(result.parentSpanId);
    expect(JSON.stringify(result.spans)).not.toContain(
      'otel-tracing-fake-user',
    );
    expect(JSON.stringify(result.spans)).not.toContain('otel_fake');
    expect(JSON.stringify(result.spans)).not.toContain('SELECT');
    expect(JSON.stringify(result.spans)).not.toContain('INSERT');
    expect(failedDatabaseQuerySpan?.attributes).toEqual({});
    expect(failedDatabaseQuerySpan?.status).toEqual({ code: 2 });
    expect(failedDatabaseQuerySpan?.events).toEqual([]);
    expect(failedDatabaseQuerySpan?.links).toEqual([]);
  }, 15_000);
});
