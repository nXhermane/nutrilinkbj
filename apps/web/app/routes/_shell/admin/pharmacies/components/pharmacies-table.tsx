import type { PharmacyResponse } from '@nutrilink/api/schemas';
import { PharmacyStatus } from '@nutrilink/database/enums';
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
  Mail,
  MapPin,
  Phone,
  RotateCcw,
  Salad,
  SearchX,
} from 'lucide-react';
import { motion } from 'motion/react';

import { formatDate } from '~/lib/format';
import { EmptyState } from '~/routes/_shell/components/empty-state';
import { Highlight } from '~/routes/_shell/components/highlight';

import { PharmacyStatusBadge } from '../../../components/status-badge';
import { TableEmptyRow } from '../../../components/table-empty-row';
import { TablePagination } from '../../../components/table-pagination';
import { TooltipIconButton } from '../../../components/tooltip-icon-button';

const COLUMNS = 6;

type PharmaciesTableProps = {
  pharmacies: PharmacyResponse[];
  selectedPharmacyId: string | null;
  onSelectPharmacy: (pharmacyId: string) => void;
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

export const PharmaciesTable = ({
  pharmacies,
  selectedPharmacyId,
  onSelectPharmacy,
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
}: PharmaciesTableProps) => {
  return (
    <>
      <div className="hidden overflow-hidden rounded-xl border bg-card md:block">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/50 hover:bg-muted/50">
              <TableHead className="font-semibold">Officine</TableHead>
              <TableHead className="font-semibold">Ville</TableHead>
              <TableHead className="font-semibold">Contact</TableHead>
              <TableHead className="font-semibold">Statut</TableHead>
              <TableHead className="font-semibold">Adhésion</TableHead>
              <TableHead className="w-12" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {pharmacies.map((pharmacy, i) => {
              return (
                <motion.tr
                  key={pharmacy.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.03 }}
                  className={cn(
                    'cursor-pointer border-b transition-colors hover:bg-muted/40',
                    pharmacy.id === selectedPharmacyId && 'bg-muted/40',
                  )}
                  onClick={() => onSelectPharmacy(pharmacy.id)}
                  aria-label={`Ouvrir le détail de l'officine ${pharmacy.name}`}
                >
                  <TableCell className="">
                    <p className="text-sm font-medium">
                      <Highlight text={pharmacy.name} query={query} />
                    </p>
                  </TableCell>
                  <TableCell className="text-sm">
                    {[pharmacy.city, pharmacy.region]
                      .filter(Boolean)
                      .join(' · ') || '·'}
                  </TableCell>
                  <TableCell>
                    <p className="font-mono text-xs">{pharmacy.phoneNumber}</p>
                    <p className="mt-0.5 max-w-52 truncate text-xs text-muted-foreground">
                      {pharmacy.contactEmail}
                    </p>
                  </TableCell>
                  <TableCell>
                    <PharmacyStatusBadge status={pharmacy.status} />
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {pharmacy.status === PharmacyStatus.PENDING
                      ? 'Demande en attente'
                      : pharmacy.approvedAt
                        ? `Approuvée le ${formatDate(pharmacy.approvedAt)}`
                        : 'Non approuvée'}
                  </TableCell>

                  <TableCell className="text-right">
                    <TooltipIconButton
                      label={`Ouvrir le détail de ${pharmacy.name}`}
                      icon={ChevronRight}
                      onClick={() => onSelectPharmacy(pharmacy.id)}
                    />
                  </TableCell>
                </motion.tr>
              );
            })}

            {isPending && (
              <TableEmptyRow
                colSpan={COLUMNS}
                message="Chargement des officines partenaires…"
              />
            )}
            {!isPending && isError && (
              <TableEmptyRow
                colSpan={COLUMNS}
                message={
                  errorMessage ??
                  'Impossible de charger les officines partenaires.'
                }
                action={
                  <Button variant="outline" size="sm" onClick={onRetry}>
                    Réessayer
                  </Button>
                }
              />
            )}

            {!isPending && !isError && pharmacies.length === 0 && (
              <TableEmptyRow
                colSpan={COLUMNS}
                icon={filtersActive ? SearchX : Salad}
                message={
                  filtersActive
                    ? 'Aucune officine ne correspond aux filtres.'
                    : 'Aucune officine enregistrée.'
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
          label="officine"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 md:hidden">
        {pharmacies.map((pharmacy, i) => {
          return (
            <motion.button
              key={pharmacy.id}
              type="button"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
              whileTap={{ scale: 0.99 }}
              className={cn(
                'cursor-pointer text-left transition-colors bg-card p-4 rounded-xl hover:bg-muted/40',
                pharmacy.id === selectedPharmacyId && 'bg-muted/40 border',
              )}
              onClick={() => onSelectPharmacy(pharmacy.id)}
              aria-label={`Ouvrir le détail de  l'officine ${pharmacy.name}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">
                    <Highlight text={pharmacy.name} query={query} />
                  </p>
                </div>
                <div className="shrink-0">
                  <PharmacyStatusBadge status={pharmacy.status} />
                </div>
              </div>
              <ul className="mt-4 space-y-1.5 text-sm text-muted-foreground">
                <li className="flex items-center gap-2">
                  <MapPin className="size-3.5 shrink-0" aria-hidden />
                  {[pharmacy.city, pharmacy.region]
                    .filter(Boolean)
                    .join(' · ') || '·'}
                </li>
                <li className="flex items-center gap-2">
                  <Phone className="size-3.5 shrink-0" aria-hidden />
                  <span className="font-mono text-xs">
                    {pharmacy.phoneNumber}
                  </span>
                </li>
                <li className="flex items-center gap-2">
                  <Mail className="size-3.5 shrink-0" aria-hidden />
                  <span className="truncate text-xs">
                    {pharmacy.contactEmail}
                  </span>
                </li>
              </ul>
              <p className="mt-3 text-xs text-muted-foreground">
                {pharmacy.status === PharmacyStatus.PENDING
                  ? 'Demande d’adhésion en attente d’approbation.'
                  : pharmacy.approvedAt
                    ? `Partenariat approuvé le ${formatDate(pharmacy.approvedAt)}.`
                    : 'Non approuvée.'}
              </p>
            </motion.button>
          );
        })}
      </div>

      {!isPending && !isError && pharmacies.length === 0 && (
        <EmptyState
          compact
          className="md:hidden"
          icon={filtersActive ? SearchX : Salad}
          title={
            filtersActive
              ? 'Aucune officine ne correspond aux filtres.'
              : 'Aucune officine enregistrée.'
          }
          description={
            filtersActive
              ? 'Ajustez ou réinitialisez les filtres actifs pour retrouver les officines.'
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
            label="officine"
          />
        </div>
      )}
    </>
  );
};
