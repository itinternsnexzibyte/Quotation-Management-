'use client';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatMoney } from '@nexzi/ui';

const AXIS = { fontSize: 11, fill: '#5b6382' };
const GRID = '#e6e8f2';
export const STATUS_COLORS: Record<string, string> = { DRAFT: '#94a3b8', ISSUED: '#4f46e5', SUPERSEDED: '#a5b4fc', CANCELLED: '#e11d48' };

const compact = (v: number) => (v >= 1e7 ? `${(v / 1e7).toFixed(1)} Cr` : v >= 1e5 ? `${(v / 1e5).toFixed(1)} L` : v >= 1e3 ? `${(v / 1e3).toFixed(0)}k` : String(v));

function ChartTooltip({ active, payload, label, money }: { active?: boolean; payload?: { name: string; value: number; color: string }[]; label?: string; money?: boolean }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-line bg-white px-3 py-2 text-xs shadow-lg">
      {label && <div className="mb-1 font-medium text-ink">{label}</div>}
      {payload.map((p) => (
        <div key={p.name} className="flex items-center gap-2 text-muted">
          <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
          {p.name}: <span className="font-medium text-ink">{money ? `₹${formatMoney(p.value)}` : p.value}</span>
        </div>
      ))}
    </div>
  );
}

export function TrendChart({ data }: { data: { label: string; created: number; issued: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={240}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
        <defs>
          <linearGradient id="gCreated" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#a5b4fc" stopOpacity={0.5} />
            <stop offset="100%" stopColor="#a5b4fc" stopOpacity={0} />
          </linearGradient>
          <linearGradient id="gIssued" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#4f46e5" stopOpacity={0.35} />
            <stop offset="100%" stopColor="#4f46e5" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={false} />
        <YAxis allowDecimals={false} tick={AXIS} tickLine={false} axisLine={false} />
        <Tooltip content={<ChartTooltip />} />
        <Area type="monotone" dataKey="created" name="Created" stroke="#a5b4fc" strokeWidth={2} fill="url(#gCreated)" />
        <Area type="monotone" dataKey="issued" name="Issued" stroke="#4f46e5" strokeWidth={2} fill="url(#gIssued)" />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function StatusDonut({ data }: { data: { status: string; count: number }[] }) {
  const total = data.reduce((a, d) => a + d.count, 0);
  const label = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();
  return (
    <div className="flex items-center gap-4">
      <div className="relative h-44 w-44 shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={total ? data : [{ status: 'NONE', count: 1 }]} dataKey="count" nameKey="status" innerRadius={52} outerRadius={78} paddingAngle={total ? 2 : 0} stroke="none">
              {(total ? data : [{ status: 'NONE', count: 1 }]).map((d) => (
                <Cell key={d.status} fill={STATUS_COLORS[d.status] ?? '#e6e8f2'} />
              ))}
            </Pie>
            {total > 0 && <Tooltip content={<ChartTooltip />} />}
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-semibold text-ink">{total}</span>
          <span className="text-[11px] uppercase tracking-wide text-muted">quotations</span>
        </div>
      </div>
      <ul className="space-y-2 text-sm">
        {data.map((d) => (
          <li key={d.status} className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: STATUS_COLORS[d.status] }} />
            <span className="w-24 text-muted">{label(d.status)}</span>
            <span className="font-medium text-ink">{d.count}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function HorizontalBars({ data, valueLabel }: { data: { name: string; value: number }[]; valueLabel: string }) {
  return (
    <ResponsiveContainer width="100%" height={Math.max(120, data.length * 38)}>
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 16, left: 0, bottom: 0 }}>
        <CartesianGrid stroke={GRID} horizontal={false} />
        <XAxis type="number" tick={AXIS} tickLine={false} axisLine={false} tickFormatter={compact} />
        <YAxis type="category" dataKey="name" width={150} tick={{ ...AXIS, fill: '#0f172a' }} tickLine={false} axisLine={false} tickFormatter={(v: string) => (v.length > 22 ? `${v.slice(0, 21)}…` : v)} />
        <Tooltip content={<ChartTooltip money />} cursor={{ fill: '#eef2ff' }} />
        <Bar dataKey="value" name={valueLabel} fill="#4f46e5" radius={[0, 6, 6, 0]} barSize={16} />
      </BarChart>
    </ResponsiveContainer>
  );
}
