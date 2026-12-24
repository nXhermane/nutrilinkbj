import { ApplicationStatus } from '@nutrilink/database/enums';
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from '@nutrilink/ui/components/avatar';
import { Button } from '@nutrilink/ui/components/button';
import { Star, UserRound } from 'lucide-react';

import { formatDate, formatFcfa } from '~/lib/format';
import { APPLICATION_STATUS_META } from '~/lib/ui-meta';
import { StatusBadge } from '~/routes/_shell/components/status-badge';

import type { fetchMissionApplications } from '../missions.queries';

export type MissionApplication = Awaited<
  ReturnType<typeof fetchMissionApplications>
>['items'][number];

type ApplicationNutritionist = MissionApplication['nutritionist'];

export function ApplicationNutritionistSummary({
  nutritionist,
  showBiography = false,
}: {
  nutritionist: ApplicationNutritionist;
  showBiography?: boolean;
}) {
  const displayName = `${nutritionist.firstName} ${nutritionist.lastName}`;

  return (
    <div className="min-w-0 flex-1">
      <div className="flex min-w-0 items-center gap-3">
        <Avatar className="size-12 shrink-0 border border-border">
          {nutritionist.image && (
            <AvatarImage
              src={nutritionist.image}
              alt={`Photo de profil de ${displayName}`}
            />
          )}
          <AvatarFallback className="bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200">
            <UserRound className="size-5" aria-hidden />
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0 space-y-1">
          <h3 className="truncate font-semibold text-foreground">
            {displayName}
          </h3>
          <p className="text-sm text-muted-foreground">
            {nutritionist.totalExecutedMissions} mission
            {nutritionist.totalExecutedMissions === 1 ? '' : 's'} réalisée
            {nutritionist.totalExecutedMissions === 1 ? '' : 's'}
          </p>
        </div>
      </div>
      {showBiography && nutritionist.biography && (
        <details className="mt-3 border-t pt-3">
          <summary className="cursor-pointer text-sm font-medium text-emerald-700 underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 dark:text-emerald-300">
            Voir la présentation professionnelle
          </summary>
          <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-muted-foreground [overflow-wrap:anywhere]">
            {nutritionist.biography}
          </p>
        </details>
      )}
    </div>
  );
}

export function MissionApplicationCard({
  application,
  onSelect,
  isSelecting,
}: {
  application: MissionApplication;
  onSelect: (applicationId: string) => void;
  isSelecting: boolean;
}) {
  const status = APPLICATION_STATUS_META[application.status];

  return (
    <li className="rounded-xl border bg-card p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <ApplicationNutritionistSummary
          nutritionist={application.nutritionist}
          showBiography
        />
        <StatusBadge label={status.label} tone={status.tone} dot={false} />
      </div>
      <div className="mt-4 grid gap-2 sm:grid-cols-3">
        <div className="rounded-lg border bg-muted/30 px-3 py-2.5">
          <p className="text-xs text-muted-foreground">Tarif proposé</p>
          <p className="mt-1 font-semibold text-foreground">
            {formatFcfa(application.proposedPrice)}
          </p>
        </div>
        <div className="rounded-lg border bg-muted/30 px-3 py-2.5">
          <p className="text-xs text-muted-foreground">Note</p>
          <p className="mt-1 flex items-center gap-1.5 font-medium text-foreground">
            <Star
              className="size-4 fill-amber-400 text-amber-500"
              aria-hidden
            />
            {application.ratingSnapshot.toFixed(1)}
          </p>
        </div>
        <div className="rounded-lg border bg-muted/30 px-3 py-2.5">
          <p className="text-xs text-muted-foreground">Candidature reçue le</p>
          <p className="mt-1 font-medium text-foreground">
            {formatDate(application.createdAt)}
          </p>
        </div>
      </div>
      {application.coverNote && (
        <details className="mt-3 rounded-lg bg-muted/40 px-3 py-2.5">
          <summary className="cursor-pointer text-sm font-medium text-foreground underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
            Lire la note de candidature
          </summary>
          <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-muted-foreground [overflow-wrap:anywhere]">
            {application.coverNote}
          </p>
        </details>
      )}
      {application.status === ApplicationStatus.SUBMITTED && (
        <div className="mt-4 flex justify-end border-t pt-4">
          <Button
            className="min-h-11 w-full sm:w-auto"
            disabled={isSelecting}
            onClick={() => onSelect(application.id)}
          >
            Choisir ce candidat
          </Button>
        </div>
      )}
    </li>
  );
}
