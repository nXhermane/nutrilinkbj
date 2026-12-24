import { Avatar, AvatarFallback } from '@nutrilink/ui/components/avatar';

import { initials } from '~/lib/format';

export function PseudonymAvatar({
  name,
  size = 'default',
  className,
}: {
  name: string;
  size?: 'sm' | 'default' | 'lg';
  className?: string;
}) {
  return (
    <Avatar size={size} className={className}>
      <AvatarFallback className="bg-emerald-100 font-semibold text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200">
        {initials(name)}
      </AvatarFallback>
    </Avatar>
  );
}
