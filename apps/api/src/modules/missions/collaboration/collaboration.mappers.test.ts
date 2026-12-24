import { describe, expect, it } from 'bun:test';

import {
  ReviewStatus,
  type MissionMessageRow,
  type ReviewRow,
} from '@nutrilink/database';

import { toMessageResponse, toReviewResponse } from './collaboration.mappers';

const inst = (ms: number) => Temporal.Instant.fromEpochMilliseconds(ms);

const T0 = 1_730_000_000_000;

function rowMessage(
  overrides: Partial<MissionMessageRow> = {},
): MissionMessageRow {
  return {
    id: 'msg_1',
    missionId: 'mis_1',
    senderId: 'usr_prescripteur',
    content: 'Merci de prévoir un suivi hebdomadaire.',
    isRead: false,
    readAt: null,
    createdAt: inst(T0),
    ...overrides,
  } as unknown as MissionMessageRow;
}

function rowReview(overrides: Partial<ReviewRow> = {}): ReviewRow {
  return {
    id: 'rev_1',
    missionId: 'mis_1',
    prescriberId: 'nprof_prescripteur',
    executorId: 'nprof_executant',
    overallRating: 5,
    accuracyRating: 4,
    budgetComplianceRating: 4,
    clarityRating: 3,
    deadlineRating: 5,
    comment: 'Excellent suivi.',
    status: ReviewStatus.PUBLISHED,
    createdAt: inst(T0),
    ...overrides,
  } as unknown as ReviewRow;
}

describe('toMessageResponse', () => {
  it('expose l’auteur, le contenu et l’état de lecture', () => {
    const response = toMessageResponse(rowMessage());
    expect(response.missionId).toBe('mis_1');
    expect(response.senderId).toBe('usr_prescripteur');
    expect(response.content).toBe('Merci de prévoir un suivi hebdomadaire.');
    expect(response.isRead).toBe(false);
    expect(response.readAt).toBeNull();
    expect(response.createdAt).toBe(inst(T0).toString());
  });

  it('horodate la lecture quand elle a eu lieu', () => {
    const response = toMessageResponse(
      rowMessage({ isRead: true, readAt: inst(T0 + 5000) }),
    );
    expect(response.isRead).toBe(true);
    expect(response.readAt).toBe(inst(T0 + 5000).toString());
  });
});

describe('toReviewResponse', () => {
  it('restitue les cinq notes, le statut et le commentaire', () => {
    const response = toReviewResponse(rowReview());
    expect(response.overallRating).toBe(5);
    expect(response.accuracyRating).toBe(4);
    expect(response.budgetComplianceRating).toBe(4);
    expect(response.clarityRating).toBe(3);
    expect(response.deadlineRating).toBe(5);
    expect(response.status).toBe(ReviewStatus.PUBLISHED);
    expect(response.comment).toBe('Excellent suivi.');
    expect(response.createdAt).toBe(inst(T0).toString());
  });

  it('rend le commentaire nul quand il est absent', () => {
    const response = toReviewResponse(rowReview({ comment: null }));
    expect(response.comment).toBeNull();
  });
});
