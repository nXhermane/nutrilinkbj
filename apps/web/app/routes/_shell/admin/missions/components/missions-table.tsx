import type { ListAdminMissionsResponse } from '@nutrilink/api/schemas';
import { MissionType } from '@nutrilink/database/enums';
import { Button } from '@nutrilink/ui/components/button';
import { Card } from '@nutrilink/ui/components/card';
import { Spinner } from '@nutrilink/ui/components/spinner';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@nutrilink/ui/components/table';
import { ChevronDown, ClipboardList, RotateCcw, SearchX } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

import {
  formatDate,
  formatFcfa,
  formatProfileName,
  formatRelative,
  formatWithdrawalCode,
} from '~/lib/format';
import { CopyableRef } from '~/routes/_shell/components/copiable-ref';
import { EmptyState } from '~/routes/_shell/components/empty-state';

import {
  MissionStatusBadge,
  StatusBadge,
} from '../../../components/status-badge';
import { TableEmptyRow } from '../../../components/table-empty-row';
import { TablePagination } from '../../../components/table-pagination';

const COLUMNS = 8;

type MissionsTableProps = {
  missions: ListAdminMissionsResponse['missions'];
  selectedMissionId: string | null;
  onSelectMission: (missionId: string | null) => void;
  isPending: boolean;
  isError: boolean;
  errorMessage: string | null;
  filtersActive: boolean;
  page: number;
  pageCount: number;
  pageSize: number;
  total: number;
  onRetry: () => void;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  onReset: () => void;
};

export const MissionsTable = ({
  missions,
  selectedMissionId,
  onSelectMission,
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
}: MissionsTableProps) => {
  return (
    <>
      <div className="hidden overflow-hidden rounded-xl border bg-card md:block">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/50 hover:bg-muted/50">
              <TableHead className="font-semibold">Mission</TableHead>
              <TableHead className="font-semibold">Type</TableHead>
              <TableHead className="font-semibold">Patient</TableHead>
              <TableHead className="font-semibold">Prescripteur</TableHead>
              <TableHead className="font-semibold">Exécutant</TableHead>
              <TableHead className="font-semibold">Tarif</TableHead>
              <TableHead className="font-semibold">Statut</TableHead>
              <TableHead className="text-right font-semibold">Créée</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {missions.map((m) => (
              <AdminMissionRow
                key={m.id}
                mission={m}
                expanded={selectedMissionId === m.id}
                onToggle={() =>
                  onSelectMission(selectedMissionId === m.id ? null : m.id)
                }
              />
            ))}
            {isPending && (
              <TableEmptyRow
                colSpan={COLUMNS}
                message="Chargement des missions…"
              />
            )}
            {!isPending && isError && (
              <TableEmptyRow
                colSpan={COLUMNS}
                message={errorMessage ?? 'Impossible de charger les missions.'}
                action={
                  <Button variant="outline" size="sm" onClick={onRetry}>
                    Réessayer
                  </Button>
                }
              />
            )}
            {!isPending && !isError && missions.length === 0 && (
              <TableEmptyRow
                colSpan={COLUMNS}
                icon={filtersActive ? SearchX : ClipboardList}
                message={
                  filtersActive
                    ? 'Aucune mission ne correspond aux filtres.'
                    : 'Aucune mission enregistrée.'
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
          label="mission"
        />
      </div>

      <div className="space-y-3 md:hidden">
        <AnimatePresence initial={false}>
          {missions.map((m, i) => (
            <motion.div
              key={m.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.04 }}
            >
              <Card
                className="rounded-xl border bg-card p-4"
                onClick={() =>
                  onSelectMission(selectedMissionId === m.id ? null : m.id)
                }
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-mono text-sm font-semibold">
                      <CopyableRef
                        value={m.missionNumber}
                        label="N° de mission"
                        className="min-h-10"
                      />
                    </p>
                    <button
                      type="button"
                      className="mt-0.5 block w-full text-left"
                      aria-expanded={selectedMissionId === m.id}
                    >
                      <span className="block text-xs text-muted-foreground">
                        {m.patient?.pseudonym} ·{' '}
                        {m.prescriber ? formatProfileName(m.prescriber) : '·'}
                      </span>
                    </button>
                  </div>
                  <MissionStatusBadge status={m.status} />
                </div>
                <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
                  <StatusBadge
                    label={
                      m.type === MissionType.PUBLIC ? 'Publique' : 'Privée'
                    }
                    tone={m.type === MissionType.PUBLIC ? 'info' : 'warning'}
                    dot={false}
                  />
                  <span className="font-mono">
                    {m.fixedFee ? formatFcfa(m.fixedFee) : '·'}
                  </span>
                </div>
                <AnimatePresence initial={false}>
                  {selectedMissionId === m.id && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className="overflow-hidden"
                    >
                      <MissionDetails mission={m} />
                    </motion.div>
                  )}
                </AnimatePresence>
              </Card>
            </motion.div>
          ))}
        </AnimatePresence>
        {isPending && (
          <EmptyState
            iconComponent={<Spinner />}
            title="Chargement des missions…"
          />
        )}
        {!isPending && isError && (
          <EmptyState
            icon={ClipboardList}
            title={errorMessage ?? 'Impossible de charger les missions.'}
            action={
              <Button variant="outline" size="sm" onClick={onRetry}>
                Réessayer
              </Button>
            }
          />
        )}
        {!isPending && !isError && missions.length === 0 && (
          <EmptyState
            compact
            title="Aucune mission"
            icon={filtersActive ? SearchX : ClipboardList}
            description={
              filtersActive
                ? 'Aucune mission ne correspond aux filtres.'
                : 'Aucune mission enregistrée.'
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
        <TablePagination
          page={page}
          pageCount={pageCount}
          pageSize={pageSize}
          total={total}
          onPageChange={onPageChange}
          onPageSizeChange={onPageSizeChange}
          label="mission"
          className="rounded-xl border bg-card"
        />
      </div>
    </>
  );
};

function AdminMissionRow({
  mission,
  expanded,
  onToggle,
}: {
  mission: ListAdminMissionsResponse['missions'][number];
  expanded: boolean;
  onToggle: () => void;
}) {
  return (
    <>
      <TableRow
        className="cursor-pointer"
        onClick={onToggle}
        aria-expanded={expanded}
      >
        <TableCell className="font-mono text-xs font-semibold">
          <span className="inline-flex items-center gap-1">
            <ChevronDown
              className={`size-3.5 transition-transform ${expanded ? 'rotate-180' : ''}`}
              aria-hidden
            />
            <CopyableRef
              value={mission.missionNumber}
              className="font-mono font-semibold"
              label="N° de mission"
            />
          </span>
        </TableCell>
        <TableCell>
          <StatusBadge
            label={mission.type === MissionType.PUBLIC ? 'Publique' : 'Privée'}
            tone={mission.type === MissionType.PUBLIC ? 'info' : 'warning'}
            dot={false}
          />
        </TableCell>
        <TableCell className="text-sm">
          {mission.patient?.pseudonym ?? '.'}
        </TableCell>
        <TableCell className="text-sm">
          {mission.prescriber ? formatProfileName(mission.prescriber) : '·'}
        </TableCell>
        <TableCell className="text-sm">
          {mission.executor ? (
            formatProfileName(mission.executor)
          ) : (
            <span className="text-muted-foreground">·</span>
          )}
        </TableCell>
        <TableCell className="font-mono text-xs">
          {mission.fixedFee ? formatFcfa(mission.fixedFee) : '·'}
        </TableCell>
        <TableCell>
          <MissionStatusBadge status={mission.status} />
        </TableCell>
        <TableCell className="text-right text-xs text-muted-foreground">
          {formatRelative(mission.createdAt)}
        </TableCell>
      </TableRow>
      <AnimatePresence initial={false}>
        {expanded && (
          <TableRow>
            <TableCell colSpan={8} className="bg-muted/30 p-0">
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="overflow-hidden"
              >
                <MissionDetails mission={mission} />
              </motion.div>
            </TableCell>
          </TableRow>
        )}
      </AnimatePresence>
    </>
  );
}

function MissionDetails({
  mission,
}: {
  mission: ListAdminMissionsResponse['missions'][number];
}) {
  return (
    <div className="grid gap-4 p-4 sm:grid-cols-3">
      {mission.withdrawalCode && (
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Code de retrait
          </p>
          <p className="mt-1 font-mono text-lg font-semibold tracking-widest">
            <CopyableRef
              value={mission.withdrawalCode}
              label="Code de retrait"
              display={formatWithdrawalCode(mission.withdrawalCode)}
              className="max-md:min-h-10"
            />
          </p>
        </div>
      )}
      <div className="space-y-1 text-sm">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          Dates clés
        </p>
        <p>Soumission : {formatDate(mission.submissionDeadline)}</p>
        <p>Retrait prévu : {formatDate(mission.pickupDate)}</p>
        <p>Expiration : {formatDate(mission.pickupExpirationDate)}</p>
      </div>
      <div className="space-y-1 text-sm flex-1">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          Consignes spéciales
        </p>
        <p className="text-muted-foreground text-wrap">
          {mission.specialInstructions ?? '·'}
        </p>
      </div>
    </div>
  );
}
