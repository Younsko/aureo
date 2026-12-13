import React, { useMemo, useState } from 'react';
import type { PortfolioSnapshot } from '../../shared/types';
import { formatEur, formatPct } from '../utils/format';

/* ==========================================================================
   1. Patrimoine Area Chart (Synthèse hero chart)
   ========================================================================== */
interface AreaChartProps {
  snapshots: PortfolioSnapshot[];
  metric: 'gross' | 'net' | 'financial';
  mode: 'value' | 'performance';
  hideBalances: boolean;
}

export const PatrimoineAreaChart: React.FC<AreaChartProps> = ({
  snapshots,
  metric,
  mode,
  hideBalances,
}) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const series = useMemo(() => {
    const base = snapshots.map((s) => {
      const val =
        metric === 'net' ? s.net_worth : metric === 'financial' ? s.financial_worth : s.gross_worth;
      return { date: s.date, val, invested: s.invested_amount };
    });
    if (base.length === 0) return [];
    const firstVal = base[0].val || 1;
    return base.map((pt) => ({
      date: pt.date,
      raw: pt.val,
      y: mode === 'performance' ? ((pt.val - firstVal) / firstVal) * 100 : pt.val,
    }));
  }, [snapshots, metric, mode]);

  const width = 760;
  const height = 240;
  const padL = 58;
  const padR = 14;
  const padT = 16;
  const padB = 30;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const { minY, maxY, pathD, areaD, points, yTicks, xLabels } = useMemo(() => {
    if (series.length === 0) {
      return {
        minY: 0,
        maxY: 100,
        pathD: '',
        areaD: '',
        points: [] as { x: number; y: number; raw: number; val: number; date: string }[],
        yTicks: [] as { y: number; label: string }[],
        xLabels: [] as { x: number; label: string }[],
      };
    }

    const ys = series.map((s) => s.y);
    let minVal = Math.min(...ys);
    let maxVal = Math.max(...ys);
    if (minVal === maxVal) {
      minVal -= 100;
      maxVal += 100;
    }
    const padRange = (maxVal - minVal) * 0.14;
    const min = minVal - padRange;
    const max = maxVal + padRange;

    const pts = series.map((s, i) => {
      const x = padL + (series.length === 1 ? plotW / 2 : (i / (series.length - 1)) * plotW);
      const y = padT + plotH - ((s.y - min) / (max - min)) * plotH;
      return { x, y, raw: s.raw, val: s.y, date: s.date };
    });

    // Smooth path using quadratic midpoints
    let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 1; i < pts.length; i++) {
      const prev = pts[i - 1];
      const curr = pts[i];
      const mx = (prev.x + curr.x) / 2;
      const my = (prev.y + curr.y) / 2;
      d += ` Q ${prev.x.toFixed(1)} ${prev.y.toFixed(1)}, ${mx.toFixed(1)} ${my.toFixed(1)}`;
    }
    const last = pts[pts.length - 1];
    d += ` L ${last.x.toFixed(1)} ${last.y.toFixed(1)}`;

    const area = `${d} L ${last.x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;

    const ticks: { y: number; label: string }[] = [];
    for (let i = 0; i <= 3; i++) {
      const frac = i / 3;
      const v = max - frac * (max - min);
      const y = padT + frac * plotH;
      const label =
        hideBalances && mode === 'value'
          ? '•••'
          : mode === 'performance'
            ? `${v >= 0 ? '+' : ''}${v.toFixed(1)}%`
            : Math.abs(v) >= 1000
              ? `${Math.round(v / 1000)}K€`
              : `${Math.round(v)}€`;
      ticks.push({ y, label });
    }

    const labelCount = Math.min(6, pts.length);
    const xLbls: { x: number; label: string }[] = [];
    for (let i = 0; i < labelCount; i++) {
      const idx = Math.round((i / Math.max(1, labelCount - 1)) * (pts.length - 1));
      const p = pts[idx];
      const dt = new Date(p.date + 'T00:00:00Z');
      const txt = new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short', timeZone: 'UTC' })
        .format(dt)
        .toUpperCase()
        .replace('.', '');
      xLbls.push({ x: p.x, label: txt });
    }

    return { minY: min, maxY: max, pathD: d, areaD: area, points: pts, yTicks: ticks, xLabels: xLbls };
  }, [series, hideBalances, mode, plotW, plotH]);

  void minY;
  void maxY;

  if (points.length === 0) {
    return (
      <div style={{ height: 220, display: 'grid', placeItems: 'center', color: 'var(--text-muted)' }}>
        Aucune donnée historique disponible
      </div>
    );
  }

  const activePoint = hoverIdx !== null && points[hoverIdx] ? points[hoverIdx] : null;
  const firstRaw = points[0].raw;

  const handlePointer = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * width;
    let best = 0;
    let bestDist = Infinity;
    for (let i = 0; i < points.length; i++) {
      const dist = Math.abs(points[i].x - relX);
      if (dist < bestDist) {
        bestDist = dist;
        best = i;
      }
    }
    setHoverIdx(best);
  };

  return (
    <div style={{ position: 'relative', width: '100%' }}>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        style={{ width: '100%', height: 'auto', display: 'block', touchAction: 'pan-y' }}
        onPointerMove={handlePointer}
        onPointerLeave={() => setHoverIdx(null)}
      >
        <defs>
          <linearGradient id="finaryAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#E8C082" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#E8C082" stopOpacity="0.0" />
          </linearGradient>
        </defs>

        {yTicks.map((t, i) => (
          <g key={i}>
            <line
              x1={padL}
              x2={width - padR}
              y1={t.y}
              y2={t.y}
              stroke="rgba(255,255,255,0.06)"
              strokeDasharray="3 4"
            />
            <text
              x={padL - 10}
              y={t.y + 4}
              textAnchor="end"
              fill="#666672"
              fontSize="11"
              className="tabular"
            >
              {t.label}
            </text>
          </g>
        ))}

        <path d={areaD} fill="url(#finaryAreaGrad)" />
        <path d={pathD} fill="none" stroke="#E8C082" strokeWidth="2.1" strokeLinecap="round" />

        {xLabels.map((lbl, i) => (
          <text
            key={i}
            x={lbl.x}
            y={height - 6}
            textAnchor={i === 0 ? 'start' : i === xLabels.length - 1 ? 'end' : 'middle'}
            fill="#666672"
            fontSize="10.5"
            letterSpacing="0.04em"
          >
            {lbl.label}
          </text>
        ))}

        {activePoint && (
          <g>
            <line
              x1={activePoint.x}
              x2={activePoint.x}
              y1={padT}
              y2={padT + plotH}
              stroke="rgba(232,192,130,0.4)"
              strokeDasharray="3 3"
            />
            <circle cx={activePoint.x} cy={activePoint.y} r="5" fill="#E8C082" stroke="#0B0B0D" strokeWidth="2" />
          </g>
        )}
      </svg>

      {activePoint && (
        <div
          style={{
            position: 'absolute',
            top: 8,
            right: 12,
            background: 'var(--bg-card)',
            border: '1px solid var(--border-strong)',
            borderRadius: 12,
            padding: '7px 12px',
            fontSize: '0.78rem',
            pointerEvents: 'none',
            boxShadow: 'var(--shadow-popover)',
          }}
        >
          <div style={{ color: 'var(--text-secondary)', marginBottom: 2 }}>{activePoint.date}</div>
          <div className="tabular" style={{ fontWeight: 700, fontSize: '0.92rem' }}>
            {formatEur(activePoint.raw, hideBalances)}
          </div>
          {firstRaw > 0 && (
            <div
              className="tabular"
              style={{
                color: activePoint.raw >= firstRaw ? 'var(--green)' : 'var(--red)',
                fontSize: '0.75rem',
              }}
            >
              {formatPct(((activePoint.raw - firstRaw) / firstRaw) * 100, hideBalances)}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

/* ==========================================================================
   2. Donut Chart (Allocation & Distribution)
   ========================================================================== */
export interface DonutSlice {
  label: string;
  value: number;
  pct: number;
  color: string;
}

interface DonutChartProps {
  slices: DonutSlice[];
  centerTitle: string;
  centerValue: string;
  hideBalances: boolean;
  onSelectSlice?: (label: string) => void;
}

export const DonutChart: React.FC<DonutChartProps> = ({
  slices,
  centerTitle,
  centerValue,
  hideBalances,
  onSelectSlice,
}) => {
  const [hovered, setHovered] = useState<DonutSlice | null>(null);
  const size = 216;
  const cx = size / 2;
  const cy = size / 2;
  const radius = 80;
  const strokeWidth = 22;
  const circumference = 2 * Math.PI * radius;

  const total = slices.reduce((s, x) => s + Math.max(0, x.value), 0);

  let offset = 0;
  const arcs = slices.map((slice) => {
    const frac = total > 0 ? Math.max(0, slice.value) / total : 0;
    const len = frac * circumference;
    const dashOffset = -offset;
    offset += len;
    return { slice, len, dashOffset };
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
      <div style={{ position: 'relative', width: size, height: size }}>
        <svg viewBox={`0 0 ${size} ${size}`} style={{ width: '100%', height: '100%', transform: 'rotate(-90deg)' }}>
          <circle cx={cx} cy={cy} r={radius} fill="none" stroke="var(--bg-card-elevated)" strokeWidth={strokeWidth} />
          {arcs.map(({ slice, len, dashOffset }) => {
            const isActive = hovered?.label === slice.label;
            return (
              <circle
                key={slice.label}
                cx={cx}
                cy={cy}
                r={radius}
                fill="none"
                stroke={slice.color}
                strokeWidth={isActive ? strokeWidth + 4 : strokeWidth}
                strokeDasharray={`${Math.max(0, len - 2)} ${circumference}`}
                strokeDashoffset={dashOffset}
                style={{
                  cursor: onSelectSlice ? 'pointer' : 'default',
                  opacity: hovered && !isActive ? 0.45 : 1,
                  transition: 'opacity 0.15s ease, stroke-width 0.15s ease',
                }}
                onMouseEnter={() => setHovered(slice)}
                onMouseLeave={() => setHovered(null)}
                onClick={() => onSelectSlice?.(slice.label)}
              />
            );
          })}
        </svg>

        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            textAlign: 'center',
            padding: '0 26px',
            pointerEvents: 'none',
          }}
        >
          <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', lineHeight: 1.2 }}>
            {hovered ? hovered.label : centerTitle}
          </span>
          <span
            className="tabular"
            style={{ fontSize: '1.15rem', fontWeight: 700, marginTop: 4, color: 'var(--text-primary)' }}
          >
            {hovered ? formatEur(hovered.value, hideBalances) : centerValue}
          </span>
          {hovered && (
            <span className="tabular" style={{ fontSize: '0.72rem', color: 'var(--gold)', marginTop: 2 }}>
              {hovered.pct.toFixed(1).replace('.', ',')} %
            </span>
          )}
        </div>
      </div>

      {/* Compact legend */}
      <div
        style={{
          width: '100%',
          display: 'grid',
          gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
          gap: '6px 12px',
          fontSize: '0.76rem',
        }}
      >
        {slices.slice(0, 6).map((s) => (
          <button
            key={s.label}
            type="button"
            onMouseEnter={() => setHovered(s)}
            onMouseLeave={() => setHovered(null)}
            onClick={() => onSelectSlice?.(s.label)}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 6,
              color: 'var(--text-secondary)',
              padding: '2px 0',
              textAlign: 'left',
            }}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: '50%',
                  background: s.color,
                  flexShrink: 0,
                }}
              />
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.label}</span>
            </span>
            <span className="tabular" style={{ color: 'var(--text-primary)', fontWeight: 600 }}>
              {s.pct.toFixed(0)}%
            </span>
          </button>
        ))}
      </div>
    </div>
  );
};

/* ==========================================================================
   3. Cashflow Sankey Diagram (Finary Budget centerpiece!)
   ========================================================================== */
interface SankeyNodeItem {
  category: string;
  amount: number;
  color: string;
  pct: number;
}

interface CashflowSankeyProps {
  inflows: SankeyNodeItem[];
  outflows: SankeyNodeItem[];
  totalInflow: number;
  totalOutflow: number;
  available: number;
  hideBalances: boolean;
  onSelectCategory?: (category: string) => void;
}

export const CashflowSankey: React.FC<CashflowSankeyProps> = ({
  inflows,
  outflows,
  totalInflow,
  totalOutflow,
  available,
  hideBalances,
  onSelectCategory,
}) => {
  const [hovered, setHovered] = useState<{ label: string; amount: number; color: string; pct: number } | null>(null);

  const width = 760;
  const height = 270;
  const topPad = 14;
  const usableH = height - topPad * 2;
  const leftX = 12;
  const centerX = 335;
  const rightX = width - 16;

  // Include positive leftover savings on right side so Sankey flows balance visually
  const rightNodes = useMemo(() => {
    const list = [...outflows];
    if (available > 0.5) {
      list.push({
        category: 'Disponible (Épargne)',
        amount: available,
        color: '#22C55E',
        pct: totalInflow > 0 ? (available / totalInflow) * 100 : 0,
      });
    }
    return list;
  }, [outflows, available, totalInflow]);

  const maxFlow = Math.max(
    totalInflow,
    rightNodes.reduce((s, n) => s + n.amount, 0),
    1
  );

  const leftGap = inflows.length > 1 ? 6 : 0;
  const rightGap = rightNodes.length > 1 ? 4 : 0;
  const leftTotalAvailH = usableH - leftGap * Math.max(0, inflows.length - 1);
  const rightTotalAvailH = usableH - rightGap * Math.max(0, rightNodes.length - 1);

  let curLeftY = topPad;
  const leftPositioned = inflows.map((item) => {
    const h = Math.max(12, (item.amount / maxFlow) * leftTotalAvailH);
    const node = { ...item, y: curLeftY, h };
    curLeftY += h + leftGap;
    return node;
  });

  // Scale center spine based on total flow
  const centerH = Math.max(30, usableH * (Math.max(totalInflow, totalOutflow) / maxFlow));
  const centerY = topPad + (usableH - centerH) / 2;

  let curRightY = topPad;
  const rightPositioned = rightNodes.map((item) => {
    const h = Math.max(8, (item.amount / maxFlow) * rightTotalAvailH);
    const node = { ...item, y: curRightY, h };
    curRightY += h + rightGap;
    return node;
  });

  // Compute ribbon offsets on center bar
  const totalLeftSum = leftPositioned.reduce((s, n) => s + n.h, 0) || 1;
  let centerLeftCursor = centerY;
  const leftRibbons = leftPositioned.map((n) => {
    const ch = (n.h / totalLeftSum) * centerH;
    const cy = centerLeftCursor;
    centerLeftCursor += ch;
    return { ...n, cy, ch };
  });

  const totalRightSum = rightPositioned.reduce((s, n) => s + n.h, 0) || 1;
  let centerRightCursor = centerY;
  const rightRibbons = rightPositioned.map((n) => {
    const ch = (n.h / totalRightSum) * centerH;
    const cy = centerRightCursor;
    centerRightCursor += ch;
    return { ...n, cy, ch };
  });

  if (inflows.length === 0 && outflows.length === 0) {
    return (
      <div style={{ height: 220, display: 'grid', placeItems: 'center', color: 'var(--text-muted)' }}>
        Aucune transaction sur cette période
      </div>
    );
  }

  return (
    <div style={{ position: 'relative', width: '100%' }}>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        style={{ width: '100%', height: 'auto', display: 'block', overflow: 'visible' }}
      >
        {/* Left-to-center inflow ribbons */}
        {leftRibbons.map((n) => {
          const x0 = leftX + 4;
          const x1 = centerX - 2;
          const mx = (x0 + x1) / 2;
          const d = `
            M ${x0} ${n.y}
            C ${mx} ${n.y}, ${mx} ${n.cy}, ${x1} ${n.cy}
            L ${x1} ${n.cy + n.ch}
            C ${mx} ${n.cy + n.ch}, ${mx} ${n.y + n.h}, ${x0} ${n.y + n.h}
            Z
          `;
          const dimmed = hovered && hovered.label !== n.category;
          return (
            <g
              key={`in-${n.category}`}
              style={{ cursor: 'pointer', opacity: dimmed ? 0.3 : 1, transition: 'opacity 0.15s ease' }}
              onMouseEnter={() =>
                setHovered({ label: n.category, amount: n.amount, color: n.color, pct: n.pct })
              }
              onMouseLeave={() => setHovered(null)}
            >
              <path d={d} fill={n.color} fillOpacity="0.42" />
              <rect x={leftX} y={n.y} width={4} height={n.h} rx={2} fill={n.color} />
              {n.h >= 18 && (
                <text
                  x={leftX + 14}
                  y={n.y + n.h / 2 + 4}
                  fill="#E4E4EA"
                  fontSize="11.5"
                  fontWeight="500"
                  className="tabular"
                >
                  {n.category}: {formatEur(n.amount, hideBalances)}
                </text>
              )}
            </g>
          );
        })}

        {/* Center-to-right outflow ribbons */}
        {rightRibbons.map((n) => {
          const x0 = centerX + 3;
          const x1 = rightX - 4;
          const mx = (x0 + x1) / 2;
          const d = `
            M ${x0} ${n.cy}
            C ${mx} ${n.cy}, ${mx} ${n.y}, ${x1} ${n.y}
            L ${x1} ${n.y + n.h}
            C ${mx} ${n.y + n.h}, ${mx} ${n.cy + n.ch}, ${x0} ${n.cy + n.ch}
            Z
          `;
          const dimmed = hovered && hovered.label !== n.category;
          const pctOfInflow = totalInflow > 0 ? (n.amount / totalInflow) * 100 : n.pct;
          return (
            <g
              key={`out-${n.category}`}
              style={{ cursor: 'pointer', opacity: dimmed ? 0.3 : 1, transition: 'opacity 0.15s ease' }}
              onMouseEnter={() =>
                setHovered({ label: n.category, amount: n.amount, color: n.color, pct: pctOfInflow })
              }
              onMouseLeave={() => setHovered(null)}
              onClick={() => {
                if (n.category !== 'Disponible (Épargne)') onSelectCategory?.(n.category);
              }}
            >
              <path d={d} fill={n.color} fillOpacity="0.44" />
              <rect x={rightX - 4} y={n.y} width={4} height={n.h} rx={2} fill={n.color} />
              {n.h >= 14 && (
                <text
                  x={rightX - 12}
                  y={n.y + n.h / 2 + 4}
                  textAnchor="end"
                  fill="#EFEFF4"
                  fontSize="11"
                  fontWeight="500"
                  className="tabular"
                >
                  {n.category}: {formatEur(n.amount, hideBalances)}
                </text>
              )}
            </g>
          );
        })}

        {/* Center divider bar */}
        <rect x={centerX - 1.5} y={centerY} width={4} height={centerH} rx={2} fill="#E8C082" opacity="0.88" />
      </svg>

      {hovered && (
        <div
          style={{
            position: 'absolute',
            top: 8,
            left: '50%',
            transform: 'translateX(-50%)',
            background: 'var(--bg-card)',
            border: '1px solid var(--border-strong)',
            borderRadius: 12,
            padding: '6px 12px',
            fontSize: '0.8rem',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            pointerEvents: 'none',
            boxShadow: 'var(--shadow-popover)',
          }}
        >
          <span style={{ width: 9, height: 9, borderRadius: '50%', background: hovered.color }} />
          <span style={{ fontWeight: 600 }}>{hovered.label}</span>
          <span className="tabular" style={{ color: 'var(--gold)', fontWeight: 700 }}>
            {formatEur(hovered.amount, hideBalances)}
          </span>
          <span className="tabular" style={{ color: 'var(--text-secondary)' }}>
            ({hovered.pct.toFixed(1).replace('.', ',')} %)
          </span>
        </div>
      )}
    </div>
  );
};

/* ==========================================================================
   4. Mini Sparkline for Asset Cards
   ========================================================================== */
/* ==========================================================================
   5. Glass Category Bubbles (Image 2 inspired)
   ========================================================================== */
export const CategoryBubbles: React.FC<{
  slices: DonutSlice[];
  hideBalances: boolean;
  onSelectSlice?: (label: string) => void;
}> = ({ slices, hideBalances, onSelectSlice }) => {
  const top = slices.slice(0, 6);
  const maxPct = Math.max(...top.map((s) => s.pct), 1);

  return (
    <div className="glass-bubbles-grid">
      {top.map((s) => {
        const size = Math.round(82 + (s.pct / maxPct) * 58);
        return (
          <button
            key={s.label}
            type="button"
            className="glass-bubble"
            onClick={() => onSelectSlice?.(s.label)}
            title={`${s.label}: ${formatEur(s.value, hideBalances)}`}
            style={{
              width: size,
              height: size,
              background: `radial-gradient(circle at 30% 25%, ${s.color}cc, ${s.color}66 70%, ${s.color}44)`,
            }}
          >
            <span style={{ fontSize: '0.68rem', fontWeight: 600, lineHeight: 1.15, opacity: 0.95 }}>
              {s.label.split(' ')[0]}
            </span>
            <span className="tabular" style={{ fontSize: '0.86rem', fontWeight: 700, marginTop: 2 }}>
              {s.pct.toFixed(0)}%
            </span>
          </button>
        );
      })}
    </div>
  );
};

/* ==========================================================================
   6. Bi-Directional Profit & Loss Bars (Image 3 inspired)
   ========================================================================== */
export const ProfitLossBars: React.FC<{
  series: { label: string; value: number }[];
  hideBalances: boolean;
}> = ({ series, hideBalances }) => {
  if (series.length === 0) return null;
  const maxAbs = Math.max(...series.map((s) => Math.abs(s.value)), 1);

  return (
    <div style={{ display: 'grid', gridTemplateColumns: `repeat(${series.length}, minmax(0, 1fr))`, gap: 6, alignItems: 'center', height: 84 }}>
      {series.map((s) => {
        const h = Math.max(6, Math.round((Math.abs(s.value) / maxAbs) * 34));
        const pos = s.value >= 0;
        return (
          <div
            key={s.label}
            title={`${s.label}: ${formatEur(s.value, hideBalances)}`}
            style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%' }}
          >
            <div style={{ height: 36, display: 'flex', alignItems: 'flex-end' }}>
              {pos && <div style={{ width: 8, height: h, borderRadius: '4px 4px 1px 1px', background: 'var(--green)' }} />}
            </div>
            <div style={{ width: '100%', height: 1, background: 'var(--border-subtle)' }} />
            <div style={{ height: 36, display: 'flex', alignItems: 'flex-start' }}>
              {!pos && <div style={{ width: 8, height: h, borderRadius: '1px 1px 4px 4px', background: 'var(--red)' }} />}
            </div>
          </div>
        );
      })}
    </div>
  );
};

export const MiniSparkline: React.FC<{ data: number[]; positive: boolean }> = ({ data, positive }) => {
  const pts = data.length >= 2 ? data : [100, 100];
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const range = max - min || 1;
  const w = 78;
  const h = 32;
  const coords = pts
    .map((v, i) => {
      const x = (i / (pts.length - 1)) * w;
      const y = h - 3 - ((v - min) / range) * (h - 6);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg viewBox={`0 0 ${w} ${h}`} style={{ width: 78, height: 32, flexShrink: 0 }}>
      <polyline
        fill="none"
        stroke={positive ? '#22C55E' : '#EF4444'}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={coords}
      />
    </svg>
  );
};
