import type { UserRole } from '@nutrilink/database';

import { logAudit as audit } from '../audit/audit.service';
export const ACCESS_AUDIT_ACTIONS = {
  ACCOUNT_INVITED: 'access.account.invited',
  ACCOUNT_INVITATION_RESENT: 'access.account.invitation.resent',
  ACCOUNT_INVITATION_REVOKED: 'access.account.invitation.revoked',
  ACCOUNT_ACTIVATED: 'access.account.activated',
  ACCOUNT_SUSPENDED: 'access.account.suspended',
  ACCOUNT_REACTIVATED: 'access.account.reactivated',
  ACCOUNT_REVOKED: 'access.account.revoked',
} as const;

export const ACCESS_RESOURCES_TYPE = {
  USER: 'user',
  INVITATION: 'invitation',
};
export const STATUS_AUDIT_ACTIONS = {
  suspend: ACCESS_AUDIT_ACTIONS.ACCOUNT_SUSPENDED,
  reactivate: ACCESS_AUDIT_ACTIONS.ACCOUNT_REACTIVATED,
  revoke: ACCESS_AUDIT_ACTIONS.ACCOUNT_REVOKED,
} as const;

type InvitationMetadata = {
  email: string;
  role: UserRole;
  invitationId: string;
};

type AccountMetadata = { email: string; role: UserRole };

export type AccessAuditEvent =
  | {
      action: typeof ACCESS_AUDIT_ACTIONS.ACCOUNT_INVITED;
      resource: { type: typeof ACCESS_RESOURCES_TYPE.USER; id: string };
      metadata: InvitationMetadata;
    }
  | {
      action: typeof ACCESS_AUDIT_ACTIONS.ACCOUNT_INVITATION_RESENT;
      resource: { type: typeof ACCESS_RESOURCES_TYPE.INVITATION; id: string };
      metadata: InvitationMetadata;
    }
  | {
      action: typeof ACCESS_AUDIT_ACTIONS.ACCOUNT_INVITATION_REVOKED;
      resource: { type: typeof ACCESS_RESOURCES_TYPE.INVITATION; id: string };
      metadata: InvitationMetadata;
    }
  | {
      action: typeof ACCESS_AUDIT_ACTIONS.ACCOUNT_ACTIVATED;
      resource: { type: typeof ACCESS_RESOURCES_TYPE.USER; id: string };
      metadata: InvitationMetadata;
    }
  | {
      action:
        | typeof ACCESS_AUDIT_ACTIONS.ACCOUNT_SUSPENDED
        | typeof ACCESS_AUDIT_ACTIONS.ACCOUNT_REACTIVATED
        | typeof ACCESS_AUDIT_ACTIONS.ACCOUNT_REVOKED;
      resource: { type: typeof ACCESS_RESOURCES_TYPE.USER; id: string };
      metadata: AccountMetadata;
    };

export const logAudit = audit<AccessAuditEvent>;
