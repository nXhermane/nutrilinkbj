import { logAudit as audit } from '../audit/audit.service';

export const BILLING_AUDIT_ACTIONS = {
  PAYMENT_RECORDED: 'billing.payment_recorded',
  DISTRIBUTION_PAID: 'billing.distribution_paid',
  DISPUTE_OPENED: 'billing.dispute_opened',
  DISPUTE_ARBITRATED: 'billing.dispute_arbitrated',
} as const;

export const BILLING_RESOURCES_TYPE = {
  PAYMENT: 'payment',
  REVENUE_SPLIT: 'revenue_split',
  DISPUTE: 'dispute',
} as const;

type PaymentRef = {
  type: typeof BILLING_RESOURCES_TYPE.PAYMENT;
  id: string;
};

type RevenueSplitRef = {
  type: typeof BILLING_RESOURCES_TYPE.REVENUE_SPLIT;
  id: string;
};

type DisputeRef = {
  type: typeof BILLING_RESOURCES_TYPE.DISPUTE;
  id: string;
};

export type BillingAuditEvent =
  | {
      action: typeof BILLING_AUDIT_ACTIONS.PAYMENT_RECORDED;
      resource: PaymentRef;
      metadata: {
        missionId: string;
        pharmacyId: string;
        totalAmount: number;
        paymentMethod: string;
        isReprint: boolean;
        splitsCount: number;
      };
    }
  | {
      action: typeof BILLING_AUDIT_ACTIONS.DISTRIBUTION_PAID;
      resource: RevenueSplitRef;
      metadata: {
        paymentId: string;
        recipientType: string;
        recipientId: string | null;
        amount: number;
        transferReference: string;
      };
    }
  | {
      action: typeof BILLING_AUDIT_ACTIONS.DISPUTE_OPENED;
      resource: DisputeRef;
      metadata: {
        missionId: string;
        openedById: string;
        reason: string;
      };
    }
  | {
      action: typeof BILLING_AUDIT_ACTIONS.DISPUTE_ARBITRATED;
      resource: DisputeRef;
      metadata: {
        missionId: string;
        status: string;
        hasRefundImpact: boolean;
        resolutionSummary: string;
      };
    };

export const logAudit = audit<BillingAuditEvent>;
