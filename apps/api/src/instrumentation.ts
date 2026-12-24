import { PgInstrumentation } from '@opentelemetry/instrumentation-pg';

new PgInstrumentation({
  enhancedDatabaseReporting: false,
  requireParentSpan: true,
}).enable();
