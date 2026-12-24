import { useState } from 'react';

import { PageHeader } from '../../components/page-header';
import { NutritionistDetailSheet } from './components/nutritionist-detail-sheet';
import { NutritionistsFilterBar } from './components/nutritionists-filters';
import { NutritionistsTable } from './components/nutritionists-table';
import { useNutritionistsList } from './hooks/use-nutritionists-list';

export default function NutritionistsScreen() {
  const list = useNutritionistsList();
  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(
    null,
  );
  const filtersActive = Boolean(
    list.filters.search || list.filters.isVerified !== undefined,
  );
  const selectedProfile = list.profiles.find(
    (profile) => profile.id === selectedProfileId,
  );
  return (
    <div className="space-y-6">
      <PageHeader
        title="Nutritionnistes"
        description="Profils professionnels et approbation avant exercice."
      />
      <NutritionistsFilterBar
        filters={list.filters}
        onSearchChange={list.setSearch}
        onReset={list.resetFilters}
        onStatusChange={list.setStatus}
        shown={list.profiles.length}
        total={list.total}
      />
      <NutritionistsTable
        profiles={list.profiles}
        onSelectProfile={setSelectedProfileId}
        selectedProfileId={selectedProfileId}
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
        onReset={list.resetFilters}
        query={list.filters.search}
      />

      {selectedProfile && (
        <NutritionistDetailSheet
          profile={selectedProfile}
          onClose={() => setSelectedProfileId(null)}
        />
      )}
    </div>
  );
}
