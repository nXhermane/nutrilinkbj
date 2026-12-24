import {
  CreatePatientSchema,
  type CreatePatientInput,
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
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '@nutrilink/ui/components/field';
import { Input } from '@nutrilink/ui/components/input';
import { Switch } from '@nutrilink/ui/components/switch';
import { toast } from '@nutrilink/ui/components/toast';
import { UserPlus } from 'lucide-react';
import { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useNavigate } from 'react-router';

import { getErrorMessage } from '~/lib/error';
import { createTypeboxResolver } from '~/lib/typebox-resolver';

import { usePatientActions } from '../patients/hooks/use-patient-actions';

export function NewPatientDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const navigate = useNavigate();
  const { create } = usePatientActions();
  const form = useForm<CreatePatientInput>({
    resolver: createTypeboxResolver<CreatePatientInput>(CreatePatientSchema),
    defaultValues: { pseudonym: '', consentGiven: false },
  });

  useEffect(() => {
    if (open) form.reset({ pseudonym: '', consentGiven: false });
  }, [open, form]);

  const onSubmit = (values: CreatePatientInput) => {
    create.mutate(
      {
        pseudonym: values.pseudonym.trim(),
        consentGiven: values.consentGiven ?? false,
      },
      {
        onSuccess: (patient) => {
          toast.add({
            type: 'success',
            title: 'Patient créé',
            description: `${patient.pseudonym} · ${patient.uniqueNumber}`,
          });
          form.reset();
          onOpenChange(false);
          navigate(`/nutritionist/patients/${patient.id}`);
        },
        onError: (error) => {
          toast.add({
            type: 'error',
            title: 'Création impossible',
            description: getErrorMessage(
              error,
              'Le serveur a refusé la création du patient.',
            ),
          });
        },
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <span className="flex size-9 items-center justify-center rounded-lg bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300">
              <UserPlus className="size-4.5" aria-hidden />
            </span>
            Nouveau patient
          </DialogTitle>
          <DialogDescription>
            Le patient est identifié par un pseudonyme uniquement : aucune
            identité civile n’est stockée.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="space-y-5"
          noValidate
        >
          <Controller
            control={form.control}
            name="pseudonym"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="new-patient-pseudonym">
                  Pseudonyme
                </FieldLabel>
                <Input
                  {...field}
                  id="new-patient-pseudonym"
                  placeholder="ex. Koanga"
                  autoComplete="off"
                  aria-invalid={fieldState.invalid}
                />
                <FieldDescription>
                  3 à 60 caractères · il apparaîtra sur tous les documents.
                </FieldDescription>
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
                )}
              </Field>
            )}
          />

          <Controller
            control={form.control}
            name="consentGiven"
            render={({ field, fieldState }) => (
              <Field
                data-invalid={fieldState.invalid}
                className="rounded-xl border bg-muted/30 p-4"
              >
                <div className="flex items-center justify-between gap-4">
                  <div className="space-y-1">
                    <FieldLabel htmlFor="new-patient-consent">
                      Consentement exprès du patient
                    </FieldLabel>
                    <FieldDescription>
                      Le patient accepte le partage tracé de son plan
                      alimentaire en officine.
                    </FieldDescription>
                  </div>
                  <Switch
                    id="new-patient-consent"
                    checked={field.value ?? false}
                    onCheckedChange={field.onChange}
                    aria-label="Consentement exprès du patient"
                  />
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
              onClick={() => onOpenChange(false)}
            >
              Annuler
            </Button>
            <Button type="submit" className="h-11" disabled={create.isPending}>
              Créer le patient
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
