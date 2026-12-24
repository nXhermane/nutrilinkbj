import {
  ApplicationStatus,
  BudgetTier,
  Gender,
  MissionStatus,
  OnpbSection,
  PatientStatus,
  PlanStatus,
  PharmacyStatus,
  ReportStatus,
  UserRole,
  UserStatus,
  PaymentStatus,
  PaymentMethod,
} from '@nutrilink/database/enums';
import {
  Banknote,
  CreditCard,
  Handshake,
  Printer,
  Salad,
  SearchCheck,
  ShieldCheck,
  Smartphone,
  Store,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react/types';

export type BadgeTone =
  | 'neutral'
  | 'info'
  | 'positive'
  | 'warning'
  | 'danger'
  | 'muted'
  | 'emerald';

export type UserRoleMeta = {
  label: string;
  emoji: string;
  icon: LucideIcon;
  home: string;
  tone: BadgeTone;
};

export type UserStatusMeta = {
  label: string;
  tone: BadgeTone;
  hint: string;
};

export const USER_ROLE_META: Record<UserRole, UserRoleMeta> = {
  [UserRole.ADMIN]: {
    label: 'Administrateur',
    emoji: '⚙️',
    icon: ShieldCheck,
    home: '/admin',
    tone: 'neutral',
  },
  [UserRole.NUTRITIONIST]: {
    label: 'Nutritionniste',
    emoji: '🥗',
    icon: Salad,
    home: '/nutritionist',
    tone: 'positive',
  },
  [UserRole.PHARMACY]: {
    label: 'Officine',
    emoji: '🏥',
    icon: Store,
    home: '/pharmacy',
    tone: 'info',
  },
};

export const USER_STATUS_META: Record<UserStatus, UserStatusMeta> = {
  [UserStatus.ACTIVE]: {
    label: 'Actif',
    tone: 'positive',
    hint: 'Compte opérationnel : connexion et rôle pleinement disponibles.',
  },
  [UserStatus.INVITED]: {
    label: 'Invité',
    tone: 'info',
    hint: "Activation d'invitation en attente : le compte n'a encore aucun accès.",
  },
  [UserStatus.SUSPENDED]: {
    label: 'Suspendu',
    tone: 'warning',
    hint: "Connexion bloquée temporairement par l'administration.",
  },
  [UserStatus.REVOKED]: {
    label: 'Révoqué',
    tone: 'danger',
    hint: 'Accès retiré définitivement : la session est fermée.',
  },
};

export const ROLE_HOME: Record<UserRole, string> = {
  [UserRole.ADMIN]: USER_ROLE_META[UserRole.ADMIN].home,
  [UserRole.NUTRITIONIST]: USER_ROLE_META[UserRole.NUTRITIONIST].home,
  [UserRole.PHARMACY]: USER_ROLE_META[UserRole.PHARMACY].home,
};

export const ROLE_LABELS: Record<UserRole, string> = {
  [UserRole.ADMIN]: USER_ROLE_META[UserRole.ADMIN].label,
  [UserRole.NUTRITIONIST]: USER_ROLE_META[UserRole.NUTRITIONIST].label,
  [UserRole.PHARMACY]: USER_ROLE_META[UserRole.PHARMACY].label,
};

export const ONPB_SECTION_LABELS = {
  [OnpbSection.A]: "Pharmacie d'officine",
  [OnpbSection.B]: 'Industrie et distribution pharmaceutique',
  [OnpbSection.C]: 'Autres activités pharmaceutiques',
} satisfies Record<OnpbSection, string>;

export const ROLE_ICONS: Record<UserRole, LucideIcon> = {
  [UserRole.ADMIN]: USER_ROLE_META[UserRole.ADMIN].icon,
  [UserRole.NUTRITIONIST]: USER_ROLE_META[UserRole.NUTRITIONIST].icon,
  [UserRole.PHARMACY]: USER_ROLE_META[UserRole.PHARMACY].icon,
};

export const ROLE_OPTIONS: ReadonlyArray<{ value: UserRole; label: string }> = [
  {
    value: UserRole.NUTRITIONIST,
    label: `${USER_ROLE_META[UserRole.NUTRITIONIST].emoji} ${USER_ROLE_META[UserRole.NUTRITIONIST].label}`,
  },
  {
    value: UserRole.PHARMACY,
    label: `${USER_ROLE_META[UserRole.PHARMACY].emoji} ${USER_ROLE_META[UserRole.PHARMACY].label}`,
  },
  {
    value: UserRole.ADMIN,
    label: `${USER_ROLE_META[UserRole.ADMIN].emoji} ${USER_ROLE_META[UserRole.ADMIN].label}`,
  },
];

export const STATUS_OPTIONS: ReadonlyArray<{
  value: UserStatus;
  label: string;
}> = [
  {
    value: UserStatus.ACTIVE,
    label: USER_STATUS_META[UserStatus.ACTIVE].label,
  },
  {
    value: UserStatus.INVITED,
    label: USER_STATUS_META[UserStatus.INVITED].label,
  },
  {
    value: UserStatus.SUSPENDED,
    label: USER_STATUS_META[UserStatus.SUSPENDED].label,
  },
  {
    value: UserStatus.REVOKED,
    label: USER_STATUS_META[UserStatus.REVOKED].label,
  },
];

export const NutritionistApprovalState = {
  APPROVED: 'APPROVED',
  PENDING_APPROVED: 'PENDING_APPROVED',
} as const;

export type NutritionistApprovalState =
  (typeof NutritionistApprovalState)[keyof typeof NutritionistApprovalState];

type NutritionistApprovalStateMeta = { label: string; tone: BadgeTone };

export const NUTRITIONIST_APPROVAL_BADGES: Record<
  NutritionistApprovalState,
  NutritionistApprovalStateMeta
> = {
  [NutritionistApprovalState.APPROVED]: { label: 'Approuvé', tone: 'positive' },
  [NutritionistApprovalState.PENDING_APPROVED]: {
    label: 'À approuver',
    tone: 'warning',
  },
};

export const PHARMACY_STATUS_META: Record<
  PharmacyStatus,
  { label: string; tone: BadgeTone; hint: string }
> = {
  [PharmacyStatus.PENDING]: {
    label: 'À approuver',
    tone: 'info',
    hint: "Documents contrôlés par l'administration avant approbation.",
  },
  [PharmacyStatus.ACTIVE]: {
    label: 'Active',
    tone: 'positive',
    hint: 'Établissement approuvé : peut servir des plans aux patients.',
  },
  [PharmacyStatus.SUSPENDED]: {
    label: 'Suspendue',
    tone: 'warning',
    hint: "Établissement suspendu temporairement par l'administration.",
  },
  [PharmacyStatus.REVOKED]: {
    label: 'Révoquée',
    tone: 'danger',
    hint: 'Établissement révoqué : plus aucune remise de plan autorisée.',
  },
};

export const PHARMACY_STATUS_FILTER_OPTIONS: {
  value: PharmacyStatus;
  label: string;
}[] = [
  {
    value: PharmacyStatus.PENDING,
    label: PHARMACY_STATUS_META[PharmacyStatus.PENDING].label,
  },
  {
    value: PharmacyStatus.ACTIVE,
    label: PHARMACY_STATUS_META[PharmacyStatus.ACTIVE].label,
  },
  {
    value: PharmacyStatus.SUSPENDED,
    label: PHARMACY_STATUS_META[PharmacyStatus.SUSPENDED].label,
  },
  {
    value: PharmacyStatus.REVOKED,
    label: PHARMACY_STATUS_META[PharmacyStatus.REVOKED].label,
  },
];

export const MISSION_STATUS_META: Record<
  MissionStatus,
  { label: string; tone: BadgeTone; hint: string }
> = {
  [MissionStatus.OPEN]: {
    label: 'Publiée',
    tone: 'info',
    hint: "Ouverte aux candidatures sur la place de marché jusqu'à la date limite.",
  },
  [MissionStatus.APPLICATIONS_RECEIVED]: {
    label: 'Candidatures reçues',
    tone: 'info',
    hint: 'Des nutritionnistes ont postulé : le prescripteur doit choisir un exécutant.',
  },
  [MissionStatus.AWAITING_REPORT]: {
    label: 'En attente du compte rendu',
    tone: 'warning',
    hint: 'Un exécutant est retenu (ou mission privée) : le prescripteur doit déposer le compte rendu.',
  },
  [MissionStatus.IN_PROGRESS]: {
    label: 'En cours',
    tone: 'warning',
    hint: "Le compte rendu est transmis : l'exécutant conçoit le plan avant la date limite de soumission.",
  },
  [MissionStatus.PLAN_SUBMITTED]: {
    label: 'Plan en validation',
    tone: 'warning',
    hint: 'Le plan déposé attend la validation ou le refus du prescripteur.',
  },
  [MissionStatus.PLAN_VALIDATED]: {
    label: 'Plan validé',
    tone: 'positive',
    hint: "Plan finalisé et transmis à l'officine pour la remise.",
  },
  [MissionStatus.AVAILABLE_IN_PHARMACY]: {
    label: 'Disponible en officine',
    tone: 'emerald',
    hint: 'Le patient retire son plan au comptoir avec son code de retrait.',
  },
  [MissionStatus.PICKED_UP]: {
    label: 'Clôturée',
    tone: 'neutral',
    hint: "Mission terminée : le plan a été remis et l'historique conservé.",
  },
  [MissionStatus.CANCELLED]: {
    label: 'Annulée',
    tone: 'muted',
    hint: 'Mission arrêtée avant remise : les données restent consultables.',
  },
  [MissionStatus.EXPIRED]: {
    label: 'Expirée',
    tone: 'muted',
    hint: 'Échéance dépassée sans remise : la mission a été clôturée automatiquement.',
  },
  [MissionStatus.IN_DISPUTE]: {
    label: 'En litige',
    tone: 'danger',
    hint: "Un litige est ouvert sur la mission : sa résolution est en cours d'instruction.",
  },
};

export const MISSION_STATUS_OPTIONS: { value: MissionStatus; label: string }[] =
  [
    {
      value: MissionStatus.OPEN,
      label: MISSION_STATUS_META[MissionStatus.OPEN].label,
    },
    {
      value: MissionStatus.APPLICATIONS_RECEIVED,
      label: MISSION_STATUS_META[MissionStatus.APPLICATIONS_RECEIVED].label,
    },
    {
      value: MissionStatus.AWAITING_REPORT,
      label: MISSION_STATUS_META[MissionStatus.AWAITING_REPORT].label,
    },
    {
      value: MissionStatus.IN_PROGRESS,
      label: MISSION_STATUS_META[MissionStatus.IN_PROGRESS].label,
    },
    {
      value: MissionStatus.PLAN_SUBMITTED,
      label: MISSION_STATUS_META[MissionStatus.PLAN_SUBMITTED].label,
    },
    {
      value: MissionStatus.PLAN_VALIDATED,
      label: MISSION_STATUS_META[MissionStatus.PLAN_VALIDATED].label,
    },
    {
      value: MissionStatus.AVAILABLE_IN_PHARMACY,
      label: MISSION_STATUS_META[MissionStatus.AVAILABLE_IN_PHARMACY].label,
    },
    {
      value: MissionStatus.PICKED_UP,
      label: MISSION_STATUS_META[MissionStatus.PICKED_UP].label,
    },
    {
      value: MissionStatus.CANCELLED,
      label: MISSION_STATUS_META[MissionStatus.CANCELLED].label,
    },
    {
      value: MissionStatus.EXPIRED,
      label: MISSION_STATUS_META[MissionStatus.EXPIRED].label,
    },
    {
      value: MissionStatus.IN_DISPUTE,
      label: MISSION_STATUS_META[MissionStatus.IN_DISPUTE].label,
    },
  ];

export const MISSION_STATUS_FILTER_OPTIONS: {
  value: MissionStatus | 'all';
  label: string;
}[] = [{ value: 'all', label: 'Tous les statuts' }, ...MISSION_STATUS_OPTIONS];

export type MissionStep = { status: MissionStatus; label: string };

export const PUBLIC_MISSION_STEPS: MissionStep[] = [
  { status: MissionStatus.OPEN, label: 'Publiée' },
  {
    status: MissionStatus.APPLICATIONS_RECEIVED,
    label: 'Candidatures reçues',
  },
  { status: MissionStatus.AWAITING_REPORT, label: 'Compte rendu attendu' },
  { status: MissionStatus.IN_PROGRESS, label: 'En cours' },
  { status: MissionStatus.PLAN_SUBMITTED, label: 'Plan soumis' },
  { status: MissionStatus.PLAN_VALIDATED, label: 'Plan validé' },
  {
    status: MissionStatus.AVAILABLE_IN_PHARMACY,
    label: 'Disponible en officine',
  },
  { status: MissionStatus.PICKED_UP, label: 'Remise confirmée' },
];

export const PRIVATE_MISSION_STEPS: MissionStep[] = [
  { status: MissionStatus.AWAITING_REPORT, label: 'Compte rendu attendu' },
  { status: MissionStatus.IN_PROGRESS, label: 'En cours' },
  {
    status: MissionStatus.AVAILABLE_IN_PHARMACY,
    label: 'Disponible en officine',
  },
  { status: MissionStatus.PICKED_UP, label: 'Remise confirmée' },
];

export const MISSION_STEPPER_TERMINAL_LABELS: Partial<
  Record<MissionStatus, string>
> = {
  [MissionStatus.CANCELLED]: MISSION_STATUS_META[MissionStatus.CANCELLED].label,
  [MissionStatus.EXPIRED]: MISSION_STATUS_META[MissionStatus.EXPIRED].label,
};

export const APPLICATION_STATUS_META: Record<
  ApplicationStatus,
  { label: string; tone: BadgeTone }
> = {
  [ApplicationStatus.SUBMITTED]: { label: 'En attente', tone: 'info' },
  [ApplicationStatus.ACCEPTED]: { label: 'Retenue', tone: 'positive' },
  [ApplicationStatus.REJECTED]: { label: 'Refusée', tone: 'muted' },
  [ApplicationStatus.WITHDRAWN]: { label: 'Retirée', tone: 'neutral' },
};

export const PATIENT_STATUS_META: Record<
  PatientStatus,
  { label: string; tone: BadgeTone }
> = {
  [PatientStatus.ACTIVE]: { label: 'Actif', tone: 'positive' },
  [PatientStatus.ARCHIVED]: { label: 'Archivé', tone: 'muted' },
};

export const PATIENT_STATUS_FILTER_OPTIONS: {
  value: PatientStatus | 'all';
  label: string;
}[] = [
  { value: PatientStatus.ACTIVE, label: 'Actifs' },
  { value: PatientStatus.ARCHIVED, label: 'Archivés' },
  { value: 'all', label: 'Tous' },
];

export const PLAN_STATUS_META: Record<
  PlanStatus,
  { label: string; tone: BadgeTone; hint: string }
> = {
  [PlanStatus.UPLOADED]: {
    label: 'Déposé',
    tone: 'info',
    hint: 'Plan uploadé',
  },
  [PlanStatus.WATERMARKED]: {
    label: 'Filigrané',
    tone: 'info',
    hint: 'Filigrane anti-fuite : plan accessible au prescripteur seul avant validation.',
  },
  [PlanStatus.VALIDATED]: {
    label: 'Validé',
    tone: 'positive',
    hint: 'Plan validé : il attend sa mise à disposition en officine.',
  },
  [PlanStatus.AVAILABLE]: {
    label: 'Disponible',
    tone: 'emerald',
    hint: 'Le patient retire le plan au comptoir avec son code de retrait.',
  },
  [PlanStatus.DELIVERED]: {
    label: 'Remis',
    tone: 'positive',
    hint: 'Plan retiré au comptoir : consultation en lecture seule.',
  },
  [PlanStatus.REVOKED]: {
    label: 'Révoqué',
    tone: 'danger',
    hint: 'Tout code de retrait lié devient inutilisable.',
  },
};

export const REPORT_STATUS_META: Record<
  ReportStatus,
  { label: string; tone: BadgeTone }
> = {
  [ReportStatus.DRAFT]: { label: 'Brouillon', tone: 'muted' },
  [ReportStatus.SUBMITTED]: { label: 'Soumis', tone: 'warning' },
  [ReportStatus.LOCKED]: { label: 'Verrouillé', tone: 'positive' },
};

export const REPORT_BUDGET_LABELS: Record<BudgetTier, string> = {
  [BudgetTier.VERY_LOW]: 'Très faible',
  [BudgetTier.LOW]: 'Faible',
  [BudgetTier.MEDIUM]: 'Moyen',
  [BudgetTier.HIGH]: 'Élevé',
};

export const REPORT_BUDGET_OPTIONS: { value: BudgetTier; label: string }[] = [
  {
    value: BudgetTier.VERY_LOW,
    label: REPORT_BUDGET_LABELS[BudgetTier.VERY_LOW],
  },
  { value: BudgetTier.LOW, label: REPORT_BUDGET_LABELS[BudgetTier.LOW] },
  { value: BudgetTier.MEDIUM, label: REPORT_BUDGET_LABELS[BudgetTier.MEDIUM] },
  { value: BudgetTier.HIGH, label: REPORT_BUDGET_LABELS[BudgetTier.HIGH] },
];

export const REPORT_GENDER_LABELS: Record<Gender, string> = {
  [Gender.FEMALE]: 'Féminin',
  [Gender.MALE]: 'Masculin',
  [Gender.OTHER]: 'Autre',
};

export const REPORT_GENDER_OPTIONS: { value: Gender; label: string }[] = [
  { value: Gender.FEMALE, label: REPORT_GENDER_LABELS[Gender.FEMALE] },
  { value: Gender.MALE, label: REPORT_GENDER_LABELS[Gender.MALE] },
  { value: Gender.OTHER, label: REPORT_GENDER_LABELS[Gender.OTHER] },
];

export const MISSION_REPORT_GENDER_LABELS: Record<Gender, string> = {
  [Gender.FEMALE]: 'Femme',
  [Gender.MALE]: 'Homme',
  [Gender.OTHER]: 'Autre',
};

export const SPECIALTY_SUGGESTIONS = [
  'Diabétologie',
  'Pédiatrie',
  'Perte de poids',
  'Sport',
  'Nutrition clinique',
  'Néphrologie',
  'Nutrition générale',
];

export const QUICK_FEES = [3500, 4000, 5000];

export const PAYMENT_STATUSES_LABELS: Record<
  PaymentStatus,
  { label: string; tone: BadgeTone; hint: string }
> = {
  [PaymentStatus.PAID]: {
    label: 'Payé',
    tone: 'positive',
    hint: 'Paiement reçu : la plateforme retient sa commission avant répartition.',
  },
  [PaymentStatus.DISTRIBUTED]: {
    label: 'Réparti',
    tone: 'emerald',
    hint: 'Le nutritionniste touche sa part, la plateforme a retenu sa commission.',
  },
  [PaymentStatus.DISPUTED]: {
    label: 'Contesté',
    tone: 'danger',
    hint: "Paiement gelé le temps de l'instruction du litige par l'administration.",
  },
  [PaymentStatus.PENDING]: {
    label: 'En attente',
    tone: 'warning',
    hint: 'Paiement en attente de confirmation.',
  },
  [PaymentStatus.REFUNDED]: {
    label: 'Remboursé',
    tone: 'neutral',
    hint: 'Le paiement a été remboursé au payeur.',
  },
};

export const PAYMENT_METHODS: {
  value: PaymentMethod;
  label: string;
  icon: LucideIcon;
  tone: BadgeTone;
}[] = [
  {
    value: PaymentMethod.CASH,
    label: 'Espèces',
    icon: Banknote,
    tone: 'neutral',
  },
  {
    value: PaymentMethod.MOBILE_MONEY,
    label: 'Mobile Money',
    icon: Smartphone,
    tone: 'info',
  },
  {
    value: PaymentMethod.CARD,
    label: 'Carte',
    icon: CreditCard,
    tone: 'positive',
  },
];

export const PAYMENT_METHOD_LABELS: Record<
  PaymentMethod,
  (typeof PAYMENT_METHODS)[number]
> = Object.fromEntries(
  PAYMENT_METHODS.map((method) => [method.value, { ...method }]),
) as Record<PaymentMethod, (typeof PAYMENT_METHODS)[number]>;

export const COUNTER_STEPS = [
  { id: 1, title: 'Vérification', icon: SearchCheck },
  { id: 2, title: 'Encaissement', icon: Banknote },
  { id: 3, title: 'Impression', icon: Printer },
  { id: 4, title: 'Remise', icon: Handshake },
] as const;
