import { useState } from 'react';

import { PageHeader } from '../../components/page-header';
import { PharmaciesFilterBar } from './components/pharmacies-filters';
import { PharmaciesTable } from './components/pharmacies-table';
import { PharmacyDetailSheet } from './components/pharmacy-detail-sheet';
import { usePharmaciesList } from './hooks/use-pharmacies-list';

export default function PharmaciesScreen() {
  const list = usePharmaciesList();
  const [selectedPharmacyId, setSelectedPharmacyId] = useState<string | null>(
    null,
  );
  const filtersActive = Boolean(list.filters.search || list.filters.status);
  const selectedPharmacy = list.pharmacies.find(
    (pharmacy) => pharmacy.id === selectedPharmacyId,
  );
  return (
    <div className="space-y-6">
      <PageHeader
        title="Officines partenaires"
        description="Points de retrait des plans alimentaires : approuvez les demandes et gérez les partenariats actifs."
      />
      <PharmaciesFilterBar
        filters={list.filters}
        onSearchChange={list.setSearch}
        onReset={list.resetFilters}
        onStatusChange={list.setStatus}
        shown={list.pharmacies.length}
        total={list.total}
      />
      <PharmaciesTable
        pharmacies={list.pharmacies}
        onSelectPharmacy={setSelectedPharmacyId}
        selectedPharmacyId={selectedPharmacyId}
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
      {selectedPharmacy && (
        <PharmacyDetailSheet
          pharmacy={selectedPharmacy}
          onClose={() => setSelectedPharmacyId(null)}
        />
      )}
    </div>
  );
}
