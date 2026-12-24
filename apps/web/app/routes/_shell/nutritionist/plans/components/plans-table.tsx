import type { MealPlanResponse } from '@nutrilink/api/schemas';
import { PlanStatus } from '@nutrilink/database/enums';
import { Button } from '@nutrilink/ui/components/button';
import { Spinner } from '@nutrilink/ui/components/spinner';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@nutrilink/ui/components/table';
import { toast } from '@nutrilink/ui/components/toast';
import { cn } from '@nutrilink/ui/lib/utils';
import {
  ArrowUpRight,
  ChevronRight,
  Eye,
  FileText,
  Loader2,
  Star,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';
import { useNavigate } from 'react-router';

import { getErrorMessage } from '~/lib/error';
import { formatDate, formatPlanNote } from '~/lib/format';
import { useDocumentViewer } from '~/routes/_shell/components/document-viewer';
import { EmptyState } from '~/routes/_shell/components/empty-state';
import { fetchNutritionistMealPlanDocument } from '~/routes/_shell/nutritionist/nutritionist.utils';

import { TablePagination } from '../../../components/table-pagination';
import { TooltipIconButton } from '../../../components/tooltip-icon-button';
import { PlanStatusBadge } from '../../components/plan-status-badge';
import { PseudonymAvatar } from '../../components/pseudonym-avatar';

type PlansTableProps = {
  plans: MealPlanResponse[];
  selectedPlanId: string | null;
  onSelectPlan: (planId: string) => void;
  isPending: boolean;
  isError: boolean;
  errorMessage: string | null;
  page: number;
  pageCount: number;
  pageSize: number;
  total: number;
  onRetry: () => void;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
};

export const PlansTable = ({
  plans,
  selectedPlanId,
  onSelectPlan,
  isPending,
  isError,
  errorMessage,
  page,
  pageCount,
  pageSize,
  total,
  onRetry,
  onPageChange,
  onPageSizeChange,
}: PlansTableProps) => {
  if (isPending) {
    return (
      <EmptyState iconComponent={<Spinner />} title={'Chargement des plans…'} />
    );
  }

  if (!isPending && isError) {
    return (
      <EmptyState
        title={errorMessage ?? 'Impossible de charger les plans alimentaires.'}
        action={
          <Button variant="outline" size="sm" onClick={onRetry}>
            Réessayer
          </Button>
        }
      />
    );
  }

  if (!isPending && total === 0) {
    return (
      <EmptyState
        icon={FileText}
        title="Aucun plan à afficher"
        description="Les plans apparaissent dès qu'un exécutant en dépose un sur une mission."
      />
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/50 hover:bg-muted/50">
            <TableHead className="font-semibold">Plan</TableHead>
            <TableHead className="hidden font-semibold sm:table-cell">
              Patient
            </TableHead>
            <TableHead className="hidden font-semibold md:table-cell">
              Mission
            </TableHead>
            <TableHead className="font-semibold">Statut</TableHead>
            <TableHead className="hidden font-semibold lg:table-cell">
              Note
            </TableHead>
            <TableHead className="hidden font-semibold lg:table-cell">
              Versions
            </TableHead>
            <TableHead className="hidden font-semibold md:table-cell">
              Remis le
            </TableHead>
            <TableHead className="text-right font-semibold">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {plans.map((plan, i) => (
            <PlanRow
              key={plan.id}
              plan={plan}
              index={i}
              onOpenDetail={() => onSelectPlan(plan.id)}
              selectedPlanId={selectedPlanId}
            />
          ))}
        </TableBody>
      </Table>

      <TablePagination
        page={page}
        pageCount={pageCount}
        pageSize={pageSize}
        total={total}
        onPageChange={onPageChange}
        onPageSizeChange={onPageSizeChange}
        label="plan"
      />
    </div>
  );
};

function PlanRow({
  plan,
  index,
  onOpenDetail,
  selectedPlanId,
}: {
  plan: MealPlanResponse;
  index: number;
  onOpenDetail: () => void;
  selectedPlanId: string | null;
}) {
  const navigate = useNavigate();
  const { openDocument } = useDocumentViewer();
  const [isPreviewLoading, setIsPreviewLoading] = useState(false);
  const canPreviewPlan =
    plan.status !== PlanStatus.REVOKED && Boolean(plan.activeVersion);

  const previewPlan = async () => {
    if (!canPreviewPlan) return;
    setIsPreviewLoading(true);
    try {
      const documentBlob = await fetchNutritionistMealPlanDocument(
        plan.id,
        plan.activeVersionNumber,
      );
      openDocument({
        blob: documentBlob,
        fileName: `Plan ${plan.planNumber} · version ${plan.activeVersionNumber}`,
        mimeType: 'application/pdf',
      });
    } catch (error) {
      toast.add({
        type: 'error',
        title: 'Aperçu impossible',
        description: getErrorMessage(
          error,
          'Le document du plan alimentaire n’a pas pu être chargé.',
        ),
      });
    } finally {
      setIsPreviewLoading(false);
    }
  };

  return (
    <motion.tr
      key={plan.id}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index * 0.03, 0.3) }}
      className={cn(
        'cursor-pointer border-b transition-colors hover:bg-muted/40',
        plan.id === selectedPlanId && 'bg-muted/40',
      )}
      onClick={onOpenDetail}
      aria-label={`Ouvrir le détail du plan ${plan.planNumber}`}
    >
      <TableCell className="max-w-40 sm:max-w-56">
        <p className="truncate font-mono text-xs font-semibold">
          {plan.planNumber}
        </p>
      </TableCell>
      <TableCell className="hidden sm:table-cell">
        {plan.patient && (
          <span className="flex items-center gap-2">
            <PseudonymAvatar
              name={plan.patient.pseudonym}
              size="sm"
              className="size-6 text-[10px]"
            />
            <span className="truncate text-sm">{plan.patient.pseudonym}</span>
          </span>
        )}
      </TableCell>
      <TableCell className="hidden font-mono text-xs md:table-cell">
        {plan.mission.missionNumber}
      </TableCell>
      <TableCell>
        <PlanStatusBadge status={plan.status} />
      </TableCell>
      <TableCell className="hidden lg:table-cell">
        {plan.mission.rating ? (
          <span className="flex items-center gap-1 text-xs font-semibold">
            <Star
              className="size-3 fill-amber-400 text-amber-400"
              aria-hidden
            />
            {formatPlanNote(plan.mission.rating)}/5
          </span>
        ) : (
          <span className="text-muted-foreground">·</span>
        )}
      </TableCell>
      <TableCell className="hidden lg:table-cell">
        <span className="font-mono text-xs">v{plan.activeVersionNumber}</span>
        <span className="text-xs text-muted-foreground">
          {' '}
          / {plan.versions.length}
        </span>
      </TableCell>
      <TableCell className="hidden text-xs text-muted-foreground md:table-cell">
        {plan.firstDeliveredAt ? formatDate(plan.firstDeliveredAt) : '·'}
      </TableCell>
      <TableCell className="text-right">
        <div className="flex items-center justify-end gap-0.5">
          <TooltipIconButton
            label={
              isPreviewLoading
                ? `Chargement du plan ${plan.planNumber}`
                : `Voir le plan ${plan.planNumber}`
            }
            icon={isPreviewLoading ? Loader2 : Eye}
            className={isPreviewLoading ? '[&_svg]:animate-spin' : undefined}
            disabled={!canPreviewPlan || isPreviewLoading}
            onClick={(event) => {
              event.stopPropagation();
              void previewPlan();
            }}
          />
          <TooltipIconButton
            label={`Ouvrir la mission ${plan.mission.missionNumber}`}
            icon={ArrowUpRight}
            className="hidden sm:inline-flex"
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/nutritionist/missions/${plan.missionId}`);
            }}
          />
          <TooltipIconButton
            label={`Ouvrir le détail du plan ${plan.planNumber}`}
            icon={ChevronRight}
            onClick={(e) => {
              e.stopPropagation();
              onOpenDetail();
            }}
          />
        </div>
      </TableCell>
    </motion.tr>
  );
}
