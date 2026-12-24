import { useState } from 'react';

import { PageHeader } from '../../components/page-header';
import { PlanDetailSheet } from '../components/plan-detail-sheet';
import { PlansTable } from './components/plans-table';
import { usePlansList } from './hooks/use-plans-list';

export default function PlansScreen() {
  const list = usePlansList();
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
  const selectedPlan = list.plans.find((plan) => plan.id === selectedPlanId);
  return (
    <div className="space-y-6">
      <PageHeader
        title="Plans alimentaires"
        description="Tous les plans marqués, leur cycle de vie et leur traçabilité. Les documents ne sont jamais téléchargeables."
      />
      <PlansTable
        errorMessage={list.errorMessage}
        isError={list.isError}
        isPending={list.isPending}
        onPageChange={list.goToPage}
        onRetry={list.refetch}
        onSelectPlan={setSelectedPlanId}
        selectedPlanId={selectedPlanId}
        page={list.page}
        pageCount={list.pageCount}
        plans={list.plans}
        total={list.total}
        pageSize={list.limit}
        onPageSizeChange={list.setPageSize}
      />
      {selectedPlan && (
        <PlanDetailSheet
          plan={selectedPlan}
          onClose={() => setSelectedPlanId(null)}
        />
      )}
    </div>
  );
}
