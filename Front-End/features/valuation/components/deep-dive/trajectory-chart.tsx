"use client"

import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import { useLocale } from "@/lib/i18n/locale-provider"
import { formatMessage } from "@/lib/i18n/messages"
import { TrendingUp } from "lucide-react"
import { GlassCard, CardHeading } from "@/components/ui/glass-card"
import { fmt, type Scenario } from "@/lib/valuation"
import type { DCFData } from "../DCFCard"
import { dynamicScenarioProjection } from "./projection-table"

type ChartRow = {
  year: string
  primaryDriver: number
  fcfMargin: number
}

function CustomTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean
  payload?: { payload: ChartRow }[]
  label?: string
}) {
  if (!active || !payload?.length) return null
  const row = payload[0].payload
  return (
    <div className="rounded-md border border-[#242429] bg-[#0B0B0C] px-3.5 py-2.5">
      <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wider text-[#8E8E99]">{label}</p>
      <div className="flex items-center justify-between gap-6">
        <span className="flex items-center gap-1.5 text-xs text-[#8E8E99]">
          <span className="h-2 w-2 rounded-sm bg-[#C6F432]" />
          Driver
        </span>
        <span className="font-mono text-sm font-semibold tabular-nums text-[#FFFFFF]">
          {fmt.bn(row.primaryDriver)}
        </span>
      </div>
      <div className="mt-1 flex items-center justify-between gap-6">
        <span className="flex items-center gap-1.5 text-xs text-[#8E8E99]">
          <span className="h-2 w-2 rounded-full bg-[#B8B8C2]" />
          FCF Margin
        </span>
        <span className="font-mono text-sm font-semibold tabular-nums text-[#FFFFFF]">
          {fmt.money(row.fcfMargin)}%
        </span>
      </div>
    </div>
  )
}

export function TrajectoryChart({ scenario, data }: { scenario: Scenario; data?: DCFData }) {
  const { locale, t } = useLocale()
  const rows = dynamicScenarioProjection(scenario, data)
  const chartData: ChartRow[] = rows.map((p) => ({
    year: `Y${p.year}`,
    primaryDriver: p.primaryDriver / 1e9,
    fcfMargin: p.primaryDriver > 0 ? (p.cashFlow / p.primaryDriver) * 100 : 0,
  }))
  const driverLabel = data?.valuation_methodology === "Regulatory FCFE" ? t("netIncomeDriver") : t("revenueDriver")
  const scenarioLabel = scenario === "bear" ? t("bearCase") : scenario === "bull" ? t("bullCase") : t("baseCase")

  return (
    <GlassCard>
      <CardHeading
        title={t("trajectoryTitle")}
        subtitle={formatMessage(locale, "trajectorySubtitle", { years: rows.length, driver: driverLabel, scenario: scenarioLabel })}
        icon={<TrendingUp className="h-4 w-4" />}
      />
      <div className="h-80 p-5">
        {chartData.length > 0 ? (
          <ResponsiveContainer width="100%" height="100%" minWidth={1} minHeight={1} initialDimension={{ width: 720, height: 320 }}>
            <ComposedChart data={chartData} margin={{ top: 12, right: 8, left: 4, bottom: 0 }}>
              <defs>
                <linearGradient id="trajectoryRevenueBar" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#C6F432" stopOpacity={0.85} />
                  <stop offset="100%" stopColor="#C6F432" stopOpacity={0.12} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#242429" vertical={false} />
              <XAxis
                dataKey="year"
                tick={{ fill: "#8E8E99", fontSize: 11 }}
                axisLine={{ stroke: "#242429" }}
                tickLine={false}
              />
              <YAxis
                yAxisId="left"
                tick={{ fill: "#8E8E99", fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(value) => `$${Math.round(Number(value))}B`}
              />
              <YAxis
                yAxisId="right"
                orientation="right"
                domain={["auto", "auto"]}
                tick={{ fill: "#C6F432", fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(value) => `${Number(value).toFixed(0)}%`}
              />
              <Tooltip cursor={{ fill: "rgba(255, 255, 255, 0.04)" }} content={<CustomTooltip />} />
              <Bar yAxisId="left" dataKey="primaryDriver" radius={[2, 2, 0, 0]} maxBarSize={46} isAnimationActive={false}>
                {chartData.map((_, i) => (
                  <Cell key={i} fill="url(#trajectoryRevenueBar)" />
                ))}
              </Bar>
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="fcfMargin"
                stroke="#FFFFFF"
                strokeWidth={2}
                dot={{ r: 3, fill: "#0B0B0C", stroke: "#FFFFFF", strokeWidth: 2 }}
                activeDot={{ r: 5, fill: "#FFFFFF", stroke: "#0B0B0C", strokeWidth: 2 }}
                isAnimationActive={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex h-full items-center px-3 text-sm text-[#8E8E99]">
            {t("trajectoryMissing")}
          </div>
        )}
      </div>
    </GlassCard>
  )
}
