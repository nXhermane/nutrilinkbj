import type { MissionResponse } from '@nutrilink/api/schemas';
import { MissionStatus } from '@nutrilink/database/enums';
import { Button } from '@nutrilink/ui/components/button';
import { toast } from '@nutrilink/ui/components/toast';
import { useQuery } from '@tanstack/react-query';
import { FileText } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';

import { getErrorMessage } from '~/lib/error';
import { useDocumentViewer } from '~/routes/_shell/components/document-viewer';
import { EmptyState } from '~/routes/_shell/components/empty-state';

import { fetchNutritionistReportAttachmentDocument } from '../../nutritionist.utils';
import { missionsQueryOptions } from '../missions.queries';
import { MissionReportDetails } from './mission-report-details';
import { MissionReportSelector } from './mission-report-selector';

export const MissionReportSection = ({
  mission,
  isPrescriber,
}: {
  mission: MissionResponse;
  isPrescriber: boolean;
}) => {
  const navigate = useNavigate();
  const { openDocument } = useDocumentViewer();
  const view = isPrescriber ? 'prescriber' : 'executor';
  const [selectorOpen, setSelectorOpen] = useState(false);
  const [openingAttachmentId, setOpeningAttachmentId] = useState<string | null>(
    null,
  );
  const canCreateReport =
    isPrescriber &&
    (mission.status === MissionStatus.OPEN ||
      mission.status === MissionStatus.APPLICATIONS_RECEIVED ||
      mission.status === MissionStatus.AWAITING_REPORT) &&
    Boolean(mission.patientId);
  const query = useQuery({
    ...missionsQueryOptions.report(mission.id, mission.reportId ?? '', view),
    enabled: Boolean(mission.reportId),
  });
  const createReport = () => {
    if (!mission.patientId) return;
    navigate(
      `/nutritionist/patients/${encodeURIComponent(mission.patientId)}/new-report?missionId=${encodeURIComponent(mission.id)}`,
    );
  };
  const handleOpenAttachment = async (
    reportId: string,
    attachmentId: string,
    fileName: string,
  ) => {
    setOpeningAttachmentId(attachmentId);
    try {
      const documentBlob = await fetchNutritionistReportAttachmentDocument(
        reportId,
        attachmentId,
      );
      openDocument({
        blob: documentBlob,
        fileName,
        mimeType: documentBlob.type,
      });
    } catch (error) {
      toast.add({
        type: 'error',
        title: 'Aperçu impossible',
        description: getErrorMessage(
          error,
          'La pièce jointe n’a pas pu être ouverte.',
        ),
      });
    } finally {
      setOpeningAttachmentId(null);
    }
  };

  return (
    <section aria-label="Compte rendu" className="space-y-2">
      <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
        <FileText className="size-4.5 text-emerald-600" aria-hidden />
        {isPrescriber ? 'Compte rendu' : 'Brief de la mission'}
      </h2>

      {!mission.reportId ? (
        <EmptyState
          icon={FileText}
          title="Aucun compte rendu associé"
          description={
            isPrescriber
              ? 'Le compte rendu associé à cette mission apparaîtra ici.'
              : 'Le brief anonymisé sera accessible après son association à la mission.'
          }
          action={
            canCreateReport ? (
              <div className="flex flex-wrap justify-center gap-2">
                <Button onClick={() => setSelectorOpen(true)}>
                  Choisir un compte rendu
                </Button>
                <Button variant="outline" onClick={createReport}>
                  Créer un compte rendu
                </Button>
              </div>
            ) : undefined
          }
          compact
        />
      ) : query.isPending ? (
        <div className="rounded-xl border bg-card p-5 text-sm text-muted-foreground">
          Chargement du compte rendu…
        </div>
      ) : query.isError ? (
        <EmptyState
          icon={FileText}
          title="Compte rendu indisponible"
          description={getErrorMessage(
            query.error,
            'Impossible de charger le compte rendu de cette mission.',
          )}
          action={
            <Button variant="outline" onClick={() => void query.refetch()}>
              Réessayer
            </Button>
          }
          compact
        />
      ) : query.data ? (
        <MissionReportDetails
          report={query.data}
          isPrescriber={isPrescriber}
          openingAttachmentId={openingAttachmentId}
          onOpenAttachment={(attachmentId, fileName) =>
            void handleOpenAttachment(query.data.id, attachmentId, fileName)
          }
        />
      ) : null}

      {canCreateReport && mission.patientId && (
        <MissionReportSelector
          missionId={mission.id}
          missionNumber={mission.missionNumber}
          patientId={mission.patientId}
          open={selectorOpen}
          onOpenChange={setSelectorOpen}
        />
      )}
    </section>
  );
};
