import { Banknote, ClipboardList, Gavel, Users } from 'lucide-react';

import { MoneyFCFA } from '~/routes/_shell/components/money-fcfa';
import { StatCard } from '~/routes/_shell/components/stat-card';

type KpiCardsProps = {
  platformFee?: number;
  missions?: number;
  newAccounts?: number;
  newDisputes?: number;
  previousPlatformFee?: number;
  activeAccounts?: number;
  openMissions?: number;
  unhandledDisputes?: number;
};

const loadingValue = (
  <span className="text-muted-foreground" aria-label="Chargement">
    —
  </span>
);

function formatDeltaHint(
  platformFee: number | undefined,
  previousPlatformFee: number | undefined,
): string | undefined {
  if (platformFee === undefined || previousPlatformFee === undefined) {
    return undefined;
  }
  if (previousPlatformFee === 0) return 'pas de référence comparable';

  const delta = Math.round(
    ((platformFee - previousPlatformFee) / previousPlatformFee) * 100,
  );
  return `${delta >= 0 ? '+' : ''}${delta} % vs période précédente`;
}

export function KpiCards({
  platformFee,
  missions,
  newAccounts,
  newDisputes,
  previousPlatformFee,
  activeAccounts,
  openMissions,
  unhandledDisputes,
}: KpiCardsProps) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard
        icon={Banknote}
        label="Encaissé sur la période"
        value={
          platformFee === undefined ? (
            loadingValue
          ) : (
            <MoneyFCFA amount={platformFee} size="md" />
          )
        }
        hint={formatDeltaHint(platformFee, previousPlatformFee)}
        tone="positive"
      />
      <StatCard
        icon={ClipboardList}
        label="Missions créées"
        value={
          <span className="font-mono tabular-nums">
            {missions ?? loadingValue}
          </span>
        }
        hint={
          openMissions === undefined
            ? undefined
            : `${openMissions} ouvertes à l'instant`
        }
      />
      <StatCard
        icon={Users}
        label="Nouveaux comptes"
        value={
          <span className="font-mono tabular-nums">
            {newAccounts ?? loadingValue}
          </span>
        }
        hint={
          activeAccounts === undefined
            ? undefined
            : `${activeAccounts} comptes actifs au total`
        }
      />
      <StatCard
        icon={Gavel}
        label="Litiges ouverts sur la période"
        value={
          <span className="font-mono tabular-nums">
            {newDisputes ?? loadingValue}
          </span>
        }
        hint={
          unhandledDisputes === undefined
            ? undefined
            : `${unhandledDisputes} restent à instruire`
        }
        tone={
          unhandledDisputes !== undefined && unhandledDisputes > 0
            ? 'accent'
            : 'default'
        }
      />
    </div>
  );
}
