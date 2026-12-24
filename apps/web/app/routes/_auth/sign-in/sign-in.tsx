import { AnimatePresence, motion } from 'motion/react';

import { MobileBrandHeader } from '../components/brand-panel';
import { SignInWithPasswordAndEmailForm } from './components/sign-in-with-password-and-email-form';

export function meta() {
  return [{ title: 'Connexion à NutriLink' }];
}

export default function SignIn() {
  return (
    <>
      <MobileBrandHeader />
      <AnimatePresence mode="wait">
        <motion.div
          key="credentials"
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -20 }}
          transition={{ duration: 0.25 }}
        >
          <SignInWithPasswordAndEmailForm />
        </motion.div>
      </AnimatePresence>
    </>
  );
}
