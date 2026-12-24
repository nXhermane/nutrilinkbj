import { useEffect, useRef } from 'react';
import { useLocation, useNavigation } from 'react-router';

const MIN_VISIBLE_MS = 520;
const CRAWL_MS = 140;
const MAX_CRAWL = 84;

export function RouteProgressBar() {
  const navigation = useNavigation();
  const location = useLocation();
  const isLoading = navigation.state !== 'idle';

  const wrapRef = useRef<HTMLDivElement>(null);
  const fillRef = useRef<HTMLDivElement>(null);
  const startTimeRef = useRef<number>(0);
  const isAnimatingRef = useRef<boolean>(false);
  const isFirstRender = useRef<boolean>(true);
  const lastLocationKey = useRef<string>(location.key);

  const timers = useRef<{
    timeouts: ReturnType<typeof setTimeout>[];
    crawl: ReturnType<typeof setInterval> | null;
  }>({
    timeouts: [],
    crawl: null,
  });

  useEffect(() => {
    const state = timers.current;
    const wrap = wrapRef.current;
    const fill = fillRef.current;
    if (!wrap || !fill) return;

    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    const clear = () => {
      state.timeouts.forEach(clearTimeout);
      state.timeouts = [];
      if (state.crawl) {
        clearInterval(state.crawl);
        state.crawl = null;
      }
    };

    const later = (fn: () => void, ms: number) => {
      state.timeouts.push(setTimeout(fn, ms));
    };

    const startAnimation = () => {
      isAnimatingRef.current = true;
      startTimeRef.current = Date.now();
      clear();

      fill.style.transition = 'none';
      fill.style.width = '0%';
      void fill.offsetWidth;
      fill.style.transition = 'width 190ms cubic-bezier(0.25, 1, 0.4, 1)';
      wrap.style.opacity = '1';
      fill.style.width = '6%';

      later(() => {
        fill.style.width = '24%';
      }, 140);

      state.crawl = setInterval(() => {
        const current = parseFloat(fill.style.width) || 0;
        if (current >= MAX_CRAWL) return;
        fill.style.width = `${Math.min(current + 2 + Math.random() * 5, MAX_CRAWL)}%`;
      }, CRAWL_MS);
    };

    const finishAnimation = () => {
      const elapsed = Date.now() - startTimeRef.current;
      const remaining = Math.max(0, MIN_VISIBLE_MS - elapsed);

      later(() => {
        clear();
        fill.style.width = '100%';

        later(() => {
          wrap.style.opacity = '0';
        }, 280);

        later(() => {
          fill.style.width = '0%';
          isAnimatingRef.current = false;
        }, 640);
      }, remaining);
    };

    const locationChanged = location.key !== lastLocationKey.current;
    lastLocationKey.current = location.key;

    if (isLoading) {
      if (!isAnimatingRef.current) {
        startAnimation();
      }
    } else if (isAnimatingRef.current) {
      finishAnimation();
    } else if (locationChanged) {
      startAnimation();
      finishAnimation();
    }
  }, [isLoading, location.key]);

  useEffect(() => {
    const state = timers.current;
    return () => {
      state.timeouts.forEach(clearTimeout);
      if (state.crawl) clearInterval(state.crawl);
    };
  }, []);

  return (
    <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-80">
      <div ref={wrapRef} className="opacity-0 transition-opacity duration-300">
        <div
          ref={fillRef}
          className="h-[3px] w-0 shadow-[0_1px_8px_rgba(16,185,129,0.5)] bg-gradient-to-r from-amber-400 via-emerald-400 to-emerald-600"
          style={{
            backgroundSize: '100vw 100%',
            backgroundPosition: 'left',
            backgroundRepeat: 'no-repeat',
            width: 0,
          }}
        />
      </div>
    </div>
  );
}
