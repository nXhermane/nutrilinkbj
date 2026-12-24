import type { Env } from './env';

export function getAxiomTraceExporterOptions(
  configuration: Pick<
    Env,
    'AXIOM_TOKEN' | 'AXIOM_DATASET' | 'AXIOM_TRACES_DATASET' | 'AXIOM_EDGE'
  >,
) {
  const { AXIOM_TOKEN, AXIOM_DATASET, AXIOM_TRACES_DATASET, AXIOM_EDGE } =
    configuration;

  if (!AXIOM_TOKEN || !AXIOM_DATASET || !AXIOM_TRACES_DATASET || !AXIOM_EDGE) {
    return undefined;
  }

  return {
    url: `https://${AXIOM_EDGE}/v1/traces`,
    headers: {
      Authorization: `Bearer ${AXIOM_TOKEN}`,
      'X-Axiom-Dataset': AXIOM_TRACES_DATASET,
    },
  };
}
