import { logAudit as audit } from '../audit/audit.service';

export const MISSION_AUDIT_ACTIONS = {
  CREATED: 'mission.created',
  CANCELLED: 'mission.cancelled',
  EXECUTOR_SELECTED: 'mission.executor_selected',
  SWITCHED_PRIVATE: 'mission.switched_private',
  APPLICATION_SUBMITTED: 'mission.application_submitted',
  APPLICATION_WITHDRAWN: 'mission.application_withdrawn',
  MESSAGE_SENT: 'mission.message_sent',
  RATED: 'mission.rated',
} as const;

export const MISSION_RESOURCES_TYPE = {
  MISSION: 'mission',
  APPLICATION: 'application',
  MESSAGE: 'message',
  REVIEW: 'review',
} as const;

type MissionRef = {
  type: typeof MISSION_RESOURCES_TYPE.MISSION;
  id: string;
};

type ApplicationRef = {
  type: typeof MISSION_RESOURCES_TYPE.APPLICATION;
  id: string;
};

type MessageRef = {
  type: typeof MISSION_RESOURCES_TYPE.MESSAGE;
  id: string;
};

type ReviewRef = {
  type: typeof MISSION_RESOURCES_TYPE.REVIEW;
  id: string;
};

export type MissionAuditEvent =
  | {
      action: typeof MISSION_AUDIT_ACTIONS.CREATED;
      resource: MissionRef;
      metadata: {
        missionNumber: string;
        patientId: string;
        type: string;
        status: string;
      };
    }
  | {
      action: typeof MISSION_AUDIT_ACTIONS.CANCELLED;
      resource: MissionRef;
      metadata: {
        missionNumber: string;
        previousStatus: string;
        rejectedApplications: number;
      };
    }
  | {
      action: typeof MISSION_AUDIT_ACTIONS.EXECUTOR_SELECTED;
      resource: MissionRef;
      metadata: {
        missionNumber: string;
        applicationId: string;
        executorId: string;
        fixedFee: number;
        rejectedApplications: number;
      };
    }
  | {
      action: typeof MISSION_AUDIT_ACTIONS.SWITCHED_PRIVATE;
      resource: MissionRef;
      metadata: {
        missionNumber: string;
        previousStatus: string;
        rejectedApplications: number;
      };
    }
  | {
      action: typeof MISSION_AUDIT_ACTIONS.APPLICATION_SUBMITTED;
      resource: ApplicationRef;
      metadata: {
        missionId: string;
        nutritionistId: string;
        proposedPrice: number;
      };
    }
  | {
      action: typeof MISSION_AUDIT_ACTIONS.APPLICATION_WITHDRAWN;
      resource: ApplicationRef;
      metadata: { missionId: string; nutritionistId: string };
    }
  | {
      action: typeof MISSION_AUDIT_ACTIONS.MESSAGE_SENT;
      resource: MessageRef;
      metadata: { missionId: string; senderId: string };
    }
  | {
      action: typeof MISSION_AUDIT_ACTIONS.RATED;
      resource: ReviewRef;
      metadata: {
        missionId: string;
        executorId: string;
        overallRating: number;
      };
    };

export const logAudit = audit<MissionAuditEvent>;
