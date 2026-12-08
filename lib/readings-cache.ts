import type {
  ReadingHistoryResponse,
  ReadingRecord,
  ReadingSeriesResponse,
} from "@/lib/readings-client";

export type CachedTimeRange = "1d" | "1w" | "1m";

export interface CachedHistoryData {
  series: ReadingSeriesResponse;
  readings: ReadingRecord[];
  nextBefore: number | null;
  cachedAt: number;
}

const CACHE_MAX_AGE_MS = 5 * 60 * 1_000;
const cache = new Map<CachedTimeRange, CachedHistoryData>();

export function getCachedHistory(range: CachedTimeRange) {
  const entry = cache.get(range);
  if (!entry) return null;
  return {
    data: entry,
    isFresh: Date.now() - entry.cachedAt < CACHE_MAX_AGE_MS,
  };
}

export function setCachedHistory(
  range: CachedTimeRange,
  data: Omit<CachedHistoryData, "cachedAt">,
) {
  cache.set(range, { ...data, cachedAt: Date.now() });
}

export function updateCachedHistoryPage(
  range: CachedTimeRange,
  readings: ReadingRecord[],
  nextBefore: number | null,
) {
  const entry = cache.get(range);
  if (!entry) return;
  cache.set(range, {
    ...entry,
    readings: [...readings, ...entry.readings],
    nextBefore,
    cachedAt: Date.now(),
  });
}

export function clearHistoryCache() {
  cache.clear();
}

export function toCachedHistoryData(
  series: ReadingSeriesResponse,
  history: ReadingHistoryResponse,
): Omit<CachedHistoryData, "cachedAt"> {
  return {
    series,
    readings: history.readings,
    nextBefore: history.nextBefore,
  };
}
