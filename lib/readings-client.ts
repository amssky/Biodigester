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

export type TimeRange = "1d" | "1w" | "1m";

const SERIES_INTERVAL_SECONDS: Record<TimeRange, number> = {
  "1d": 60,
  "1w": 600,
  "1m": 1_800,
};

export function getSeriesIntervalSeconds(range: TimeRange) {
  return SERIES_INTERVAL_SECONDS[range];
}

export function getRangeStart(range: TimeRange, now = new Date()) {
  const start = new Date(now);
  if (range === "1d") start.setTime(start.getTime() - 24 * 60 * 60 * 1_000);
  if (range === "1w") start.setTime(start.getTime() - 7 * 24 * 60 * 60 * 1_000);
  if (range === "1m") {
    const dayOfMonth = start.getUTCDate();
    start.setUTCDate(1);
    start.setUTCMonth(start.getUTCMonth() - 1);
    const lastDayOfPreviousMonth = new Date(
      Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0),
    ).getUTCDate();
    start.setUTCDate(Math.min(dayOfMonth, lastDayOfPreviousMonth));
  }

  const intervalMilliseconds = getSeriesIntervalSeconds(range) * 1_000;
  return new Date(
    Math.floor(start.getTime() / intervalMilliseconds) * intervalMilliseconds,
  );
}

function getWitaTimeParts(
  epochSeconds: number,
  includeSeconds: boolean,
) {
  const parts = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Makassar",
    day: "2-digit",
    month: "short",
    year: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    ...(includeSeconds ? { second: "2-digit" as const } : {}),
    hourCycle: "h23",
  }).formatToParts(new Date(epochSeconds * 1_000));
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";

  return {
    day: value("day"),
    month: value("month"),
    year: value("year"),
    hour: value("hour"),
    minute: value("minute"),
    second: includeSeconds ? value("second") : "",
  };
}

export function formatReadingTime(epochSeconds: number) {
  const time = getWitaTimeParts(epochSeconds, true);
  return `${time.day}-${time.month}-${time.year} ${time.hour}:${time.minute}:${time.second}`;
}

export function formatChartTime(epochSeconds: number, range: TimeRange | "live") {
  const time = getWitaTimeParts(epochSeconds, false);
  if (range === "1d" || range === "live") {
    return `${time.hour}:${time.minute}`;
  }
  return `${time.day} ${time.month}`;
}

export function formatChartTooltipTime(epochSeconds: number) {
  const time = getWitaTimeParts(epochSeconds, false);
  return `${time.day}-${time.month}-${time.year} ${time.hour}:${time.minute}`;
}
