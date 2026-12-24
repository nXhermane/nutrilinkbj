import type {
  NutritionistProfileResponse,
  PublicMissionResponse,
} from '@nutrilink/api/schemas';
import { Badge } from '@nutrilink/ui/components/badge';
import { Button } from '@nutrilink/ui/components/button';
import { Clock, EyeOff, Handshake, ShieldAlert } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useState } from 'react';

import { formatRelative } from '~/lib/format';
import { CopyableRef } from '~/routes/_shell/components/copiable-ref';

import { ApplicationCountdown } from './application-countdown';
import { ApplyDialog } from './apply-dialog';

export function MarketplaceCard({
  mission,
  profile,
  profilePending,
  index,
}: {
  mission: PublicMissionResponse;
  profile: NutritionistProfileResponse | null;
  profilePending: boolean;
  index: number;
}) {
  const [applyOpen, setApplyOpen] = useState(false);
  const [applicationSent, setApplicationSent] = useState(false);
  const shouldReduceMotion = useReducedMotion();
  const hasApplied = mission.hasApplied || applicationSent;
  const canApply = Boolean(
    profile?.isVerified && profile.isAvailable && !profilePending,
  );

  return (
    <motion.li
      initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index, 5) * 0.06 }}
      className="flex flex-col overflow-hidden rounded-xl border bg-card shadow-sm"
    >
      <div className="flex items-start justify-between gap-3 border-b bg-linear-to-br from-emerald-950 to-emerald-900 px-4 py-3 text-emerald-50">
        <div>
          <CopyableRef
            label={mission.missionNumber}
            value={mission.missionNumber}
            className="font-mono text-xs text-emerald-200/70 hover:text-white"
          />
          <p className="text-sm font-semibold">Plan alimentaire à concevoir</p>
        </div>
        {mission.applicationsDeadline && (
          <div className="text-right">
            <p className="flex items-center justify-end gap-1 text-[10px] uppercase tracking-wider text-emerald-200/70">
              <Clock className="size-3" aria-hidden />
              clôture
            </p>
            <ApplicationCountdown targetIso={mission.applicationsDeadline} />
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-4 p-4">
        <div className="space-y-2 rounded-lg border bg-muted/30 p-3">
          <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <EyeOff className="size-3.5" aria-hidden />
            Compte rendu anonymisé
          </p>
          <div className="flex flex-wrap gap-2">
            <span className="relative">
              <span
                className="select-none rounded-full bg-muted px-2.5 py-1 text-xs text-foreground/70 blur-[2px]"
                aria-hidden
              >
                Âge · IMC · Allergies · Objectifs · Budget
              </span>
              <span className="sr-only">
                Détails cliniques masqués avant sélection
              </span>
            </span>
          </div>
          <p className="text-[11px] text-muted-foreground">
            Les informations cliniques détaillées sont accessibles uniquement
            après attribution de la mission.
          </p>
        </div>

        <dl className="grid grid-cols-2 gap-2 text-center text-xs">
          <div className="rounded-lg bg-muted/50 px-2 py-2">
            <dt className="text-muted-foreground">Livraison</dt>
            <dd className="mt-0.5 font-medium">
              {formatRelative(mission.submissionDeadline)}
            </dd>
          </div>
          <div className="rounded-lg bg-muted/50 px-2 py-2">
            <dt className="text-muted-foreground">Prescripteur</dt>
            <dd className="mt-0.5 flex items-center justify-center gap-1 font-medium">
              {`${mission.prescriber?.lastName} ${mission.prescriber?.firstName}`}
            </dd>
          </div>
        </dl>

        <div className="mt-auto flex items-center justify-end gap-3 border-t pt-3">
          {hasApplied ? (
            <Badge
              variant="outline"
              className="gap-1.5 border-emerald-300 bg-emerald-50 py-1.5 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
            >
              <Handshake className="size-3.5" aria-hidden />
              Candidature envoyée
            </Badge>
          ) : (
            <Button
              onClick={() => setApplyOpen(true)}
              disabled={!canApply}
              className="h-11 gap-2"
            >
              <Handshake className="size-4" aria-hidden />
              Candidater
            </Button>
          )}
        </div>

        {profile && !profile.isAvailable && (
          <p className="flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-400">
            <ShieldAlert className="size-3.5 shrink-0" aria-hidden />
            Indiquez-vous disponible sur votre profil pour candidater.
          </p>
        )}
      </div>

      <ApplyDialog
        mission={mission}
        profile={profile}
        open={applyOpen}
        onOpenChange={setApplyOpen}
        onApplied={() => setApplicationSent(true)}
      />
    </motion.li>
  );
}
