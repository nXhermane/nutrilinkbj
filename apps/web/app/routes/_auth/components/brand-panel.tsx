import { History, LockKeyhole, QrCode } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';

import { BrandLogo } from '~/components/brand-logo';

import { TypedPromise } from './typed-promise';

const EDITORIAL_STEPS = [
  {
    num: '01',
    title: 'La mission',
    text: 'Une mission est confiée à un nutritionniste.',
  },
  {
    num: '02',
    title: 'Le plan alimentaire',
    text: 'Le document est identifié, marqué et validé.',
  },
  {
    num: '03',
    title: 'La remise',
    text: "L'officine enregistre la remise du plan.",
  },
] as const;

export function BrandPanel() {
  const reduced = useReducedMotion();
  return (
    <div className="brand-gradient relative hidden flex-col justify-between overflow-hidden p-10 text-emerald-50 lg:flex xl:p-14">
      <motion.div
        aria-hidden
        className="pointer-events-none absolute -left-32 -top-36 size-[30rem] rounded-full bg-emerald-300/30 mix-blend-screen blur-3xl"
        animate={
          reduced
            ? undefined
            : {
                x: [0, 150, 40, -70, 0],
                y: [0, 60, 130, 30, 0],
                opacity: [0.55, 0.85, 0.6, 0.9, 0.55],
              }
        }
        transition={{
          duration: 16,
          times: [0, 0.28, 0.55, 0.8, 1],
          ease: 'easeInOut',
          repeat: Infinity,
        }}
      />
      <motion.div
        aria-hidden
        className="pointer-events-none absolute -bottom-44 -right-28 size-[34rem] rounded-full bg-teal-300/20 mix-blend-screen blur-3xl"
        animate={
          reduced
            ? undefined
            : {
                x: [0, -150, -30, 70, 0],
                y: [0, -120, -40, 60, 0],
                opacity: [0.45, 0.8, 0.5, 0.75, 0.45],
              }
        }
        transition={{
          duration: 22,
          times: [0, 0.3, 0.58, 0.82, 1],
          ease: 'easeInOut',
          repeat: Infinity,
        }}
      />
      <motion.div
        aria-hidden
        className="pointer-events-none absolute left-[45%] top-[30%] size-[26rem] rounded-full bg-emerald-200/20 mix-blend-screen blur-3xl"
        animate={
          reduced
            ? undefined
            : {
                x: [0, -140, 90, 160, 0],
                y: [0, 100, -80, 40, 0],
                opacity: [0.4, 0.75, 0.55, 0.85, 0.4],
              }
        }
        transition={{
          duration: 10,
          times: [0, 0.3, 0.6, 0.82, 1],
          ease: 'easeInOut',
          repeat: Infinity,
        }}
      />

      <div className="relative flex flex-wrap items-center justify-between gap-3">
        <motion.div
          initial={reduced ? false : { opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="flex items-center gap-2.5"
        >
          <span className="flex size-10 items-center justify-center rounded-xl ring-1 ring-emerald-100/20 bg-emerald-100/10">
            <BrandLogo className="size-5" />
          </span>
          <div>
            <p className="font-display text-xl font-semibold tracking-tight">
              NutriLink
            </p>
            <p className="text-[11px] uppercase tracking-[0.18em] text-emerald-100/55">
              Du cabinet au comptoir
            </p>
          </div>
        </motion.div>
        <span className="flex items-center gap-1.5 text-xs text-emerald-100/65">
          <LockKeyhole className="size-3.5" aria-hidden />
          <p className="text-box-trim"> Accès sur invitation uniquement</p>
        </span>
      </div>

      <div className="relative max-w-xl space-y-8">
        <div className="space-y-3.5">
          <TypedPromise reduced={!!reduced} />
          <motion.p
            initial={reduced ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: reduced ? 0 : 1.9, duration: 0.5 }}
            className="max-w-md text-sm leading-relaxed text-emerald-50/70"
          >
            Du cabinet au comptoir, chaque collaboration suit son parcours.
            NutriLink facilite les échanges entre nutritionnistes et pharmacies
            partenaires, de la création d'une mission à la remise du plan
            alimentaire.
          </motion.p>
        </div>

        <ol
          className="relative space-y-5"
          aria-label="Le parcours d'un plan alimentaire"
        >
          <motion.span
            aria-hidden
            className="pointer-events-none absolute bottom-1.5 left-[4px] top-1.5 w-px origin-top bg-emerald-100/15"
            initial={reduced ? false : { scaleY: 0 }}
            animate={{ scaleY: 1 }}
            transition={
              reduced
                ? undefined
                : { delay: 2.1, duration: 0.85, ease: 'easeInOut' }
            }
          />
          {EDITORIAL_STEPS.map((step, i) => {
            const at = 2.1 + i * 0.24;
            return (
              <motion.li
                key={step.num}
                initial={reduced ? false : { opacity: 0, x: -14 }}
                animate={{ opacity: 1, x: 0 }}
                transition={
                  reduced
                    ? undefined
                    : { type: 'spring', stiffness: 260, damping: 24, delay: at }
                }
                className="relative pl-7"
              >
                <motion.span
                  aria-hidden
                  className="absolute left-0 top-[6px] size-2 rounded-full bg-emerald-950 ring-1 ring-emerald-100/25"
                  initial={reduced ? false : { scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={
                    reduced
                      ? undefined
                      : {
                          type: 'spring',
                          stiffness: 480,
                          damping: 17,
                          delay: at,
                        }
                  }
                >
                  <motion.span
                    aria-hidden
                    className="absolute inset-0 rounded-full opacity-0 ring-1 ring-emerald-200/70"
                    initial={reduced ? false : { scale: 1, opacity: 0.55 }}
                    animate={reduced ? undefined : { scale: 2.8, opacity: 0 }}
                    transition={
                      reduced
                        ? undefined
                        : { delay: at + 0.3, duration: 0.9, ease: 'easeOut' }
                    }
                  />
                </motion.span>
                <p className="flex items-baseline gap-3">
                  <motion.span
                    className="font-mono text-[11px] tracking-[0.08em] text-emerald-100/45"
                    initial={reduced ? false : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={
                      reduced ? undefined : { delay: at + 0.08, duration: 0.3 }
                    }
                  >
                    {step.num}
                  </motion.span>
                  <span className="relative text-sm font-medium text-emerald-50">
                    <motion.span
                      aria-hidden
                      className="absolute top-1/2 h-[1.15em] w-[2px] -translate-y-1/2 bg-emerald-200/80 opacity-0"
                      initial={reduced ? false : { left: '0%', opacity: 0.9 }}
                      animate={
                        reduced
                          ? undefined
                          : { left: ['0%', '100%'], opacity: [0.9, 0.9, 0] }
                      }
                      transition={
                        reduced
                          ? undefined
                          : {
                              left: {
                                delay: at + 0.12,
                                duration: 0.5,
                                ease: 'easeInOut',
                              },
                              opacity: {
                                delay: at + 0.12,
                                duration: 0.5,
                                times: [0, 0.75, 1],
                              },
                            }
                      }
                    />
                    <motion.span
                      className="inline-block"
                      initial={
                        reduced ? false : { clipPath: 'inset(0 100% 0 0)' }
                      }
                      animate={{ clipPath: 'inset(0 0 0 0)' }}
                      transition={
                        reduced
                          ? undefined
                          : {
                              delay: at + 0.12,
                              duration: 0.5,
                              ease: 'easeInOut',
                            }
                      }
                    >
                      {step.title}
                    </motion.span>
                  </span>
                </p>
                <motion.p
                  className="mt-0.5 text-xs leading-relaxed text-emerald-50/55"
                  initial={reduced ? false : { opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={
                    reduced ? undefined : { delay: at + 0.42, duration: 0.4 }
                  }
                >
                  {step.text}
                </motion.p>
              </motion.li>
            );
          })}
        </ol>
      </div>
      <div className="relative flex flex-wrap items-center gap-x-5 gap-y-2">
        <span className="flex items-center gap-1.5 text-xs text-emerald-50/65">
          <QrCode className="size-3.5" aria-hidden />
          <p className="text-box-trim">QR de vérification</p>
        </span>
        <span aria-hidden className="text-emerald-100/25">
          ·
        </span>
        <span className="flex items-center gap-1.5 text-xs text-emerald-50/65">
          <History className="size-3.5" aria-hidden />
          <p className="text-box-trim">Historique des opérations</p>
        </span>
      </div>
    </div>
  );
}

export function MobileBrandHeader() {
  return (
    <div className="mb-8 flex items-center gap-2.5 lg:hidden">
      <span className="flex size-11 items-center justify-center rounded-xl bg-emerald-600 text-emerald-50 shadow-sm">
        <BrandLogo className="size-5" />
      </span>
      <div>
        <p className="font-display text-lg font-semibold tracking-tight">
          NutriLink
        </p>
        <p className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
          Du cabinet au comptoir
        </p>
      </div>
    </div>
  );
}
