import { Toaster } from '@nutrilink/ui/components/toast';
import { TooltipProvider } from '@nutrilink/ui/components/tooltip';
import { QueryClientProvider } from '@tanstack/react-query';
import { useEffect } from 'react';
import {
  isRouteErrorResponse,
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
} from 'react-router';

import type { Route } from './+types/root';

import './app.css';
import './lib/env';
import { ComingSoonProvider } from './components/coming-soon-provider';
import { NotFoundPage } from './components/not-found-page';
import { RouteProgressBar } from './components/route-progress-bar';
import { ThemeProvider } from './components/theme-provider';
import { ThemeSync } from './components/theme-sync';
import { authClient } from './lib/auth-client';
import { env } from './lib/env';
import { queryClient } from './lib/query-client';
import { sessionContext } from './lib/session-context';

export const clientMiddleware: Route.ClientMiddlewareFunction[] = [
  async ({ context }, next) => {
    if (import.meta.env.SSR) {
      context.set(sessionContext, null);
      return next();
    }

    let session = null;

    try {
      const response = await authClient.getSession();
      session = response.data;
    } catch (error) {
      if (env.DEV) console.error('Failed to fetch session:', error);
    }

    context.set(sessionContext, session);
    return next();
  },
];

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" suppressHydrationWarning>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="theme-color" content="#12271e" />
        <link rel="manifest" href="/manifest.webmanifest" />
        <link rel="icon" href="/branding/favicon.ico" sizes="any" />
        <link rel="icon" href="/branding/logo.svg" type="image/svg+xml" />
        <link
          rel="apple-touch-icon"
          href="/branding/apple-touch-icon-180x180.png"
        />
        <Meta />
        <Links />
      </head>
      <body>
        <RouteProgressBar />
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <ThemeSync />
          <TooltipProvider>{children}</TooltipProvider>
        </ThemeProvider>
        <ScrollRestoration />
        <Scripts />
        <Toaster />
      </body>
    </html>
  );
}

export default function App() {
  useEffect(() => {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;

    void navigator.serviceWorker.register('/sw.js').catch((error: unknown) => {
      if (import.meta.env.DEV) {
        console.error('Failed to register the service worker:', error);
      }
    });
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <ComingSoonProvider>
        <Outlet />
      </ComingSoonProvider>
    </QueryClientProvider>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  if (isRouteErrorResponse(error) && error.status === 404) {
    return <NotFoundPage />;
  }

  let message = 'Oops!';
  let details = 'An unexpected error occurred.';
  let stack: string | undefined;

  if (isRouteErrorResponse(error)) {
    message = 'Error';
    details = error.statusText || details;
  } else if (import.meta.env.DEV && error && error instanceof Error) {
    details = error.message;
    stack = error.stack;
  }

  return (
    <main className="pt-16 p-4 container mx-auto">
      <h1>{message}</h1>
      <p>{details}</p>
      {stack && (
        <pre className="w-full p-4 overflow-x-auto">
          <code>{stack}</code>
        </pre>
      )}
    </main>
  );
}
