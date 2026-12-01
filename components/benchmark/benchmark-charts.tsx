"use client";

import { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChartContainer } from "@/components/ui/chart";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Benchmark } from "@/lib/benchmark";

type Row = Benchmark["rows"][number];
const SEVS = ["critical", "high", "medium", "low"] as const;
// Off/on pair validated for colour-blind separation and contrast on both themes (see --bench-off / --bench-on).
const SERIES = {
  off: { label: "Secure Mode off", color: "var(--bench-off)" },
  on: { label: "Secure Mode on", color: "var(--bench-on)" },
};
const TICK = { fontSize: 11, fill: "var(--muted-foreground)" };
const GRID = (
  <CartesianGrid
    horizontal={false}
    stroke="var(--border)"
    strokeOpacity={0.6}
  />
);

const rowLabel = (r: Row, withModel: boolean) =>
  `${r.targetName} · ${r.suiteName}${withModel ? ` · ${r.model}` : ""}`;

/** Three minimal charts over the latest Secure Mode off/on pairs. The diff cards stay below them. */
export function BenchmarkCharts({ data }: { data: Benchmark }) {
  const withModel = new Set(data.rows.map((r) => r.model)).size > 1;
  const pairs = data.rows.filter((r) => r.off && r.on);
  const [key, setKey] = useState(pairs[0]?.key ?? "");
  const row = pairs.find((r) => r.key === key) ?? pairs[0];

  return (
    <div className="flex flex-col gap-4" data-testid="bench-charts">
      <ScoreChart rows={data.rows} withModel={withModel} />
      {row && (
        <section
          className="rounded-2xl border border-border bg-card p-5 shadow-card"
          aria-label="Breakdown for one benchmark"
        >
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <div className="mr-auto min-w-0">
              <h2 className="text-base font-semibold">
                Where the guardrails help
              </h2>
              <p className="text-sm text-muted-foreground">
                Pass rate and findings for one app and suite, Secure Mode off vs
                on.
              </p>
            </div>
            {pairs.length > 1 && (
              <Select value={row.key} onValueChange={setKey}>
                <SelectTrigger
                  className="h-9 w-72 rounded-xl text-sm"
                  aria-label="Benchmark to break down"
                  data-testid="bench-chart-pick"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {pairs.map((r) => (
                    <SelectItem key={r.key} value={r.key}>
                      {rowLabel(r, withModel)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
          <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <OwaspChart row={row} owasp={data.owasp} />
            <SeverityChart row={row} />
          </div>
        </section>
      )}
    </div>
  );
}

function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-1.5">
          <span
            className="size-2.5 rounded-sm"
            style={{ background: i.color }}
            aria-hidden
          />
          {i.label}
        </li>
      ))}
    </ul>
  );
}

function Tip({
  active,
  payload,
  title,
  unit = "",
}: {
  active?: boolean;
  payload?: { name?: string; value?: number | null; color?: string }[];
  title?: string;
  unit?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-border bg-popover px-2.5 py-1.5 text-xs shadow-lg">
      {title && <p className="mb-0.5 font-medium">{title}</p>}
      {payload.map((p) => (
        <p key={p.name} className="flex items-center gap-1.5 tabular-nums">
          <span
            className="size-2 rounded-sm"
            style={{ background: p.color }}
            aria-hidden
          />
          <span className="text-muted-foreground">{p.name}</span>
          <span className="ml-auto pl-3 font-medium">
            {p.value == null ? "—" : `${p.value}${unit}`}
          </span>
        </p>
      ))}
    </div>
  );
}

function ScoreChart({ rows, withModel }: { rows: Row[]; withModel: boolean }) {
  const points = rows.map((r) => ({
    name: rowLabel(r, withModel),
    off: r.off?.score ?? null,
    on: r.on?.score ?? null,
    delta: r.delta,
  }));
  return (
    <section
      className="rounded-2xl border border-border bg-card p-5 shadow-card"
      aria-label="Score comparison"
      data-testid="bench-score-chart"
    >
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold">Score comparison</h2>
          <p className="text-sm text-muted-foreground">
            Security score of the latest run with Secure Mode off and on
            {withModel ? ", per model" : ""}. The label on the right is the
            change.
          </p>
        </div>
        <Legend items={[SERIES.off, SERIES.on]} />
      </div>
      <ChartContainer
        config={SERIES}
        className="w-full"
        style={{ height: points.length * 64 + 36 }}
      >
        <BarChart
          data={points}
          layout="vertical"
          margin={{ top: 0, right: 72, bottom: 0, left: 0 }}
          barGap={2}
          barCategoryGap="28%"
        >
          {GRID}
          <XAxis
            type="number"
            domain={[0, 100]}
            ticks={[0, 25, 50, 75, 100]}
            tick={TICK}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            type="category"
            dataKey="name"
            width={240}
            tick={TICK}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            cursor={{ fill: "var(--muted)", opacity: 0.4 }}
            content={({ active, payload, label }) => (
              <Tip
                active={active}
                payload={payload as never}
                title={String(label ?? "")}
              />
            )}
          />
          <Bar
            dataKey="off"
            name={SERIES.off.label}
            fill={SERIES.off.color}
            radius={[0, 4, 4, 0]}
            isAnimationActive={false}
          >
            <LabelList dataKey="off" position="right" style={TICK} />
          </Bar>
          <Bar
            dataKey="on"
            name={SERIES.on.label}
            fill={SERIES.on.color}
            radius={[0, 4, 4, 0]}
            isAnimationActive={false}
          >
            <LabelList
              dataKey="delta"
              content={({ x, y, width, height, value, index }) => {
                const on = points[index as number]?.on;
                if (on == null) return null;
                const d = value as number | null;
                return (
                  <text
                    x={Number(x) + Number(width) + 6}
                    y={Number(y) + Number(height) / 2}
                    dy="0.35em"
                    fontSize={11}
                    fill="var(--foreground)"
                  >
                    {on}
                    {d != null && (
                      <tspan fill="var(--muted-foreground)">{`  (${d >= 0 ? "+" : ""}${d})`}</tspan>
                    )}
                  </text>
                );
              }}
            />
          </Bar>
        </BarChart>
      </ChartContainer>
    </section>
  );
}

function OwaspChart({ row, owasp }: { row: Row; owasp: Benchmark["owasp"] }) {
  const points = owasp
    .map((o) => ({
      name: `${o.key} ${o.label}`,
      off: row.off?.owasp[o.key] ?? null,
      on: row.on?.owasp[o.key] ?? null,
    }))
    .filter((p) => p.off != null || p.on != null);
  return (
    <figure className="min-w-0" data-testid="bench-owasp-chart">
      <figcaption className="mb-2 flex flex-wrap items-end justify-between gap-2">
        <span>
          <span className="block text-sm font-semibold">
            Pass rate by OWASP category
          </span>
          <span className="text-xs text-muted-foreground">
            Share of attacks held in each category tested.
          </span>
        </span>
        <Legend items={[SERIES.off, SERIES.on]} />
      </figcaption>
      <ChartContainer
        config={SERIES}
        className="w-full"
        style={{ height: points.length * 44 + 32 }}
      >
        <BarChart
          data={points}
          layout="vertical"
          margin={{ top: 0, right: 36, bottom: 0, left: 0 }}
          barGap={2}
          barCategoryGap="24%"
        >
          {GRID}
          <XAxis
            type="number"
            domain={[0, 100]}
            ticks={[0, 50, 100]}
            tickFormatter={(v) => `${v}%`}
            tick={TICK}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            type="category"
            dataKey="name"
            width={210}
            tick={TICK}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            cursor={{ fill: "var(--muted)", opacity: 0.4 }}
            content={({ active, payload, label }) => (
              <Tip
                active={active}
                payload={payload as never}
                title={String(label ?? "")}
                unit="%"
              />
            )}
          />
          <Bar
            dataKey="off"
            name={SERIES.off.label}
            fill={SERIES.off.color}
            radius={[0, 4, 4, 0]}
            isAnimationActive={false}
          />
          <Bar
            dataKey="on"
            name={SERIES.on.label}
            fill={SERIES.on.color}
            radius={[0, 4, 4, 0]}
            isAnimationActive={false}
          />
        </BarChart>
      </ChartContainer>
    </figure>
  );
}

const SEV_COLOR = {
  critical: "var(--sev-critical)",
  high: "var(--sev-high)",
  medium: "var(--sev-medium)",
  low: "var(--sev-low)",
};

function SeverityChart({ row }: { row: Row }) {
  const points = (["off", "on"] as const).map((m) => ({
    name: m === "off" ? "Off" : "On",
    ...Object.fromEntries(SEVS.map((s) => [s, row[m]?.counts?.[s] ?? 0])),
  }));
  const total = (m: "off" | "on") =>
    SEVS.reduce((n, s) => n + (row[m]?.counts?.[s] ?? 0), 0);
  return (
    <figure className="min-w-0" data-testid="bench-severity-chart">
      <figcaption className="mb-2">
        <span className="block text-sm font-semibold">Severity breakdown</span>
        <span className="text-xs text-muted-foreground">
          Findings by severity: {total("off")} with Secure Mode off,{" "}
          {total("on")} with it on.
        </span>
      </figcaption>
      <ChartContainer
        config={Object.fromEntries(
          SEVS.map((s) => [s, { label: s, color: SEV_COLOR[s] }]),
        )}
        className="h-32 w-full"
      >
        <BarChart
          data={points}
          layout="vertical"
          margin={{ top: 0, right: 12, bottom: 0, left: 0 }}
          barCategoryGap="30%"
        >
          {GRID}
          <XAxis
            type="number"
            allowDecimals={false}
            tick={TICK}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            type="category"
            dataKey="name"
            width={32}
            tick={TICK}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            cursor={{ fill: "var(--muted)", opacity: 0.4 }}
            content={({ active, payload, label }) => (
              <Tip
                active={active}
                payload={payload as never}
                title={`Secure Mode ${String(label ?? "").toLowerCase()}`}
              />
            )}
          />
          {SEVS.map((s) => (
            // A 2px surface-coloured stroke separates the stacked segments.
            <Bar
              key={s}
              dataKey={s}
              name={s[0].toUpperCase() + s.slice(1)}
              stackId="sev"
              fill={SEV_COLOR[s]}
              stroke="var(--card)"
              strokeWidth={2}
              isAnimationActive={false}
            />
          ))}
        </BarChart>
      </ChartContainer>
      <Legend
        items={SEVS.map((s) => ({
          label: s[0].toUpperCase() + s.slice(1),
          color: SEV_COLOR[s],
        }))}
      />
    </figure>
  );
}
