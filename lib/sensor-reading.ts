// Canonical database shape and source/API parameter types.
export interface SensorReading {
  deviceId: string;
  source: "flespi";
  ident: string | null;
  eventTimestampEpoch: number;
  serverTimestampEpoch: number;
  sensors: {
    tempC: number | null;
    pressureKpa: number | null;
    mq135Ppm: number | null;
    mq4Ppm: number | null;
    flowRateAvgLMin: number | null;
    flowVolumeIntervalL: number | null;
    flowVolumeTotalL: number | null;
    flowPulsesInterval: number | null;
  };
  createdAt: Date;
  updatedAt: Date;
}

export interface FlespiMessage {
  "server.timestamp"?: number;
  timestamp?: number;
  ident?: string | number;
  "sensors.temp_c"?: number | null;
  "sensors.press_kpa"?: number | null;
  "sensors.mq135_ppm"?: number | null;
  "sensors.mq4_ppm"?: number | null;
  "sensors.flow_rate_avg_l_min"?: number | null;
  "sensors.flow_volume_interval_l"?: number | null;
  "sensors.flow_volume_total_l"?: number | null;
  "sensors.flow_pulses_interval"?: number | null;
  "time.Recorded"?: string | number | null;
  "valid.Recorded"?: boolean | null;
}

export class RequestValidationError extends Error {}

export function getConfiguredDeviceId(): string {
  const deviceId = process.env.FLESPI_DEVICE_ID?.trim();
  if (!deviceId) {
    throw new Error("FLESPI_DEVICE_ID is not configured");
  }
  return deviceId;
}

export function parseDateParameter(value: string | null, name: string): Date {
  if (!value) {
    throw new RequestValidationError(`Query parameter "${name}" is required`);
  }

  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) {
    throw new RequestValidationError(
      `Query parameter "${name}" must be a valid ISO date`,
    );
  }
  return date;
}

export function parseLimitParameter(
  value: string | null,
  defaultValue: number,
  maximum: number,
): number {
  if (!value) return defaultValue;
  if (!/^\d+$/.test(value)) {
    throw new RequestValidationError(
      'Query parameter "limit" must be a positive integer',
    );
  }

  const limit = Number(value);
  if (limit < 1 || limit > maximum) {
    throw new RequestValidationError(
      `Query parameter "limit" must be between 1 and ${maximum}`,
    );
  }
  return limit;
}

export function parseCursorParameter(value: string | null): number | undefined {
  if (!value) return undefined;
  const cursor = Number(value);
  if (!Number.isFinite(cursor) || cursor <= 0) {
    throw new RequestValidationError(
      'Query parameter "before" must be a positive Unix timestamp in seconds',
    );
  }
  return cursor;
}
