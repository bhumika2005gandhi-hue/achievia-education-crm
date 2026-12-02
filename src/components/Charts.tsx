import { useState } from 'react';
import { MonthlyMetric } from '../types/crm';

export function MonthlyAdmissionsChart({ data }: { data: MonthlyMetric[] }) {
  const [hovered, setHovered] = useState<number | null>(null);
  const maxVal = Math.max(...data.map((d) => Math.max(d.enquiries, d.admissions)), 10);
  const chartH = 200;
  const chartW = 540;
  const padL = 38;
  const padR = 16;
  const padT = 18;
  const padB = 30;
  const innerW = chartW - padL - padR;
  const innerH = chartH - padT - padB;
  const groupW = innerW / data.length;

  return (
    <div className="relative">
      <div className="flex items-center justify-between mb-3">
        <div className="text-xs text-slate-500">
          {hovered !== null && data[hovered] ? (
            <span className="font-medium text-navy-900 tabular-nums">
              {data[hovered].month}: {data[hovered].enquiries} Enquiries ·{' '}
              <span className="text-teal-700 font-semibold">{data[hovered].admissions} Confirmed</span>
            </span>
          ) : (
            <span>Hover a month column to inspect intake figures</span>
          )}
        </div>
        <div className="flex items-center gap-4 text-xs font-medium text-slate-600">
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span className="w-2.5 h-2.5 rounded-xs bg-navy-800 inline-block" /> Enquiries
          </span>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span className="w-2.5 h-2.5 rounded-xs bg-teal-600 inline-block" /> Confirmed Admissions
          </span>
        </div>
      </div>

      <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full h-56 overflow-visible">
        {[0, 0.25, 0.5, 0.75, 1].map((ratio, idx) => {
          const y = padT + innerH - ratio * innerH;
          const label = Math.round(maxVal * ratio);
          return (
            <g key={idx}>
              <line
                x1={padL}
                y1={y}
                x2={chartW - padR}
                y2={y}
                stroke="#e2e8f0"
                strokeDasharray={idx === 0 ? '' : '3 3'}
              />
              <text
                x={padL - 8}
                y={y + 4}
                textAnchor="end"
                fontSize="10"
                fill="#64748b"
                style={{ fontFamily: 'var(--font-mono)' }}
              >
                {label}
              </text>
            </g>
          );
        })}

        {data.map((d, i) => {
          const gx = padL + i * groupW + groupW / 2;
          const barW = Math.min(22, groupW * 0.28);
          const h1 = (d.enquiries / maxVal) * innerH;
          const h2 = (d.admissions / maxVal) * innerH;
          const y1 = padT + innerH - h1;
          const y2 = padT + innerH - h2;
          const isHovered = hovered === i;

          return (
            <g
              key={d.month}
              onMouseEnter={() => setHovered(i)}
              onMouseLeave={() => setHovered(null)}
              className="cursor-pointer"
            >
              {isHovered && (
                <rect
                  x={padL + i * groupW + 6}
                  y={padT - 4}
                  width={groupW - 12}
                  height={innerH + 8}
                  rx="6"
                  fill="#f1f5f9"
                />
              )}
              <rect
                x={gx - barW - 2}
                y={y1}
                width={barW}
                height={Math.max(h1, 2)}
                rx="3"
                fill={isHovered ? '#071324' : '#102a43'}
              />
              <rect
                x={gx + 2}
                y={y2}
                width={barW}
                height={Math.max(h2, 2)}
                rx="3"
                fill={isHovered ? '#0f766e' : '#0d9488'}
              />
              <text x={gx} y={chartH - 8} textAnchor="middle" fontSize="11" fontWeight="600" fill="#475569">
                {d.month}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function LeadSourceDonut({ items }: { items: { label: string; value: number }[] }) {
  const totalCount = items.reduce((sum, i) => sum + i.value, 0);
  const divisor = totalCount || 1;
  const palette = ['#0d9488', '#102a43', '#2563eb', '#d97706', '#4f46e5', '#db2777', '#64748b'];
  const r = 64;
  const cx = 84;
  const cy = 84;
  const circumference = 2 * Math.PI * r;
  let accumulated = 0;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <div className="relative shrink-0">
        <svg width="168" height="168" viewBox="0 0 168 168">
          <circle cx={cx} cy={cy} r={r} fill="none" stroke="#f1f5f9" strokeWidth="22" />
          {items.map((item, idx) => {
            const pct = item.value / divisor;
            const dash = pct * circumference;
            const offset = -accumulated * circumference;
            accumulated += pct;
            if (item.value === 0) return null;
            return (
              <circle
                key={item.label}
                cx={cx}
                cy={cy}
                r={r}
                fill="none"
                stroke={palette[idx % palette.length]}
                strokeWidth="22"
                strokeDasharray={`${dash} ${circumference}`}
                strokeDashoffset={offset}
                transform={`rotate(-90 ${cx} ${cy})`}
              />
            );
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-bold text-navy-900 tabular-nums">{totalCount}</span>
          <span className="text-[11px] font-medium text-slate-500">Total Leads</span>
        </div>
      </div>

      <div className="flex-1 w-full space-y-2">
        {items.map((item, idx) => {
          const pct = Math.round((item.value / divisor) * 100);
          return (
            <div key={item.label} className="flex items-center justify-between text-xs py-0.5">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-xs shrink-0"
                  style={{ backgroundColor: palette[idx % palette.length] }}
                />
                <span className="font-medium text-slate-700 truncate">{item.label}</span>
              </div>
              <div className="flex items-center gap-3 tabular-nums shrink-0">
                <span className="font-bold text-navy-900">{item.value}</span>
                <span className="text-slate-400 w-9 text-right">{pct}%</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
