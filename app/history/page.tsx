"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, RefreshCw } from "lucide-react";
import { DashboardSidebar } from "@/app/ui/dashboard/dashboard-sidebar";
import { DashboardHeader } from "@/app/ui/dashboard/dashboard-header";
import { MobileNav } from "@/app/ui/dashboard/mobile.nav";
import {
  SensorDataTable,
  type SensorTableReading,
} from "@/app/ui/dashboard/sensor-data-table";
import { SensorHistoryChart } from "@/app/ui/dashboard/sensor-history-chart";
import { Button } from "@/component/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/component/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/component/select";
import type {
  HistoryStatistics,
  ReadingHistoryResponse,
  ReadingRecord,
  ReadingSeriesResponse,
  SensorStatistics,
} from "@/lib/readings-client";
import {
  clearHistoryCache,
  getCachedHistory,
  setCachedHistory,
  toCachedHistoryData,
  updateCachedHistoryPage,
} from "@/lib/readings-cache";
import {
  formatChartTime,
  formatChartTooltipTime,
  formatReadingTime,
  getRangeStart,
} from "@/lib/readings-client";

type TimeRange = "1d" | "1w" | "1m";
type SensorType =
  | "tempC"
  | "pressureKpa"
  | "mq135Ppm"
  | "mq4Ppm"
  | "flowRateAvgLMin"
  | "flowVolumeIntervalL"
  | "flowVolumeTotalL";

const sensorDefinitions: Record<
  SensorType,
  { label: string; unit: string; color: string }
> = {
  tempC: { label: "Suhu", unit: "°C", color: "#4ade80" },
  pressureKpa: { label: "Tekanan", unit: "kPa", color: "#60a5fa" },
  mq135Ppm: { label: "MQ-135", unit: "ppm", color: "#f472b6" },
  mq4Ppm: { label: "MQ-4", unit: "ppm", color: "#c084fc" },
  flowRateAvgLMin: { label: "Laju aliran", unit: "L/min", color: "#facc15" },
  flowVolumeIntervalL: {
    label: "Volume interval",
    unit: "L",
    color: "#fb923c",
  },
  flowVolumeTotalL: {
    label: "Volume total",
    unit: "L",
    color: "#f97316",
  },
};

const emptyStatistics: HistoryStatistics = {
  count: 0,
  tempC: { avg: null, min: null, max: null },
  pressureKpa: { avg: null, min: null, max: null },
  mq135Ppm: { avg: null, min: null, max: null },
  mq4Ppm: { avg: null, min: null, max: null },
  flowRateAvgLMin: { avg: null, min: null, max: null },
  flowVolumeIntervalL: { avg: null, min: null, max: null },
  flowVolumeTotalL: { avg: null, min: null, max: null },
};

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

function formatStatistic(value: number | null, unit: string) {
  return value === null
    ? "—"
    : `${value.toLocaleString("id-ID", { maximumFractionDigits: 2 })} ${unit}`;
}

export default function HistoryPage() {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [timeRange, setTimeRange] = useState<TimeRange>("1d");
  const [sensorType, setSensorType] = useState<SensorType>("tempC");
  const [series, setSeries] = useState<ReadingSeriesResponse | null>(null);
  const [tableData, setTableData] = useState<SensorTableReading[]>([]);
  const [nextBefore, setNextBefore] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [importMessage, setImportMessage] = useState("");
  const [error, setError] = useState("");

  const loadData = useCallback(async (forceRefresh = false) => {
    const cached = getCachedHistory(timeRange);
    if (cached) {
      setSeries(cached.data.series);
      setTableData(cached.data.readings.map(toTableRow));
      setNextBefore(cached.data.nextBefore);
    }
    if (cached?.isFresh && !forceRefresh) {
      setLoading(false);
      setError("");
      return true;
    }

    setLoading(!cached);
    setError("");
    try {
      const from = getRangeStart(timeRange).toISOString();
      const to = new Date().toISOString();
      const [seriesResponse, historyResponse] = await Promise.all([
        fetch(
          `/api/readings/series?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&timeRange=${timeRange}`,
          { cache: "no-store" },
        ),
        fetch(
          `/api/readings/history?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&limit=30`,
          { cache: "no-store" },
        ),
      ]);
      const [seriesBody, historyBody] = await Promise.all([
        seriesResponse.json(),
        historyResponse.json(),
      ]);
      if (!seriesResponse.ok) {
        throw new Error(seriesBody.error || "Gagal memuat statistik");
      }
      if (!historyResponse.ok) {
        throw new Error(historyBody.error || "Gagal memuat riwayat");
      }

      const nextSeries = seriesBody as ReadingSeriesResponse;
      const nextHistory = historyBody as ReadingHistoryResponse;
      setCachedHistory(timeRange, toCachedHistoryData(nextSeries, nextHistory));
      setSeries(nextSeries);
      setTableData(nextHistory.readings.map(toTableRow));
      setNextBefore(nextHistory.nextBefore);
      return true;
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Gagal mengambil data historis",
      );
      return false;
    } finally {
      setLoading(false);
    }
  }, [timeRange]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function refreshFromFlespi() {
    if (refreshing) return;
    setRefreshing(true);
    setError("");
    setImportMessage("Memeriksa status import dan mengambil data dari Flespi...");
    try {
      const response = await fetch("/api/admin/flespi-import", {
        method: "POST",
        cache: "no-store",
      });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.error || "Gagal memperbarui data");
      }

      clearHistoryCache();
      const refreshed = await loadData(true);
      const result = payload as {
        recordsRead: number;
        inserted: number;
        updated: number;
        hasMore: boolean;
      };
      setImportMessage(
        `Import selesai: ${result.recordsRead} record dibaca, ${result.inserted} baru, ${result.updated} diperbarui.` +
          (result.hasMore ? " Masih ada data; Anda dapat melanjutkan setelah batas waktu." : "") +
          (refreshed ? " Tampilan sudah diperbarui." : " Import berhasil, tetapi pemuatan riwayat gagal."),
      );
    } catch (refreshError) {
      setImportMessage("");
      setError(
        refreshError instanceof Error
          ? refreshError.message
          : "Gagal memperbarui data dari Flespi",
      );
    } finally {
      setRefreshing(false);
    }
  }

  async function loadMore() {
    if (nextBefore === null || loadingMore) return;
    setLoadingMore(true);
    try {
      const from = getRangeStart(timeRange).toISOString();
      const to = new Date().toISOString();
      const query = new URLSearchParams({
        from,
        to,
        limit: "30",
        before: String(nextBefore),
      });
      const response = await fetch(`/api/readings/history?${query}`, {
        cache: "no-store",
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Gagal memuat riwayat");
      const result = body as ReadingHistoryResponse;
      const olderRows = result.readings.map(toTableRow);
      updateCachedHistoryPage(
        timeRange,
        result.readings,
        result.nextBefore,
      );
      setTableData((current) => [...olderRows, ...current]);
      setNextBefore(result.nextBefore);
    } catch (loadError) {
      setError(
        loadError instanceof Error ? loadError.message : "Gagal memuat riwayat",
      );
    } finally {
      setLoadingMore(false);
    }
  }

  function exportCsv() {
    const headers = [
      "Waktu (WITA)",
      "Suhu (°C)",
      "Tekanan (kPa)",
      "MQ-135 (ppm)",
      "MQ-4 (ppm)",
      "Laju aliran (L/min)",
      "Volume interval (L)",
      "Volume total (L)",
    ];
    const rows = tableData.map((reading) => [
      reading.timestamp,
      reading.tempC,
      reading.pressureKpa,
      reading.mq135Ppm,
      reading.mq4Ppm,
      reading.flowRateAvgLMin,
      reading.flowVolumeIntervalL,
      reading.flowVolumeTotalL,
    ]);
    const csv = [headers, ...rows]
      .map((row) =>
        row
          .map((value) => {
            const text = value === null || value === undefined ? "" : String(value);
            return `"${text.replaceAll('"', '""')}"`;
          })
          .join(","),
      )
      .join("\r\n");
    const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `biodigester-history-${timeRange}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  const statistics: HistoryStatistics = series?.statistics ?? emptyStatistics;
  const definition = sensorDefinitions[sensorType];
  const selectedStats = statistics[sensorType] as SensorStatistics;

  return (
    <div className="min-h-screen bg-background">
      <DashboardSidebar />
      <MobileNav open={mobileNavOpen} onOpenChange={setMobileNavOpen} />
      <div className="lg:pl-64">
        <DashboardHeader
          title="Data Historis"
          subtitle="Analisis data sensor tersimpan"
          showTimeFilter
          timeRange={timeRange}
          onTimeRangeChange={setTimeRange}
          onRefresh={() => void loadData(true)}
          onMenuClick={() => setMobileNavOpen(true)}
        />

        <main className="space-y-6 p-4 lg:p-6">
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
            <label className="flex items-center gap-3 text-sm text-muted-foreground">
              Sensor:
              <Select
                value={sensorType}
                onValueChange={(value) => setSensorType(value as SensorType)}
              >
                <SelectTrigger className="w-[200px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(sensorDefinitions).map(([value, item]) => (
                    <SelectItem key={value} value={value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </label>
            <Button
              onClick={() => void refreshFromFlespi()}
              variant="outline"
              className="gap-2"
              disabled={refreshing || loading || loadingMore}
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
              {refreshing ? "Memperbarui..." : "Tarik data terbaru"}
            </Button>
            <Button
              onClick={exportCsv}
              variant="outline"
              className="gap-2"
              disabled={tableData.length === 0}
            >
              <Download className="h-4 w-4" />
              Ekspor baris dimuat
            </Button>
          </div>

          {error && (
            <p role="alert" className="rounded-md border border-destructive/40 p-3 text-sm text-destructive">
              Gagal memuat data: {error}
            </p>
          )}
          {importMessage && (
            <p role="status" className="rounded-md border border-border p-3 text-sm text-muted-foreground">
              {importMessage}
            </p>
          )}

          {loading && !series ? (
            <p className="text-sm text-muted-foreground">Memuat data historis...</p>
          ) : series && series.statistics.count === 0 ? (
            <p className="rounded-md border border-border p-6 text-sm text-muted-foreground">
              Belum ada data pada rentang waktu ini.
            </p>
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {(
                  [
                    ["Jumlah batch", statistics.count.toLocaleString("id-ID")],
                    ["Rata-rata", formatStatistic(selectedStats.avg, definition.unit)],
                    ["Minimum", formatStatistic(selectedStats.min, definition.unit)],
                    ["Maksimum", formatStatistic(selectedStats.max, definition.unit)],
                  ] as const
                ).map(([label, value]) => (
                  <Card key={label}>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm font-medium text-muted-foreground">
                        {label === "Rata-rata" || label === "Minimum" || label === "Maksimum"
                          ? `${label} ${definition.label}`
                          : label}
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="text-lg font-semibold">{value}</CardContent>
                  </Card>
                ))}
              </div>

              <SensorHistoryChart
                title={`Riwayat ${definition.label}`}
                data={(series?.points ?? []).map((point) => ({
                  timestamp: point.timestamp,
                  time: formatChartTime(point.timestamp, timeRange),
                  tooltipTime: formatChartTooltipTime(point.timestamp),
                  value: point.sensors[sensorType],
                }))}
                unit={definition.unit}
                color={definition.color}
                gradientId={`history-${sensorType}`}
              />
            </>
          )}

          <SensorDataTable data={tableData} />
          {nextBefore !== null && (
            <Button
              variant="outline"
              onClick={() => void loadMore()}
              disabled={loadingMore || refreshing}
            >
              {loadingMore ? "Memuat..." : "Muat lebih lama"}
            </Button>
          )}
        </main>
      </div>
    </div>
  );
}
