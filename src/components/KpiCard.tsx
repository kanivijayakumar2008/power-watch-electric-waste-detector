import React from 'react';
import type { Severity } from '../types/power';
import { SeverityBadge } from './SeverityBadge';

interface KpiCardProps {
  label: string;
  value: string;
  subtitle: string;
  status?: Severity;
  pillText?: string;
  accent?: 'default' | 'cyan' | 'emerald' | 'amber' | 'rose';
}

const VALUE_ACCENTS: Record<NonNullable<KpiCardProps['accent']>, string> = {
  default: 'text-slate-100',
  cyan: 'text-sky-400',
  emerald: 'text-emerald-400',
  amber: 'text-amber-400',
  rose: 'text-rose-400',
};

export const KpiCard: React.FC<KpiCardProps> = ({
  label,
  value,
  subtitle,
  status = 'normal',
  pillText,
  accent = 'default',
}) => {
  const borderClass =
    status === 'critical'
      ? 'border-rose-500/50 shadow-[0_0_20px_rgba(244,63,94,0.08)]'
      : status === 'warning'
      ? 'border-amber-500/40'
      : 'border-[#1e293b]';

  const valueColor =
    status === 'critical'
      ? 'text-rose-400'
      : status === 'warning'
      ? 'text-amber-300'
      : status === 'offline'
      ? 'text-slate-400'
      : VALUE_ACCENTS[accent];

  return (
    <div className={`bg-[#111822] border rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-2.5 transition-colors ${borderClass}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium tracking-wider uppercase text-slate-400">
          {label}
        </span>
        {pillText ? (
          <span className="inline-flex items-center rounded-full border border-sky-500/40 bg-sky-500/15 px-2 py-0.5 text-[10px] font-mono font-semibold text-sky-300">
            {pillText}
          </span>
        ) : (
          <SeverityBadge severity={status} short />
        )}
      </div>
      <div className={`text-2xl sm:text-[28px] leading-tight font-bold font-mono tabular-nums ${valueColor}`}>
        {value}
      </div>
      <div className="text-xs text-slate-400 truncate font-mono">{subtitle}</div>
    </div>
  );
};
