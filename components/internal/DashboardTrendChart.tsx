"use client";

import { Area, AreaChart, CartesianGrid, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export interface DashboardTrendChartPoint {
  day: string;
  registrations: number;
  inquiries: number;
}

interface DashboardTrendChartProps {
  data: DashboardTrendChartPoint[];
}

function formatDayLabel(day: string): string {
  const [, month, date] = day.split("-");
  return `${date}.${month}`;
}

interface TooltipProps {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: DashboardTrendChartPoint }>;
}

function TrendTooltip({ active, payload }: TooltipProps) {
  const point = payload?.[0]?.payload;
  if (!active || !point) return null;
  return (
    <div className="rounded-data border border-brand-steel bg-brand-warm-white px-brand-2 py-brand-1 text-data text-brand-foundation-navy shadow-lg">
      <p className="mb-1 font-semibold">{formatDayLabel(point.day)}</p>
      <p className="flex items-center justify-between gap-brand-3">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-brand-passage-blue" aria-hidden="true" />
          Nowe zapytania
        </span>
        <span className="font-semibold tabular-nums">{point.inquiries}</span>
      </p>
      <p className="flex items-center justify-between gap-brand-3">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-brand-technical-graphite" aria-hidden="true" />
          Nowe rejestracje
        </span>
        <span className="font-semibold tabular-nums">{point.registrations}</span>
      </p>
    </div>
  );
}

// Wykres trendu na dashboardzie (spec 0055 AC-7): dwie serie dzienne z
// ostatnich 30 dni (Europe/Warsaw), dane już policzone i uzupełnione zerami
// w getAdminDashboardTrend (lib/db/queries.ts) — ten komponent tylko rysuje.
// Zapytania to seria główna (obszar w kolorze marki), rejestracje to linia
// pomocnicza. Legenda z sumami siedzi w nagłówku karty na stronie.
// Kolory przez zmienne CSS (var(...)), nie klasy Tailwind, bo Recharts
// wstrzykuje je do atrybutów SVG (stroke/fill), nie do className, a te
// zmienne już poprawnie odwracają się pod theme-internal.dark.
export function DashboardTrendChart({ data }: DashboardTrendChartProps) {
  const totalInquiries = data.reduce((sum, point) => sum + point.inquiries, 0);
  const totalRegistrations = data.reduce((sum, point) => sum + point.registrations, 0);

  return (
    <div
      role="img"
      aria-label={`Wykres dzienny z ostatnich ${data.length} dni: ${totalInquiries} nowych zapytań, ${totalRegistrations} nowych rejestracji.`}
    >
      <ResponsiveContainer width="100%" height={300}>
        <AreaChart data={data} margin={{ top: 8, right: 4, left: -8, bottom: 0 }}>
          <defs>
            <linearGradient id="dashboard-trend-inquiries" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--brand-passage-blue)" stopOpacity={0.32} />
              <stop offset="100%" stopColor="var(--brand-passage-blue)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="var(--brand-steel)" strokeOpacity={0.6} />
          <XAxis
            dataKey="day"
            tickFormatter={formatDayLabel}
            axisLine={false}
            tickLine={false}
            tick={{ fill: "var(--brand-technical-graphite)", fontSize: 12 }}
            minTickGap={28}
            tickMargin={8}
          />
          <YAxis
            allowDecimals={false}
            axisLine={false}
            tickLine={false}
            tick={{ fill: "var(--brand-technical-graphite)", fontSize: 12 }}
            width={40}
          />
          <Tooltip content={<TrendTooltip />} cursor={{ stroke: "var(--brand-technical-graphite)", strokeDasharray: "3 3" }} />
          <Area
            type="monotone"
            dataKey="inquiries"
            name="Nowe zapytania"
            stroke="var(--brand-passage-blue)"
            strokeWidth={2}
            fill="url(#dashboard-trend-inquiries)"
            dot={false}
            activeDot={{ r: 4, strokeWidth: 0 }}
            isAnimationActive={false}
          />
          <Line
            type="monotone"
            dataKey="registrations"
            name="Nowe rejestracje"
            stroke="var(--brand-technical-graphite)"
            strokeWidth={1.5}
            dot={false}
            activeDot={{ r: 3, strokeWidth: 0 }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
