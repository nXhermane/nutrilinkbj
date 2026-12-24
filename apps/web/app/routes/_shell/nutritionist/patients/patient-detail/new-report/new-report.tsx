import type { ReportDraftInput } from '@nutrilink/api/schemas';
import { Button } from '@nutrilink/ui/components/button';
import { toast } from '@nutrilink/ui/components/toast';
import { ArrowLeft, UserRound } from 'lucide-react';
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
import type { Route } from './+types/new-report';
import { useReportActions } from './hooks/use-report-actions';

export function meta() {
  return [{ title: 'Nouveau compte rendu - NutriLink' }];
}

export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  const url = new URL(request.url);
  const missionId = url.searchParams.get('missionId');

  return { missionId };
}

export default function NewReportRoute({
  loaderData: { missionId },
}: Route.ComponentProps) {
  const { id } = useParams();
  const navigate = useNavigate();
  const patientId = id ?? '';
  const { create, uploadAttachment } = useReportActions();
  const missionActions = useMissionDetailActions();
  const { overview, isPending, isError, errorMessage, refetch } =
    usePatient(patientId);

  const navigateToPatient = () =>
    navigate(`/nutritionist/patients/${encodeURIComponent(patientId)}`);
  const navigateToMission = () =>
    navigate(`/nutritionist/missions/${encodeURIComponent(missionId ?? '')}`);
  const navigateToEditReport = (reportId: string) => {
    const query = missionId
      ? `?missionId=${encodeURIComponent(missionId)}`
      : '';
    navigate(
      `/nutritionist/patients/${encodeURIComponent(patientId)}/reports/${encodeURIComponent(reportId)}/edit${query}`,
    );
  };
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

  if (isPending) {
    return (
      <div className="space-y-6">
        {backButton}
        <div className="rounded-xl border bg-card p-6 text-sm text-muted-foreground">
          Chargement de la fiche patient…
        </div>
      </div>
    );
  }

  if (isError || !overview) {
    return (
      <div>
        <PageHeader title="Nouveau compte rendu" back={backButton} />
        <EmptyState
          icon={UserRound}
          title="Patient introuvable"
          description={
            errorMessage ?? 'Impossible de charger cette fiche patient.'
          }
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button variant="outline" onClick={() => void refetch()}>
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

  const initialValues: DefaultValues<ReportDraftInput> = {
    patientId,
    patientAge: Number.NaN,
    patientGender: undefined,
    weightKg: Number.NaN,
    heightCm: Number.NaN,
    allergiesIntolerances: [],
    associatedPathologies: [],
    dietaryBudgetTier: undefined,
    culturalRestrictions: undefined,
    therapeuticObjectives: '',
    clinicalObservations: '',
    previousPlanIds: [],
  };

  const saveDraftWithAttachments = async (
    values: ReportDraftInput,
    attachments: PendingReportAttachment[],
  ) => {
    const report = await create.mutateAsync(values);

    try {
      await attachments.reduce<Promise<void>>(
        (previousUpload, attachment) =>
          previousUpload.then(async () => {
            await uploadAttachment.mutateAsync({
              patientId,
              reportId: report.id,
              file: attachment.file,
              isAnonymized: attachment.isAnonymized,
            });
          }),
        Promise.resolve(),
      );
    } catch (error) {
      toast.add({
        type: 'error',
        title: 'Pièce jointe impossible',
        description: `${getErrorMessage(error, 'Un fichier n’a pas pu être ajouté.')} Le brouillon a été créé; sélectionnez à nouveau le fichier depuis son écran de modification pour réessayer.`,
      });
      navigateToEditReport(report.id);
      return null;
    }

    return report;
  };

  const handleSubmit = async (
    values: ReportDraftInput,
    attachments: PendingReportAttachment[],
  ) => {
    try {
      const report = await saveDraftWithAttachments(values, attachments);
      if (!report) return;

      toast.add({
        type: 'success',
        title: 'Brouillon créé',
        description: missionId
          ? 'Le brouillon est disponible depuis la mission.'
          : 'Le compte rendu a été ajouté à la fiche patient.',
      });
      navigateAfterSave();
    } catch (error) {
      toast.add({
        type: 'error',
        title: 'Enregistrement impossible',
        description: getErrorMessage(
          error,
          'Le serveur a refusé la création du compte rendu.',
        ),
      });
    }
  };

  const handleSubmitAndAttach = async (
    values: ReportDraftInput,
    attachments: PendingReportAttachment[],
  ) => {
    if (!missionId) return;

    let reportId: string;
    try {
      const report = await saveDraftWithAttachments(values, attachments);
      if (!report) return;
      reportId = report.id;
    } catch (error) {
      toast.add({
        type: 'error',
        title: 'Enregistrement impossible',
        description: getErrorMessage(
          error,
          'Le serveur a refusé la création du compte rendu.',
        ),
      });
      return;
    }

    try {
      await missionActions.submitReport.mutateAsync(reportId);
    } catch (error) {
      toast.add({
        type: 'error',
        title: 'Soumission impossible',
        description: `${getErrorMessage(error, 'Le brouillon n’a pas pu être soumis.')} Le brouillon reste accessible depuis la mission.`,
      });
      navigateToMission();
      return;
    }

    try {
      await missionActions.attachReport.mutateAsync({ missionId, reportId });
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

  return (
    <ReportForm
      overview={overview}
      initialValues={initialValues}
      isSubmitting={
        create.isPending ||
        uploadAttachment.isPending ||
        missionActions.submitReport.isPending ||
        missionActions.attachReport.isPending
      }
      onSubmit={handleSubmit}
      onSubmitAndAttach={missionId ? handleSubmitAndAttach : undefined}
      onCancel={navigateAfterSave}
      title={missionId ? 'Compte rendu de la mission' : 'Nouveau compte rendu'}
      submitLabel="Enregistrer le brouillon"
      attachSubmitLabel="Enregistrer et associer"
      backBtn={() => backButton}
    />
  );
}
