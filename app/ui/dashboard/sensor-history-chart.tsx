"use client"

import { Card, CardContent, CardHeader, CardTitle } from "@/component/card"
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"

interface DataPoint {
  timestamp: number
  time: string
  tooltipTime: string
  value: number | null
}

interface SensorHistoryChartProps {
  title: string
  data: DataPoint[]
  unit: string
  color: string
  gradientId: string
}

export function SensorHistoryChart({
  title,
  data,
  unit,
  color,
  gradientId,
}: SensorHistoryChartProps) {
  const values = data
    .map((point) => point.value)
    .filter((value): value is number => value !== null && Number.isFinite(value));
  const minValue = values.length > 0 ? Math.min(...values) : 0;
  const maxValue = values.length > 0 ? Math.max(...values) : 1;
  const valueRange = maxValue - minValue;
  const padding = valueRange > 0 ? valueRange * 0.1 : Math.max(Math.abs(minValue) * 0.05, 0.01);
  const valueDomain: [number, number] = [
    minValue - padding,
    maxValue + padding,
  ];
  const axisLabels = new Map(
    data.map((point) => [point.timestamp, point.time] as const),
  )
  const seenMinutes = new Set<number>()
  const axisTicks: number[] = []
  for (const point of data) {
    const minute = Math.floor(point.timestamp / 60)
    if (seenMinutes.has(minute)) continue
    seenMinutes.add(minute)
    axisTicks.push(point.timestamp)
  }

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent className="pt-0">
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={data}
              margin={{ top: 10, right: 10, left: 10, bottom: 10 }}
            >
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={color} stopOpacity={0.3} />
                  <stop offset="100%" stopColor={color} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="var(--muted-foreground)"
                strokeOpacity={0.3}
                vertical={false}
              />
              <XAxis
                dataKey="timestamp"
                type="number"
                scale="time"
                domain={["dataMin", "dataMax"]}
                ticks={axisTicks}
                tickFormatter={(timestamp: number) =>
                  axisLabels.get(timestamp) ?? ""
                }
                interval="preserveStartEnd"
                minTickGap={48}
                tickMargin={8}
                tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                tickLine={false}
                axisLine={{
                  stroke: "var(--muted-foreground)",
                  strokeWidth: 1,
                }}
                label={{
                  value: "Waktu (WITA)",
                  position: "insideBottom",
                  offset: -4,
                  fill: "var(--muted-foreground)",
                  fontSize: 11,
                }}
              />
              <YAxis
                orientation="right"
                width={60}
                domain={valueDomain}
                tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                tickLine={false}
                axisLine={{
                  stroke: "var(--muted-foreground)",
                  strokeWidth: 1,
                }}
                tickFormatter={(value: number) =>
                  value.toLocaleString("id-ID", { maximumFractionDigits: 2 })
                }
                label={{
                  value: `Nilai (${unit})`,
                  angle: 90,
                  position: "insideRight",
                  fill: "var(--muted-foreground)",
                  fontSize: 11,
                }}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "var(--card)",
                  border: "1px solid var(--border)",
                  borderRadius: "8px",
                  color: "var(--foreground)",
                }}
                labelStyle={{ color: "var(--muted-foreground)" }}
                labelFormatter={(_label, payload) => {
                  const tooltipTime = payload[0]?.payload?.tooltipTime;
                  return typeof tooltipTime === "string" ? tooltipTime : "";
                }}
                formatter={(value: number | null) => [
                  value === null ? "—" : `${value.toFixed(2)} ${unit}`,
                  title,
                ]}
              />
              <Area
                type="monotone"
                dataKey="value"
                connectNulls={false}
                stroke={color}
                strokeWidth={2}
                fill={`url(#${gradientId})`}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  )
}
