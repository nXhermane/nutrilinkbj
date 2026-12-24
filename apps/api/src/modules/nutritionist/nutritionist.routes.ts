import { UserRole } from '@nutrilink/database';
import { Elysia } from 'elysia';

import { authorize } from '../../middleware/authorize';
import { securityPlugin } from '../../plugins/security.plugin';
import { getNutritionistMetrics } from './nutritionist.service';
import { NutritionistMetricsResponseSchema } from './nutritionist.types';

export const nutritionistModule = new Elysia({
  prefix: '/nutritionist',
  name: 'nutritionist',
})
  .use(authorize)
  .use(securityPlugin)
  .get(
    '/metrics',
    {
      role: UserRole.NUTRITIONIST,
      response: { 200: NutritionistMetricsResponseSchema },
    },
    ({ user }) => getNutritionistMetrics(user.id),
  );
