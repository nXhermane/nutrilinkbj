import type { PaymentMethod as PaymentMethodType } from '@nutrilink/database/enums';

import type { printWithdrawal, searchWithdrawal } from './counter.mutations';

export type SearchResult = Awaited<ReturnType<typeof searchWithdrawal>>;
export type WorkflowContext = SearchResult & {
  code: string;
  isReprint: boolean;
  isPickupResume: boolean;
};
export type PaymentRecord = NonNullable<SearchResult['lastPayment']>;
type CreatedPrintRecord = Awaited<ReturnType<typeof printWithdrawal>>;
export type PrintRecord = Omit<
  CreatedPrintRecord,
  'appliedWatermark' | 'printedAt'
> &
  Partial<Pick<CreatedPrintRecord, 'appliedWatermark' | 'printedAt'>>;

export type CounterError = {
  title: string;
  message: string;
  refocusCode?: boolean;
};

export type PaymentMethod = PaymentMethodType;
