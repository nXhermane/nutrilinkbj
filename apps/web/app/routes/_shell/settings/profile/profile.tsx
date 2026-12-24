import type {
  NutritionistProfileResponse,
  PharmacyMemberResponse,
  PharmacyResponse,
} from '@nutrilink/api/schemas';
import { UserRole, type UserStatus } from '@nutrilink/database/enums';
import { Badge } from '@nutrilink/ui/components/badge';
import { Button } from '@nutrilink/ui/components/button';
import { toast } from '@nutrilink/ui/components/toast';
import { useQuery } from '@tanstack/react-query';
import { CalendarDays, Mail, UserRound } from 'lucide-react';

import { useSession } from '~/lib/auth-client';
import { formatFcfa } from '~/lib/format';
import { ONPB_SECTION_LABELS, ROLE_LABELS } from '~/lib/ui-meta';
import { AvatarPicker } from '~/routes/_shell/components/avatar-picker';
import {
  PharmacyStatusBadge,
  UserStatusBadge,
} from '~/routes/_shell/components/status-badge';

import { settingsProfileQueryOptions } from './profile.queries';

const SettingsProfile = () => {
  const { data: session, isPending: sessionPending } = useSession();
  const userId = session?.user.id ?? '';
  const {
    isPending,
    isError,
    refetch,
    data: profile,
  } = useQuery({
    ...settingsProfileQueryOptions(userId),
    enabled: Boolean(session),
  });
  const user = session?.user;

  if (isPending || sessionPending) {
    return (
      <div className="rounded-xl border bg-card p-6" role="status">
        Chargement du profil…
      </div>
    );
  }

  if (isError || !user || !profile) {
    return (
      <section
        className="rounded-xl border bg-card p-6"
        role="alert"
        aria-labelledby="settings-profile-error-title"
      >
        <h2 id="settings-profile-error-title" className="font-semibold">
          Profil indisponible
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Les informations du profil n’ont pas pu être chargées.
        </p>
        <Button
          type="button"
          className="mt-4"
          variant="outline"
          onClick={() => void refetch()}
        >
          Réessayer
        </Button>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      <section
        aria-labelledby="settings-photo-title"
        className="rounded-xl border bg-card p-6"
      >
        <h2
          id="settings-photo-title"
          className="font-display text-base font-semibold"
        >
          Photo de profil
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Affichée dans le menu utilisateur, à côté de vos actions.
        </p>
        <AvatarPicker
          className="mt-4"
          value={user.image ?? null}
          onChange={() =>
            toast.add({
              type: 'success',
              title: 'Photo de profil mise à jour.',
            })
          }
          firstName={
            profile.nutritionistProfile?.firstName ?? user.name ?? undefined
          }
          lastName={profile.nutritionistProfile?.lastName ?? undefined}
        />
      </section>

      <section
        aria-labelledby="settings-account-title"
        className="rounded-xl border bg-card p-6"
      >
        <h2
          id="settings-account-title"
          className="font-display text-base font-semibold"
        >
          Informations du compte
        </h2>
        <dl className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <UserRound className="size-3.5" aria-hidden /> Nom du compte
            </dt>
            <dd className="mt-1 text-sm">{user.name || 'Non renseigné'}</dd>
          </div>
          <div>
            <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Mail className="size-3.5" aria-hidden /> Email du compte
            </dt>
            <dd className="mt-1 break-all text-sm">{user.email}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Rôle</dt>
            <dd className="mt-1">
              <Badge variant="outline">
                {ROLE_LABELS[user.role as UserRole]}
              </Badge>
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Statut du compte</dt>
            <dd className="mt-1">
              <UserStatusBadge status={user.status as UserStatus} />
            </dd>
          </div>
          <div>
            <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <CalendarDays className="size-3.5" aria-hidden /> Compte créé le
            </dt>
            <dd className="mt-1 text-sm">
              {new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long' }).format(
                user.createdAt,
              )}
            </dd>
          </div>
        </dl>
      </section>

      {profile.role === UserRole.NUTRITIONIST &&
        (profile.nutritionistProfile ? (
          <NutritionistProfileDetails profile={profile.nutritionistProfile} />
        ) : (
          <ProfileUnavailable />
        ))}

      {profile.role === UserRole.PHARMACY &&
        (profile.pharmacy ? (
          <PharmacyProfileDetails
            profile={profile.pharmacy}
            membership={profile.pharmacyMembership}
          />
        ) : (
          <ProfileUnavailable />
        ))}
    </div>
  );
};

const NutritionistProfileDetails = ({
  profile,
}: {
  profile: NutritionistProfileResponse;
}) => {
  return (
    <>
      <section
        aria-labelledby="settings-nutritionist-readonly-title"
        className="rounded-xl border bg-card p-6"
      >
        <h2
          id="settings-nutritionist-readonly-title"
          className="font-display text-base font-semibold"
        >
          Profil professionnel
        </h2>
        <dl className="mt-4 grid gap-4 sm:grid-cols-3">
          <div>
            <dt className="text-xs text-muted-foreground">N° professionnel</dt>
            <dd className="mt-1 font-mono text-sm">{profile.professionalId}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Ville</dt>
            <dd className="mt-1 text-sm">{profile.city}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Tarif indicatif</dt>
            <dd className="mt-1 font-mono text-sm">
              {formatFcfa(profile.defaultFee)}
            </dd>
          </div>
        </dl>
        {profile.specialties.length > 0 && (
          <div className="mt-4">
            <p className="text-xs text-muted-foreground">Spécialités</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {profile.specialties.map((specialty) => (
                <Badge key={specialty} variant="secondary">
                  {specialty}
                </Badge>
              ))}
            </div>
          </div>
        )}
        <p className="mt-4 text-xs text-muted-foreground">
          Ces informations sont consultables en lecture seule depuis les
          paramètres.
        </p>
      </section>
    </>
  );
};

const PharmacyProfileDetails = ({
  profile,
  membership,
}: {
  profile: PharmacyResponse;
  membership: PharmacyMemberResponse | null;
}) => {
  return (
    <>
      <section
        aria-labelledby="settings-pharmacy-readonly-title"
        className="rounded-xl border bg-card p-6"
      >
        <h2
          id="settings-pharmacy-readonly-title"
          className="font-display text-base font-semibold"
        >
          Profil professionnel et officine
        </h2>
        <dl className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-xs text-muted-foreground">
              Numéro d'inscription à l'ONPB
            </dt>
            <dd className="mt-1 font-mono text-sm">
              {membership?.onpbRegistrationNumber ?? 'Indisponible'}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">
              Section professionnelle
            </dt>
            <dd className="mt-1 text-sm">
              {membership
                ? `${membership.onpbSection}: ${ONPB_SECTION_LABELS[membership.onpbSection]}`
                : 'Indisponible'}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">
              Année d'inscription au tableau ONPB
            </dt>
            <dd className="mt-1 font-mono text-sm">
              {membership?.onpbRegistrationYear ?? 'Indisponible'}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Statut</dt>
            <dd className="mt-1">
              <PharmacyStatusBadge status={profile.status} />
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">
              Rattachement de votre compte
            </dt>
            <dd className="mt-1 text-sm">
              {membership
                ? membership.isActive
                  ? 'Actif'
                  : 'Inactif'
                : 'Indisponible'}
            </dd>
          </div>
        </dl>
      </section>
    </>
  );
};

const ProfileUnavailable = () => {
  return (
    <section
      aria-labelledby="settings-profile-unavailable-title"
      className="rounded-xl border bg-card p-6"
    >
      <h2
        id="settings-profile-unavailable-title"
        className="font-display text-base font-semibold"
      >
        Profil professionnel indisponible
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Aucune donnée de profil professionnel n’est disponible pour ce compte.
      </p>
    </section>
  );
};

export default SettingsProfile;
