import { NotificationType } from '@nutrilink/database/enums';
import {
  Bell,
  ClipboardList,
  MessageCircle,
  PackageCheck,
  ShieldAlert,
  Wallet,
} from 'lucide-react';

export const NOTIFICATION_TYPE_META: Record<
  NotificationType,
  { icon: typeof Bell; tone: string }
> = {
  [NotificationType.ACCOUNT_REVOKED]: {
    icon: ShieldAlert,
    tone: 'bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-300',
  },
  [NotificationType.ACCOUNT_SUSPENDED]: {
    icon: ShieldAlert,
    tone: 'bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300',
  },
  [NotificationType.APPLICATION_ACCEPTED]: {
    icon: PackageCheck,
    tone: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300',
  },
  [NotificationType.APPLICATION_RECEIVED]: {
    icon: ClipboardList,
    tone: 'bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300',
  },
  [NotificationType.APPLICATION_REJECTED]: {
    icon: ClipboardList,
    tone: 'bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-300',
  },
  [NotificationType.MISSION_CANCELLED]: {
    icon: ClipboardList,
    tone: 'bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-300',
  },
  [NotificationType.MISSION_OPENED]: {
    icon: ClipboardList,
    tone: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300',
  },
  [NotificationType.MISSION_MESSAGE_RECEIVED]: {
    icon: MessageCircle,
    tone: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300',
  },
  [NotificationType.PAYMENT_PROCESSED]: {
    icon: Wallet,
    tone: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300',
  },
  [NotificationType.PICKUP_CONFIRMED]: {
    icon: PackageCheck,
    tone: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300',
  },
  [NotificationType.PLAN_AVAILABLE]: {
    icon: PackageCheck,
    tone: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300',
  },
  [NotificationType.PLAN_REJECTED]: {
    icon: ClipboardList,
    tone: 'bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300',
  },
  [NotificationType.PLAN_REVOKED]: {
    icon: ClipboardList,
    tone: 'bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-300',
  },
  [NotificationType.PLAN_SUBMITTED]: {
    icon: ClipboardList,
    tone: 'bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300',
  },
  [NotificationType.PLAN_VALIDATED]: {
    icon: PackageCheck,
    tone: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300',
  },
  [NotificationType.REPORT_REQUIRED]: {
    icon: ClipboardList,
    tone: 'bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300',
  },
};
