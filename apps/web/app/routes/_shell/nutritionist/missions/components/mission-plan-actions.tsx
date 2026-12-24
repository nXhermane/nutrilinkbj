import {
  MAX_FILE_SIZE_BYTES,
  MIN_FILE_SIZE_BYTES,
  RejectMealPlanSchema,
  type MissionResponse,
  type RejectMealPlanInput,
} from '@nutrilink/api/schemas';
import {
  MissionStatus,
  MissionType,
  PlanStatus,
} from '@nutrilink/database/enums';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@nutrilink/ui/components/alert-dialog';
import { Button } from '@nutrilink/ui/components/button';
import { FileDropzone } from '@nutrilink/ui/components/file-dropzone';
import { Textarea } from '@nutrilink/ui/components/textarea';
import { toast } from '@nutrilink/ui/components/toast';
import { cn } from '@nutrilink/ui/lib/utils';
import { Eye, FileCheck2, Loader2, Upload } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';

import { getErrorMessage } from '~/lib/error';
import { createTypeboxResolver } from '~/lib/typebox-resolver';
import { useDocumentViewer } from '~/routes/_shell/components/document-viewer';

import { useMissionDetailActions } from '../hooks/use-mission-detail-actions';
import type { MissionMealPlanResponse } from '../missions.queries';

export const MissionPlanActions = ({
  mission,
  plan,
  isPrescriber,
  isActivePlanReviewed,
  onActionPendingChange,
}: {
  mission: MissionResponse;
  plan: MissionMealPlanResponse | null;
  isPrescriber: boolean;
  isActivePlanReviewed: boolean;
  onActionPendingChange: (isPending: boolean) => void;
}) => {
  const { uploadPlan, validatePlan, rejectPlan } = useMissionDetailActions();
  const { openDocument } = useDocumentViewer();
  const [rejectDialogOpen, setRejectDialogOpen] = useState(false);
  const [validateDialogOpen, setValidateDialogOpen] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [pendingFileReviewed, setPendingFileReviewed] = useState(false);
  const rejectionForm = useForm<RejectMealPlanInput>({
    resolver: createTypeboxResolver<RejectMealPlanInput>(RejectMealPlanSchema),
    defaultValues: { reason: '' },
  });
  const rejectionReason =
    useWatch({ control: rejectionForm.control, name: 'reason' }) ?? '';
  const isSelfExecutor =
    mission.type === MissionType.PRIVATE &&
    mission.executorId === mission.prescriberId;
  const isExecutor = !isPrescriber || isSelfExecutor;
  const canUploadPlan =
    isExecutor && mission.status === MissionStatus.IN_PROGRESS;
  const canPreviewPlan =
    Boolean(plan?.activeVersion) && plan?.status !== PlanStatus.REVOKED;
  const canReviewPlan =
    isPrescriber &&
    mission.status === MissionStatus.PLAN_SUBMITTED &&
    canPreviewPlan;
  const pendingFileError = pendingFile
    ? getMealPlanFileValidationError(pendingFile)
    : null;
  const isActionPending =
    uploadPlan.isPending || validatePlan.isPending || rejectPlan.isPending;

  useEffect(() => {
    onActionPendingChange(isActionPending);
  }, [isActionPending, onActionPendingChange]);

  const handleFileSelection = (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setPendingFile(file);
    setPendingFileReviewed(false);
  };

  const previewPendingFile = () => {
    if (!pendingFile || pendingFileError) return;
    const fileToReview = pendingFile;
    openDocument({
      blob: fileToReview,
      fileName: fileToReview.name,
      mimeType: 'application/pdf',
      onConsult: () => {
        if (pendingFile === fileToReview) setPendingFileReviewed(true);
      },
    });
  };

  const handleUpload = () => {
    if (!pendingFile || pendingFileError || !pendingFileReviewed) return;
    uploadPlan.mutate(
      { missionId: mission.id, file: pendingFile },
      {
        onSuccess: () => {
          setPendingFile(null);
          setPendingFileReviewed(false);
          toast.add({
            type: 'success',
            title: 'Plan transmis',
            description: 'Le statut de la mission a été actualisé.',
          });
        },
        onError: (error) =>
          toast.add({
            type: 'error',
            title: 'Dépôt impossible',
            description: getErrorMessage(
              error,
              'Le serveur a refusé le fichier du plan.',
            ),
          }),
      },
    );
  };

  const confirmValidation = () => {
    if (!plan) return;
    validatePlan.mutate(
      { missionId: mission.id, planId: plan.id },
      {
        onSuccess: () => {
          toast.add({
            type: 'success',
            title: 'Plan validé',
            description: 'La mission a été actualisée par le serveur.',
          });
          setValidateDialogOpen(false);
        },
        onError: (error) =>
          toast.add({
            type: 'error',
            title: 'Validation impossible',
            description: getErrorMessage(
              error,
              'Le serveur a refusé la validation du plan.',
            ),
          }),
      },
    );
  };

  const confirmRejection = rejectionForm.handleSubmit(({ reason }) => {
    if (!plan) return;
    rejectPlan.mutate(
      { missionId: mission.id, planId: plan.id, reason: reason.trim() },
      {
        onSuccess: () => {
          toast.add({
            type: 'success',
            title: 'Plan refusé',
            description: 'Le motif a été transmis à l’exécutant.',
          });
          setRejectDialogOpen(false);
          rejectionForm.reset();
        },
        onError: (error) =>
          toast.add({
            type: 'error',
            title: 'Refus impossible',
            description: getErrorMessage(
              error,
              'Le serveur a refusé le refus du plan.',
            ),
          }),
      },
    );
  });

  if (!canUploadPlan && !canReviewPlan) return null;

  return (
    <div className="space-y-3">
      {canUploadPlan && (
        <div className="space-y-2 rounded-xl border bg-card p-4">
          <p
            id={`mission-plan-label-${mission.id}`}
            className="text-sm font-medium"
          >
            {plan ? 'Déposer une nouvelle version PDF' : 'Déposer le plan PDF'}
          </p>
          <FileDropzone
            accept="application/pdf,.pdf"
            disabled={isActionPending}
            onFilesSelected={handleFileSelection}
          >
            {({ isDragging, openFilePicker }) => (
              <div className="space-y-3">
                <div
                  role="group"
                  aria-labelledby={`mission-plan-label-${mission.id}`}
                  className={cn(
                    'flex min-h-44 flex-col items-center justify-center gap-3 rounded-lg border border-dashed p-5 text-center transition-colors duration-200',
                    isDragging
                      ? 'border-primary bg-primary/5'
                      : 'border-border bg-muted/20',
                    isActionPending && 'cursor-not-allowed opacity-60',
                  )}
                >
                  <div className="flex size-10 items-center justify-center rounded-full bg-primary/10 text-primary">
                    <Upload className="size-5" aria-hidden />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-medium">
                      {isDragging
                        ? 'Déposez votre fichier ici'
                        : 'Glissez-déposez votre plan ici'}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      ou choisissez-le depuis votre appareil
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-11 gap-2"
                    disabled={isActionPending}
                    aria-describedby={`mission-plan-help-${mission.id}`}
                    onClick={openFilePicker}
                  >
                    Choisir un fichier
                  </Button>
                  <p
                    id={`mission-plan-help-${mission.id}`}
                    className={cn(
                      'text-xs text-muted-foreground',
                      pendingFileError && 'font-medium text-destructive',
                    )}
                    role={pendingFileError ? 'alert' : undefined}
                  >
                    {pendingFileError ?? 'PDF · 1 Ko à 10 Mo'}
                  </p>
                </div>
                {pendingFile && (
                  <div
                    className={cn(
                      'space-y-3 rounded-lg border p-3',
                      pendingFileError
                        ? 'border-destructive/50 bg-destructive/5'
                        : 'bg-muted/30',
                    )}
                  >
                    <div className="flex min-w-0 items-start gap-2">
                      <FileCheck2
                        className={cn(
                          'mt-0.5 size-4 shrink-0',
                          pendingFileError
                            ? 'text-destructive'
                            : 'text-muted-foreground',
                        )}
                        aria-hidden
                      />
                      <div className="min-w-0 flex-1">
                        <p className="break-all text-sm font-medium">
                          {pendingFile.name}
                        </p>
                        <p
                          className="text-xs text-muted-foreground"
                          role="status"
                        >
                          {Math.ceil(pendingFile.size / 1024).toLocaleString(
                            'fr-FR',
                          )}{' '}
                          Ko
                          {pendingFileError
                            ? ' · Fichier à remplacer'
                            : pendingFileReviewed
                              ? ' · Document vérifié'
                              : ' · À vérifier avant envoi'}
                        </p>
                      </div>
                    </div>
                    {!pendingFileError && (
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <Button
                          type="button"
                          variant="outline"
                          className="min-h-11 gap-2"
                          disabled={isActionPending}
                          onClick={previewPendingFile}
                        >
                          <Eye className="size-4" aria-hidden />
                          Visualiser et vérifier
                        </Button>
                        <Button
                          type="button"
                          className="min-h-11 gap-2"
                          disabled={isActionPending || !pendingFileReviewed}
                          onClick={handleUpload}
                        >
                          {uploadPlan.isPending ? (
                            <Loader2
                              className="size-4 animate-spin"
                              aria-hidden
                            />
                          ) : (
                            <Upload className="size-4" aria-hidden />
                          )}
                          {uploadPlan.isPending
                            ? 'Envoi en cours…'
                            : 'Transmettre le plan'}
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </FileDropzone>
        </div>
      )}

      {canReviewPlan && plan && (
        <div className="space-y-3 rounded-xl border bg-card p-3 sm:p-4">
          <p className="text-sm text-muted-foreground">
            Examinez le document de la version active avant de décider.
          </p>
          {isActivePlanReviewed ? (
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              <Button
                disabled={isActionPending}
                className="w-full sm:w-auto"
                onClick={() => setValidateDialogOpen(true)}
              >
                Valider le plan
              </Button>
              <Button
                variant="outline"
                disabled={isActionPending}
                className="w-full sm:w-auto"
                onClick={() => setRejectDialogOpen(true)}
              >
                Refuser le plan
              </Button>
            </div>
          ) : (
            <p
              className="text-sm font-medium text-amber-700 dark:text-amber-300"
              role="status"
            >
              La validation et le refus seront disponibles après consultation du
              PDF.
            </p>
          )}
        </div>
      )}

      <AlertDialog
        open={validateDialogOpen}
        onOpenChange={setValidateDialogOpen}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Valider ce plan alimentaire ?</AlertDialogTitle>
            <AlertDialogDescription>
              La validation transmettra le plan au parcours de remise en
              officine. Le serveur vérifiera que la mission est toujours
              éligible.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={validatePlan.isPending}>
              Annuler
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={validatePlan.isPending}
              onClick={confirmValidation}
            >
              Confirmer la validation
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={rejectDialogOpen} onOpenChange={setRejectDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Refuser ce plan ?</AlertDialogTitle>
            <AlertDialogDescription>
              Le motif sera communiqué à l’exécutant pour la prochaine version.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Textarea
            {...rejectionForm.register('reason')}
            rows={4}
            placeholder="Expliquez les modifications attendues (5 caractères minimum)."
            aria-label="Motif du refus"
            disabled={rejectPlan.isPending}
          />
          {rejectionForm.formState.errors.reason?.message && (
            <p className="text-sm text-destructive" role="alert">
              {rejectionForm.formState.errors.reason.message}
            </p>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={rejectPlan.isPending}>
              Annuler
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={
                rejectPlan.isPending || rejectionReason.trim().length < 5
              }
              onClick={() => void confirmRejection()}
            >
              Confirmer le refus
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

function getMealPlanFileValidationError(file: File) {
  if (
    !file.name.toLowerCase().endsWith('.pdf') ||
    file.type.toLowerCase() !== 'application/pdf'
  ) {
    return 'Ce fichier n’est pas reconnu comme un PDF compatible.';
  }
  if (file.size < MIN_FILE_SIZE_BYTES) {
    return 'Le fichier est trop petit (minimum 1 Ko).';
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    return 'Le fichier dépasse la taille maximale de 10 Mo.';
  }
  return null;
}
