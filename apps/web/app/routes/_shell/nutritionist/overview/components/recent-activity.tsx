import { Button } from '@nutrilink/ui/components/button';
import { Bell } from 'lucide-react';

import { appStore$ } from '~/lib/store';

import { NotificationItem } from '../../../components/notification-item';
import { useNotifications } from '../../../hooks/use-notifications';

export function RecentActivity() {
  const { notifications, items, markRead, handleNotificationClick } =
    useNotifications();
  const recentNotifications = items.slice(0, 5);

  return (
    <section aria-labelledby="activity-title" className="lg:col-span-2">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 id="activity-title" className="text-base font-semibold md:text-lg">
          Activité récente
        </h2>
        <Button
          variant="ghost"
          size="sm"
          className="h-9 gap-1.5 text-xs"
          onClick={() => appStore$.ui.notificationsOpen.set(true)}
        >
          <Bell className="size-3.5" aria-hidden />
          Tout voir
        </Button>
      </div>
      <div className="rounded-xl border bg-card p-2 shadow-sm">
        {notifications.isPending ? (
          <p
            className="px-3 py-8 text-center text-sm text-muted-foreground"
            role="status"
          >
            Chargement des activités…
          </p>
        ) : notifications.isError ? (
          <p
            className="px-3 py-8 text-center text-sm text-muted-foreground"
            role="alert"
          >
            Impossible de charger les activités récentes.
          </p>
        ) : recentNotifications.length === 0 ? (
          <p className="px-3 py-8 text-center text-sm text-muted-foreground">
            Aucune activité pour le moment.
          </p>
        ) : (
          <ul>
            {recentNotifications.map((notification) => (
              <NotificationItem
                key={notification.id}
                notification={notification}
                variant="activity"
                disabled={!notification.isRead && markRead.isPending}
                onClick={() => void handleNotificationClick(notification)}
              />
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
