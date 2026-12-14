'use client';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatMoney } from '@nexzi/ui';

const AXIS = { fontSize: 11, fill: '#6e525c' };
const GRID = '#efe2e6';
export const STATUS_COLORS: Record<string, string> = {
  DRAFT: '#b99ca6',
  ISSUED: '#6b122b',
  SUPERSEDED: '#d4a359',
  CANCELLED: '#c9223f',
};

const compact = (v: number) => (v >= 1e7 ? `${(v / 1e7).toFixed(1)} Cr` : v >= 1e5 ? `${(v / 1e5).toFixed(1)} L` : v >= 1e3 ? `${(v / 1e3).toFixed(0)}k` : String(v));

function ChartTooltip({ active, payload, label, money }: { active?: boolean; payload?: { name: string; value: number; color: string }[]; label?: string; money?: boolean }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-tl-xl rounded-br-xl rounded-tr-sm rounded-bl-sm border border-accent/50 bg-[#240712]/95 px-3.5 py-2.5 text-xs text-[#fffaf5] shadow-[0_18px_36px_-12px_rgb(33_7_16/0.6)] backdrop-blur-md">
      {label && <div className="font-display mb-1.5 text-sm font-semibold text-accent">{label}</div>}
      {payload.map((p) => (
        <div key={p.name} className="flex items-center gap-2 text-haze">
          <span className="h-2 w-2 rotate-45 rounded-[1px]" style={{ background: p.color }} />
          <span>{p.name}:</span>
          <span className="font-semibold text-[#fffaf5]">{money ? `₹${formatMoney(p.value)}` : p.value}</span>
        </div>
      ))}
    </div>
  );
}

export function TrendChart({ data }: { data: { label: string; created: number; issued: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={250}>
      <AreaChart data={data} margin={{ top: 10, right: 10, left: -18, bottom: 0 }}>
        <defs>
          <linearGradient id="gCreated" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#d4a359" stopOpacity={0.45} />
            <stop offset="100%" stopColor="#d4a359" stopOpacity={0} />
          </linearGradient>
          <linearGradient id="gIssued" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#8c1d40" stopOpacity={0.42} />
            <stop offset="100%" stopColor="#8c1d40" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke={GRID} strokeDasharray="3 5" vertical={false} />
        <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={false} />
        <YAxis allowDecimals={false} tick={AXIS} tickLine={false} axisLine={false} />
        <Tooltip content={<ChartTooltip />} />
        <Area type="monotone" dataKey="created" name="Created" stroke="#d4a359" strokeWidth={2.2} fill="url(#gCreated)" />
        <Area type="monotone" dataKey="issued" name="Issued" stroke="#6b122b" strokeWidth={2.5} fill="url(#gIssued)" />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function StatusDonut({ data }: { data: { status: string; count: number }[] }) {
  const total = data.reduce((a, d) => a + d.count, 0);
  const label = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();
  return (
    <div className="flex flex-wrap items-center justify-center gap-5 sm:flex-nowrap">
      <div className="relative h-44 w-44 shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={total ? data : [{ status: 'NONE', count: 1 }]} dataKey="count" nameKey="status" innerRadius={54} outerRadius={78} paddingAngle={total ? 3 : 0} stroke="none">
              {(total ? data : [{ status: 'NONE', count: 1 }]).map((d) => (
                <Cell key={d.status} fill={STATUS_COLORS[d.status] ?? '#efe2e6'} />
              ))}
            </Pie>
            {total > 0 && <Tooltip content={<ChartTooltip />} />}
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-display text-3xl font-semibold text-primary">{total}</span>
          <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted">quotations</span>
        </div>
      </div>
      <ul className="space-y-2.5 text-sm">
        {data.map((d) => (
          <li key={d.status} className="flex items-center gap-2.5">
            <span className="h-2.5 w-2.5 rotate-45 rounded-[1.5px]" style={{ background: STATUS_COLORS[d.status] }} />
            <span className="w-24 text-muted">{label(d.status)}</span>
            <span className="font-semibold tabular-nums text-primary">{d.count}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function HorizontalBars({ data, valueLabel }: { data: { name: string; value: number }[]; valueLabel: string }) {
  return (
    <ResponsiveContainer width="100%" height={Math.max(125, data.length * 40)}>
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 16, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id="bordeauxBar" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#6b122b" />
            <stop offset="70%" stopColor="#a3264d" />
            <stop offset="100%" stopColor="#d4a359" />
          </linearGradient>
        </defs>
        <CartesianGrid stroke={GRID} strokeDasharray="3 5" horizontal={false} />
        <XAxis type="number" tick={AXIS} tickLine={false} axisLine={false} tickFormatter={compact} />
        <YAxis type="category" dataKey="name" width={150} tick={{ ...AXIS, fill: '#241017' }} tickLine={false} axisLine={false} tickFormatter={(v: string) => (v.length > 22 ? `${v.slice(0, 21)}…` : v)} />
        <Tooltip content={<ChartTooltip money />} cursor={{ fill: '#f7ebef' }} />
        <Bar dataKey="value" name={valueLabel} fill="url(#bordeauxBar)" radius={[0, 8, 8, 0]} barSize={16} />
      </BarChart>
    </ResponsiveContainer>
  );
}
