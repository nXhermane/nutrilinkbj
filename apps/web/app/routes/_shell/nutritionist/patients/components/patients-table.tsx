import type { PatientResponse } from '@nutrilink/api/schemas';
import { PatientStatus } from '@nutrilink/database/enums';
import { Button } from '@nutrilink/ui/components/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@nutrilink/ui/components/table';
import {
  Archive,
  ChevronRight,
  Plus,
  RotateCcw,
  SearchX,
  Users,
} from 'lucide-react';
import { motion } from 'motion/react';

import { formatDate } from '~/lib/format';
import { TooltipIconButton } from '~/routes/_shell/components/tooltip-icon-button';

import { EmptyState } from '../../../components/empty-state';
import { Highlight } from '../../../components/highlight';
import { StatusBadge } from '../../../components/status-badge';
import { TableEmptyRow } from '../../../components/table-empty-row';
import { TablePagination } from '../../../components/table-pagination';
import { PseudonymAvatar } from '../../components/pseudonym-avatar';
import { useIsVerified } from '../../hooks/use-is-verified';
import { PatientStatusBadge } from './patient-status-badge';

const COLUMNS = 6;

type PatientsTableProps = {
  patients: PatientResponse[];
  query: string;
  counts: { active: number; archived: number; all: number };
  filtersActive: boolean;
  status?: PatientStatus;
  isPending: boolean;
  isError: boolean;
  errorMessage: string | null;
  page: number;
  pageCount: number;
  pageSize: number;
  total: number;
  onRetry: () => void;
  onReset: () => void;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  onOpenPatient: (id: string) => void;
  onCreate?: () => void;
};

export function PatientsTable({
  patients,
  query,
  counts,
  filtersActive,
  status,
  isPending,
  isError,
  errorMessage,
  page,
  pageCount,
  pageSize,
  total,
  onRetry,
  onReset,
  onPageChange,
  onPageSizeChange,
  onOpenPatient,
  onCreate,
}: PatientsTableProps) {
  const hasSearch = Boolean(query.trim());
  const isVerified = useIsVerified();
  const empty =
    !isPending && !isError && patients.length === 0 ? (
      status === PatientStatus.ARCHIVED &&
      counts.archived === 0 &&
      !hasSearch ? (
        <EmptyState
          icon={Archive}
          title="Aucun patient archivé"
          description="Les patients archivés depuis leur fiche apparaîtront ici."
        />
      ) : total === 0 && !filtersActive ? (
        <EmptyState
          icon={Users}
          title="Aucun patient"
          description="Créez votre premier patient pour commencer à prescrire des missions."
          action={
            <Button
              className="h-11 gap-2"
              onClick={onCreate}
              disabled={!onCreate || !isVerified}
              data-soon={!onCreate ? true : undefined}
            >
              <Plus className="size-4" aria-hidden />
              Nouveau patient
            </Button>
          }
        />
      ) : (
        <EmptyState
          icon={SearchX}
          title="Aucun patient ne correspond aux filtres"
          description="Ajustez ou réinitialisez les filtres actifs pour retrouver vos patients."
          action={
            <Button onClick={onReset} className="gap-2">
              <RotateCcw className="size-4" aria-hidden />
              Réinitialiser les filtres
            </Button>
          }
        />
      )
    ) : null;

  return (
    <div className="space-y-4">
      <div className="hidden overflow-hidden rounded-xl border bg-card md:block">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/50 hover:bg-muted/50">
              <TableHead className="font-semibold">Numéro</TableHead>
              <TableHead className="font-semibold">Patient</TableHead>
              <TableHead className="font-semibold">Statut</TableHead>
              <TableHead className="font-semibold">Consentement</TableHead>
              <TableHead className="font-semibold">Inscrit le</TableHead>
              <TableHead className="w-12" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {patients.map((patient, i) => (
              <motion.tr
                key={patient.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.03 }}
                onClick={() => onOpenPatient(patient.id)}
                className="cursor-pointer border-b transition-colors hover:bg-muted/40"
              >
                <TableCell className="font-sans text-[13px]">
                  <Highlight text={patient.uniqueNumber} query={query} />
                </TableCell>
                <TableCell>
                  <span className="flex items-center gap-2.5">
                    <PseudonymAvatar name={patient.pseudonym} size="sm" />
                    <span className="font-medium">
                      <Highlight text={patient.pseudonym} query={query} />
                    </span>
                  </span>
                </TableCell>
                <TableCell>
                  <PatientStatusBadge status={patient.status} />
                </TableCell>
                <TableCell>
                  <StatusBadge
                    label={patient.consentGiven ? 'Oui' : 'Non'}
                    tone={patient.consentGiven ? 'positive' : 'muted'}
                    dot={false}
                  />
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {formatDate(patient.createdAt)}
                </TableCell>
                <TableCell className="text-right">
                  <TooltipIconButton
                    label={`Ouvrir le détail de ${patient.pseudonym}`}
                    icon={ChevronRight}
                    onClick={() => onOpenPatient(patient.id)}
                  />
                </TableCell>
              </motion.tr>
            ))}

            {isPending && (
              <TableEmptyRow
                colSpan={COLUMNS}
                message="Chargement des patients…"
              />
            )}
            {!isPending && isError && (
              <TableEmptyRow
                colSpan={COLUMNS}
                message={errorMessage ?? 'Impossible de charger les patients.'}
                action={
                  <Button variant="outline" size="sm" onClick={onRetry}>
                    Réessayer
                  </Button>
                }
              />
            )}
            {empty === null && !isPending && !isError && total === 0 && (
              <TableEmptyRow
                colSpan={COLUMNS}
                message="Aucun patient à afficher."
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
          label="patient"
          className="hidden md:flex"
        />
      </div>

      {!isPending && !isError && patients.length > 0 && (
        <>
          <ul className="space-y-2.5 md:hidden">
            {patients.map((patient, i) => (
              <motion.li
                key={patient.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.04, duration: 0.25 }}
              >
                <button
                  type="button"
                  onClick={() => onOpenPatient(patient.id)}
                  className="w-full rounded-xl border bg-card p-4 text-left shadow-sm transition-shadow hover:shadow-md"
                  aria-label={`Fiche patient ${patient.pseudonym} ${patient.uniqueNumber}`}
                >
                  <div className="flex items-center gap-3">
                    <PseudonymAvatar name={patient.pseudonym} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-medium">
                          <Highlight text={patient.pseudonym} query={query} />
                        </span>
                        <PatientStatusBadge status={patient.status} />
                      </div>
                      <div className="mt-1 flex items-center justify-between gap-2 text-xs text-muted-foreground">
                        <span className="font-mono">
                          <Highlight
                            text={patient.uniqueNumber}
                            query={query}
                          />
                        </span>
                        <span className="flex items-center gap-2">
                          {patient.consentGiven
                            ? 'Consentement OK'
                            : 'Sans consentement'}
                          <ChevronRight className="size-4" aria-hidden />
                        </span>
                      </div>
                    </div>
                  </div>
                </button>
              </motion.li>
            ))}
          </ul>
          <TablePagination
            page={page}
            pageCount={pageCount}
            pageSize={pageSize}
            total={total}
            onPageChange={onPageChange}
            onPageSizeChange={onPageSizeChange}
            label="patient"
            className="rounded-xl border bg-card md:hidden"
          />
        </>
      )}

      {empty}
    </div>
  );
}
