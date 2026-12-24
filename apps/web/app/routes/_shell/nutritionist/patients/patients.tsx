import { Button } from '@nutrilink/ui/components/button';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';

import { PageHeader } from '../../components/page-header';
import { NewPatientDialog } from '../components/new-patient-dialog';
import { useIsVerified } from '../hooks/use-is-verified';
import { PatientsFilterBar } from './components/patients-filters';
import { PatientsTable } from './components/patients-table';
import { usePatientsList } from './hooks/use-patients-list';

export default function PatientsScreen() {
  const list = usePatientsList();
  const isVerified = useIsVerified();
  const navigate = useNavigate();
  const [createOpen, setCreateOpen] = useState(false);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Mes patients"
        description="Fichiers pseudonymisés · chaque patient est suivi de la consultation au retrait du plan."
        actions={
          <Button
            className="h-11 gap-2"
            disabled={!isVerified}
            onClick={() => setCreateOpen(true)}
          >
            <Plus className="size-4" aria-hidden />
            Nouveau patient
          </Button>
        }
      />

      <PatientsFilterBar
        filters={list.filters}
        counts={list.counts}
        shown={list.patients.length}
        total={list.total}
        onSearchChange={list.setSearch}
        onStatusChange={list.setStatus}
        onReset={list.resetFilters}
      />

      <PatientsTable
        patients={list.patients}
        query={list.search}
        status={list.filters.status}
        counts={list.counts}
        filtersActive={Boolean(list.search || list.filters.status)}
        isPending={list.isPending}
        isError={list.isError}
        errorMessage={list.errorMessage}
        page={list.page}
        pageCount={list.pageCount}
        pageSize={list.pageSize}
        total={list.total}
        onRetry={list.refetch}
        onReset={list.resetFilters}
        onPageChange={list.goToPage}
        onPageSizeChange={list.setPageSize}
        onOpenPatient={(id) =>
          navigate(`/nutritionist/patients/${encodeURIComponent(id)}`)
        }
        onCreate={() => setCreateOpen(true)}
      />

      <NewPatientDialog open={createOpen} onOpenChange={setCreateOpen} />
    </div>
  );
}
