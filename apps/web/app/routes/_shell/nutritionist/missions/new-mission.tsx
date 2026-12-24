import type { CreateMissionInput } from '@nutrilink/api/schemas';
import { MissionType } from '@nutrilink/database/enums';
import { toast } from '@nutrilink/ui/components/toast';
import { useQuery } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router';

import { getErrorMessage } from '~/lib/error';

import { useIsVerified } from '../hooks/use-is-verified';
import { patientsQueryOptions } from '../patients/patients.queries';
import { MissionForm } from './components/mission-form';
import { useMissionActions } from './hooks/use-mission-actions';

export default function NewMissionRoute() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const patientId = searchParams.get('patientId') ?? '';
  const isVerified = useIsVerified();
  const { create } = useMissionActions();
  const { data: initialPatient } = useQuery({
    ...patientsQueryOptions.detail(patientId),
    enabled: Boolean(patientId),
  });

  const navigateToMissions = () => navigate('/nutritionist/missions');

  const handleSubmit = (input: CreateMissionInput) => {
    create.mutate(input, {
      onSuccess: (mission) => {
        const isPublic = mission.type === MissionType.PUBLIC;
        toast.add({
          type: 'success',
          title: isPublic ? 'Mission publiée' : 'Mission créée',
          description: isPublic
            ? `La mission ${mission.missionNumber} est ouverte aux candidatures.`
            : `La mission ${mission.missionNumber} attend le compte rendu de consultation.`,
        });
        navigateToMissions();
      },
      onError: (error) => {
        toast.add({
          type: 'error',
          title: 'Création impossible',
          description: getErrorMessage(
            error,
            'Le serveur a refusé la création de la mission.',
          ),
        });
      },
    });
  };

  return (
    <MissionForm
      isVerified={isVerified}
      isSubmitting={create.isPending}
      initialPatientId={patientId}
      initialPatient={initialPatient}
      onSubmit={handleSubmit}
      onCancel={navigateToMissions}
      onOpenPatients={() => navigate('/nutritionist/patients')}
    />
  );
}
