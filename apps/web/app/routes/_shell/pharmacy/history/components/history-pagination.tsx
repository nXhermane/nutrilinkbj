import { useState } from 'react';

import { TablePagination } from '~/routes/_shell/components/table-pagination';

const DEFAULT_PAGE_SIZE = 10;

export interface CursorPaginationState {
  page: number;
  pageSize: number;
  cursor: string | undefined;
  navigateToPage: (
    nextPage: number,
    nextCursor: string | null | undefined,
    isFetching: boolean,
  ) => void;
  changePageSize: (size: number) => void;
}

export function useCursorPagination(): CursorPaginationState {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [cursors, setCursors] = useState<(string | undefined)[]>([undefined]);

  function navigateToPage(
    nextPage: number,
    nextCursor: string | null | undefined,
    isFetching: boolean,
  ) {
    if (isFetching || nextPage === page) return;
    if (nextPage < page) {
      setPage(nextPage);
      return;
    }
    if (nextPage === page + 1 && nextCursor) {
      setCursors((current) => [...current.slice(0, page), nextCursor]);
      setPage(nextPage);
    }
  }

  function changePageSize(size: number) {
    setPage(1);
    setPageSize(size);
    setCursors([undefined]);
  }

  return {
    page,
    pageSize,
    cursor: cursors[page - 1],
    navigateToPage,
    changePageSize,
  };
}

interface HistoryPaginationProps {
  pagination: CursorPaginationState;
  total: number;
  nextCursor: string | null | undefined;
  isFetching: boolean;
  label: string;
  className: string;
}

export function HistoryPagination({
  pagination,
  total,
  nextCursor,
  isFetching,
  label,
  className,
}: HistoryPaginationProps) {
  const pageCount = nextCursor
    ? Math.max(pagination.page, Math.ceil(total / pagination.pageSize))
    : pagination.page;

  return (
    <TablePagination
      page={pagination.page}
      pageCount={pageCount}
      pageSize={pagination.pageSize}
      total={total}
      onPageChange={(nextPage) =>
        pagination.navigateToPage(nextPage, nextCursor, isFetching)
      }
      onPageSizeChange={pagination.changePageSize}
      label={label}
      className={className}
    />
  );
}
