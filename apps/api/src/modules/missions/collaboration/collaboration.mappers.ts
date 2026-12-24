import { MissionMessageRow, ReviewRow } from '@nutrilink/database';

import { iso, isoOrNull } from '../../../utils/dates';
import { MessageResponse, ReviewResponse } from './collaboration.types';

export function toMessageResponse(row: MissionMessageRow): MessageResponse {
  return {
    id: row.id,
    missionId: row.missionId,
    senderId: row.senderId,
    content: row.content,
    isRead: row.isRead,
    readAt: isoOrNull(row.readAt),
    createdAt: iso(row.createdAt),
  };
}

export function toReviewResponse(row: ReviewRow): ReviewResponse {
  return {
    id: row.id,
    missionId: row.missionId,
    prescriberId: row.prescriberId,
    executorId: row.executorId,
    overallRating: row.overallRating,
    accuracyRating: row.accuracyRating,
    budgetComplianceRating: row.budgetComplianceRating,
    clarityRating: row.clarityRating,
    deadlineRating: row.deadlineRating,
    comment: row.comment,
    status: row.status,
    createdAt: iso(row.createdAt),
  };
}
