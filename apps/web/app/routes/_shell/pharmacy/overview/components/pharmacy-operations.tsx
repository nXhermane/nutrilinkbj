import { Button } from '@nutrilink/ui/components/button';
import { Spinner } from '@nutrilink/ui/components/spinner';
import { useQuery } from '@tanstack/react-query';
import { RefreshCw, Wallet } from 'lucide-react';
import { motion } from 'motion/react';
import { useNavigate } from 'react-router';

import { formatDate } from '~/lib/format';
import { EmptyState } from '~/routes/_shell/components/empty-state';
import { MoneyFCFA } from '~/routes/_shell/components/money-fcfa';

import { PaymentStatusBadge } from '../../components/pharmacy-status-badge';
import { useIsApproved } from '../../hooks/use-is-approved';
import { pharmacyHistoryOptions } from '../pharmacy-overview.queries';

export function PharmacyOperations() {
  const isApproved = useIsApproved();
  const navigate = useNavigate();
  const { data, isError, isLoading, refetch } = useQuery({
    ...pharmacyHistoryOptions.list(),
    enabled: isApproved,
  });
  const pharmacyOperations = data?.items;
  return (
    <section aria-labelledby="last-ops-title" className="mt-8">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 id="last-ops-title" className="text-base font-semibold md:text-lg">
          Dernières opérations
        </h2>
        <Button
          variant="ghost"
          type="button"
          onClick={() => navigate('/pharmacy/history')}
          className="h-9 rounded-md px-2 text-xs font-medium text-primary underline-offset-4 hover:underline"
        >
          Voir l’historique complet
        </Button>
      </div>
      {isLoading && (
        <EmptyState
          iconComponent={<Spinner />}
          title={'Chargement des dernières opérations...'}
        />
      )}
      {!isLoading && isError && (
        <EmptyState
          icon={Wallet}
          title={'Impossible de charger les dernières opérations'}
          description="Une erreur est survenue lors du chargement. Vérifiez votre connexion et réessayez."
          action={
            <Button
              variant="outline"
              className="gap-2"
              onClick={() => refetch()}
            >
              <RefreshCw className="size-4" aria-hidden />
              Réessayer
            </Button>
          }
        />
      )}

      {!isLoading &&
        !isError &&
        (!pharmacyOperations || pharmacyOperations.length === 0) && (
          <EmptyState
            icon={Wallet}
            title="Aucune opération"
            description="Les impressions effectuées au comptoir apparaîtront ici."
            className="py-8"
          />
        )}
      {pharmacyOperations && pharmacyOperations.length > 0 && (
        <ul className="space-y-2.5">
          {pharmacyOperations.map((operation, i) => (
            <motion.li
              key={operation.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.04, duration: 0.25 }}
            >
              <button
                type="button"
                onClick={() => navigate('/pharmacy/history')}
                className="flex w-full flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4 text-left shadow-sm transition-shadow hover:shadow-md"
              >
                <span className="flex items-center gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300">
                    <Wallet className="size-4" aria-hidden />
                  </span>
                  <span className="min-w-0">
                    <span className="block font-mono text-sm font-semibold">
                      Plan {operation.planNumber}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      Mission {operation.missionNumber} · Copie{' '}
                      {operation.copyNumber} ·{' '}
                      {operation.deliveredToPatient
                        ? 'remise au patient'
                        : 'en attente de remise'}
                      {' · '}
                      {formatDate(operation.createdAt)}
                    </span>
                  </span>
                </span>
                {operation.payment ? (
                  <span className="flex items-center gap-3">
                    <PaymentStatusBadge status={operation.payment.status} />
                    <MoneyFCFA
                      amount={operation.payment.totalAmount}
                      size="sm"
                    />
                  </span>
                ) : (
                  <span className="text-sm text-muted-foreground">
                    Aucun paiement associé
                  </span>
                )}
              </button>
            </motion.li>
          ))}
        </ul>
      )}
    </section>
  );
}
