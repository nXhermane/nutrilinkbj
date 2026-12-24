import type { MissionListResponse } from '@nutrilink/api/schemas';
import { MissionStatus, MissionType } from '@nutrilink/database/enums';
import { cn } from '@nutrilink/ui/lib/utils';
import { Globe2, LockKeyhole } from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';
import { useNavigate } from 'react-router';

import { formatFcfa, formatProfileName, formatRelative } from '~/lib/format';
import { CountdownTimer } from '~/routes/_shell/components/countdown-timer';
import { Highlight } from '~/routes/_shell/components/highlight';
import { MissionStatusBadge } from '~/routes/_shell/components/status-badge';

import { DeadlineBadge } from '../../components/deadline-badge';
import { MiniStepper } from '../../components/mini-stepper';
import { PseudonymAvatar } from '../../components/pseudonym-avatar';

const closedMissionStatuses = new Set<MissionStatus>([
  MissionStatus.PICKED_UP,
  MissionStatus.CANCELLED,
  MissionStatus.EXPIRED,
]);

export const MissionCard = ({
  mission,
  index,
  query,
}: {
  mission: MissionListResponse['missions'][number];
  index: number;
  query: string;
}) => {
  const navigate = useNavigate();
  const patient = mission.patient;
  const prescriberProfile = mission.prescriber;
  const executorProfile = mission.executor;
  const [now] = useState(() => Date.now());
  const open =
    mission.applicationsDeadline &&
    new Date(mission.applicationsDeadline).getTime() > now;
  const closed = closedMissionStatuses.has(mission.status);

  return (
    <motion.li
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.05 }}
    >
      <button
        className={cn(
          'flex h-full w-full flex-col gap-3 rounded-xl border bg-card p-4 text-left shadow-sm transition-all',
          'hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-2 focus-visible:outline-primary',
        )}
        onClick={() =>
          navigate(`/nutritionist/missions/${encodeURIComponent(mission.id)}`)
        }
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <PseudonymAvatar name={patient?.pseudonym ?? '?'} size="sm" />
            <div>
              <p className="font-mono text-xs text-muted-foreground">
                <Highlight text={mission.missionNumber} query={query} />
              </p>
              <p className="text-sm font-semibold">
                Patient{' '}
                <Highlight text={patient?.pseudonym ?? '?'} query={query} />
              </p>
            </div>
          </div>
          <MissionStatusBadge status={mission.status} />
        </div>

        <MiniStepper
          status={mission.status}
          type={mission.type}
          showTerminal={false}
        />

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span className="flex flex-row items-center">
            {mission.type === MissionType.PUBLIC ? (
              <>
                <Globe2 className="mr-1 size-3.5" aria-hidden />
                Publique
              </>
            ) : (
              <>
                <LockKeyhole className="mr-1 size-3.5" aria-hidden />
                Privée
              </>
            )}
          </span>
          {prescriberProfile && (
            <span>
              Prescrite par {formatProfileName(prescriberProfile)}
              {mission.type !== MissionType.PRIVATE && executorProfile && (
                <> · Exécutée par {formatProfileName(executorProfile)}</>
              )}
            </span>
          )}
          {mission.fixedFee !== null && (
            <span className="font-mono font-semibold text-foreground">
              {formatFcfa(mission.fixedFee)}
            </span>
          )}
        </div>

        {open && mission.applicationsDeadline && (
          <div className="flex items-center justify-between rounded-lg bg-emerald-50 px-2.5 py-1.5 dark:bg-emerald-950/30">
            <span className="text-xs text-emerald-800 dark:text-emerald-300">
              Candidatures ouvertes
            </span>
            <CountdownTimer targetIso={mission.applicationsDeadline} />
          </div>
        )}
        {!open && mission.status === MissionStatus.OPEN && (
          <div className="text-xs text-muted-foreground">
            Candidatures clôturées{' '}
            {mission.applicationsDeadline
              ? formatRelative(mission.applicationsDeadline)
              : ''}
          </div>
        )}
        <DeadlineBadge
          iso={mission.submissionDeadline}
          label="Livraison attendue"
          muted={closed}
          className="mt-auto"
        />
      </button>
    </motion.li>
  );
};
