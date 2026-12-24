import { currentDay } from '@legendapp/state/helpers/time';
import { useValue } from '@legendapp/state/react';
import { Button } from '@nutrilink/ui/components/button';
import { Spinner } from '@nutrilink/ui/components/spinner';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Building2, RefreshCw, ScanLine } from 'lucide-react';
import { motion } from 'motion/react';
import { useNavigate } from 'react-router';

import { formatDateLong } from '~/lib/format';

import { EmptyState } from '../../components/empty-state';
import { PageHeader } from '../../components/page-header';
import { meQueryOptions } from '../pharmacy.queries';
import { PharmacyOperations } from './components/pharmacy-operations';

export default function PharmacyOverviewScreen() {
  const navigate = useNavigate();
  const { data, isLoading, refetch } = useQuery(meQueryOptions);
  const todayLabel = useValue(() =>
    formatDateLong(currentDay.get().toISOString()),
  );

  const pharmacy = data?.pharmacy;

  if (isLoading) {
    return (
      <EmptyState
        iconComponent={<Spinner />}
        title={'Chargement de votre officine...'}
      />
    );
  }
  if (!pharmacy) {
    return (
      <EmptyState
        icon={Building2}
        title="Impossible de charger votre officine"
        description="Une erreur est survenue lors du chargement. Vérifiez votre connexion et réessayez."
        action={
          <Button variant="outline" className="gap-2" onClick={() => refetch()}>
            <RefreshCw className="size-4" aria-hidden />
            Réessayer
          </Button>
        }
      />
    );
  }

  return (
    <div>
      <PageHeader
        title={`${pharmacy.name}`}
        description={<span suppressHydrationWarning>{todayLabel}</span>}
      />

      <motion.button
        type="button"
        onClick={() => navigate('/pharmacy/counter')}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        whileHover={{ y: -2 }}
        whileTap={{ scale: 0.99 }}
        className="group relative mt-6 flex w-full flex-col items-start gap-4 overflow-hidden rounded-xl bg-primary p-6 text-left text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 md:flex-row md:items-center md:justify-between md:p-7"
        aria-label="Aller au comptoir · rechercher un code de retrait et encaisser"
      >
        <span className="flex items-center gap-4">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-white/15 backdrop-blur">
            <ScanLine className="size-6" aria-hidden />
          </span>
          <span>
            <span className="block font-display text-xl font-semibold md:text-2xl">
              Aller au comptoir
            </span>
            <span className="mt-0.5 block text-sm text-emerald-50/90">
              Rechercher un code de retrait et encaisser
            </span>
          </span>
        </span>
        <span className="flex h-11 items-center gap-2 rounded-lg bg-white px-4 text-sm font-semibold text-emerald-800 transition-transform group-hover:translate-x-0.5">
          Ouvrir le flux de retrait
          <ArrowRight className="size-4" aria-hidden />
        </span>
      </motion.button>

      <PharmacyOperations />
    </div>
  );
}
