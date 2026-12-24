import { useMutation, useQueryClient } from '@tanstack/react-query';

import {
  activatePharmacy,
  approvePharmacy,
  revokePharmacy,
  suspendPharmacy,
} from '../pharmacies.mutation';
import { pharmaciesQueryKeys } from '../pharmacies.queries';

export function usePharmacyActions() {
  const queryClient = useQueryClient();
  const invalidatePharmacies = () =>
    queryClient.invalidateQueries({ queryKey: pharmaciesQueryKeys.all });

  const approve = useMutation({
    mutationFn: (id: string) => approvePharmacy(id),
    onSettled: invalidatePharmacies,
  });

  const activate = useMutation({
    mutationFn: (id: string) => activatePharmacy(id),
    onSettled: invalidatePharmacies,
  });

  const suspend = useMutation({
    mutationFn: (id: string) => suspendPharmacy(id),
    onSettled: invalidatePharmacies,
  });

  const revoke = useMutation({
    mutationFn: (id: string) => revokePharmacy(id),
    onSettled: invalidatePharmacies,
  });

  return { approve, activate, suspend, revoke };
}
