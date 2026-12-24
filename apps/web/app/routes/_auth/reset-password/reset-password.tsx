import { AnimatePresence, motion } from 'motion/react';

import { api } from '~/lib/api';
import { unwrap } from '~/lib/error';

import { MobileBrandHeader } from '../components/brand-panel';
import type { Route } from './+types/reset-password';
import { InvalidResetPasswordToken } from './components/invalid-reset-password-token';
import { ResetPasswordForm } from './components/reset-password-form';

export async function clientLoader(args: Route.ClientLoaderArgs) {
  const url = new URL(args.url);
  const token = url.searchParams.get('token');
  history.replaceState(null, '', '/auth/reset-password');
  if (!token) {
    return {
      token,
      valid: false,
      expired: false,
      maskedEmail: '',
    };
  }

  const data = unwrap(
    await api.auth['reset-password'].verify.get({ query: { token } }),
  );

  return { token, ...data };
}

export default function ResetPassword({ loaderData }: Route.ComponentProps) {
  return (
    <>
      <MobileBrandHeader />
      <AnimatePresence mode="wait">
        <motion.div
          key="reset-password"
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -20 }}
          transition={{ duration: 0.25 }}
        >
          {!loaderData.valid && (
            <InvalidResetPasswordToken expired={loaderData.expired} />
          )}
          {loaderData.token && loaderData.valid && (
            <ResetPasswordForm
              token={loaderData.token}
              email={loaderData.maskedEmail}
            />
          )}
        </motion.div>
      </AnimatePresence>
    </>
  );
}
