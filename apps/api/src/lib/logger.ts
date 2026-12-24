import { AsyncLocalStorage } from 'node:async_hooks';

import {
  configure,
  getConsoleSink,
  getLogger,
  jsonLinesFormatter,
  Sink,
} from '@logtape/logtape';
import { getPrettyFormatter } from '@logtape/pretty';

import { getAxiomSink } from './axiom-sink';
import { env } from './env';

const isProd = env.NODE_ENV === 'production';
const level = isProd ? 'info' : 'debug';

const sinks: Record<string, Sink> = {
  console: getConsoleSink({
    formatter: isProd
      ? jsonLinesFormatter
      : getPrettyFormatter({ properties: true }),
  }),
};

const activeSinks = ['console'];

if (env.AXIOM_TOKEN && env.AXIOM_DATASET && env.AXIOM_EDGE) {
  sinks.axiom = getAxiomSink({
    token: env.AXIOM_TOKEN,
    dataset: env.AXIOM_DATASET,
    edge: env.AXIOM_EDGE,
  });
  activeSinks.push('axiom');
}

await configure({
  contextLocalStorage: new AsyncLocalStorage(),
  sinks,
  loggers: [
    {
      category: ['logtape', 'meta'],
      lowestLevel: 'error',
      sinks: ['console'],
    },
    {
      category: ['elysia'],
      lowestLevel: level,
      sinks: activeSinks,
    },
    {
      category: ['app'],
      lowestLevel: level,
      sinks: activeSinks,
    },
  ],
});

export const logger = getLogger(['app']);
export type AppLogger = typeof logger;
