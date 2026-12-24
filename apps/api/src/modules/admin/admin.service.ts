import { db } from '../../lib/db';
import { ValidationError } from '../../lib/errors';
import { dateOnlyToEpochMs } from '../../utils/date-only-to-epochms';
import { MS_PAR_JOUR, utcDays } from '../../utils/utc-days';
import {
  countActiveProfessionalAccounts,
  countProfessionalAccountsCreatedInRange,
} from '../access/access.service';
import {
  countDisputesOpenedInRange,
  countDueSplits,
  countOpenDisputes,
  countUnhandledDisputes,
  listPlatformFeePaymentsInRange,
} from '../billing/billing.service';
import {
  countOpenMissions,
  listMissionsCreatedInRange,
} from '../missions/missions.service';
import { countPendingVerifications } from '../profiles/profiles.internal';
import {
  MAX_METRICS_PERIOD_DAYS,
  type AdminAlertsResponse,
  type AdminMetricsQuery,
  type AdminMetricsResponse,
} from './admin.types';

export async function getAdminMetrics(
  query: AdminMetricsQuery,
): Promise<AdminMetricsResponse> {
  const startMs = dateOnlyToEpochMs(query.start);
  const endMs = dateOnlyToEpochMs(query.end);
  if (startMs > endMs) {
    throw new ValidationError(
      'La date de début doit être antérieure ou égale à la date de fin',
    );
  }
  if ((endMs - startMs) / MS_PAR_JOUR + 1 > MAX_METRICS_PERIOD_DAYS) {
    throw new ValidationError('La période ne peut pas dépasser 90 jours');
  }

  const start = Temporal.Instant.fromEpochMilliseconds(startMs);
  const endExclusive = Temporal.Instant.fromEpochMilliseconds(
    endMs + MS_PAR_JOUR,
  );
  const dayCount = (endMs - startMs) / MS_PAR_JOUR + 1;
  const previousStart = Temporal.Instant.fromEpochMilliseconds(
    startMs - dayCount * MS_PAR_JOUR,
  );

  const [
    missionDates,
    platformFeePayments,
    newAccounts,
    newDisputes,
    activeAccounts,
    openMissions,
    previousPlatformFeePayments,
  ] = await Promise.all([
    listMissionsCreatedInRange(start, endExclusive),
    listPlatformFeePaymentsInRange(start, endExclusive),
    countProfessionalAccountsCreatedInRange(start, endExclusive),
    countDisputesOpenedInRange(start, endExclusive),
    countActiveProfessionalAccounts(),
    countOpenMissions(),
    listPlatformFeePaymentsInRange(previousStart, start),
  ]);

  const previousPlatformFee = previousPlatformFeePayments.reduce(
    (sum, payment) => sum + payment.amount,
    0,
  );

  const dailyByDate = new Map<
    string,
    { platformFee: number; missions: number }
  >();
  for (const date of utcDays(startMs, endMs)) {
    dailyByDate.set(date, { platformFee: 0, missions: 0 });
  }

  for (const createdAt of missionDates) {
    const bucket = dailyByDate.get(createdAt.toString().slice(0, 10));
    if (bucket) bucket.missions += 1;
  }
  for (const payment of platformFeePayments) {
    const bucket = dailyByDate.get(payment.paidAt.toString().slice(0, 10));
    if (bucket) bucket.platformFee += payment.amount;
  }

  const daily = [...dailyByDate].map(([date, values]) => ({
    date,
    platformFee: values.platformFee,
    missions: values.missions,
  }));
  const totals = daily.reduce(
    (acc, day) => ({
      platformFee: acc.platformFee + day.platformFee,
      missions: acc.missions + day.missions,
    }),
    { platformFee: 0, missions: 0 },
  );

  return {
    start: query.start,
    end: query.end,
    daily,
    totals: {
      ...totals,
      newAccounts,
      newDisputes,
      previousPlatformFee,
      activeAccounts,
      openMissions,
    },
  };
}

export async function getAdminAlerts(): Promise<AdminAlertsResponse> {
  const [pendingVerifications, dueSplits, openDisputes, unhandledDisputes] =
    await Promise.all([
      countPendingVerifications(db),
      countDueSplits(),
      countOpenDisputes(),
      countUnhandledDisputes(),
    ]);

  return { pendingVerifications, dueSplits, openDisputes, unhandledDisputes };
}
