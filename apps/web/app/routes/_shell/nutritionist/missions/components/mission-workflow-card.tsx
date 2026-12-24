import type { MissionResponse } from '@nutrilink/api/schemas';
import { MissionStatus, MissionType } from '@nutrilink/database/enums';
import { Badge } from '@nutrilink/ui/components/badge';
import { Button } from '@nutrilink/ui/components/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardTitle,
} from '@nutrilink/ui/components/card';
import { cn } from '@nutrilink/ui/lib/utils';
import {
  ClipboardCheck,
  FileCheck2,
  FileText,
  Handshake,
  Info,
  Star,
  Upload,
} from 'lucide-react';

import { MISSION_STATUS_META } from '~/lib/ui-meta';

export const MISSION_DETAIL_ANCHORS = {
  applications: 'mission-detail-applications',
  feedback: 'mission-detail-feedback',
  plan: 'mission-detail-plan',
  report: 'mission-detail-report',
} as const;

type WorkflowAction = {
  description: string;
  icon: typeof ClipboardCheck;
  label: string;
  target: string;
  title: string;
};

type PassiveWorkflowState = {
  badge: string;
  description: string;
  title: string;
};

function getWorkflowAction(
  mission: MissionResponse,
  isPrescriber: boolean,
): WorkflowAction | null {
  const isSelfExecutor =
    isPrescriber &&
    mission.type === MissionType.PRIVATE &&
    mission.executorId === mission.prescriberId;
  const canWorkOnPlan = !isPrescriber || isSelfExecutor;

  if (isPrescriber && mission.status === MissionStatus.APPLICATIONS_RECEIVED) {
    return {
      description:
        'Comparez les profils et les tarifs proposés avant de retenir un exécutant.',
      icon: Handshake,
      label: 'Voir les candidatures',
      target: MISSION_DETAIL_ANCHORS.applications,
      title: 'Choisir un exécutant',
    };
  }

  if (
    isPrescriber &&
    (mission.status === MissionStatus.OPEN ||
      mission.status === MissionStatus.AWAITING_REPORT) &&
    !mission.reportId
  ) {
    return {
      description:
        'Préparez le compte rendu qui servira de brief pour la réalisation du plan alimentaire.',
      icon: FileText,
      label: 'Préparer le compte rendu',
      target: MISSION_DETAIL_ANCHORS.report,
      title: 'Associer un compte rendu',
    };
  }

  if (mission.status === MissionStatus.IN_PROGRESS && canWorkOnPlan) {
    return {
      description:
        'Le compte rendu est disponible. Déposez maintenant le plan alimentaire en PDF.',
      icon: Upload,
      label: 'Déposer le plan',
      target: MISSION_DETAIL_ANCHORS.plan,
      title: 'Réaliser le plan alimentaire',
    };
  }

  if (isPrescriber && mission.status === MissionStatus.PLAN_SUBMITTED) {
    return {
      description:
        'Consultez la version active du plan avant de la valider ou de demander une nouvelle version.',
      icon: FileCheck2,
      label: 'Examiner le plan',
      target: MISSION_DETAIL_ANCHORS.plan,
      title: 'Valider le plan alimentaire',
    };
  }

  if (
    isPrescriber &&
    mission.type === MissionType.PUBLIC &&
    (mission.status === MissionStatus.PLAN_VALIDATED ||
      mission.status === MissionStatus.AVAILABLE_IN_PHARMACY ||
      mission.status === MissionStatus.PICKED_UP) &&
    !mission.review
  ) {
    return {
      description:
        'Votre retour concerne la collaboration avec l’exécutant et peut être transmis dès maintenant.',
      icon: Star,
      label: 'Noter l’exécutant',
      target: MISSION_DETAIL_ANCHORS.feedback,
      title: 'Évaluer la collaboration',
    };
  }

  return null;
}

function getPassiveWorkflowState(
  mission: MissionResponse,
  isPrescriber: boolean,
): PassiveWorkflowState {
  if (mission.status === MissionStatus.PLAN_VALIDATED && mission.review) {
    return {
      badge: 'En attente du retrait',
      description:
        'Le plan est validé et votre évaluation est enregistrée. La prochaine étape est le retrait en officine.',
      title: 'Mission prête pour le retrait',
    };
  }

  if (mission.status === MissionStatus.AVAILABLE_IN_PHARMACY) {
    return {
      badge: 'Disponible en officine',
      description:
        'Le plan est disponible au comptoir. Le retrait se fera avec le code prévu pour cette mission.',
      title: 'Plan disponible',
    };
  }

  if (mission.status === MissionStatus.PICKED_UP) {
    return {
      badge: 'Mission terminée',
      description: 'Le retrait a été confirmé. L’historique reste accessible.',
      title: 'Mission terminée',
    };
  }

  if (mission.status === MissionStatus.OPEN) {
    return {
      badge: 'En attente de candidatures',
      description: MISSION_STATUS_META[mission.status].hint,
      title: 'Mission publiée',
    };
  }

  if (mission.status === MissionStatus.AWAITING_REPORT) {
    return {
      badge: 'En attente du prescripteur',
      description: isPrescriber
        ? MISSION_STATUS_META[mission.status].hint
        : 'Le compte rendu doit encore être associé avant le démarrage de la mission.',
      title: 'Compte rendu attendu',
    };
  }

  if (mission.status === MissionStatus.PLAN_SUBMITTED) {
    return {
      badge: 'En attente du prescripteur',
      description: isPrescriber
        ? MISSION_STATUS_META[mission.status].hint
        : 'Le plan a été transmis et sera examiné par le prescripteur.',
      title: 'Plan en validation',
    };
  }

  if (mission.status === MissionStatus.IN_PROGRESS) {
    return {
      badge: isPrescriber ? 'En attente de l’exécutant' : 'Suivi en cours',
      description: isPrescriber
        ? 'Le compte rendu est transmis. L’exécutant prépare le plan avant la date limite de soumission.'
        : MISSION_STATUS_META[mission.status].hint,
      title: isPrescriber ? 'Plan en préparation' : 'Mission en cours',
    };
  }

  return {
    badge: 'Suivi en cours',
    description: MISSION_STATUS_META[mission.status].hint,
    title: MISSION_STATUS_META[mission.status].label,
  };
}

export const MissionWorkflowCard = ({
  mission,
  isPrescriber,
}: {
  mission: MissionResponse;
  isPrescriber: boolean;
}) => {
  const action = getWorkflowAction(mission, isPrescriber);
  const passiveState = getPassiveWorkflowState(mission, isPrescriber);
  const isActionRequired = Boolean(action);
  const Icon =
    action?.icon ??
    (mission.status === MissionStatus.PLAN_VALIDATED ? ClipboardCheck : Info);

  const scrollToAction = () => {
    if (!action) return;
    document
      .getElementById(action.target)
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <Card
      aria-live="polite"
      className={cn(
        'overflow-hidden rounded-xl shadow-sm',
        isActionRequired
          ? 'w-full border-emerald-200/80 bg-emerald-50/70 dark:border-emerald-900/70 dark:bg-emerald-950/25'
          : 'w-full border-border/80 bg-card',
      )}
    >
      <CardContent
        className={cn(
          'flex gap-3',
          isActionRequired
            ? 'flex-col p-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4'
            : 'items-center px-3 py-2.5',
        )}
      >
        <div className="flex min-w-0 items-start gap-3">
          <span
            className={cn(
              'flex shrink-0 items-center justify-center rounded-lg',
              isActionRequired
                ? 'size-9 bg-emerald-600 text-white shadow-sm shadow-emerald-900/10'
                : 'size-8 border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300',
            )}
          >
            <Icon
              className={isActionRequired ? 'size-4.5' : 'size-4'}
              aria-hidden
            />
          </span>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle className="text-sm">
                {action?.title ?? passiveState.title}
              </CardTitle>
              <Badge
                variant="secondary"
                className="bg-background/80 text-xs font-normal"
              >
                {action ? 'Action requise' : passiveState.badge}
              </Badge>
            </div>
            <CardDescription className="max-w-[34rem] text-sm leading-5 text-foreground/70">
              {action?.description ?? passiveState.description}
            </CardDescription>
          </div>
        </div>
        {action && (
          <Button
            type="button"
            size="sm"
            className="min-h-10 w-full shrink-0 gap-2 sm:w-auto"
            onClick={scrollToAction}
          >
            {action.label}
            <span aria-hidden>→</span>
          </Button>
        )}
      </CardContent>
    </Card>
  );
};
