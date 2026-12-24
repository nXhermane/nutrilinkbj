import {
  ALLOWED_ATTACHMENT_MIME_TYPES,
  REPORT_ATTACHMENT_MAX_SIZE_BYTES,
  type ReportAttachmentResponse,
} from '@nutrilink/api/schemas';
import { Button } from '@nutrilink/ui/components/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@nutrilink/ui/components/card';
import { Checkbox } from '@nutrilink/ui/components/checkbox';
import { toast } from '@nutrilink/ui/components/toast';
import { Eye, Loader2, Paperclip, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';

import { useDocumentViewer } from '~/routes/_shell/components/document-viewer';

export type PendingReportAttachment = {
  id: string;
  file: File;
  isAnonymized: boolean;
  isPreviewed: boolean;
  isReviewed: boolean;
};

const EMPTY_REPORT_ATTACHMENTS: ReportAttachmentResponse[] = [];
const REPORT_ATTACHMENT_PREVIEW_MIME_TYPES = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
} as const;

export const ReportAttachmentsField = ({
  attachments = EMPTY_REPORT_ATTACHMENTS,
  pendingAttachments,
  setPendingAttachments,
  isSubmitting,
  onUploadAttachments,
  onDeleteAttachment,
}: {
  attachments?: ReportAttachmentResponse[];
  pendingAttachments: PendingReportAttachment[];
  setPendingAttachments: Dispatch<SetStateAction<PendingReportAttachment[]>>;
  isSubmitting: boolean;
  onUploadAttachments?: (
    attachments: PendingReportAttachment[],
  ) => Promise<string[]>;
  onDeleteAttachment?: (attachmentId: string) => void;
}) => {
  const { openDocument } = useDocumentViewer();
  const [isUploadingAttachments, setIsUploadingAttachments] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const hasUnreviewedAttachments = pendingAttachments.some(
    (attachment) => !attachment.isReviewed,
  );
  const hasInvalidAttachments = pendingAttachments.some((attachment) =>
    getReportAttachmentValidationError(attachment.file),
  );

  const handleFilesSelected = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    const selectedAttachments = files.map((file) => ({
      id: crypto.randomUUID(),
      file,
      isAnonymized: false,
      isPreviewed: false,
      isReviewed: false,
    }));

    setPendingAttachments((current) => [...current, ...selectedAttachments]);
    event.target.value = '';
  };

  const handlePreviewAttachment = (attachment: PendingReportAttachment) => {
    if (getReportAttachmentValidationError(attachment.file)) return;

    const mimeType = getReportAttachmentPreviewMimeType(attachment.file);
    if (!mimeType) {
      toast.add({
        type: 'error',
        title: 'Aperçu indisponible',
        description:
          'Ce format ne peut pas être prévisualisé dans le navigateur.',
      });
      return;
    }

    openDocument({
      blob: new Blob([attachment.file], { type: mimeType }),
      fileName: attachment.file.name,
      mimeType,
      onConsult: () =>
        setPendingAttachments((current) =>
          current.map((item) =>
            item.id === attachment.id ? { ...item, isPreviewed: true } : item,
          ),
        ),
    });
  };

  const handleUploadPendingAttachments = async () => {
    if (!onUploadAttachments || pendingAttachments.length === 0) return;
    if (hasInvalidAttachments) {
      toast.add({
        type: 'error',
        title: 'Fichiers non valides',
        description: 'Retirez les fichiers signalés en rouge avant l’envoi.',
      });
      return;
    }
    if (hasUnreviewedAttachments) {
      toast.add({
        type: 'error',
        title: 'Vérification requise',
        description: 'Prévisualisez et vérifiez chaque fichier avant l’envoi.',
      });
      return;
    }

    setIsUploadingAttachments(true);
    try {
      const uploadedIds = await onUploadAttachments(pendingAttachments);
      setPendingAttachments((current) =>
        current.filter((attachment) => !uploadedIds.includes(attachment.id)),
      );
    } catch (error) {
      toast.add({
        type: 'error',
        title: 'Téléversement impossible',
        description:
          error instanceof Error
            ? error.message
            : 'Une pièce jointe n’a pas pu être téléversée.',
      });
    } finally {
      setIsUploadingAttachments(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Paperclip className="size-4 text-emerald-600" aria-hidden />
          Pièces jointes
        </CardTitle>
        <CardDescription>
          Prévisualisez et vérifiez chaque fichier avant l’envoi. Marquez-le
          anonymisé uniquement s’il ne révèle aucune identité.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="space-y-3">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            className="sr-only"
            aria-label="Sélectionner des pièces jointes"
            disabled={isSubmitting || isUploadingAttachments}
            onChange={handleFilesSelected}
          />
          <Button
            type="button"
            variant="outline"
            className="min-h-11 gap-2"
            disabled={isSubmitting || isUploadingAttachments}
            onClick={() => fileInputRef.current?.click()}
          >
            <Paperclip className="size-4" aria-hidden />
            Ajouter des fichiers
          </Button>

          {pendingAttachments.length > 0 && (
            <ul className="space-y-2" aria-label="Fichiers à ajouter">
              {pendingAttachments.map((attachment) => {
                const validationError = getReportAttachmentValidationError(
                  attachment.file,
                );

                return (
                  <li
                    key={attachment.id}
                    className={`relative grid grid-cols-1 gap-3 rounded-lg border px-3 py-3 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center ${
                      validationError
                        ? 'border-destructive/60 bg-destructive/5'
                        : 'bg-muted/30'
                    }`}
                  >
                    <div className="min-w-0 space-y-1 pr-12 lg:pr-0">
                      <p className="min-w-0 break-all text-sm font-medium">
                        {attachment.file.name}
                      </p>
                      {validationError ? (
                        <p
                          className="text-sm font-medium text-destructive"
                          role="alert"
                        >
                          {validationError}
                        </p>
                      ) : (
                        <p className="text-xs text-muted-foreground">
                          {!attachment.isReviewed
                            ? 'À vérifier'
                            : attachment.isAnonymized
                              ? 'Anonymisée'
                              : 'Prescripteur uniquement'}
                        </p>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2 lg:flex lg:flex-nowrap lg:items-center lg:justify-end">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="min-h-11 w-full gap-2 lg:w-auto"
                        aria-label={`Prévisualiser ${attachment.file.name}`}
                        disabled={
                          isSubmitting ||
                          isUploadingAttachments ||
                          Boolean(validationError)
                        }
                        onClick={() => handlePreviewAttachment(attachment)}
                      >
                        <Eye className="size-4" aria-hidden />
                        Prévisualiser
                      </Button>
                      <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-3 text-sm lg:border-0 lg:px-1 lg:whitespace-nowrap">
                        <Checkbox
                          checked={attachment.isReviewed}
                          onCheckedChange={(checked) =>
                            setPendingAttachments((current) =>
                              current.map((item) =>
                                item.id === attachment.id
                                  ? {
                                      ...item,
                                      isReviewed: checked === true,
                                      isAnonymized:
                                        checked === true && item.isAnonymized,
                                    }
                                  : item,
                              ),
                            )
                          }
                          disabled={
                            isSubmitting ||
                            isUploadingAttachments ||
                            !attachment.isPreviewed ||
                            Boolean(validationError)
                          }
                          aria-label={`J’ai vérifié ${attachment.file.name}`}
                        />
                        Vérifié
                      </label>
                      <label className="col-span-2 flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-3 text-sm lg:col-span-1 lg:border-0 lg:px-1 lg:whitespace-nowrap">
                        <Checkbox
                          checked={attachment.isAnonymized}
                          onCheckedChange={(checked) =>
                            setPendingAttachments((current) =>
                              current.map((item) =>
                                item.id === attachment.id
                                  ? { ...item, isAnonymized: checked === true }
                                  : item,
                              ),
                            )
                          }
                          disabled={
                            isSubmitting ||
                            isUploadingAttachments ||
                            !attachment.isReviewed ||
                            Boolean(validationError)
                          }
                          aria-label={`Marquer ${attachment.file.name} comme anonymisé`}
                        />
                        Anonymisé
                      </label>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="absolute right-3 top-3 size-11 shrink-0 lg:static"
                        aria-label={`Retirer ${attachment.file.name} de la sélection`}
                        disabled={isSubmitting || isUploadingAttachments}
                        onClick={() =>
                          setPendingAttachments((current) =>
                            current.filter((item) => item.id !== attachment.id),
                          )
                        }
                      >
                        <Trash2 className="size-4" aria-hidden />
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {onUploadAttachments && pendingAttachments.length > 0 && (
            <div className="space-y-2">
              <Button
                type="button"
                variant="default"
                className="min-h-11 w-full gap-2 sm:w-auto"
                disabled={
                  isSubmitting ||
                  isUploadingAttachments ||
                  hasInvalidAttachments ||
                  hasUnreviewedAttachments
                }
                onClick={() => void handleUploadPendingAttachments()}
              >
                {isUploadingAttachments && (
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                )}
                Envoyer les fichiers ({pendingAttachments.length})
              </Button>
              {hasUnreviewedAttachments && (
                <p className="text-sm text-muted-foreground">
                  Prévisualisez et vérifiez chaque fichier avant l’envoi.
                </p>
              )}
            </div>
          )}

          {attachments.length > 0 && (
            <ul className="space-y-2" aria-label="Pièces jointes enregistrées">
              {attachments.map((attachment) => (
                <li
                  key={attachment.id}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2 rounded-lg border bg-muted/30 px-3 py-3"
                >
                  <div className="min-w-0 space-y-1">
                    <p className="break-all text-sm font-medium">
                      {attachment.fileName}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {attachment.isAnonymized
                        ? 'Anonymisée'
                        : 'Prescripteur uniquement'}
                    </p>
                  </div>
                  {onDeleteAttachment && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-11 shrink-0"
                      aria-label={`Supprimer ${attachment.fileName}`}
                      disabled={isSubmitting}
                      onClick={() => {
                        if (
                          window.confirm(
                            `Supprimer définitivement la pièce jointe « ${attachment.fileName} » ?`,
                          )
                        ) {
                          onDeleteAttachment(attachment.id);
                        }
                      }}
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </CardContent>
    </Card>
  );
};

function getReportAttachmentPreviewMimeType(
  file: File,
):
  | (typeof REPORT_ATTACHMENT_PREVIEW_MIME_TYPES)[keyof typeof REPORT_ATTACHMENT_PREVIEW_MIME_TYPES]
  | null {
  const extension = file.name.split('.').at(-1)?.toLowerCase();
  if (
    !extension ||
    !Object.hasOwn(REPORT_ATTACHMENT_PREVIEW_MIME_TYPES, extension)
  ) {
    return null;
  }

  return REPORT_ATTACHMENT_PREVIEW_MIME_TYPES[
    extension as keyof typeof REPORT_ATTACHMENT_PREVIEW_MIME_TYPES
  ];
}

function getReportAttachmentValidationError(file: File): string | null {
  if (file.size > REPORT_ATTACHMENT_MAX_SIZE_BYTES) {
    return 'Fichier trop volumineux (10 Mo maximum).';
  }

  const expectedMimeType = getReportAttachmentPreviewMimeType(file);
  if (
    !expectedMimeType ||
    !ALLOWED_ATTACHMENT_MIME_TYPES.includes(expectedMimeType) ||
    (file.type && file.type.toLowerCase() !== expectedMimeType)
  ) {
    return 'Format de fichier non pris en charge.';
  }

  return null;
}
