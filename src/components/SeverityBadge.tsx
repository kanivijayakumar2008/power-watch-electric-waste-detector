import React from 'react';
import type { Severity } from '../types/power';
import { severityLabel, severityShortLabel } from '../lib/utils/format';

interface SeverityBadgeProps {
  severity: Severity;
  short?: boolean;
  className?: string;
}

const STYLES: Record<Severity, string> = {
  normal: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/40',
  warning: 'bg-amber-500/15 text-amber-400 border-amber-500/40',
  critical: 'bg-rose-500/15 text-rose-400 border-rose-500/40',
  offline: 'bg-slate-500/15 text-slate-300 border-slate-500/40',
};

export const SeverityBadge: React.FC<SeverityBadgeProps> = ({ severity, short = false, className = '' }) => {
  return (
    <span
      className={`inline-flex items-center justify-center rounded-full border px-2.5 py-0.5 text-[10px] font-semibold tracking-wider uppercase font-mono whitespace-nowrap ${STYLES[severity]} ${className}`}
    >
      {short ? severityShortLabel(severity) : severityLabel(severity)}
    </span>
  );
};
