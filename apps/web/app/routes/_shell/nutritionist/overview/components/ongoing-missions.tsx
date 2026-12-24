import { Button } from '@nutrilink/ui/components/button';
import { Spinner } from '@nutrilink/ui/components/spinner';
import { useQuery } from '@tanstack/react-query';
import { ClipboardList, Plus } from 'lucide-react';
import { motion } from 'motion/react';
import { useNavigate } from 'react-router';

import { getErrorMessage } from '~/lib/error';
import { EmptyState } from '~/routes/_shell/components/empty-state';
import { MissionStatusBadge } from '~/routes/_shell/components/status-badge';

import { DeadlineBadge } from '../../components/deadline-badge';
import { MiniStepper } from '../../components/mini-stepper';
import { PseudonymAvatar } from '../../components/pseudonym-avatar';
import { ongoingMissionsQueryOptions } from '../nutritionist-overview.queries';

export function OngoingMissions({ isVerified }: { isVerified: boolean }) {
  const navigate = useNavigate();
  const { data, isPending, isError, error, refetch } = useQuery(
    ongoingMissionsQueryOptions,
  );

  const sortedMissions = data?.missions.toSorted(
    (a, b) =>
      new Date(a.submissionDeadline).getTime() -
      new Date(b.submissionDeadline).getTime(),
  );
  return (
    <section aria-labelledby="ongoing-title" className="lg:col-span-3">
      <h2
        id="ongoing-title"
        className="mb-3 text-base font-semibold md:text-lg"
      >
        Missions en cours
      </h2>
      <div className="px-0 py-2">
        {isPending && (
          <EmptyState
            iconComponent={<Spinner />}
            title={'Chargement des missions en cours…'}
          />
        )}

        {!isPending && isError && (
          <EmptyState
            title={getErrorMessage(
              error,
              'Impossible de charger les missions en cours.',
            )}
            action={
              <Button variant="outline" size="sm" onClick={() => refetch()}>
                Réessayer
              </Button>
            }
          />
        )}
        {!isPending && !isError && sortedMissions?.length === 0 && (
          <EmptyState
            icon={ClipboardList}
            title="Aucune mission en cours"
            description="Créez une mission pour un patient ou postulez sur la place de marché."
            className="py-10"
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button
                  className="h-11 gap-2"
                  disabled={!isVerified}
                  onClick={() => navigate('/nutritionist/missions/new')}
                >
                  <Plus className="size-4" aria-hidden />
                  Créer une mission
                </Button>
                <Button
                  variant="outline"
                  className="h-11 gap-2"
                  disabled={!isVerified}
                  onClick={() => navigate('/nutritionist/marketplace')}
                >
                  Voir la place de marché
                </Button>
              </div>
            }
          />
        )}
        <ul className="space-y-2.5">
          {sortedMissions &&
            sortedMissions.map((m, i) => (
              <motion.li
                key={m.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.04, duration: 0.25 }}
              >
                <div
                  onClick={() =>
                    navigate(
                      `/nutritionist/missions/${encodeURIComponent(m.id)}`,
                    )
                  }
                  className="w-full rounded-xl border bg-card p-4 text-left shadow-sm transition-shadow hover:shadow-md"
                >
                  <div className="flex items-start gap-3">
                    <PseudonymAvatar name={m.patient?.pseudonym ?? '??'} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-sm font-semibold">
                          {m.missionNumber}
                        </span>
                        <MissionStatusBadge status={m.status} />
                      </div>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                        <MiniStepper status={m.status} type={m.type} />
                        <DeadlineBadge
                          iso={m.submissionDeadline}
                          label="Échéance"
                          className="shrink-0"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </motion.li>
            ))}
        </ul>
      </div>
    </section>
  );
}
