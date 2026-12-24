import { reactRouter } from '@react-router/dev/vite';
import tailwindcss from '@tailwindcss/vite';
import { ReactRouterPWAPlugin } from '@vite-pwa/react-router';
import { defineConfig } from 'vite';

const reactRouterPlugin = reactRouter();

export default defineConfig({
  plugins: [
    tailwindcss(),
    reactRouterPlugin,
    ReactRouterPWAPlugin(reactRouterPlugin, {
      injectRegister: false,
      manifest: {
        background_color: '#f9f8f3',
        description:
          'Plateforme NutriLink pour les professionnels de la nutrition.',
        display: 'standalone',
        icons: [
          {
            sizes: '192x192',
            src: 'branding/pwa-192x192.png',
            type: 'image/png',
          },
          {
            sizes: '512x512',
            src: 'branding/pwa-512x512.png',
            type: 'image/png',
          },
          {
            purpose: 'maskable',
            sizes: '512x512',
            src: 'branding/maskable-icon-512x512.png',
            type: 'image/png',
          },
        ],
        lang: 'fr',
        name: 'NutriLink',
        scope: '/',
        short_name: 'NutriLink',
        start_url: '/',
        theme_color: '#12271e',
      },
      generateSW: {
        globPatterns: ['**/*.{css,js,woff2}'],
        navigateFallback: null,
        runtimeCaching: [],
      },
    }),
  ],
  resolve: {
    tsconfigPaths: true,
  },
});
