import React from 'react';
import type { PqiBreakdown } from '../types/power';

interface PqiGaugeProps {
  pqi: PqiBreakdown;
  onInspect: () => void;
  size?: number;
}

export const PqiGauge: React.FC<PqiGaugeProps> = ({ pqi, onInspect, size = 216 }) => {
  const strokeWidth = 14;
  const radius = (size - strokeWidth * 2) / 2;
  const circumference = 2 * Math.PI * radius;
  const pct = Math.max(0, Math.min(100, pqi.total));
  const dashOffset = circumference * (1 - pct / 100);

  const color =
    pqi.label === 'OUTAGE' || pqi.label === 'CRITICAL'
      ? '#ef4444'
      : pqi.label === 'OFFLINE'
      ? '#64748b'
      : pqi.label === 'WARNING'
      ? '#f59e0b'
      : '#10b981';

  const glow =
    pqi.label === 'OUTAGE' || pqi.label === 'CRITICAL'
      ? 'rgba(239,68,68,0.22)'
      : pqi.label === 'OFFLINE'
      ? 'rgba(100,116,139,0.18)'
      : pqi.label === 'WARNING'
      ? 'rgba(245,158,11,0.22)'
      : 'rgba(16,185,129,0.24)';

  return (
    <div className="flex flex-col items-center justify-center h-full py-2">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90" viewBox={`0 0 ${size} ${size}`}>
          <defs>
            <filter id="pqiGlow" x="-30%" y="-30%" width="160%" height="160%">
              <feDropShadow dx="0" dy="0" stdDeviation="5" floodColor={glow} />
            </filter>
          </defs>
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#1e293b"
            strokeWidth={strokeWidth}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            filter="url(#pqiGlow)"
            style={{ transition: 'stroke-dashoffset 500ms ease, stroke 300ms ease' }}
          />
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6">
          <span
            className="text-[11px] font-mono font-semibold tracking-widest uppercase"
            style={{ color }}
          >
            {pqi.label}
          </span>
          <span className="text-4xl sm:text-[42px] font-bold font-mono tabular-nums text-slate-100 leading-none my-1">
            {pqi.total}%
          </span>
          <span className="text-[11px] text-slate-400 mb-3">Power Quality Index</span>
          <button
            type="button"
            onClick={onInspect}
            className="rounded-lg border border-[#2b3a4f] bg-[#161f2c] hover:bg-[#1e2a3b] hover:border-sky-500/50 px-3 py-1.5 text-[11px] font-medium text-slate-200 transition-colors"
          >
            Inspect Circuits →
          </button>
        </div>
      </div>
    </div>
  );
};
