import { useValue } from '@legendapp/state/react';
import { Button } from '@nutrilink/ui/components/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@nutrilink/ui/components/sheet';
import { Bell, CheckCheck } from 'lucide-react';
import { useState } from 'react';

import { appStore$ } from '~/lib/store';

import { useNotifications } from '../hooks/use-notifications';
import { NotificationItem } from './notification-item';

export function NotificationToggle() {
  const open = useValue(appStore$.ui.notificationsOpen);
  const [referenceDays, setReferenceDays] = useState<{
    today: string;
    yesterday: string;
  } | null>(null);
  const {
    notifications,
    items,
    unreadCount,
    markRead,
    markAllRead,
    handleNotificationClick,
    invalidateNotifications,
  } = useNotifications({ listenToEvents: true });
  const groups: { label: string; items: typeof items }[] = [];

  for (const notification of items) {
    const date = new Date(notification.createdAt).toDateString();
    const label =
      date === referenceDays?.today
        ? 'Aujourd’hui'
        : date === referenceDays?.yesterday
          ? 'Hier'
          : 'Plus tôt';
    const group = groups.find((candidate) => candidate.label === label);

    if (group) group.items.push(notification);
    else groups.push({ label, items: [notification] });
  }

  return (
    <Sheet
      open={open}
      onOpenChange={(nextOpen) => {
        appStore$.ui.notificationsOpen.set(nextOpen);
        if (nextOpen) {
          const today = new Date();
          const yesterday = new Date(today);
          yesterday.setDate(yesterday.getDate() - 1);
          setReferenceDays({
            today: today.toDateString(),
            yesterday: yesterday.toDateString(),
          });
          void invalidateNotifications();
        }
      }}
    >
      <SheetTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            className="relative"
            aria-label={
              unreadCount > 0
                ? `Notifications, ${unreadCount} non lues`
                : 'Notifications'
            }
            aria-haspopup="dialog"
          >
            <Bell aria-hidden="true" />
            {unreadCount > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex size-4 items-center justify-center rounded-full bg-accent text-[0.625rem] font-semibold text-accent-foreground">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </Button>
        }
      />
      <SheetContent
        side="right"
        className="flex flex-col gap-0 overflow-hidden p-0 sm:max-w-md max-md:inset-x-0 max-md:bottom-0 max-md:top-auto max-md:h-[88dvh] max-md:w-full! max-md:rounded-b-none max-md:rounded-t-2xl max-md:border-l-0 max-md:border-t"
      >
        <SheetHeader className="gap-1.5 border-b bg-gradient-to-br from-emerald-50/80 to-transparent px-4 py-3 pr-12 text-left dark:from-emerald-950/40">
          <div className="flex items-center justify-between gap-2">
            <SheetTitle className="flex items-center gap-2 text-base">
              <Bell
                className="size-4 text-emerald-700 dark:text-emerald-300"
                aria-hidden
              />
              Notifications
            </SheetTitle>
            <Button
              variant="ghost"
              size="sm"
              className="h-8 shrink-0 gap-1.5 px-2 text-xs"
              disabled={unreadCount === 0 || markAllRead.isPending}
              onClick={() => markAllRead.mutate()}
            >
              <CheckCheck className="size-3.5" aria-hidden="true" />
              Tout marquer lu
            </Button>
          </div>
          <SheetDescription className="text-xs">
            {unreadCount} non lue{unreadCount === 1 ? '' : 's'}
          </SheetDescription>
        </SheetHeader>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {notifications.isPending ? (
            <div
              className="flex flex-col items-center gap-2 px-6 py-16 text-center"
              role="status"
            >
              <Bell className="size-8 text-muted-foreground/40" aria-hidden />
              <p className="text-sm text-muted-foreground">
                Chargement des notifications…
              </p>
            </div>
          ) : notifications.isError ? (
            <div
              className="flex flex-col items-center gap-2 px-6 py-16 text-center"
              role="alert"
            >
              <Bell className="size-8 text-muted-foreground/40" aria-hidden />
              <p className="text-sm text-muted-foreground">
                Impossible de charger les notifications.
              </p>
            </div>
          ) : items.length === 0 ? (
            <div
              className="flex flex-col items-center gap-2 px-6 py-16 text-center"
              role="status"
            >
              <Bell className="size-8 text-muted-foreground/40" aria-hidden />
              <p className="text-sm text-muted-foreground">
                Aucune notification pour le moment.
              </p>
            </div>
          ) : (
            groups.map((group) => (
              <section key={group.label} aria-label={group.label}>
                <h2 className="sticky top-0 z-10 bg-muted/70 px-4 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground backdrop-blur-sm">
                  {group.label}
                </h2>
                <ul>
                  {group.items.map((notification) => (
                    <NotificationItem
                      key={notification.id}
                      notification={notification}
                      disabled={!notification.isRead && markRead.isPending}
                      onClick={() => void handleNotificationClick(notification)}
                    />
                  ))}
                </ul>
              </section>
            ))
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
