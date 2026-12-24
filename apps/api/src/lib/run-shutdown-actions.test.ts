import { describe, expect, it } from 'bun:test';

import { runShutdownActions } from './run-shutdown-actions';

describe('runShutdownActions', () => {
  it('continue les fermetures restantes si une étape échoue', async () => {
    const actionsRun: string[] = [];
    const errors: unknown[] = [];

    await runShutdownActions(
      [
        async () => {
          actionsRun.push('app.stop');
        },
        async () => {
          actionsRun.push('traces.shutdown');
          throw new Error('Fake trace export failure');
        },
        async () => {
          actionsRun.push('db.close');
        },
        async () => {
          actionsRun.push('logtape.dispose');
        },
      ],
      (error) => errors.push(error),
    );

    expect(actionsRun).toEqual([
      'app.stop',
      'traces.shutdown',
      'db.close',
      'logtape.dispose',
    ]);
    expect(errors).toHaveLength(1);
  });

  it('continue les fermetures restantes si une étape reste bloquée', async () => {
    const actionsRun: string[] = [];
    const errors: unknown[] = [];

    await runShutdownActions(
      [
        async () => {
          actionsRun.push('traces.shutdown');
          await new Promise<never>(() => {});
        },
        async () => {
          actionsRun.push('db.close');
        },
        async () => {
          actionsRun.push('logtape.dispose');
        },
      ],
      (error) => errors.push(error),
      10,
    );

    expect(actionsRun).toEqual([
      'traces.shutdown',
      'db.close',
      'logtape.dispose',
    ]);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toBeInstanceOf(Error);
  }, 100);
});
