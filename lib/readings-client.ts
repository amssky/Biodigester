import type { SensorReading } from "@/lib/sensor-reading";

export type ReadingRecord = Omit<SensorReading, "createdAt" | "updatedAt"> & {
  createdAt: string;
  updatedAt: string;
};

export interface ReadingHistoryPoint {
  timestamp: number;
  sampleCount: number;
  sensors: SensorReading["sensors"];
}

export interface SensorStatistics {
  avg: number | null;
  min: number | null;
  max: number | null;
}

export interface HistoryStatistics {
  count: number;
  tempC: SensorStatistics;
  pressureKpa: SensorStatistics;
  mq135Ppm: SensorStatistics;
  mq4Ppm: SensorStatistics;
  flowRateAvgLMin: SensorStatistics;
  flowVolumeIntervalL: SensorStatistics;
  flowVolumeTotalL: SensorStatistics;
}

export interface ReadingHistoryResponse {
  readings: ReadingRecord[];
  hasMore: boolean;
  nextBefore: number | null;
}

export interface ReadingSeriesResponse {
  points: ReadingHistoryPoint[];
  statistics: HistoryStatistics;
}

export function getRangeStart(range: "1d" | "1w" | "1m", now = new Date()) {
  const start = new Date(now);
  if (range === "1d") start.setDate(start.getDate() - 1);
  if (range === "1w") start.setDate(start.getDate() - 7);
  if (range === "1m") start.setMonth(start.getMonth() - 1);
  return start;
}

export function formatReadingTime(epochSeconds: number) {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Makassar",
    dateStyle: "medium",
    timeStyle: "medium",
  }).format(new Date(epochSeconds * 1_000));
}

export function formatChartTime(epochSeconds: number, range: "1d" | "1w" | "1m") {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Makassar",
    ...(range === "1d"
      ? { hour: "2-digit", minute: "2-digit" }
      : { day: "2-digit", month: "short", hour: "2-digit" }),
  }).format(new Date(epochSeconds * 1_000));
}
