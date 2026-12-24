import { Gauge, History, ScanLine } from 'lucide-react';

import type { NavItem } from '../components/sidebar';

export const pharmacyNavigation: NavItem[] = [
  {
    to: '/pharmacy',
    label: "Vue d'ensemble",
    icon: Gauge,
    end: true,
  },
  {
    to: '/pharmacy/counter',
    label: 'Comptoir',
    headerTitle: 'Retrait de plan',
    icon: ScanLine,
  },
  {
    to: '/pharmacy/history',
    label: 'Historique',
    icon: History,
  },
];
