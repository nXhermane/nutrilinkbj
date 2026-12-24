import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { formatDay, formatFcfa, formatNumber } from '~/lib/format';

type DailyActivity = {
  date: string;
  platformFee: number;
  missions: number;
};

type ActivityChartProps = {
  daily: DailyActivity[];
  range: { start: string; end: string };
};

export const ActivityChart = ({ daily, range }: ActivityChartProps) => {
  const periodLabel = `${formatDay(range.start)} – ${formatDay(range.end)}`;

  return (
    <section
      aria-label="Activité de la plateforme"
      className="rounded-xl border bg-card p-4 shadow-sm"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-display text-lg font-semibold">
            Activité · encaissements et missions
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">{periodLabel}</p>
        </div>
        <div className="hidden items-center gap-3 text-xs text-muted-foreground sm:flex">
          <span className="flex items-center gap-1.5">
            <span
              className="size-2.5 rounded-full bg-emerald-500"
              aria-hidden
            />
            Encaissé
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-amber-500" aria-hidden />
            Missions
          </span>
        </div>
      </div>

      <div
        className="mt-4 h-[260px]"
        role="img"
        aria-label={`Évolution quotidienne des encaissements et des missions du ${periodLabel}`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={daily}
            margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
          >
            <defs>
              <linearGradient id="gradCollected" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#10b981" stopOpacity={0.35} />
                <stop offset="100%" stopColor="#10b981" stopOpacity={0.03} />
              </linearGradient>
              <linearGradient id="gradMissions" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#f59e0b" stopOpacity={0.25} />
                <stop offset="100%" stopColor="#f59e0b" stopOpacity={0.03} />
              </linearGradient>
            </defs>
            <CartesianGrid
              strokeDasharray="3 3"
              vertical={false}
              stroke="rgba(120,113,108,0.25)"
            />
            <XAxis
              dataKey="date"
              tickFormatter={(value) => formatDay(value)}
              tick={{ fontSize: 11, fill: '#78716c' }}
              tickLine={false}
              axisLine={false}
              interval="preserveStartEnd"
              minTickGap={24}
            />
            <YAxis
              yAxisId="left"
              tickFormatter={formatNumber}
              tick={{ fontSize: 11, fill: '#78716c' }}
              tickLine={false}
              axisLine={false}
              width={60}
            />
            <YAxis
              yAxisId="right"
              orientation="right"
              tick={{ fontSize: 11, fill: '#78716c' }}
              tickLine={false}
              axisLine={false}
              width={32}
            />
            <Tooltip
              formatter={(value, name) =>
                name === 'Encaissé'
                  ? formatFcfa(Number(value))
                  : [formatNumber(Number(value)), 'Missions créées']
              }
              labelFormatter={(label) => formatDay(label)}
              contentStyle={{
                borderRadius: 12,
                border: '1px solid rgba(120,113,108,0.25)',
                background: 'hsl(40 33% 98%)',
                fontSize: 12,
              }}
            />
            <Area
              yAxisId="left"
              type="monotone"
              dataKey="platformFee"
              name="Encaissé"
              stroke="#10b981"
              strokeWidth={2}
              fill="url(#gradCollected)"
            />
            <Area
              yAxisId="right"
              type="monotone"
              dataKey="missions"
              name="Missions"
              stroke="#f59e0b"
              strokeWidth={2}
              fill="url(#gradMissions)"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
};
