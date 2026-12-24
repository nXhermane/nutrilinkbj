import { useMutation, useQueryClient } from '@tanstack/react-query';

import { patientsQueryKeys } from '../../patients.queries';
import { archivePatient, updatePatient } from '../patient-detail.mutations';

export function usePatientDetailActions() {
  const queryClient = useQueryClient();
  const invalidatePatients = () => {
    void queryClient.invalidateQueries({ queryKey: patientsQueryKeys.all });
  };

  const archive = useMutation({
    mutationFn: archivePatient,
    onSettled: invalidatePatients,
  });

  const update = useMutation({
    mutationFn: updatePatient,
    onSettled: invalidatePatients,
  });

  return { archive, update };
}
