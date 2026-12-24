import { useState } from 'react';

import { PageHeader } from '../../components/page-header';
import type { AuditLog } from './audit.types';
import { AuditDetailSheet } from './components/audit-detail-sheet';
import { AuditSearchBar } from './components/audit-filters';
import { AuditTable } from './components/audit-table';
import { useAuditLogs } from './hooks/use-audit-logs';

export default function AuditScreen() {
  const list = useAuditLogs();
  const [selectedLog, setSelectedLog] = useState<AuditLog | null>(null);
  const searchActive = Boolean(list.filters.search.trim());

  return (
    <div className="space-y-6">
      <PageHeader
        title="Journal d’audit"
        description="Journal append-only des opérations sensibles · consultation, paiements et décisions administratives."
      />
      <AuditSearchBar
        search={list.filters.search}
        onSearchChange={list.setSearch}
      />
      <AuditTable
        auditLogs={list.auditLogs}
        isPending={list.isPending}
        isError={list.isError}
        errorMessage={list.errorMessage}
        searchActive={searchActive}
        page={list.page}
        pageCount={list.pageCount}
        pageSize={list.limit}
        total={list.total}
        onRetry={() => void list.refetch()}
        onPageChange={list.goToPage}
        onPageSizeChange={list.setPageSize}
        onResetSearch={list.resetSearch}
        onSelect={setSelectedLog}
      />
      <AuditDetailSheet
        log={selectedLog}
        onClose={() => setSelectedLog(null)}
      />
    </div>
  );
}
