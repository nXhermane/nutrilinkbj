import { currentTime } from '@legendapp/state/helpers/time';
import { useValue } from '@legendapp/state/react';
import type { NotificationResponse } from '@nutrilink/api/schemas';
import { cn } from '@nutrilink/ui/lib/utils';

import { formatRelative } from '~/lib/format';
import { NOTIFICATION_TYPE_META } from '~/lib/notification-meta';

type NotificationItemProps = {
  notification: NotificationResponse;
  onClick: () => void;
  disabled: boolean;
  variant?: 'toggle' | 'activity';
};

export function NotificationItem({
  notification,
  onClick,
  disabled,
  variant = 'toggle',
}: NotificationItemProps) {
  const now = useValue(() => currentTime.get().getTime());
  const relativeTime = formatRelative(notification.createdAt, now);
  const meta = NOTIFICATION_TYPE_META[notification.type];
  const Icon = meta.icon;
  const isActivity = variant === 'activity';

  return (
    <li className={isActivity ? 'border-b last:border-b-0' : undefined}>
      <button
        type="button"
        disabled={disabled}
        onClick={onClick}
        className={cn(
          'flex w-full cursor-pointer items-start gap-3 text-left transition-colors hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-not-allowed',
          isActivity ? 'rounded-lg px-2.5 py-3' : 'border-b px-4 py-3',
          !isActivity &&
            !notification.isRead &&
            'bg-emerald-50/50 dark:bg-emerald-950/15',
        )}
      >
        <span
          className={cn(
            'mt-0.5 flex shrink-0 items-center justify-center rounded-full',
            isActivity ? 'size-8' : 'size-9',
            meta.tone,
          )}
        >
          <Icon className="size-4" aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span
              className={cn(
                'min-w-0 truncate text-sm',
                isActivity
                  ? 'font-medium'
                  : notification.isRead
                    ? 'font-normal'
                    : 'font-semibold',
              )}
            >
              {notification.title}
            </span>
            {!notification.isRead && (
              <>
                <span
                  className="size-1.5 shrink-0 rounded-full bg-emerald-500"
                  aria-hidden="true"
                />
                <span className="sr-only">Non lue</span>
              </>
            )}
          </span>
          <span className="mt-0.5 line-clamp-2 block text-xs text-muted-foreground">
            {notification.body}
          </span>
          <time
            className="mt-1 block text-[11px] text-muted-foreground/70"
            dateTime={notification.createdAt}
          >
            {relativeTime}
          </time>
        </span>
      </button>
    </li>
  );
}
