import { typeboxResolver } from '@hookform/resolvers/typebox';
import {
  CreateInvitationSchema,
  type CreateInvitationInput,
} from '@nutrilink/api/schemas';
import { UserRole } from '@nutrilink/database/enums';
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
import { Input } from '@nutrilink/ui/components/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@nutrilink/ui/components/select';
import { toast } from '@nutrilink/ui/components/toast';
import { Controller, useForm } from 'react-hook-form';

import { getErrorMessage } from '~/lib/error';
import { USER_ROLE_META } from '~/lib/ui-meta';

import { useInvitationActions } from '../hooks/use-invitation-actions';

const INVITATION_ROLES: ReadonlyArray<{
  value: CreateInvitationInput['role'];
  label: string;
}> = [
  {
    value: UserRole.NUTRITIONIST,
    label: `${USER_ROLE_META[UserRole.NUTRITIONIST].emoji} ${USER_ROLE_META[UserRole.NUTRITIONIST].label}`,
  },
  {
    value: UserRole.PHARMACY,
    label: `${USER_ROLE_META[UserRole.PHARMACY].emoji} ${USER_ROLE_META[UserRole.PHARMACY].label}`,
  },
];

export function InviteDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { create } = useInvitationActions();
  const form = useForm<CreateInvitationInput>({
    resolver: typeboxResolver(CreateInvitationSchema),
    defaultValues: { email: '', role: UserRole.NUTRITIONIST },
  });

  const onSubmit = (values: CreateInvitationInput) => {
    create.mutate(values, {
      onSuccess: () => {
        toast.add({
          type: 'success',
          title: 'Invitation envoyée',
          description: `Invitation envoyée à ${values.email}`,
        });
        form.reset();
        onOpenChange(false);
      },
      onError: (error) => {
        toast.add({
          type: 'error',
          title: 'Invitation impossible',
          description: getErrorMessage(
            error,
            'Le serveur a refusé cette invitation.',
          ),
        });
      },
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Inviter un utilisateur</DialogTitle>
          <DialogDescription>
            La plateforme est fermée · les nouveaux accès passent par une
            invitation de l’administration.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="space-y-4"
          noValidate
        >
          <Controller
            control={form.control}
            name="email"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="invite-email">
                  Email professionnel
                </FieldLabel>
                <Input
                  {...field}
                  id="invite-email"
                  type="email"
                  placeholder="nom@nutrilink.app"
                  autoComplete="email"
                  aria-invalid={fieldState.invalid}
                />
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
                )}
              </Field>
            )}
          />
          <Controller
            control={form.control}
            name="role"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="invite-role">Rôle</FieldLabel>
                <Select
                  items={INVITATION_ROLES}
                  value={field.value}
                  onValueChange={(value) => {
                    if (value) field.onChange(value);
                  }}
                >
                  <SelectTrigger
                    id="invite-role"
                    className="h-11! w-full"
                    aria-invalid={fieldState.invalid}
                  >
                    <SelectValue placeholder="Choisir un rôle" />
                  </SelectTrigger>
                  <SelectContent>
                    {INVITATION_ROLES.map((role) => (
                      <SelectItem key={role.value} value={role.value}>
                        {role.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
                )}
              </Field>
            )}
          />
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
            >
              Annuler
            </Button>
            <Button type="submit" className="h-11" disabled={create.isPending}>
              Envoyer l’invitation
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
