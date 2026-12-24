import {
  Building2,
  ClipboardList,
  Gauge,
  Gavel,
  Salad,
  ScrollText,
  UserCog,
  Wallet,
} from 'lucide-react';

import type { NavItem } from '../components/sidebar';

export const adminNavigation: NavItem[] = [
  {
    to: '/admin',
    label: "Vue d'ensemble",
    headerTitle: 'Vue d’ensemble',
    icon: Gauge,
    end: true,
  },
  { to: '/admin/accounts', label: 'Comptes', icon: UserCog },
  { to: '/admin/nutritionists', label: 'Nutritionnistes', icon: Salad },
  {
    to: '/admin/pharmacies',
    label: 'Officines',
    headerTitle: 'Officines partenaires',
    icon: Building2,
  },
  {
    to: '/admin/missions',
    label: 'Missions',
    headerTitle: 'Missions de la plateforme',
    icon: ClipboardList,
  },
  {
    to: '/admin/repartitions',
    label: 'Répartitions',
    icon: Wallet,
    soon: true,
  },
  { to: '/admin/litiges', label: 'Litiges', icon: Gavel, soon: true },
  { to: '/admin/audit', label: 'Audit', icon: ScrollText },
];
