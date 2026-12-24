import { Axiom } from '@axiomhq/js';
import type { LogRecord, Sink } from '@logtape/logtape';

export function getAxiomSink(options: {
  token: string;
  dataset: string;
  edge: string;
}): Sink & AsyncDisposable {
  const axiom = new Axiom({ token: options.token, edge: options.edge });

  const sink: Sink & AsyncDisposable = (record: LogRecord) => {
    const message = record.message
      .map((part, i) => (i % 2 === 1 ? JSON.stringify(part) : String(part)))
      .join('');

    axiom.ingest(options.dataset, [
      {
        _time: new Date(record.timestamp).toISOString(),
        level: record.level,
        category: record.category.join('.'),
        message,
        ...record.properties,
      },
    ]);
  };

  sink[Symbol.asyncDispose] = async () => {
    await axiom.flush();
  };

  return sink;
}
