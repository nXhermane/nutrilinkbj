import type { ReportDraftInput } from '@nutrilink/api/schemas';
import { ReportStatus } from '@nutrilink/database/enums';
import { Button } from '@nutrilink/ui/components/button';
import { toast } from '@nutrilink/ui/components/toast';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, FileText } from 'lucide-react';
import type { DefaultValues } from 'react-hook-form';
import { useNavigate, useParams } from 'react-router';

import { getErrorMessage } from '~/lib/error';
import { EmptyState } from '~/routes/_shell/components/empty-state';
import { PageHeader } from '~/routes/_shell/components/page-header';
import { useMissionDetailActions } from '~/routes/_shell/nutritionist/missions/hooks/use-mission-detail-actions';

import {
  ReportForm,
  type PendingReportAttachment,
} from '../components/report-form';
import { usePatient } from '../hooks/use-patient';
import type { Route } from './+types/edit-report';
import { editReportQueryOptions } from './edit-report.queries';
import { useReportActions } from './hooks/use-report-actions';

export function meta() {
  return [{ title: 'Modifier le compte rendu - NutriLink' }];
}

export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  const url = new URL(request.url);
  const missionId = url.searchParams.get('missionId');

  return { missionId };
}

export default function EditReportRoute({
  loaderData: { missionId },
}: Route.ComponentProps) {
  const { id, reportId } = useParams();
  const navigate = useNavigate();
  const patientId = id ?? '';
  const currentReportId = reportId ?? '';
  const { update, uploadAttachment, removeAttachment } = useReportActions();
  const missionActions = useMissionDetailActions();
  const reportQuery = useQuery(editReportQueryOptions.detail(currentReportId));
  const { overview, isPending, isError, errorMessage, refetch } =
    usePatient(patientId);

  const navigateToPatient = () =>
    navigate(`/nutritionist/patients/${encodeURIComponent(patientId)}`);
  const navigateToMission = () =>
    navigate(`/nutritionist/missions/${encodeURIComponent(missionId ?? '')}`);
  const navigateAfterSave = () =>
    missionId ? navigateToMission() : navigateToPatient();
  const backBtnLabel = missionId ? 'Retour à la mission' : 'Retour au patient';
  const backButton = (
    <Button
      variant="ghost"
      size="sm"
      className="gap-2"
      onClick={navigateAfterSave}
    >
      <ArrowLeft className="size-4" aria-hidden />
      {backBtnLabel}
    </Button>
  );

  if (isPending || reportQuery.isPending) {
    return (
      <div className="space-y-6">
        {backButton}
        <div className="rounded-xl border bg-card p-6 text-sm text-muted-foreground">
          Chargement du compte rendu…
        </div>
      </div>
    );
  }

  if (isError || !overview || reportQuery.isError || !reportQuery.data) {
    const description = isError
      ? (errorMessage ?? 'Impossible de charger cette fiche patient.')
      : getErrorMessage(
          reportQuery.error,
          'Impossible de charger ce compte rendu.',
        );

    return (
      <div>
        <PageHeader title="Modifier le compte rendu" back={backButton} />
        <EmptyState
          icon={FileText}
          title="Compte rendu introuvable"
          description={description}
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button
                variant="outline"
                onClick={() =>
                  void Promise.all([refetch(), reportQuery.refetch()])
                }
              >
                Réessayer
              </Button>
              <Button onClick={() => navigate('/nutritionist/patients')}>
                Voir mes patients
              </Button>
            </div>
          }
        />
      </div>
    );
  }

  const report = reportQuery.data;

  if (report.patientId !== patientId) {
    return (
      <div>
        <PageHeader title="Modifier le compte rendu" back={backButton} />
        <EmptyState
          icon={FileText}
          title="Compte rendu indisponible"
          description="Ce compte rendu ne correspond pas au patient demandé."
        />
      </div>
    );
  }

  if (report.status !== ReportStatus.DRAFT) {
    return (
      <div>
        <PageHeader title="Modifier le compte rendu" back={backButton} />
        <EmptyState
          icon={FileText}
          title="Modification indisponible"
          description="Seuls les comptes rendus en brouillon peuvent être modifiés."
        />
      </div>
    );
  }

  const initialValues: DefaultValues<ReportDraftInput> = {
    patientId: report.patientId,
    patientAge: report.patientAge,
    patientGender: report.patientGender,
    weightKg: report.weightKg,
    heightCm: report.heightCm,
    allergiesIntolerances: report.allergiesIntolerances,
    associatedPathologies: report.associatedPathologies,
    dietaryBudgetTier: report.dietaryBudgetTier,
    culturalRestrictions: report.culturalRestrictions ?? undefined,
    therapeuticObjectives: report.therapeuticObjectives,
    clinicalObservations: report.clinicalObservations,
    previousPlanIds: report.previousPlanIds,
  };

  const handleSubmit = (input: ReportDraftInput) => {
    update.mutate(
      { reportId: report.id, input },
      {
        onSuccess: () => {
          toast.add({
            type: 'success',
            title: 'Brouillon modifié',
            description: missionId
              ? 'Le brouillon est disponible depuis la mission.'
              : 'Le compte rendu a été mis à jour.',
          });
          navigateAfterSave();
        },
        onError: (error) => {
          toast.add({
            type: 'error',
            title: 'Modification impossible',
            description: getErrorMessage(
              error,
              'Le brouillon a peut-être changé de statut. Rechargez la fiche avant de réessayer.',
            ),
          });
        },
      },
    );
  };

  const handleSubmitAndAttach = async (input: ReportDraftInput) => {
    if (!missionId) return;

    try {
      await update.mutateAsync({ reportId: report.id, input });
    } catch (error) {
      toast.add({
        type: 'error',
        title: 'Modification impossible',
        description: getErrorMessage(
          error,
          'Le brouillon a peut-être changé de statut. Rechargez la fiche avant de réessayer.',
        ),
      });
      return;
    }

    try {
      await missionActions.submitReport.mutateAsync(report.id);
    } catch (error) {
      toast.add({
        type: 'error',
        title: 'Soumission impossible',
        description: `${getErrorMessage(error, 'Le brouillon n’a pas pu être soumis.')} Il reste accessible depuis la mission.`,
      });
      navigateToMission();
      return;
    }

    try {
      await missionActions.attachReport.mutateAsync({
        missionId,
        reportId: report.id,
      });
    } catch (error) {
      toast.add({
        type: 'error',
        title: 'Association impossible',
        description: `${getErrorMessage(error, 'Le compte rendu soumis n’a pas pu être associé.')} Il reste disponible dans la liste des comptes rendus de la mission.`,
      });
      navigateToMission();
      return;
    }

    toast.add({
      type: 'success',
      title: 'Compte rendu associé',
      description: 'Le compte rendu est maintenant verrouillé.',
    });
    navigateToMission();
  };

  const handleUploadAttachments = async (
    attachments: PendingReportAttachment[],
  ) => {
    const uploadedAttachmentIds: string[] = [];
    let uploadError: unknown;
    let hasUploadError = false;

    await attachments.reduce<Promise<void>>(
      (previousUpload, attachment) =>
        previousUpload.then(async () => {
          if (hasUploadError) return;

          try {
            await uploadAttachment.mutateAsync({
              patientId,
              reportId: report.id,
              file: attachment.file,
              isAnonymized: attachment.isAnonymized,
            });
            uploadedAttachmentIds.push(attachment.id);
          } catch (error) {
            uploadError = error;
            hasUploadError = true;
          }
        }),
      Promise.resolve(),
    );

    if (hasUploadError) {
      toast.add({
        type: 'error',
        title: 'Ajout impossible',
        description: getErrorMessage(
          uploadError,
          'Une pièce jointe n’a pas pu être ajoutée.',
        ),
      });
    } else {
      toast.add({
        type: 'success',
        title: 'Pièces jointes ajoutées',
        description: 'Les fichiers ont été associés au brouillon.',
      });
    }

    return uploadedAttachmentIds;
  };

  const handleDeleteAttachment = (attachmentId: string) => {
    removeAttachment.mutate(
      { patientId, reportId: report.id, attachmentId },
      {
        onSuccess: () =>
          toast.add({
            type: 'success',
            title: 'Pièce jointe supprimée',
          }),
        onError: (error) =>
          toast.add({
            type: 'error',
            title: 'Suppression impossible',
            description: getErrorMessage(
              error,
              'La pièce jointe n’a pas pu être supprimée.',
            ),
          }),
      },
    );
  };

  return (
    <ReportForm
      overview={overview}
      initialValues={initialValues}
      isSubmitting={
        update.isPending ||
        uploadAttachment.isPending ||
        removeAttachment.isPending ||
        missionActions.submitReport.isPending ||
        missionActions.attachReport.isPending
      }
      onSubmit={handleSubmit}
      onSubmitAndAttach={missionId ? handleSubmitAndAttach : undefined}
      attachments={report.attachments}
      onUploadAttachments={handleUploadAttachments}
      onDeleteAttachment={handleDeleteAttachment}
      onCancel={navigateAfterSave}
      title={
        missionId
          ? 'Modifier le compte rendu de la mission'
          : 'Modifier le compte rendu'
      }
      submitLabel="Enregistrer les modifications"
      attachSubmitLabel="Enregistrer et associer"
      backBtn={() => backButton}
    />
  );
}
