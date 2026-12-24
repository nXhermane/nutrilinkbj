import {
  CreateRatingSchema,
  REVIEW_COMMENT_MAX_LENGTH,
} from '@nutrilink/api/schemas';
import type { CreateRatingInput } from '@nutrilink/api/schemas';
import { Badge } from '@nutrilink/ui/components/badge';
import { Button } from '@nutrilink/ui/components/button';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '@nutrilink/ui/components/field';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@nutrilink/ui/components/select';
import { Textarea } from '@nutrilink/ui/components/textarea';
import { toast } from '@nutrilink/ui/components/toast';
import { CheckCircle2, Loader2, Send, Star } from 'lucide-react';
import { Controller, useForm, useWatch } from 'react-hook-form';

import { getErrorMessage } from '~/lib/error';
import { createTypeboxResolver } from '~/lib/typebox-resolver';

import { useMissionDetailActions } from '../hooks/use-mission-detail-actions';

const RATING_FIELDS = [
  { key: 'overallRating', label: 'Note globale' },
  { key: 'accuracyRating', label: 'Précision du plan' },
  { key: 'budgetComplianceRating', label: 'Respect du budget' },
  { key: 'clarityRating', label: 'Clarté des consignes' },
  { key: 'deadlineRating', label: 'Respect des délais' },
] as const satisfies readonly {
  key: keyof Omit<CreateRatingInput, 'comment'>;
  label: string;
}[];

export const MissionRatingForm = ({
  embedded = false,
  missionId,
  onSubmitted,
}: {
  embedded?: boolean;
  missionId: string;
  onSubmitted?: () => void;
}) => {
  const { rateMission } = useMissionDetailActions();
  const form = useForm<CreateRatingInput>({
    resolver: createTypeboxResolver<CreateRatingInput>(CreateRatingSchema),
    defaultValues: {
      overallRating: undefined,
      accuracyRating: undefined,
      budgetComplianceRating: undefined,
      clarityRating: undefined,
      deadlineRating: undefined,
      comment: undefined,
    },
  });
  const commentValue =
    useWatch({ control: form.control, name: 'comment' }) ?? '';
  const isSubmitting = rateMission.isPending;
  const titleId = `mission-feedback-title-${missionId}`;

  const submitRating = form.handleSubmit((values) => {
    const trimmedComment = values.comment?.trim();
    rateMission.mutate(
      {
        missionId,
        input: {
          overallRating: values.overallRating,
          accuracyRating: values.accuracyRating,
          budgetComplianceRating: values.budgetComplianceRating,
          clarityRating: values.clarityRating,
          deadlineRating: values.deadlineRating,
          ...(trimmedComment ? { comment: trimmedComment } : {}),
        },
      },
      {
        onSuccess: () => {
          toast.add({
            type: 'success',
            title: 'Évaluation envoyée',
            description: 'Votre retour a été enregistré.',
          });
          onSubmitted?.();
        },
        onError: (error) =>
          toast.add({
            type: 'error',
            title: 'Évaluation impossible',
            description: getErrorMessage(
              error,
              'Le serveur a refusé cette évaluation.',
            ),
          }),
      },
    );
  });

  return (
    <section
      aria-labelledby={embedded ? undefined : titleId}
      aria-label={embedded ? 'Formulaire de notation' : undefined}
      className={
        embedded
          ? 'space-y-4'
          : 'space-y-4 rounded-xl border bg-card p-4 shadow-sm'
      }
    >
      {!embedded && (
        <div className="flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600 dark:bg-amber-950/40 dark:text-amber-300">
            <Star className="size-4.5" aria-hidden />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id={titleId} className="font-display font-semibold">
                Votre retour sur la mission
              </h2>
              <Badge variant="secondary" className="font-normal">
                5 critères
              </Badge>
            </div>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
              Votre évaluation aide à améliorer les collaborations futures.
            </p>
          </div>
        </div>
      )}

      {rateMission.data ? (
        <div
          role="status"
          className="flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900 dark:border-emerald-900/70 dark:bg-emerald-950/30 dark:text-emerald-100"
        >
          <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
          <div>
            <p className="font-medium">Évaluation enregistrée</p>
            <p className="mt-0.5 text-emerald-800 dark:text-emerald-200">
              Note globale : {rateMission.data.overallRating}/5.
            </p>
          </div>
        </div>
      ) : (
        <form
          onSubmit={submitRating}
          className="space-y-4"
          aria-busy={isSubmitting}
        >
          <FieldGroup className="gap-3">
            {RATING_FIELDS.map(({ key, label }) => (
              <Controller
                key={key}
                control={form.control}
                name={key}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor={`mission-${missionId}-${key}`}>
                      {label}
                      <span className="font-normal text-muted-foreground">
                        (obligatoire)
                      </span>
                    </FieldLabel>
                    <Select
                      value={field.value?.toString() ?? ''}
                      onValueChange={(value) => field.onChange(Number(value))}
                      disabled={isSubmitting}
                    >
                      <SelectTrigger
                        id={`mission-${missionId}-${key}`}
                        className="w-full"
                        aria-invalid={fieldState.invalid}
                        aria-describedby={
                          fieldState.error
                            ? `mission-${missionId}-${key}-error`
                            : undefined
                        }
                      >
                        <SelectValue placeholder="Choisir une note" />
                      </SelectTrigger>
                      <SelectContent>
                        {[1, 2, 3, 4, 5].map((rating) => (
                          <SelectItem key={rating} value={rating.toString()}>
                            {rating} / 5
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {fieldState.error?.message && (
                      <FieldError id={`mission-${missionId}-${key}-error`}>
                        {fieldState.error.message}
                      </FieldError>
                    )}
                  </Field>
                )}
              />
            ))}
          </FieldGroup>
          <Controller
            control={form.control}
            name="comment"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor={`mission-${missionId}-comment`}>
                  Commentaire{' '}
                  <span className="font-normal text-muted-foreground">
                    (facultatif)
                  </span>
                </FieldLabel>
                <Textarea
                  id={`mission-${missionId}-comment`}
                  ref={field.ref}
                  name={field.name}
                  value={field.value ?? ''}
                  onBlur={field.onBlur}
                  onChange={(event) =>
                    field.onChange(event.target.value || undefined)
                  }
                  maxLength={REVIEW_COMMENT_MAX_LENGTH}
                  rows={3}
                  placeholder="Partagez un retour utile sur cette collaboration…"
                  disabled={isSubmitting}
                  aria-describedby={`mission-${missionId}-comment-hint${fieldState.error ? ` mission-${missionId}-comment-error` : ''}`}
                />
                <FieldDescription
                  id={`mission-${missionId}-comment-hint`}
                  className="flex justify-between gap-3 text-xs"
                >
                  <span>
                    Un commentaire concret est particulièrement utile.
                  </span>
                  <span className="shrink-0 tabular-nums">
                    {commentValue.length}/{REVIEW_COMMENT_MAX_LENGTH}
                  </span>
                </FieldDescription>
                {fieldState.error?.message && (
                  <FieldError id={`mission-${missionId}-comment-error`}>
                    {fieldState.error.message}
                  </FieldError>
                )}
              </Field>
            )}
          />
          <div className="border-t pt-4">
            <Button
              type="submit"
              className="w-full gap-2"
              disabled={isSubmitting}
              aria-busy={isSubmitting}
            >
              {isSubmitting ? (
                <Loader2 className="size-4 animate-spin" aria-hidden />
              ) : (
                <Send className="size-4" aria-hidden />
              )}
              {isSubmitting ? 'Envoi en cours…' : 'Envoyer mon évaluation'}
            </Button>
          </div>
        </form>
      )}
    </section>
  );
};
