export interface LiveReading {
  timestamp: number;
  tempC: number | null;
  pressureKpa: number | null;
  mq135Ppm: number | null;
  mq4Ppm: number | null;
  flowRateAvgLMin: number | null;
  flowVolumeIntervalL: number | null;
  flowVolumeTotalL: number | null;
  flowPulsesInterval: number | null;
}

export interface LiveReadingsSnapshot {
  reading: LiveReading;
  recentReadings: LiveReading[];
  lastMessageAt: number;
}

const MAX_RECENT_READINGS = 360;
const cache = new Map<string, LiveReadingsSnapshot>();

export function getCachedLiveReadings(deviceId: string) {
  const snapshot = cache.get(deviceId);
  if (!snapshot) return null;
  return {
    ...snapshot,
    recentReadings: [...snapshot.recentReadings],
  };
}

export function cacheLiveReading(
  deviceId: string,
  reading: LiveReading,
  receivedAt = Date.now(),
) {
  const recentReadings = [
    ...(cache.get(deviceId)?.recentReadings ?? []),
    reading,
  ].slice(-MAX_RECENT_READINGS);
  const snapshot = { reading, recentReadings, lastMessageAt: receivedAt };
  cache.set(deviceId, snapshot);
  return {
    ...snapshot,
    recentReadings: [...recentReadings],
  };
}
