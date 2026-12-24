import { toast } from '@nutrilink/ui/components/toast';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { redirect, useNavigate } from 'react-router';

import { api } from '~/lib/api';
import { useSession } from '~/lib/auth-client';
import { ApiError, getErrorMessage, unwrap } from '~/lib/error';
import { queryClient } from '~/lib/query-client';

import {
  OnboardingLayout,
  StepDots,
} from '../../components/onboarding-primitives';
import { meQueryOptions } from '../nutritionist.queries';
import type { Route } from './+types/onboarding';
import { NutriIdentityForm } from './components/nutri-identity-form';
import { NutriPresentationForm } from './components/nutri-presentation-form';
import { NutriProfessionalForm } from './components/nutri-professional-form';
import type {
  NutriIdentityInput,
  NutriPresentationInput,
  NutriProfessionalInput,
} from './onboarding.type';

export const clientMiddleware: Route.ClientMiddlewareFunction[] = [
  async (_, next) => {
    const data = await queryClient.query({
      ...meQueryOptions,
      staleTime: 'static',
    });
    if (data?.complete) {
      throw redirect('/nutritionist');
    }
    return next();
  },
];

const STEPS = ['Identité', 'Profession', 'Présentation'];

export default function Onboarding() {
  const { data: session, refetch } = useSession();
  const [step, setStep] = useState(1);
  const [identity, setIdentity] = useState<NutriIdentityInput | null>(null);
  const [professional, setProfessional] =
    useState<NutriProfessionalInput | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const navigate = useNavigate();
  const finish = async (presentation: NutriPresentationInput) => {
    try {
      if (!identity || !professional) return;
      const data = unwrap(
        await api.profiles.nutritionist.complete.post({
          firstName: identity.firstName,
          lastName: identity.lastName,
          professionalId: professional.professionalId,
          city: professional.city,
          specialties: professional.specialties,
          defaultFee: professional.defaultFee,
          biography: presentation.biography,
          isAvailable: presentation.isAvailable,
          phoneNumber: professional.phoneNumber,
          officeAddress: professional.officeAddress,
        }),
      );

      await refetch({ query: { disableCookieCache: true } });
      await queryClient.refetchQueries({
        queryKey: meQueryOptions.queryKey,
      });
      toast.add({
        type: 'success',
        title: 'Profil créé ',
        description: `Bienvenue ${data.firstName} ${data.lastName} !`,
      });
      navigate('/nutritionist');
    } catch (e) {
      if (e instanceof ApiError) {
        toast.add({
          type: 'error',
          title: 'Impossible de créer le profil',
          description: getErrorMessage(e, 'Rechargez la page.'),
        });
        return;
      }
      const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;

      toast.add({
        type: 'error',
        title: 'Problème de connexion',
        description: isOffline
          ? 'Vous semblez être hors ligne. Vérifiez votre connexion internet.'
          : 'Impossible de joindre le serveur. Veuillez réessayer plus tard.',
      });
    }
  };
  if (!session) return null;
  return (
    <OnboardingLayout>
      <div className="w-full max-w-2xl">
        <StepDots current={step} total={3} labels={STEPS} />

        <AnimatePresence mode="wait">
          {step === 1 && (
            <motion.div
              key="n1"
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -16 }}
              transition={{ duration: 0.22 }}
            >
              <NutriIdentityForm
                email={session.user.email}
                avatar={imageUrl}
                onAvatarChange={setImageUrl}
                onNext={(values, uploadedImageUrl) => {
                  setIdentity(values);
                  setImageUrl(uploadedImageUrl);
                  setStep(2);
                }}
              />
            </motion.div>
          )}
          {step === 2 && identity && (
            <motion.div
              key="n2"
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -16 }}
              transition={{ duration: 0.22 }}
            >
              <NutriProfessionalForm
                values={professional}
                onBack={() => setStep(1)}
                onNext={(values) => {
                  setProfessional(values);
                  setStep(3);
                }}
              />
            </motion.div>
          )}
          {step === 3 && identity && professional && (
            <motion.div
              key="n3"
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -16 }}
              transition={{ duration: 0.22 }}
            >
              <NutriPresentationForm
                identity={identity}
                professional={professional}
                onBack={() => setStep(2)}
                onFinish={finish}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </OnboardingLayout>
  );
}
