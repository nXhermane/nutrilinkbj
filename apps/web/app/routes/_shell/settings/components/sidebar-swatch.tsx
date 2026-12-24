import type { SidebarVariant } from '~/lib/store';

export function SidebarSwatch({ variant }: { variant: SidebarVariant }) {
  if (variant === 'light') {
    return (
      <span
        aria-hidden
        className="flex h-11 w-full overflow-hidden rounded-md ring-1 ring-border shadow-sm"
      >
        <span className="flex flex-1 flex-col gap-1 bg-white p-1.5">
          <span className="flex items-center gap-1">
            <span className="size-2.5 rounded-sm bg-emerald-100 ring-1 ring-emerald-200" />
            <span className="h-1 w-6 rounded-full bg-emerald-300/80" />
          </span>
          <span className="h-1 w-full rounded-full bg-emerald-100" />
          <span className="h-1 w-2/3 rounded-full bg-emerald-50" />
        </span>
        <span className="flex flex-1 flex-col gap-1 bg-[oklch(0.205_0.012_165)] p-1.5">
          <span className="flex items-center gap-1">
            <span className="size-2.5 rounded-sm bg-emerald-900 ring-1 ring-emerald-700/60" />
            <span className="h-1 w-6 rounded-full bg-emerald-500/70" />
          </span>
          <span className="h-1 w-full rounded-full bg-[oklch(0.27_0.015_165)]" />
          <span className="h-1 w-2/3 rounded-full bg-[oklch(0.3_0.012_165)]" />
        </span>
      </span>
    );
  }
  return (
    <span
      aria-hidden
      className="flex h-11 w-full flex-col gap-1 rounded-md bg-emerald-950 p-1.5 ring-1 ring-emerald-900"
    >
      <span className="flex items-center gap-1">
        <span className="size-2.5 rounded-sm bg-emerald-800 ring-1 ring-emerald-700" />
        <span className="h-1 w-8 rounded-full bg-emerald-500/80" />
      </span>
      <span className="h-1 w-full rounded-full bg-emerald-800/80" />
      <span className="h-1 w-2/3 rounded-full bg-emerald-900/80" />
    </span>
  );
}
