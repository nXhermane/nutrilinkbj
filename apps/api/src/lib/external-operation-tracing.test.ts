import { describe, expect, it } from 'bun:test';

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
const { NodeTracerProvider, SimpleSpanProcessor } = await import('@opentelemetry/sdk-trace-node');
const provider = new NodeTracerProvider({
  spanProcessors: [new SimpleSpanProcessor(exporter)],
});
provider.register();

const { context, trace } = await import('@opentelemetry/api');
const { recordExternalOperation } = await import('./src/lib/external-operation-tracing.ts');
const parent = trace.getTracer('external-operation-test').startSpan('HTTP GET /test');
const parentSpanId = parent.spanContext().spanId;
const parentContext = trace.setSpan(context.active(), parent);

const mailResult = await context.with(parentContext, () =>
  recordExternalOperation(
    'external.mailer.send',
    async () => ({ ok: false, error: 'fake-provider-error-recipient@example.test' }),
    (result) => !result.ok,
  ),
);

try {
  await context.with(parentContext, () =>
    recordExternalOperation('external.storage.put', async () => {
      throw new Error('fake-object-key-and-secret');
    }),
  );
} catch {}

await context.with(parentContext, () =>
  Promise.all([
    recordExternalOperation('external.storage.get', async () =>
      'fake-object-key',
    ),
    recordExternalOperation('external.storage.head', async () => ({
      key: 'fake-object-key',
    })),
    recordExternalOperation('external.storage.delete', async () => undefined),
  ]),
);

const unparentedResult = await recordExternalOperation(
  'external.storage.get',
  async () => 'fake-object-key',
);
parent.end();
await provider.forceFlush();
await provider.shutdown();

console.log(
  JSON.stringify({
    parentSpanId,
    mailResultOk: mailResult.ok,
    unparentedResult,
    spans: spans.map((span) => ({
      name: span.name,
      parentSpanId: span.parentSpanContext?.spanId,
      attributes: span.attributes,
      status: span.status,
      events: span.events,
    })),
  }),
);
`;

describe('traces des opérations externes', () => {
  it('crée des spans enfants filtrés et ignore les opérations sans parent', async () => {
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
      mailResultOk: boolean;
      unparentedResult: string;
      spans: Array<{
        name: string;
        parentSpanId?: string;
        attributes: Record<string, unknown>;
        status: { code: number; message?: string };
        events: unknown[];
      }>;
    };
    const mailSpan = result.spans.find(
      (span) => span.name === 'external.mailer.send',
    );
    const storageSpan = result.spans.find(
      (span) => span.name === 'external.storage.put',
    );
    const externalSpans = result.spans.filter((span) =>
      span.name.startsWith('external.'),
    );
    const exportedSpans = JSON.stringify(result.spans);

    expect(result.mailResultOk).toBe(false);
    expect(result.unparentedResult).toBe('fake-object-key');
    expect(mailSpan?.parentSpanId).toBe(result.parentSpanId);
    expect(mailSpan?.status).toEqual({ code: 2 });
    expect(mailSpan?.attributes).toEqual({});
    expect(storageSpan?.parentSpanId).toBe(result.parentSpanId);
    expect(storageSpan?.status).toEqual({ code: 2 });
    expect(storageSpan?.attributes).toEqual({});
    expect(storageSpan?.events).toEqual([]);
    expect(externalSpans.map((span) => span.name).sort()).toEqual([
      'external.mailer.send',
      'external.storage.delete',
      'external.storage.get',
      'external.storage.head',
      'external.storage.put',
    ]);
    expect(
      externalSpans.every((span) => span.parentSpanId === result.parentSpanId),
    ).toBe(true);
    const successfulStorageSpans = externalSpans.filter(
      (span) =>
        span.name !== 'external.mailer.send' &&
        span.name !== 'external.storage.put',
    );
    expect(successfulStorageSpans).toHaveLength(3);
    expect(
      successfulStorageSpans.every(
        (span) =>
          span.status.code === 0 && Object.keys(span.attributes).length === 0,
      ),
    ).toBe(true);
    expect(exportedSpans).not.toContain('fake-provider-error');
    expect(exportedSpans).not.toContain('fake-object-key');
    expect(exportedSpans).not.toContain('secret');
  }, 15_000);
});
