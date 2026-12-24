import { dispose } from '@logtape/logtape';

import './lib/logger';
import './plugins/file-type.plugin';
import { Elysia } from 'elysia';

import { API_VERSION_PREFIX } from './lib/api-version';
import { db } from './lib/db';
import { env } from './lib/env';
import { logger } from './lib/logger';
import { runShutdownActions } from './lib/run-shutdown-actions';
import {
  adminAccessModule,
  authPublicRoutes,
  invitationPublicRoutes,
  meAccessModule,
} from './modules/access/access.routes';
import { adminModule } from './modules/admin/admin.routes';
import { adminAuditModule } from './modules/audit/audit.routes';
import {
  adminBillingModule,
  nutritionistDisputesModule,
} from './modules/billing/billing.routes';
import { jobsModule } from './modules/jobs/jobs.routes';
import {
  mealPlansModule,
  mealPlansPublicRoutes,
} from './modules/meal-plans/meal-plans.routes';
import { adminMissionsModule } from './modules/missions/missions.admin.routes';
import { missionsModule } from './modules/missions/missions.routes';
import { notificationsModule } from './modules/notifications/notifications.routes';
import { nutritionistModule } from './modules/nutritionist/nutritionist.routes';
import { patientsModule } from './modules/patients/patients.routes';
import { pharmacyModule } from './modules/pharmacies/pharmacies.routes';
import { adminProfilesModule } from './modules/profiles/profiles.admin.routes';
import { profilesModule } from './modules/profiles/profiles.routes';
import { reportsModule } from './modules/reports/reports.routes';
import { authRoutes } from './plugins/auth.plugin';
import { errorPlugin } from './plugins/error.plugin';
import { createObservabilityPlugin } from './plugins/observability.plugin';
import { providersPlugin } from './plugins/providers.plugin';
import { securityPlugin } from './plugins/security.plugin';

const observability = createObservabilityPlugin();

const apiRoutes = new Elysia({ name: 'api' })
  .use(adminAccessModule)
  .use(adminAuditModule)
  .use(adminBillingModule)
  .use(adminMissionsModule)
  .use(adminModule)
  .use(adminProfilesModule)
  .use(meAccessModule)
  .use(profilesModule)
  .use(patientsModule)
  .use(missionsModule)
  .use(notificationsModule)
  .use(nutritionistDisputesModule)
  .use(reportsModule)
  .use(mealPlansModule)
  .use(mealPlansPublicRoutes)
  .use(nutritionistModule)
  .use(pharmacyModule)
  .use(authPublicRoutes)
  .use(invitationPublicRoutes);

const v1 = new Elysia({ prefix: API_VERSION_PREFIX, name: 'api-v1' }).use(
  apiRoutes,
);

export const app = new Elysia()
  .use(providersPlugin())
  .use(securityPlugin)
  .use(observability.plugin)
  .use(errorPlugin)
  .use(jobsModule)
  .use(v1)
  .use(authRoutes)
  .get('/', () => 'Hello Elysia')
  .get('/health', ({ requestId, ip, userAgent }) => ({
    status: 'ok',
    timestamp: new Date().toISOString(),
    requestId,
    ip,
    userAgent,
  }));

if (env.NODE_ENV !== 'test') {
  app.listen({ port: env.PORT, hostname: '0.0.0.0' }, (server) => {
    logger.info(
      `🦊 Elysia is running at http://${server.hostname}:${server.port} [${env.NODE_ENV}]`,
    );
  });
}

let isShuttingDown = false;

const shutdown = async (signal: string) => {
  if (isShuttingDown) return;
  isShuttingDown = true;

  logger.info('Signal {signal} reçu, arrêt du serveur...', { signal });

  try {
    await runShutdownActions(
      [
        async () => app.stop(),
        observability.shutdown,
        async () => db.close(),
        async () => dispose(),
      ],
      (error) => console.error("Erreur lors de l'arrêt :", error),
    );
  } finally {
    process.exit(0);
  }
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

export type App = typeof apiRoutes;
