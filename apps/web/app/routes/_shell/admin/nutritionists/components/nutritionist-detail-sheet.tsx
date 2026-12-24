import type { NutritionistProfileResponse } from '@nutrilink/api/schemas';
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from '@nutrilink/ui/components/avatar';
import { Button } from '@nutrilink/ui/components/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@nutrilink/ui/components/sheet';
import { toast } from '@nutrilink/ui/components/toast';
import { cn } from '@nutrilink/ui/lib/utils';
import {
  Briefcase,
  CalendarCheck,
  Coins,
  IdCard,
  Mail,
  MapPin,
  PhoneCall,
  Salad,
  ShieldCheck,
  Star,
  User,
} from 'lucide-react';
import type { ComponentType, ReactNode } from 'react';

import { getErrorMessage } from '~/lib/error';
import { formatFcfa, initials } from '~/lib/format';
import { resolveAvatarSrc } from '~/lib/resolve-avatar-src';
import { NutritionistApprovalState } from '~/lib/ui-meta';

import {
  ApprovalBadge,
  AvailabilityBadge,
  UserStatusBadge,
} from '../../../components/status-badge';
import { useNutritionistActions } from '../hooks/use-nutritionist-action';

export function NutritionistDetailSheet({
  profile,
  onClose,
}: {
  profile: NutritionistProfileResponse;
  onClose: () => void;
}) {
  const { verify } = useNutritionistActions();
  const avatarText = initials(profile.firstName, profile.lastName);
  const displayName = `${profile.firstName} ${profile.lastName}`;
  const imageSrc =
    profile.user && profile.user.image
      ? resolveAvatarSrc(profile.user.image)
      : undefined;
  const runVerified = () => {
    verify.mutate(profile.id, {
      onSuccess: () => {
        toast.add({
          type: 'success',
          title: 'Profil vérifié',
          description: `Le profil de ${displayName} est désormais vérifié.`,
        });
      },
      onError: (error) => {
        toast.add({
          type: 'error',
          title: 'Vérification impossible',
          description: getErrorMessage(
            error,
            'Le serveur a refusé cette vérification.',
          ),
        });
      },
    });
  };

  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent
        side="right"
        className={cn(
          'flex flex-col gap-0 overflow-hidden p-0',
          'inset-y-2! right-2! h-[calc(100%-1rem)] w-[26rem] rounded-2xl sm:max-w-[26rem]! md:w-[28rem]',
          'max-md:inset-x-0 max-md:bottom-0 max-md:top-auto max-md:h-[88dvh] max-md:w-full! max-md:rounded-b-none max-md:rounded-t-2xl',
        )}
      >
        <SheetHeader className="space-y-1.5 border-b bg-gradient-to-br from-emerald-50/80 to-transparent px-4 py-4 text-left dark:from-emerald-950/40">
          <div className="flex items-start gap-3 pr-6">
            <Avatar className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-100  dark:bg-emerald-950/60 dark:text-emerald-300">
              <AvatarFallback className="text-sm font-bold text-emerald-800 bg-emerald-600 text-sm font-bold text-white dark:bg-emerald-800">
                {avatarText ?? <Salad className="size-5" aria-hidden />}
              </AvatarFallback>
              {imageSrc && (
                <AvatarImage
                  src={imageSrc}
                  alt={`Photo de profil · ${displayName}`}
                />
              )}
            </Avatar>
            <div className="min-w-0 flex-1">
              <SheetTitle className="truncate font-display text-base">
                {displayName}
              </SheetTitle>
              {profile.user && (
                <SheetDescription className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                  <span className="truncate">{profile.user.email}</span>
                </SheetDescription>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 pr-6">
            <ApprovalBadge
              state={
                profile.isVerified
                  ? NutritionistApprovalState.APPROVED
                  : NutritionistApprovalState.PENDING_APPROVED
              }
            />
            <AvailabilityBadge available={profile.isAvailable} />
          </div>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
          <p className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground/70">
            Identité
          </p>
          <dl className="mt-3 space-y-3 rounded-xl border bg-card p-4 text-sm">
            <Detail icon={IdCard} label="Matricule professionnel">
              <span className="font-mono text-xs">
                {profile.professionalId}
              </span>
            </Detail>
            <Detail icon={MapPin} label="Ville">
              {profile.city ?? '·'}
            </Detail>
          </dl>

          <p className="mt-5 text-[11px] font-semibold uppercase tracking-widest text-muted-foreground/70">
            Contact
          </p>
          <dl className="mt-3 space-y-3 rounded-xl border bg-card p-4 text-sm">
            <Detail icon={PhoneCall} label="Numéro de téléphone">
              <span className="break-all">{profile.phoneNumber}</span>
            </Detail>
          </dl>

          <p className="mt-5 text-[11px] font-semibold uppercase tracking-widest text-muted-foreground/70">
            Exercice
          </p>
          <dl className="mt-3 space-y-3 rounded-xl border bg-card p-4 text-sm">
            <div className="flex items-start justify-between gap-4">
              <dt className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
                <Salad className="size-3.5" aria-hidden />
                Spécialités
              </dt>
              <dd className="flex min-w-0 flex-wrap justify-end gap-1.5">
                {profile.specialties.length > 0 ? (
                  profile.specialties.map((s) => (
                    <span
                      key={s}
                      className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-900 dark:bg-emerald-900/50 dark:text-emerald-300"
                    >
                      {s}
                    </span>
                  ))
                ) : (
                  <span className="text-sm text-muted-foreground">·</span>
                )}
              </dd>
            </div>
            <Detail icon={Coins} label="Frais par défaut">
              {formatFcfa(profile.defaultFee)}
            </Detail>
            <Detail icon={Briefcase} label="Missions réalisées">
              {profile.totalExecutedMissions}
            </Detail>
            <Detail icon={Star} label="Note moyenne">
              {profile.rating > 0 ? `${profile.rating.toFixed(1)} / 5` : '·'}
            </Detail>
            <div className="flex items-start justify-between gap-4">
              <dt className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
                <CalendarCheck className="size-3.5" aria-hidden />
                Disponibilité
              </dt>
              <dd className="text-right">
                {<AvailabilityBadge available={profile.isAvailable} />}
              </dd>
            </div>
          </dl>
          <div className="mt-3 rounded-xl border bg-card p-4">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground/70">
              Biographie
            </p>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              {profile.biography ?? 'Biographie non renseignée'}
            </p>
          </div>

          {profile.user && (
            <>
              <p className="mt-5 text-[11px] font-semibold uppercase tracking-widest text-muted-foreground/70">
                Compte lié
              </p>
              <dl className="mt-3 space-y-3 rounded-xl border bg-card p-4 text-sm">
                <Detail icon={Mail} label="Email">
                  <span className="break-all">{profile.user.email}</span>
                </Detail>
                <Detail icon={User} label="Status">
                  <UserStatusBadge status={profile.user.status} />
                </Detail>
              </dl>
            </>
          )}

          {!profile.isVerified && (
            <>
              <p className="mt-5 text-[11px] font-semibold uppercase tracking-widest text-muted-foreground/70">
                Actions
              </p>
              <div className="mt-3">
                <Button
                  className="h-11 w-full gap-2"
                  onClick={() => runVerified()}
                >
                  <ShieldCheck className="size-4" aria-hidden />
                  Approuver le profil
                </Button>
              </div>
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

function Detail({
  icon: Icon,
  label,
  children,
}: {
  icon: ComponentType<{ className?: string }>;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <dt className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
        <Icon className="size-3.5" aria-hidden />
        {label}
      </dt>
      <dd className="min-w-0 truncate text-right text-sm font-medium">
        {children}
      </dd>
    </div>
  );
}
