import { Outlet } from 'react-router';

import { requireSession } from '~/lib/auth-middleware';
import { DocumentViewerProvider } from '~/routes/_shell/components/document-viewer';

import type { Route } from './+types/shell.layout';

export const clientMiddleware: Route.ClientMiddlewareFunction[] = [
  requireSession,
];

export default function ShellLayout() {
  return (
    <DocumentViewerProvider>
      <Outlet />
    </DocumentViewerProvider>
  );
}
