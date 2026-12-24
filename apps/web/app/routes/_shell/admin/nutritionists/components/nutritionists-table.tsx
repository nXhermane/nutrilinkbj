import type { NutritionistProfileResponse } from '@nutrilink/api/schemas';
import { Button } from '@nutrilink/ui/components/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@nutrilink/ui/components/table';
import { cn } from '@nutrilink/ui/lib/utils';
import {
  ChevronRight,
  IdCard,
  MapPin,
  RotateCcw,
  Salad,
  SearchX,
  Star,
} from 'lucide-react';
import { motion } from 'motion/react';

import { formatFcfa } from '~/lib/format';
import { NutritionistApprovalState } from '~/lib/ui-meta';
import { EmptyState } from '~/routes/_shell/components/empty-state';
import { Highlight } from '~/routes/_shell/components/highlight';

import {
  ApprovalBadge,
  AvailabilityBadge,
} from '../../../components/status-badge';
import { TableEmptyRow } from '../../../components/table-empty-row';
import { TablePagination } from '../../../components/table-pagination';
import { TooltipIconButton } from '../../../components/tooltip-icon-button';

const COLUMNS = 8;

type NutritionistsTableProps = {
  profiles: NutritionistProfileResponse[];
  selectedProfileId: string | null;
  onSelectProfile: (profileId: string) => void;
  isPending: boolean;
  isError: boolean;
  errorMessage: string | null;
  filtersActive: boolean;
  page: number;
  pageCount: number;
  pageSize: number;
  total: number;
  query?: string;
  onRetry: () => void;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  onReset: () => void;
};

export const NutritionistsTable = ({
  profiles,
  selectedProfileId,
  onSelectProfile,
  isPending,
  isError,
  errorMessage,
  filtersActive,
  page,
  pageCount,
  pageSize,
  total,
  onRetry,
  onPageChange,
  onPageSizeChange,
  onReset,
  query = '',
}: NutritionistsTableProps) => {
  return (
    <>
      <div className="hidden overflow-hidden rounded-xl border bg-card md:block">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/50 hover:bg-muted/50">
              <TableHead className="font-semibold">Professionnel</TableHead>
              <TableHead className="font-semibold">Ville</TableHead>
              <TableHead className="font-semibold">Spécialités</TableHead>
              <TableHead className="font-semibold">Missions</TableHead>
              <TableHead className="font-semibold">Note</TableHead>
              <TableHead className="font-semibold">Disponibilité</TableHead>
              <TableHead className="font-semibold">Approbation</TableHead>
              <TableHead className="w-12" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {profiles.map((profile, i) => {
              const displayName = `${profile.firstName} ${profile.lastName}`;
              return (
                <motion.tr
                  key={profile.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.03 }}
                  className={cn(
                    'cursor-pointer border-b transition-colors hover:bg-muted/40',
                    profile.id === selectedProfileId && 'bg-muted/40',
                  )}
                  onClick={() => onSelectProfile(profile.id)}
                  aria-label={`Ouvrir le détail de ${displayName}`}
                >
                  <TableCell className="">
                    <p className="text-sm font-medium">
                      <Highlight text={displayName} query={query} />
                    </p>
                    {profile.user && (
                      <p className="mt-0.5 max-w-52 truncate text-xs text-muted-foreground">
                        <Highlight text={profile.user.email} query={query} />
                      </p>
                    )}
                  </TableCell>
                  <TableCell className="text-sm">
                    {profile.city ?? '·'}
                  </TableCell>
                  <TableCell className="text-sm">
                    {profile.specialties.length > 0 ? (
                      <>
                        {profile.specialties.slice(0, 2).join(', ')}
                        {profile.specialties.length > 2 && (
                          <span className="text-xs text-muted-foreground">
                            {' '}
                            +{profile.specialties.length - 2}
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="text-muted-foreground">·</span>
                    )}
                  </TableCell>
                  <TableCell className="text-sm tabular-nums">
                    {profile.totalExecutedMissions ?? '.'}
                  </TableCell>
                  <TableCell>
                    {profile.rating > 0 ? (
                      <span className="inline-flex items-center gap-1 text-sm tabular-nums">
                        <Star
                          className="size-3.5 fill-amber-400 text-amber-400"
                          aria-hidden
                        />
                        {profile.rating.toFixed(1)} / 5
                      </span>
                    ) : (
                      <span className="text-sm text-muted-foreground">·</span>
                    )}
                  </TableCell>
                  <TableCell className="">
                    <AvailabilityBadge available={profile.isAvailable} />
                  </TableCell>
                  <TableCell>
                    <ApprovalBadge
                      state={
                        profile.isVerified
                          ? NutritionistApprovalState.APPROVED
                          : NutritionistApprovalState.PENDING_APPROVED
                      }
                    />
                  </TableCell>
                  <TableCell className="text-right">
                    <TooltipIconButton
                      label={`Ouvrir le détail de ${displayName}`}
                      icon={ChevronRight}
                      onClick={() => onSelectProfile(profile.id)}
                    />
                  </TableCell>
                </motion.tr>
              );
            })}

            {isPending && (
              <TableEmptyRow
                colSpan={COLUMNS}
                message="Chargement des profiles…"
              />
            )}
            {!isPending && isError && (
              <TableEmptyRow
                colSpan={COLUMNS}
                message={errorMessage ?? 'Impossible de charger les profiles.'}
                action={
                  <Button variant="outline" size="sm" onClick={onRetry}>
                    Réessayer
                  </Button>
                }
              />
            )}

            {!isPending && !isError && profiles.length === 0 && (
              <TableEmptyRow
                colSpan={COLUMNS}
                icon={filtersActive ? SearchX : Salad}
                message={
                  filtersActive
                    ? 'Aucun nutritionniste ne correspond aux filtres.'
                    : 'Aucun nutritionniste enregistré.'
                }
                action={
                  filtersActive ? (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={onReset}
                      className="gap-2"
                    >
                      <RotateCcw className="size-4" aria-hidden /> Réinitialiser
                      les filtres
                    </Button>
                  ) : undefined
                }
              />
            )}
          </TableBody>
        </Table>

        <TablePagination
          page={page}
          pageCount={pageCount}
          pageSize={pageSize}
          total={total}
          onPageChange={onPageChange}
          onPageSizeChange={onPageSizeChange}
          label="profile"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 md:hidden">
        {profiles.map((profile, i) => {
          const displayName = `${profile.firstName} ${profile.lastName}`;
          return (
            <motion.button
              key={profile.id}
              type="button"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
              whileTap={{ scale: 0.99 }}
              className={cn(
                'cursor-pointer text-left transition-colors bg-card p-4 rounded-xl hover:bg-muted/40',
                profile.id === selectedProfileId && 'bg-muted/40 border',
              )}
              onClick={() => onSelectProfile(profile.id)}
              aria-label={`Ouvrir le détail de ${displayName}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">
                    <Highlight text={displayName} query={query} />
                  </p>
                  {profile.user && (
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                      {profile.user.email}
                    </p>
                  )}
                </div>
                <div className="shrink-0">
                  <ApprovalBadge
                    state={
                      profile.isVerified
                        ? NutritionistApprovalState.APPROVED
                        : NutritionistApprovalState.PENDING_APPROVED
                    }
                  />
                </div>
              </div>
              <ul className="mt-4 space-y-1.5 text-sm text-muted-foreground">
                <li className="flex items-center gap-2">
                  <MapPin className="size-3.5 shrink-0" aria-hidden />
                  {profile?.city || '·'}
                </li>
                <li className="flex items-center gap-2">
                  <Salad className="size-3.5 shrink-0" aria-hidden />
                  <span className="min-w-0 truncate">
                    {profile && profile.specialties.length > 0
                      ? profile.specialties.join(', ')
                      : '·'}
                  </span>
                </li>
                <li className="flex items-center gap-2">
                  <IdCard className="size-3.5 shrink-0" aria-hidden />
                  <span className="font-mono text-xs">
                    {profile.professionalId ?? '·'}
                  </span>
                </li>
              </ul>
              <p className="mt-3 text-xs text-muted-foreground">
                {profile
                  ? `${formatFcfa(profile.defaultFee)} · ${profile.totalExecutedMissions} mission${profile.totalExecutedMissions > 1 ? 's' : ''}`
                  : 'Profil professionnel pas encore créé.'}
              </p>
            </motion.button>
          );
        })}
      </div>

      {!isPending && !isError && profiles.length === 0 && (
        <EmptyState
          compact
          className="md:hidden"
          icon={filtersActive ? SearchX : Salad}
          title={
            filtersActive
              ? 'Aucun nutritionniste ne correspond aux filtres.'
              : 'Aucun nutritionniste enregistré.'
          }
          description={
            filtersActive
              ? 'Ajustez ou réinitialisez les filtres actifs pour retrouver les dossiers.'
              : undefined
          }
          action={
            filtersActive ? (
              <Button
                variant="outline"
                size="sm"
                onClick={onReset}
                className="gap-2"
              >
                <RotateCcw className="size-4" aria-hidden /> Réinitialiser les
                filtres
              </Button>
            ) : undefined
          }
        />
      )}

      {total > 0 && (
        <div className="md:hidden">
          <TablePagination
            page={page}
            pageCount={pageCount}
            pageSize={pageSize}
            total={total}
            onPageChange={onPageChange}
            onPageSizeChange={onPageSizeChange}
            label="profile"
          />
        </div>
      )}
    </>
  );
};
