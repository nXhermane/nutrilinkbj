import {
  APPLICATION_COVER_NOTE_MAX_LENGTH,
  CreateApplicationSchema,
  type CreateApplicationInput,
  type MissionResponse,
  type NutritionistProfileResponse,
} from '@nutrilink/api/schemas';
import { Button } from '@nutrilink/ui/components/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@nutrilink/ui/components/dialog';
import { Field, FieldError, FieldLabel } from '@nutrilink/ui/components/field';
import { Textarea } from '@nutrilink/ui/components/textarea';
import { toast } from '@nutrilink/ui/components/toast';
import { CircleAlert } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';

import { getErrorMessage } from '~/lib/error';
import { formatFcfa, formatRelative } from '~/lib/format';
import { createTypeboxResolver } from '~/lib/typebox-resolver';

import { useMarketplaceActions } from '../hooks/use-marketplace-actions';

export function ApplyDialog({
  mission,
  profile,
  open,
  onOpenChange,
  onApplied,
}: {
  mission: MissionResponse;
  profile: NutritionistProfileResponse | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onApplied: () => void;
}) {
  const { apply } = useMarketplaceActions();
  const form = useForm<CreateApplicationInput>({
    resolver: createTypeboxResolver<CreateApplicationInput>(
      CreateApplicationSchema,
    ),
    defaultValues: { coverNote: undefined },
  });
  const [submissionError, setSubmissionError] = useState<string | null>(null);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && apply.isPending) return;
    if (!nextOpen) {
      form.reset({ coverNote: undefined });
      setSubmissionError(null);
    }
    onOpenChange(nextOpen);
  };

  const onSubmit = (values: CreateApplicationInput) => {
    if (!profile?.isVerified || !profile.isAvailable) {
      setSubmissionError(
        'Votre profil doit être vérifié et disponible pour candidater.',
      );
      return;
    }

    setSubmissionError(null);
    const coverNote = values.coverNote?.trim() || undefined;
    if (coverNote && coverNote.length < 3) {
      form.setError('coverNote', {
        type: 'minLength',
        message: 'La note doit contenir au moins 3 caractères.',
      });
      return;
    }

    apply.mutate(
      {
        missionId: mission.id,
        input: coverNote ? { coverNote } : {},
      },
      {
        onSuccess: () => {
          toast.add({
            type: 'success',
            title: `Candidature envoyée sur ${mission.missionNumber}`,
          });
          onApplied();
          onOpenChange(false);
          form.reset({ coverNote: undefined });
        },
        onError: (error) => {
          setSubmissionError(
            getErrorMessage(error, 'Le serveur a refusé la candidature.'),
          );
        },
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="min-w-0 overflow-x-hidden sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Candidater · {mission.missionNumber}</DialogTitle>
          <DialogDescription>
            Livraison attendue {formatRelative(mission.submissionDeadline)}.
          </DialogDescription>
        </DialogHeader>
        <div className="rounded-lg border bg-muted/30 px-3 py-3">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm text-muted-foreground">Tarif proposé</span>
            <span className="font-mono text-base font-semibold tabular-nums">
              {formatFcfa(profile?.defaultFee)}
            </span>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Ce montant correspond au tarif défini dans votre profil. Il sera
            communiqué au prescripteur avec votre candidature
          </p>
        </div>
        {submissionError && (
          <div
            className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive"
            role="alert"
          >
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>{submissionError}</span>
          </div>
        )}
        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="min-w-0 w-full space-y-4"
          noValidate
        >
          <Controller
            control={form.control}
            name="coverNote"
            render={({ field, fieldState }) => (
              <Field
                data-invalid={fieldState.invalid}
                className="min-w-0 w-full"
              >
                <FieldLabel htmlFor="marketplace-cover-note">
                  Message au prescripteur
                  <span className="text-muted-foreground">(facultatif)</span>
                </FieldLabel>
                <Textarea
                  {...field}
                  id="marketplace-cover-note"
                  rows={3}
                  maxLength={APPLICATION_COVER_NOTE_MAX_LENGTH}
                  placeholder="Présentez brièvement votre expérience ou les éléments qui font de vous un candidat pertinent pour cette mission…"
                  value={field.value ?? ''}
                  aria-invalid={fieldState.invalid}
                  className="w-full min-w-0 max-w-full"
                  onChange={(event) =>
                    field.onChange(
                      event.target.value === ''
                        ? undefined
                        : event.target.value,
                    )
                  }
                />
                <div className="flex items-center justify-end gap-3">
                  <span
                    className="text-xs tabular-nums text-muted-foreground"
                    aria-label={`${field.value?.length ?? 0} caractères sur ${APPLICATION_COVER_NOTE_MAX_LENGTH}`}
                  >
                    {field.value?.length ?? 0} /{' '}
                    {APPLICATION_COVER_NOTE_MAX_LENGTH}
                  </span>
                </div>
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
                )}
              </Field>
            )}
          />
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="ghost"
              disabled={apply.isPending}
              onClick={() => handleOpenChange(false)}
            >
              Annuler
            </Button>
            <Button type="submit" className="h-11" disabled={apply.isPending}>
              {apply.isPending ? 'Envoi en cours…' : 'Envoyer ma candidature'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
