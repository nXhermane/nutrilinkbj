import type { Config } from '@react-router/dev/config';
import { ReactRouterPWAPreset } from '@vite-pwa/react-router/preset';

export default {
  presets: [ReactRouterPWAPreset()],
  ssr: false,
} satisfies Config;
