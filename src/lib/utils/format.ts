import type { Severity } from '../../types/power';

export function formatTime(ts: number, includeSeconds = true): string {
  return new Date(ts).toLocaleTimeString([], {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: includeSeconds ? '2-digit' : undefined,
  });
}

export function formatDateTime(ts: number): string {
  return new Date(ts).toLocaleString([], {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function formatShortDate(ts: number): string {
  return new Date(ts).toLocaleDateString([], {
    month: 'short',
    day: '2-digit',
  });
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const remS = s % 60;
  if (m < 60) return remS > 0 ? `${m}m ${remS}s` : `${m}m`;
  const h = Math.floor(m / 60);
  const remM = m % 60;
  return remM > 0 ? `${h}h ${remM}m` : `${h}h`;
}

export function formatNumber(value: number, decimals = 1): string {
  if (!Number.isFinite(value)) return '—';
  return value.toLocaleString(undefined, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatWatts(watts: number): string {
  if (!Number.isFinite(watts)) return '—';
  return Math.round(watts).toLocaleString();
}

export function formatCurrency(amount: number, symbol: string): string {
  if (!Number.isFinite(amount)) return `${symbol}0.00`;
  return `${symbol}${amount.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function getTimezoneLabel(): string {
  const offsetMin = -new Date().getTimezoneOffset();
  const sign = offsetMin >= 0 ? '+' : '-';
  const abs = Math.abs(offsetMin);
  const hh = String(Math.floor(abs / 60)).padStart(2, '0');
  const mm = String(abs % 60).padStart(2, '0');
  return `UTC${sign}${hh}:${mm}`;
}

export function severityLabel(severity: Severity): string {
  switch (severity) {
    case 'normal':
      return 'NORMAL';
    case 'warning':
      return 'WARNING';
    case 'critical':
      return 'CRITICAL';
    case 'offline':
      return 'OFFLINE';
  }
}

export function severityShortLabel(severity: Severity): string {
  switch (severity) {
    case 'normal':
      return 'OK';
    case 'warning':
      return 'WARN';
    case 'critical':
      return 'CRIT';
    case 'offline':
      return 'OFF';
  }
}

export function createId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}
