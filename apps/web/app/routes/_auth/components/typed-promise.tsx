import { motion } from 'motion/react';
import { useEffect, useState } from 'react';

const PROMISE_STABLE = "L'espace de collaboration";
const PROMISE_PREFIX = 'Côté ';
const PROMISE_ROLES = ['nutritionniste', 'officine'] as const;
const PROMISE_FIRST_TYPED =
  PROMISE_STABLE.length + PROMISE_PREFIX.length + PROMISE_ROLES[0].length;
const PROMISE_HOLD_MS = 2400;
const PROMISE_DELETE_MS = 30;
const PROMISE_TYPE_MS = 42;
const PROMISE_EMPTY_MS = 320;
const PROMISE_SETTLE_MS = 150;

type PromisePhase = 'hold' | 'delete' | 'type';

export function TypedPromise({ reduced }: { reduced: boolean }) {
  const [typedCount, setTypedCount] = useState(
    reduced ? PROMISE_FIRST_TYPED : 0,
  );
  const [roleIndex, setRoleIndex] = useState(0);
  const [roleLen, setRoleLen] = useState(reduced ? PROMISE_ROLES[0].length : 0);
  const [phase, setPhase] = useState<PromisePhase>('hold');
  const introDone = typedCount >= PROMISE_FIRST_TYPED;

  useEffect(() => {
    if (reduced || introDone) return;
    const next = typedCount + 1;
    const tick = setTimeout(() => {
      setTypedCount(next);
      if (next >= PROMISE_FIRST_TYPED) setRoleLen(PROMISE_ROLES[0].length);
    }, 42);
    return () => clearTimeout(tick);
  }, [reduced, introDone, typedCount]);

  useEffect(() => {
    if (reduced || !introDone) return;
    const word = PROMISE_ROLES[roleIndex];
    if (phase === 'hold') {
      const t = setTimeout(() => setPhase('delete'), PROMISE_HOLD_MS);
      return () => clearTimeout(t);
    }
    if (phase === 'delete') {
      if (roleLen > 0) {
        const t = setTimeout(() => setRoleLen((l) => l - 1), PROMISE_DELETE_MS);
        return () => clearTimeout(t);
      }

      const t = setTimeout(() => {
        setRoleIndex((i) => (i + 1) % PROMISE_ROLES.length);
        setPhase('type');
      }, PROMISE_EMPTY_MS);
      return () => clearTimeout(t);
    }
    if (roleLen < word.length) {
      const t = setTimeout(() => setRoleLen((l) => l + 1), PROMISE_TYPE_MS);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => setPhase('hold'), PROMISE_SETTLE_MS);
    return () => clearTimeout(t);
  }, [reduced, introDone, phase, roleIndex, roleLen]);

  const stableShown = PROMISE_STABLE.slice(
    0,
    Math.min(typedCount, PROMISE_STABLE.length),
  );
  const prefixShown = PROMISE_PREFIX.slice(
    0,
    Math.max(
      0,
      Math.min(typedCount - PROMISE_STABLE.length, PROMISE_PREFIX.length),
    ),
  );
  const roleShown = introDone
    ? PROMISE_ROLES[roleIndex].slice(0, roleLen)
    : PROMISE_ROLES[0].slice(
        0,
        Math.max(0, typedCount - PROMISE_STABLE.length - PROMISE_PREFIX.length),
      );

  const cursor = (
    <motion.span
      animate={{ opacity: [1, 0, 1] }}
      transition={{ duration: 1.1, repeat: Infinity, ease: 'linear' }}
      className="ml-0.5 inline-block h-[1.05em] w-[2px] translate-y-[3px] bg-emerald-100/90"
    />
  );

  return (
    <h1
      aria-label={`${PROMISE_STABLE} ${PROMISE_ROLES[roleIndex]}`}
      className="relative font-display text-[1.7rem] font-semibold leading-[1.2] tracking-tight xl:text-[2rem]"
    >
      <span aria-hidden className="invisible block">
        {PROMISE_STABLE}
      </span>
      <span aria-hidden className="invisible block">
        {PROMISE_PREFIX}
        {PROMISE_ROLES[0]}
      </span>
      <span aria-hidden className="absolute inset-0">
        <span className="block">
          {stableShown}
          {!reduced && typedCount <= PROMISE_STABLE.length && cursor}
        </span>
        <span className="block">
          <span className="text-emerald-100/55">{prefixShown}</span>
          <span className="inline-block text-emerald-300">{roleShown}</span>
          {!reduced &&
            (typedCount > PROMISE_STABLE.length || introDone) &&
            cursor}
        </span>
      </span>
    </h1>
  );
}
