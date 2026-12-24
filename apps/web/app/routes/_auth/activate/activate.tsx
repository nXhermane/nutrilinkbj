import { AnimatePresence, motion } from 'motion/react';

import { api } from '~/lib/api';
import { unwrap } from '~/lib/error';

import { MobileBrandHeader } from '../components/brand-panel';
import type { Route } from './+types/activate';
import { ActivationForm } from './components/activation-form';
import { InvitationState } from './components/invitation-state';

export function meta() {
  return [{ title: 'Activation de compte NutriLink' }];
}

export async function clientLoader(args: Route.ClientLoaderArgs) {
  const url = new URL(args.url);
  const token = url.searchParams.get('token');
  history.replaceState(null, '', '/auth/activate');
  if (!token) {
    return {
      valid: false,
      expired: false,
      used: false,
      revoked: false,
      maskedEmail: undefined,
      token,
    };
  }
  const data = unwrap(await api.auth.invitation.get({ query: { token } }));

  return { ...data, token };
}

export default function Activate({ loaderData }: Route.ComponentProps) {
  return (
    <>
      <MobileBrandHeader />
      <AnimatePresence mode="wait">
        <motion.div
          key="activation"
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -20 }}
          transition={{ duration: 0.25 }}
        >
          {!loaderData.valid && <InvitationState used={loaderData.used} />}
          {loaderData.valid && (
            <ActivationForm
              maskedEmail={loaderData.maskedEmail}
              token={loaderData.token as string}
            />
          )}
        </motion.div>
      </AnimatePresence>
    </>
  );
}
