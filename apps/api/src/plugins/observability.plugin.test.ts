import { describe, expect, it } from 'bun:test';

import { getAxiomTraceExporterOptions } from '../lib/axiom-trace-exporter';

describe('getAxiomTraceExporterOptions', () => {
  it('cible le dataset de traces Axiom avec le token partagé', () => {
    expect(
      getAxiomTraceExporterOptions({
        AXIOM_TOKEN: 'fake-axiom-token',
        AXIOM_DATASET: 'nutrilink-logs',
        AXIOM_TRACES_DATASET: 'nutrilink-traces',
        AXIOM_EDGE: 'eu-central-1.aws.edge.axiom.co',
      }),
    ).toEqual({
      url: 'https://eu-central-1.aws.edge.axiom.co/v1/traces',
      headers: {
        Authorization: 'Bearer fake-axiom-token',
        'X-Axiom-Dataset': 'nutrilink-traces',
      },
    });
  });

  it('n’active pas l’export quand le dataset de traces est absent', () => {
    expect(
      getAxiomTraceExporterOptions({
        AXIOM_TOKEN: 'fake-axiom-token',
        AXIOM_DATASET: 'nutrilink-logs',
        AXIOM_TRACES_DATASET: undefined,
        AXIOM_EDGE: 'eu-central-1.aws.edge.axiom.co',
      }),
    ).toBeUndefined();
  });

  it('n’active pas l’export quand le token est absent', () => {
    expect(
      getAxiomTraceExporterOptions({
        AXIOM_TOKEN: undefined,
        AXIOM_DATASET: 'nutrilink-logs',
        AXIOM_TRACES_DATASET: 'nutrilink-traces',
        AXIOM_EDGE: 'eu-central-1.aws.edge.axiom.co',
      }),
    ).toBeUndefined();
  });

  it('n’active pas l’export quand le domaine edge est absent', () => {
    expect(
      getAxiomTraceExporterOptions({
        AXIOM_TOKEN: 'fake-axiom-token',
        AXIOM_DATASET: 'nutrilink-logs',
        AXIOM_TRACES_DATASET: 'nutrilink-traces',
        AXIOM_EDGE: undefined,
      }),
    ).toBeUndefined();
  });
});
