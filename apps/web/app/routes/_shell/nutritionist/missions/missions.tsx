import { Button } from '@nutrilink/ui/components/button';
import { Plus } from 'lucide-react';
import { useNavigate } from 'react-router';

import { PageHeader } from '../../components/page-header';
import { useIsVerified } from '../hooks/use-is-verified';
import { MissionsFilterBar } from './components/missions-filters';
import { MissionsTable } from './components/missions-table';
import { useMissionsList } from './hooks/use-missions-list';

export default function MissionsScreen() {
  const isVerified = useIsVerified();
  const navigate = useNavigate();
  const list = useMissionsList();

  return (
    <div>
      <PageHeader
        title="Missions"
        description="Suivez vos prescriptions et vos exécutions, de la publication à la remise en officine."
        actions={
          <Button
            disabled={!isVerified}
            className="h-11 gap-2"
            onClick={() => navigate('/nutritionist/missions/new')}
          >
            <Plus className="size-4" aria-hidden />
            Nouvelle mission
          </Button>
        }
      />

      <MissionsFilterBar
        filters={list.filters}
        onClosedChange={list.setClosed}
        onExecutedChange={list.setExecuted}
        onReset={list.resetFilters}
        onSearchChange={list.setSearch}
        onStatusChange={list.setStatus}
        shown={list.missions.length}
        total={list.total}
      />

      <MissionsTable
        missions={list.missions}
        query={list.filters.search ?? ''}
        filtersActive={Boolean(
          list.filters.search?.trim() ||
          list.filters.status ||
          list.filters.closed !== undefined,
        )}
        isPending={list.isPending}
        isError={list.isError}
        errorMessage={list.errorMessage}
        page={list.page}
        pageCount={list.pageCount}
        pageSize={list.limit}
        total={list.total}
        onRetry={() => void list.refetch()}
        onReset={list.resetFilters}
        onPageChange={list.goToPage}
        onPageSizeChange={list.setPageSize}
      />
    </div>
  );
}
