import type { MissionResponse } from '@nutrilink/api/schemas';
import { MissionStatus, MissionType } from '@nutrilink/database/enums';
import { Badge } from '@nutrilink/ui/components/badge';
import { Button } from '@nutrilink/ui/components/button';
import { ArrowLeft, Globe2, LockKeyhole } from 'lucide-react';
import { useNavigate } from 'react-router';

import { formatFcfa, formatProfileName } from '~/lib/format';
import { CopyableRef } from '~/routes/_shell/components/copiable-ref';
import { PageHeader } from '~/routes/_shell/components/page-header';
import { MissionStatusBadge } from '~/routes/_shell/components/status-badge';

import { MissionApplicationsPanel } from './mission-applications-panel';
import { MissionDetailSidebar } from './mission-detail-sidebar';
import { MissionFeedbackActions } from './mission-feedback-actions';
import { MissionMessaging } from './mission-messaging';
import { MissionPlanSection } from './mission-plan-section';
import { MissionReportSection } from './mission-report-section';
import {
  MISSION_DETAIL_ANCHORS,
  MissionWorkflowCard,
} from './mission-workflow-card';

export const MissionDetail = ({ mission }: { mission: MissionResponse }) => {
  const navigate = useNavigate();
  const isPrescriber = mission.patient !== null;
  const roleLabel = isPrescriber ? 'Prescripteur' : 'Exécutant';
  const canViewApplications =
    isPrescriber &&
    mission.type === MissionType.PUBLIC &&
    (mission.status === MissionStatus.OPEN ||
      mission.status === MissionStatus.APPLICATIONS_RECEIVED);

  return (
    <div className="space-y-6">
      <PageHeader
        back={
          <Button
            variant="ghost"
            size="sm"
            className="gap-2"
            onClick={() => navigate('/nutritionist/missions')}
          >
            <ArrowLeft className="size-4" aria-hidden />
            Retour aux missions
          </Button>
        }
        title={
          <span className="flex flex-wrap items-center gap-2">
            <CopyableRef
              className="font-mono text-3xl"
              label={mission.missionNumber}
              value={mission.missionNumber}
            />

            <MissionStatusBadge status={mission.status} />
            <Badge variant="outline" className="font-normal">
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
            </Badge>
            <Badge variant="secondary" className="font-normal">
              Vous : {roleLabel}
            </Badge>
          </span>
        }
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {isPrescriber && mission.patient && (
              <span>Patient {mission.patient.pseudonym}</span>
            )}
            {mission.prescriber && (
              <span>Prescrite par {formatProfileName(mission.prescriber)}</span>
            )}
            {mission.type !== MissionType.PRIVATE && mission.executor && (
              <span>Exécutée par {formatProfileName(mission.executor)}</span>
            )}
            {mission.fixedFee !== null && (
              <span className="font-mono font-semibold text-foreground">
                {formatFcfa(mission.fixedFee)}
              </span>
            )}
          </span>
        }
      />

      <div className="grid items-start gap-6 2xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-6">
          <MissionWorkflowCard mission={mission} isPrescriber={isPrescriber} />

          {canViewApplications &&
            mission.status === MissionStatus.APPLICATIONS_RECEIVED && (
              <div
                id={MISSION_DETAIL_ANCHORS.applications}
                className="scroll-mt-6"
              >
                <MissionApplicationsPanel missionId={mission.id} />
              </div>
            )}

          <div id={MISSION_DETAIL_ANCHORS.report} className="scroll-mt-6">
            <MissionReportSection
              mission={mission}
              isPrescriber={isPrescriber}
            />
          </div>

          {canViewApplications &&
            mission.status !== MissionStatus.APPLICATIONS_RECEIVED && (
              <div
                id={MISSION_DETAIL_ANCHORS.applications}
                className="scroll-mt-6"
              >
                <MissionApplicationsPanel missionId={mission.id} />
              </div>
            )}

          <div id={MISSION_DETAIL_ANCHORS.plan} className="scroll-mt-6">
            <MissionPlanSection mission={mission} isPrescriber={isPrescriber} />
          </div>

          <div id={MISSION_DETAIL_ANCHORS.feedback} className="scroll-mt-6">
            <MissionFeedbackActions
              mission={mission}
              isPrescriber={isPrescriber}
            />
          </div>
        </div>
        <MissionDetailSidebar
          mission={mission}
          isPrescriber={isPrescriber}
          roleLabel={roleLabel}
        />
      </div>

      {mission.type === MissionType.PUBLIC && mission.executor && (
        <MissionMessaging mission={mission} isPrescriber={isPrescriber} />
      )}
    </div>
  );
};
