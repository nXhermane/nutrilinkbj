import { matchPath } from 'react-router';

import type { NavItem } from '../components/sidebar';

export function getActiveNavItem(
  items: NavItem[],
  pathname: string,
): NavItem | undefined {
  const matches = items.filter(
    (item) =>
      !item.soon &&
      matchPath({ path: item.to, end: item.end ?? false }, pathname),
  );
  return matches.toSorted((a, b) => b.to.length - a.to.length)[0];
}
