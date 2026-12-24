import { useMutation, useQueryClient } from '@tanstack/react-query';

import { createPatient } from '../patients.mutations';
import { patientsQueryKeys } from '../patients.queries';

export function usePatientActions() {
  const queryClient = useQueryClient();
  const invalidatePatients = () => {
    void queryClient.invalidateQueries({ queryKey: patientsQueryKeys.all });
  };

  const create = useMutation({
    mutationFn: createPatient,
    onSettled: invalidatePatients,
  });

  return { create };
}
