import { PaymentStatus, type PaymentRow } from '@nutrilink/database';

import {
  QUERIES_LIMIT_DEFAULT,
  QUERIES_LIMIT_MAX,
  QUERIES_LIMIT_MIN,
} from '../../lib/constants';
import { db, type DbClient } from '../../lib/db';
import { decodeCursor, encodeCursor } from '../../utils/cursor';

export type BillingPaymentHistoryItem = Pick<
  PaymentRow,
  | 'id'
  | 'missionId'
  | 'totalAmount'
  | 'paymentMethod'
  | 'status'
  | 'receiptReference'
  | 'isReprint'
> & {
  missionNumber: string;
  paidAt: string | null;
  createdAt: string;
};

export type BillingPaymentHistoryQuery = {
  limit?: number;
  cursor?: string;
};

export async function listPharmacyPayments(
  pharmacyId: string,
  query: BillingPaymentHistoryQuery,
  client: DbClient = db,
): Promise<{
  items: BillingPaymentHistoryItem[];
  nextCursor: string | null;
  pagination: { limit: number; total: number };
}> {
  const limit = Math.min(
    Math.max(query.limit ?? QUERIES_LIMIT_DEFAULT, QUERIES_LIMIT_MIN),
    QUERIES_LIMIT_MAX,
  );
  const cursor = query.cursor ? decodeCursor(query.cursor) : null;
  const base = client.orm.public.Payment.where({ pharmacyId });
  const ordered = base
    .select(
      'id',
      'missionId',
      'totalAmount',
      'paymentMethod',
      'status',
      'receiptReference',
      'isReprint',
      'paidAt',
      'createdAt',
    )
    .orderBy([
      (payment) => payment.createdAt.desc(),
      (payment) => payment.id.desc(),
    ]);
  const paginated = cursor
    ? ordered.cursor({ createdAt: cursor.createdAt, id: cursor.id })
    : ordered;

  const [rows, totals] = await Promise.all([
    paginated
      .include('mission', (mission) => mission.select('missionNumber'))
      .limit(limit + 1)
      .all(),
    base.aggregate((payment) => ({ total: payment.count() })),
  ]);

  const pagedRows = rows.slice(0, limit);
  const last = pagedRows[pagedRows.length - 1];

  return {
    items: pagedRows.map((payment) => ({
      id: payment.id,
      missionId: payment.missionId,
      missionNumber: payment.mission?.missionNumber ?? '·',
      totalAmount: payment.totalAmount,
      paymentMethod: payment.paymentMethod,
      status: payment.status,
      receiptReference: payment.receiptReference,
      isReprint: payment.isReprint,
      paidAt: payment.paidAt?.toString() ?? null,
      createdAt: payment.createdAt.toString(),
    })),
    nextCursor:
      rows.length > limit && last
        ? encodeCursor({ createdAt: last.createdAt, id: last.id })
        : null,
    pagination: { limit, total: totals.total },
  };
}

export async function getPharmacyPaymentsTotal(
  pharmacyId: string,
  client: DbClient = db,
): Promise<number> {
  const aggregate = await client.orm.public.Payment.where({
    pharmacyId,
  })
    .where((p) => p.status.in([PaymentStatus.PAID, PaymentStatus.DISTRIBUTED]))
    .aggregate((payment) => ({ totalCollected: payment.sum('totalAmount') }));

  return aggregate.totalCollected ?? 0;
}
