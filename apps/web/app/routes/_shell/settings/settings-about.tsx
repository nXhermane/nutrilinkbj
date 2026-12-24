import { UserRole } from '@nutrilink/database/enums';
import { Building2, Stethoscope } from 'lucide-react';

import { ROLE_LABELS } from '~/lib/ui-meta';

const roleDescriptions = [
  {
    role: UserRole.NUTRITIONIST,
    description: 'Patients, comptes rendus, missions et plans alimentaires.',
    icon: Stethoscope,
  },
  {
    role: UserRole.PHARMACY,
    description: 'Retraits, paiements et impressions.',
    icon: Building2,
  },
];

const SettingsAbout = () => {
  return (
    <section
      aria-labelledby="settings-about-title"
      className="rounded-xl border bg-card p-6"
    >
      <h2
        id="settings-about-title"
        className="font-display text-base font-semibold"
      >
        À propos de NutriLink
      </h2>
      <p className="mt-2 text-sm text-muted-foreground">
        NutriLink adapte les espaces et les fonctionnalités au rôle de la
        personne connectée.
      </p>

      <div className="mt-5 border-t pt-5">
        <h3 className="text-sm font-medium">Espaces de travail</h3>
        <ul className="mt-3 space-y-3">
          {roleDescriptions.map(({ role, description, icon: Icon }) => (
            <li key={role} className="flex items-start gap-3">
              <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                <Icon className="size-4" aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-medium">{ROLE_LABELS[role]}</p>
                <p className="text-sm text-muted-foreground">{description}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
};

export default SettingsAbout;
