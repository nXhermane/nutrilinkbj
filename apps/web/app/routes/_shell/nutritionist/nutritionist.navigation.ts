import {
  ClipboardList,
  FileText,
  Gauge,
  Store,
  UserCog,
  Users,
} from 'lucide-react';

import type { NavItem } from '../components/sidebar';

export const nutritionistNavigation: NavItem[] = [
  {
    to: '/nutritionist',
    label: "Vue d'ensemble",
    icon: Gauge,
    end: true,
  },
  {
    to: '/nutritionist/patients',
    label: 'Patients',
    headerTitle: 'Mes patients',
    icon: Users,
  },
  {
    to: '/nutritionist/patients/:id',
    label: 'Fiche patient',
    headerTitle: 'Fiche patient',
    icon: Users,
    end: true,
    showInSidebar: false,
    showInCommandPalette: false,
  },
  {
    to: '/nutritionist/patients/:id/new-report',
    label: 'Nouveau compte rendu',
    headerTitle: 'Nouveau compte rendu',
    icon: FileText,
    end: true,
    showInSidebar: false,
    showInCommandPalette: false,
  },
  {
    to: '/nutritionist/patients/:id/reports/:reportId/edit',
    label: 'Modifier le compte rendu',
    headerTitle: 'Modifier le compte rendu',
    icon: FileText,
    end: true,
    showInSidebar: false,
    showInCommandPalette: false,
  },
  {
    to: '/nutritionist/missions',
    label: 'Missions',
    icon: ClipboardList,
  },
  {
    to: '/nutritionist/missions/new',
    label: 'Nouvelle mission',
    headerTitle: 'Nouvelle mission',
    icon: ClipboardList,
    end: true,
    showInSidebar: false,
  },
  {
    to: '/nutritionist/missions/:id',
    label: 'Fiche de mission',
    headerTitle: 'Fiche de mission',
    icon: ClipboardList,
    end: true,
    showInSidebar: false,
    showInCommandPalette: false,
  },
  {
    to: '/nutritionist/marketplace',
    label: 'Place de marché',
    icon: Store,
  },
  {
    to: '/nutritionist/plans',
    label: 'Plans',
    headerTitle: 'Plans alimentaires',
    icon: FileText,
  },
  {
    to: '/nutritionist/profile',
    label: 'Mon profil',
    icon: UserCog,
  },
];
