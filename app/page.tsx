"use client";

import { useCallback, useEffect, useState } from "react";
import { Flame, Gauge, Thermometer, Wind } from "lucide-react";
import { DashboardHeader } from "./ui/dashboard/dashboard-header";
import { DashboardSidebar } from "./ui/dashboard/dashboard-sidebar";
import { MobileNav } from "./ui/dashboard/mobile.nav";
import { SensorCard } from "./ui/dashboard/sensor-card";
import { SensorDataTable, type SensorTableReading } from "./ui/dashboard/sensor-data-table";
import { SensorHistoryChart } from "./ui/dashboard/sensor-history-chart";
import type {
  ReadingHistoryResponse,
  ReadingRecord,
  ReadingSeriesResponse,
} from "@/lib/readings-client";
import {
  formatChartTime,
  formatChartTooltipTime,
  formatReadingTime,
  getRangeStart,
} from "@/lib/readings-client";

type TimeRange = "1d" | "1w" | "1m";

function toTableRow(reading: ReadingRecord): SensorTableReading {
  return {
    id: `${reading.deviceId}-${reading.serverTimestampEpoch}`,
    timestamp: formatReadingTime(reading.eventTimestampEpoch),
    tempC: reading.sensors.tempC,
    pressureKpa: reading.sensors.pressureKpa,
    mq135Ppm: reading.sensors.mq135Ppm,
    mq4Ppm: reading.sensors.mq4Ppm,
    flowRateAvgLMin: reading.sensors.flowRateAvgLMin,
    flowVolumeIntervalL: reading.sensors.flowVolumeIntervalL,
    flowVolumeTotalL: reading.sensors.flowVolumeTotalL,
  };
}

export default function DashboardPage() {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [timeRange, setTimeRange] = useState<TimeRange>("1d");
  const [latest, setLatest] = useState<ReadingRecord | null>(null);
  const [series, setSeries] = useState<ReadingSeriesResponse | null>(null);
  const [tableData, setTableData] = useState<SensorTableReading[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState<number | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const from = getRangeStart(timeRange).toISOString();
      const to = new Date().toISOString();
      const [latestResponse, seriesResponse, historyResponse] = await Promise.all([
        fetch("/api/readings/latest?limit=1", { cache: "no-store" }),
        fetch(
          `/api/readings/series?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&timeRange=${timeRange}`,
          { cache: "no-store" },
        ),
        fetch(
          `/api/readings/history?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&limit=10`,
          { cache: "no-store" },
        ),
      ]);
      const [latestBody, seriesBody, historyBody] = await Promise.all([
        latestResponse.json(),
        seriesResponse.json(),
        historyResponse.json(),
      ]);

      for (const [response, body] of [
        [latestResponse, latestBody],
        [seriesResponse, seriesBody],
        [historyResponse, historyBody],
      ] as const) {
        if (!response.ok) {
          throw new Error(body.error || "Gagal mengambil data sensor");
        }
      }

      setLatest((latestBody.readings as ReadingRecord[])[0] ?? null);
      setSeries(seriesBody as ReadingSeriesResponse);
      setTableData(
        (historyBody as ReadingHistoryResponse).readings.map(toTableRow),
      );
      setLastUpdated(Date.now());
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Gagal mengambil data sensor",
      );
    } finally {
      setLoading(false);
    }
  }, [timeRange]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const chartDefinitions = [
    { key: "tempC", title: "Suhu", unit: "°C", color: "#4ade80" },
    { key: "pressureKpa", title: "Tekanan", unit: "kPa", color: "#60a5fa" },
    { key: "mq135Ppm", title: "MQ-135", unit: "ppm", color: "#f472b6" },
    { key: "mq4Ppm", title: "MQ-4", unit: "ppm", color: "#c084fc" },
    {
      key: "flowRateAvgLMin",
      title: "Laju Aliran",
      unit: "L/min",
      color: "#facc15",
    },
    {
      key: "flowVolumeIntervalL",
      title: "Volume Interval",
      unit: "L",
      color: "#fb923c",
    },
  ] as const;

  return (
    <div className="min-h-screen bg-background">
      <DashboardSidebar />
      <MobileNav open={mobileNavOpen} onOpenChange={setMobileNavOpen} />
      <div className="lg:pl-64">
        <DashboardHeader
          title="Dashboard"
          subtitle={
            lastUpdated
              ? `Data tersimpan · diperbarui ${formatReadingTime(lastUpdated / 1_000)} WITA`
              : "Monitoring Biodigester"
          }
          showTimeFilter
          timeRange={timeRange}
          onTimeRangeChange={setTimeRange}
          onRefresh={() => void loadData()}
          onMenuClick={() => setMobileNavOpen(true)}
        />

        <main className="space-y-6 p-4 lg:p-6">
          {error && (
            <p role="alert" className="rounded-md border border-destructive/40 p-3 text-sm text-destructive">
              Gagal memuat data: {error}
            </p>
          )}

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <SensorCard
              title="Suhu"
              value={latest?.sensors.tempC ?? null}
              unit="°C"
              icon={<Thermometer className="h-4 w-4" />}
            />
            <SensorCard
              title="Tekanan"
              value={latest?.sensors.pressureKpa ?? null}
              unit="kPa"
              icon={<Gauge className="h-4 w-4" />}
            />
            <SensorCard
              title="Laju Aliran"
              value={latest?.sensors.flowRateAvgLMin ?? null}
              unit="L/min"
              icon={<Wind className="h-4 w-4" />}
            />
            <SensorCard
              title="MQ-4"
              value={latest?.sensors.mq4Ppm ?? null}
              unit="ppm"
              icon={<Flame className="h-4 w-4" />}
            />
          </div>

          {loading && !series ? (
            <p className="text-sm text-muted-foreground">Memuat data tersimpan...</p>
          ) : series && series.points.length === 0 ? (
            <p className="rounded-md border border-border p-6 text-sm text-muted-foreground">
              Belum ada data sensor pada rentang waktu ini.
            </p>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {chartDefinitions.map((chart) => (
                <SensorHistoryChart
                  key={chart.key}
                  title={`Riwayat ${chart.title}`}
                  data={(series?.points ?? []).map((point) => ({
                    timestamp: point.timestamp,
                    time: formatChartTime(point.timestamp, timeRange),
                    tooltipTime: formatChartTooltipTime(point.timestamp),
                    value: point.sensors[chart.key],
                  }))}
                  unit={chart.unit}
                  color={chart.color}
                  gradientId={`dashboard-${chart.key}`}
                />
              ))}
            </div>
          )}

          {loading && !latest ? (
            <p className="text-sm text-muted-foreground">Memuat pembacaan terbaru...</p>
          ) : (
            <SensorDataTable data={tableData} />
          )}
        </main>
      </div>
    </div>
  );
}
