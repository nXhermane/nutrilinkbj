export function initials(firstName: string, lastName?: string): string {
  return (
    `${firstName?.charAt(0) ?? ''}${lastName?.charAt(0) ?? ''}`.toUpperCase() ||
    'NL'
  );
}
export function formatProfileName(profile: {
  lastName: string;
  firstName: string;
}): string {
  return `${profile.firstName} ${profile.lastName}`;
}
export const plural = (n: number) => (n > 1 ? 's' : '');

const fcfaFormatter = new Intl.NumberFormat('fr-FR', {
  maximumFractionDigits: 0,
});

export function formatFcfa(amount: number | null | undefined): string {
  if (amount === null || amount === undefined) return '·';
  return `${fcfaFormatter.format(amount)} FCFA`;
}

export function formatNumber(amount: number): string {
  return fcfaFormatter.format(amount);
}

const dayFormatter = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

export function toDate(value: unknown): Date | undefined {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? undefined : value;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? undefined : date;
  }
  if (typeof value !== 'string') return undefined;

  const text = value.trim();
  if (!text) return undefined;
  const date = new Date(DATE_ONLY.test(text) ? `${text}T00:00:00Z` : text);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

// Recharts transmet parfois un `Date` ou un timestamp au lieu de la chaîne
// YYYY-MM-DD. Le formatage est forcé en UTC : les buckets de l'API sont des
// dates UTC, un fuseau local décalerait le jour affiché.
export function formatDay(value: unknown, fallback = ''): string {
  const date = toDate(value);
  if (date) return dayFormatter.format(date);
  return typeof value === 'string' ? value : fallback;
}

/** "il y a 2 h", "dans 3 j", "à l'instant"… */
export function formatRelative(
  iso: string | null | undefined,
  now = Date.now(),
): string {
  if (!iso) return '·';
  const date = toDate(iso);
  if (!date) return '·';
  const diffMs = date.getTime() - now;
  const abs = Math.abs(diffMs);
  const rtf = new Intl.RelativeTimeFormat('fr-FR', { numeric: 'auto' });
  if (abs < 60_000) return 'à l\u2019instant';
  if (abs < 3_600_000) return rtf.format(Math.round(diffMs / 60_000), 'minute');
  if (abs < 86_400_000)
    return rtf.format(Math.round(diffMs / 3_600_000), 'hour');
  return rtf.format(Math.round(diffMs / 86_400_000), 'day');
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '·';
  const date = toDate(iso);
  if (!date) return '·';
  return date.toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatWithdrawalCode(code: string): string {
  const normalized = code.trim();
  if (normalized.length === 10) {
    return normalized.replace(/^(.{2})(.{4})(.{4})$/, '$1 $2 $3');
  }
  return normalized.replace(/(.{4})(?=.)/g, '$1 ');
}

export function formatDateLong(iso: string | null | undefined): string {
  if (!iso) return '·';
  const date = toDate(iso);
  if (!date) return '·';
  return date.toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Compte à rebours : "2 j 14 h 03", "03 h 42 min", "12 min 05 s" */
export function formatCountdown(targetIso: string, now = Date.now()): string {
  const date = toDate(targetIso);
  if (!date) return '.';
  const diff = Math.max(0, date.getTime() - now);
  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86_400);
  const hours = Math.floor((totalSeconds % 86_400) / 3_600);
  const minutes = Math.floor((totalSeconds % 3_600) / 60);
  const seconds = totalSeconds % 60;

  if (days > 0) return `${days} j ${pad(hours)} h ${pad(minutes)}`;
  if (hours > 0) return `${pad(hours)} h ${pad(minutes)} min`;
  return `${pad(minutes)} min ${pad(seconds)} s`;
}

export function formatPlanNote(note: number): string {
  return note.toLocaleString('fr-FR', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
}

const dateTimeFormatter = new Intl.DateTimeFormat('fr-FR', {
  dateStyle: 'short',
  timeStyle: 'short',
});

export function formatHistoryDate(value: string | null | undefined): string {
  if (!value) return '·';
  const date = toDate(value);
  if (!date) return '·';
  return Number.isNaN(date.getTime()) ? '·' : dateTimeFormatter.format(date);
}
