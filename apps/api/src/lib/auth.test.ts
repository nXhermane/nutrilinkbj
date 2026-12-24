import { describe, expect, it, mock } from 'bun:test';

import { UserStatus } from '@nutrilink/database';
import { APIError } from 'better-auth';

import { SESSION_GUARD_MESSAGE, assertAccountActiveForSession } from './auth';

const userId = 'usr_test_0001';

function buildStatusFinder(result: { status: UserStatus } | null) {
  return mock((_lookupUserId: string) => Promise.resolve(result));
}

async function captureError(
  statusResult: { status: UserStatus } | null,
): Promise<unknown> {
  try {
    await assertAccountActiveForSession(
      userId,
      buildStatusFinder(statusResult),
    );
  } catch (error) {
    return error;
  }
  return null;
}

describe('assertAccountActiveForSession — garde de statut à la création de session (BR-006)', () => {
  it('laisse passer la création de session pour un compte ACTIVE', async () => {
    const finder = buildStatusFinder({ status: UserStatus.ACTIVE });

    expect(
      assertAccountActiveForSession(userId, finder),
    ).resolves.toBeUndefined();

    expect(finder).toHaveBeenCalledTimes(1);
    expect(finder.mock.calls[0]?.[0]).toBe(userId);
  });

  const refusedCases: [string, { status: UserStatus } | null][] = [
    ['INVITED', { status: UserStatus.INVITED }],
    ['SUSPENDED', { status: UserStatus.SUSPENDED }],
    ['REVOKED', { status: UserStatus.REVOKED }],
    ['compte inexistant', null],
  ];

  for (const [label, statusResult] of refusedCases) {
    it(`refuse la session pour un compte ${label} (401, message lisible en français)`, async () => {
      const error = await captureError(statusResult);

      expect(error).toBeInstanceOf(APIError);
      const apiError = error as APIError;
      expect(apiError.status).toBe('UNAUTHORIZED');
      expect(apiError.body).toEqual({
        message: "Compte inactif, suspendu ou en attente d'invitation.",
        code: 'FAILED_TO_CREATE_SESSION',
      });
    });
  }

  it('renvoie une erreur strictement identique quelle que soit la condition refusée (AC-005 : pas de révélation du statut)', async () => {
    const errors = await Promise.all(
      refusedCases.map(([, statusResult]) => captureError(statusResult)),
    );
    const bodies = errors.map((error) => {
      const apiError = error as APIError;
      return { status: apiError.status, body: apiError.body };
    });

    for (const entry of bodies) {
      expect(entry).toEqual(bodies[0]);
    }
    expect(SESSION_GUARD_MESSAGE).toBe(
      "Compte inactif, suspendu ou en attente d'invitation.",
    );
  });
});
