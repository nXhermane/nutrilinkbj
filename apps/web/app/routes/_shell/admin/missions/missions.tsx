import { useState } from 'react';

import { PageHeader } from '../../components/page-header';
import { MissionsFilterBar } from './components/missions-filters';
import { MissionsTable } from './components/missions-table';
import { useMissionsList } from './hooks/use-missions-list';

export default function MissionsScreen() {
  const list = useMissionsList();
  const [selectedMissionId, setSelectedMissionId] = useState<string | null>(
    null,
  );
  const filtersActive = Boolean(
    list.filters.search || list.filters.type || list.filters.status,
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Missions de la plateforme"
        description="Vue lecture seule de toutes les missions · supervision et traçabilité, sans action opérationnelle."
      />
      <MissionsFilterBar
        filters={list.filters}
        onSearchChange={list.setSearch}
        onReset={list.resetFilters}
        onStatusChange={list.setStatus}
        onTypeChange={list.setType}
        shown={list.missions.length}
        total={list.total}
      />
      <MissionsTable
        onReset={list.resetFilters}
        missions={list.missions}
        selectedMissionId={selectedMissionId}
        onSelectMission={setSelectedMissionId}
        isPending={list.isPending}
        isError={list.isError}
        errorMessage={list.errorMessage}
        filtersActive={filtersActive}
        page={list.page}
        pageCount={list.pageCount}
        pageSize={list.limit}
        total={list.total}
        onRetry={() => void list.refetch()}
        onPageChange={list.goToPage}
        onPageSizeChange={list.setPageSize}
      />
    </div>
  );
}
