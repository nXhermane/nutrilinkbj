import { UserRole } from '@nutrilink/database/enums';
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from '@nutrilink/ui/components/avatar';
import { Button } from '@nutrilink/ui/components/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@nutrilink/ui/components/dropdown-menu';
import { toast } from '@nutrilink/ui/components/toast';
import {
  ChevronDown,
  ChevronRight,
  LogOut,
  Settings,
  UserCog,
} from 'lucide-react';
import { useEffect } from 'react';
import { useNavigate } from 'react-router';

import { authClient, useSession } from '~/lib/auth-client';
import { initials } from '~/lib/format';
import { queryClient } from '~/lib/query-client';
import { resolveAvatarSrc } from '~/lib/resolve-avatar-src';
import { syncUserPreferences } from '~/lib/store';
import { ROLE_ICONS, ROLE_LABELS } from '~/lib/ui-meta';

export function UserMenu() {
  const navigate = useNavigate();
  const { data } = useSession();
  const user = data?.user;
  const userId = user?.id;
  useEffect(() => {
    syncUserPreferences(userId ?? null);
  }, [userId]);
  if (!user) return null;
  const imageSrc = user.image ? resolveAvatarSrc(user.image) : undefined;
  const label = user.name ?? user.email;
  const RoleIcon = ROLE_ICONS[user.role as UserRole] ?? UserCog;
  const logout = async () => {
    try {
      const { error } = await authClient.signOut();
      if (error) {
        toast.add({ type: 'error', title: 'Echec de deconnexion.' });
        return;
      }
      toast.add({ type: 'success', title: 'Déconnecté · à bientôt.' });
      syncUserPreferences(null);
      queryClient.clear();
      navigate('/auth/sign-in');
    } catch {
      const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;

      toast.add({
        type: 'error',
        title: 'Problème de connexion',
        description: isOffline
          ? 'Vous semblez être hors ligne. Vérifiez votre connexion internet.'
          : 'Impossible de joindre le serveur. Veuillez réessayer plus tard.',
      });
    }
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            className="flex items-center gap-2 rounded-full border border-transparent p-0.5 pr-1.5 transition-all hover:border-border hover:bg-muted hover:shadow-sm md:pl-1"
            aria-label="Menu utilisateur"
            aria-haspopup="menu"
          >
            <Avatar className="size-8 ring-1 ring-border">
              {imageSrc && (
                <AvatarImage
                  src={imageSrc}
                  alt={`Photo de profil · ${label}`}
                />
              )}
              <AvatarFallback className="bg-emerald-100 text-xs font-semibold text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200">
                {initials(user.name)}
              </AvatarFallback>
            </Avatar>
            <span className="hidden max-w-32 truncate text-sm font-medium md:block">
              {user.name ?? ROLE_LABELS[user.role as UserRole]}
            </span>
            <ChevronDown
              className="hidden size-3.5 text-muted-foreground md:block"
              aria-hidden
            />
          </Button>
        }
      />

      <DropdownMenuContent
        align="end"
        sideOffset={10}
        className="w-80 overflow-hidden rounded-2xl border-border/70 p-0 shadow-xl shadow-black/5"
      >
        <div className="relative space-y-3 bg-linear-to-br from-emerald-50 via-teal-50/50 to-transparent px-4 pb-4 pt-4 dark:from-emerald-950/60 dark:via-teal-950/20 dark:to-transparent">
          <div className="flex items-center gap-3">
            <div className="relative shrink-0">
              <Avatar className="size-12 border-2 border-background shadow-sm ring-1 ring-border/50">
                {imageSrc && (
                  <AvatarImage
                    src={imageSrc}
                    alt={`Photo de profil · ${label}`}
                  />
                )}
                <AvatarFallback className="bg-emerald-600 text-sm font-bold text-white dark:bg-emerald-800">
                  {initials(user.name)}
                </AvatarFallback>
              </Avatar>
              <span
                className="absolute -bottom-0.5 -right-0.5 size-3.5 rounded-full border-2 border-background bg-emerald-500"
                title="Connecté"
                aria-label="Connecté"
              />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold leading-tight">
                {label}
              </p>
              <p className="mt-0.5 truncate text-xs text-muted-foreground">
                {user.email}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-white/80 px-2.5 py-1 text-[11px] font-medium text-emerald-800 shadow-sm dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200">
              <RoleIcon className="size-3" aria-hidden />
              {ROLE_LABELS[user.role as UserRole]}
            </span>
          </div>
        </div>

        <DropdownMenuSeparator className="my-0" />

        <div className="p-1.5">
          <p className="px-2.5 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground/70">
            Espace de travail
          </p>
          {user.role === UserRole.NUTRITIONIST && (
            <DropdownMenuItem
              onClick={() => navigate('/nutritionist/profile')}
              className="items-start gap-2.5 rounded-xl px-2.5 py-2"
            >
              <UserCog className="mt-0.5 size-4" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium">
                  Mon profil public
                </span>
                <span className="block text-xs text-muted-foreground">
                  Spécialités, tarif, disponibilité
                </span>
              </span>
              <ChevronRight
                className="mt-0.5 size-3.5 text-muted-foreground"
                aria-hidden
              />
            </DropdownMenuItem>
          )}
          <DropdownMenuItem
            onClick={() => navigate('/settings')}
            className="items-start gap-2.5 rounded-xl px-2.5 py-2"
          >
            <Settings className="mt-0.5 size-4" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium">Paramètres</span>
              <span className="block text-xs text-muted-foreground">
                Profil et apparence
              </span>
            </span>
            <ChevronRight
              className="mt-0.5 size-3.5 text-muted-foreground"
              aria-hidden
            />
          </DropdownMenuItem>
        </div>

        <DropdownMenuSeparator />

        <div className="p-1.5 pt-1">
          <DropdownMenuItem
            onClick={() => {
              logout();
            }}
            variant="destructive"
            className="gap-2.5 rounded-xl px-2.5 py-2"
          >
            <LogOut className="size-4" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium">Se déconnecter</span>
              <span className="block text-xs text-muted-foreground/80">
                Fermer la session en cours
              </span>
            </span>
          </DropdownMenuItem>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
