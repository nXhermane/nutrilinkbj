import {
  type RouteConfig,
  index,
  layout,
  prefix,
  route,
} from '@react-router/dev/routes';

export default [
  index('routes/home.tsx'),
  ...prefix('auth', [
    index('routes/_auth/auth-index.tsx'),
    layout('routes/_auth/auth.layout.tsx', [
      route('sign-in', 'routes/_auth/sign-in/sign-in.tsx'),
      route('activate', 'routes/_auth/activate/activate.tsx'),
      route(
        'forgot-password',
        'routes/_auth/forgot-password/forgot-password.tsx',
      ),
      route('reset-password', 'routes/_auth/reset-password/reset-password.tsx'),
    ]),
  ]),
  layout('routes/_shell/shell.layout.tsx', [
    ...prefix('admin', [
      layout('routes/_shell/admin/admin.layout.tsx', [
        index('routes/_shell/admin/overview/admin-overview.tsx'),
        route('accounts', 'routes/_shell/admin/accounts/accounts.tsx'),
        route(
          'nutritionists',
          'routes/_shell/admin/nutritionists/nutritionists.tsx',
        ),
        route('pharmacies', 'routes/_shell/admin/pharmacies/pharmacies.tsx'),
        route('missions', 'routes/_shell/admin/missions/missions.tsx'),
        route('audit', 'routes/_shell/admin/audit/audit.tsx'),
      ]),
    ]),
    layout(
      'routes/_shell/settings/settings.layout.tsx',
      prefix('settings', [
        index('routes/_shell/settings/settings-index.tsx'),
        route('profile', 'routes/_shell/settings/profile/profile.tsx'),
        route('appearance', 'routes/_shell/settings/settings-appearance.tsx'),
        route('about', 'routes/_shell/settings/settings-about.tsx'),
      ]),
    ),
    ...prefix('nutritionist', [
      layout('routes/_shell/nutritionist/nutritionist.layout.tsx', [
        index('routes/_shell/nutritionist/overview/nutritionist-overview.tsx'),
        ...prefix('patients', [
          index('routes/_shell/nutritionist/patients/patients.tsx'),
          route(
            ':id',
            'routes/_shell/nutritionist/patients/patient-detail/patient-detail.tsx',
          ),
          route(
            ':id/new-report',
            'routes/_shell/nutritionist/patients/patient-detail/new-report/new-report.tsx',
          ),
          route(
            ':id/reports/:reportId/edit',
            'routes/_shell/nutritionist/patients/patient-detail/edit-report/edit-report.tsx',
          ),
        ]),
        route(
          'missions/new',
          'routes/_shell/nutritionist/missions/new-mission.tsx',
        ),
        route(
          'marketplace',
          'routes/_shell/nutritionist/marketplace/marketplace.tsx',
        ),
        route(
          'missions/:id',
          'routes/_shell/nutritionist/missions/mission-detail.tsx',
        ),
        route('missions', 'routes/_shell/nutritionist/missions/missions.tsx'),
        route('plans', 'routes/_shell/nutritionist/plans/plans.tsx'),
        route('profile', 'routes/_shell/nutritionist/profile/profile.tsx'),
      ]),
      route(
        'onboarding',
        'routes/_shell/nutritionist/onboarding/onboarding.tsx',
      ),
    ]),
    ...prefix('pharmacy', [
      layout('routes/_shell/pharmacy/pharmacy.layout.tsx', [
        index('routes/_shell/pharmacy/overview/pharmacy-overview.tsx'),
        route('history', 'routes/_shell/pharmacy/history/history.tsx'),
        route('counter', 'routes/_shell/pharmacy/counter/counter.tsx'),
      ]),
      route('onboarding', 'routes/_shell/pharmacy/onboarding/onboarding.tsx'),
    ]),
  ]),
  route('*', 'routes/+not-found.tsx'),
] satisfies RouteConfig;
