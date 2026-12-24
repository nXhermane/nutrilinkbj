import type { AccountSummary } from '@nutrilink/api/schemas';
import { UserRole } from '@nutrilink/database/enums';
import { Avatar, AvatarFallback } from '@nutrilink/ui/components/avatar';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@nutrilink/ui/components/sheet';
import { cn } from '@nutrilink/ui/lib/utils';
import {
  BadgeCheck,
  CalendarDays,
  LogIn,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import type { ComponentType, ReactNode } from 'react';

import { formatRelative, initials } from '~/lib/format';
import { USER_ROLE_META } from '~/lib/ui-meta';

import {
  StatusBadge,
  UserStatusBadge,
  VerifiedBadge,
} from '../../../components/status-badge';
import { AccountActions } from './account-actions';

export function AccountDetailSheet({
  account,
  isSelf,
  onClose,
}: {
  account: AccountSummary;
  isSelf: boolean;
  onClose: () => void;
}) {
  const role = USER_ROLE_META[account.role] ?? {
    label: 'User',
    emoji: '⚙️',
    icon: ShieldCheck,
    tone: 'neutral',
  };
  const RoleIcon = role.icon;

  const nameParts = account.name?.trim().split(/\s+/) ?? [];
  const avatarText =
    nameParts.length > 0
      ? initials(nameParts[0] ?? '', nameParts.slice(1).join(' '))
      : null;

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
                {avatarText ?? <RoleIcon className="size-5" aria-hidden />}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <SheetTitle className="truncate font-display text-base">
                {account.name ?? account.email}
              </SheetTitle>
              <SheetDescription className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                <span className="truncate">{account.email}</span>
                {isSelf && (
                  <span className="font-medium text-emerald-700 dark:text-emerald-300">
                    (vous)
                  </span>
                )}
              </SheetDescription>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 pr-6">
            <StatusBadge label={`${role.label}`} tone={role.tone} dot={false} />
            <UserStatusBadge status={account.status} />
            {account.role !== UserRole.ADMIN && (
              <VerifiedBadge role={account.role} verified={account.verified} />
            )}
          </div>
        </SheetHeader>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
          <p className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground/70">
            Informations du compte
          </p>
          <dl className="mt-3 space-y-3 rounded-xl border bg-card p-4 text-sm">
            <Detail icon={Mail} label="Email">
              <span className="break-all">{account.email}</span>
            </Detail>
            <Detail icon={BadgeCheck} label="Rôle">
              {role.label}
            </Detail>
            {account.role !== UserRole.ADMIN && (
              <Detail icon={ShieldCheck} label="Vérification professionnelle">
                {account.verified ? 'Accordée' : 'En attente'}
              </Detail>
            )}
            <Detail icon={LogIn} label="Dernière connexion">
              {account.lastLoginAt
                ? formatRelative(account.lastLoginAt)
                : 'Jamais connecté'}
            </Detail>
            <Detail icon={CalendarDays} label="Compte créé">
              {formatRelative(account.createdAt)}
            </Detail>
          </dl>

          {isSelf ? (
            <p className="mt-4 rounded-xl border border-dashed bg-muted/30 p-3.5 text-xs leading-relaxed text-muted-foreground">
              C'est votre propre compte d'administration · les actions de
              gestion ne s'appliquent pas.
            </p>
          ) : (
            <AccountActions account={account} />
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
