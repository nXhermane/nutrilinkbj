import { AnimatePresence, motion } from 'motion/react';

import { MobileBrandHeader } from '../components/brand-panel';
import { ForgotPasswordForm } from './components/forgot-password-form';

export default function ForgotPassword() {
  return (
    <>
      <MobileBrandHeader />
      <AnimatePresence mode="wait">
        <motion.div
          key="forgot-password"
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -20 }}
          transition={{ duration: 0.25 }}
        >
          <ForgotPasswordForm />
        </motion.div>
      </AnimatePresence>
    </>
  );
}
