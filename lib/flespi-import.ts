import { randomUUID } from "node:crypto";
import "server-only";
import { getDatabase, getSensorReadings } from "@/lib/mongodb";
import {
  getConfiguredDeviceId,
  type FlespiMessage,
  type SensorReading,
} from "@/lib/sensor-reading"; // ambil model data dan validasi penerimaan sensor reading dari flespi

const PAGE_SIZE = 10000000;
const MAX_PAGES_PER_RUN = 2;
const MANUAL_IMPORT_WINDOW_MS = 5 * 60 * 1_000;
const MAX_MANUAL_IMPORTS_PER_WINDOW = 2;
const FLESPI_REQUEST_TIMEOUT_MS = 20_000;
//GET /gw/devices/{dev-selector}/messages?data={“from”:X,“to”:Y}
const FLESPI_MESSAGES_URL = "https://flespi.io/gw/devices"; // API restAPI 
const CURSOR_OVERLAP_SECONDS = 1;

interface ImportCheckpoint {
  _id: string;
  from: number;
  to: number;
}

interface FlespiResponse {
  result?: FlespiMessage[];
}

export interface ImportResult {
  pagesRead: number;
  recordsRead: number;
  inserted: number;
  updated: number;
  hasMore: boolean;
}

export class ImportAlreadyRunningError extends Error {}

export class ImportRateLimitError extends Error {
  constructor(public readonly retryAfterSeconds: number) {
    super("Batas import tercapai. Coba lagi setelah beberapa menit.");
  }
}

interface ManualImportRateLimit {
  _id: string;
  requests: Date[];
}

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11_000
  );
}

async function claimManualImportSlot(database: Awaited<ReturnType<typeof getDatabase>>) {
  const rateLimits = database.collection<ManualImportRateLimit>(
    "import_rate_limits",
  );
  const id = "flespi:manual";
  const now = new Date();
  const cutoff = new Date(now.getTime() - MANUAL_IMPORT_WINDOW_MS);

  try {
    await rateLimits.updateOne(
      { _id: id },
      { $setOnInsert: { requests: [] } },
      { upsert: true },
    );
  } catch (error) {
    if (!isDuplicateKeyError(error)) throw error;
  }

  const recentRequests = {
    $filter: {
      input: { $ifNull: ["$requests", []] },
      as: "request",
      cond: { $gt: ["$$request", cutoff] },
    },
  };
  const updated = await rateLimits.findOneAndUpdate(
    {
      _id: id,
      $expr: {
        $lt: [{ $size: recentRequests }, MAX_MANUAL_IMPORTS_PER_WINDOW],
      },
    },
    [
      {
        $set: {
          requests: {
            $concatArrays: [recentRequests, [now]],
          },
        },
      },
    ],
    { returnDocument: "after" },
  );
  if (updated) return;

  const state = await rateLimits.findOne({ _id: id });
  const activeRequests = (state?.requests ?? [])
    .filter((timestamp) => timestamp.getTime() > cutoff.getTime())
    .sort((left, right) => left.getTime() - right.getTime());
  const retryAfterSeconds = activeRequests[0]
    ? Math.max(
        1,
        Math.ceil(
          (activeRequests[0].getTime() + MANUAL_IMPORT_WINDOW_MS - now.getTime()) /
            1_000,
        ),
      )
    : Math.ceil(MANUAL_IMPORT_WINDOW_MS / 1_000);
  throw new ImportRateLimitError(retryAfterSeconds);
}

function finiteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function optionalNumber(value: unknown, field: string): number | null {
  if (value === null || value === undefined) return null;
  const parsed = finiteNumber(value);
  if (parsed === null) {
    throw new Error(`Flespi field "${field}" must be a finite number or null`);
  }
  return parsed;
}

function normalizeMessage(
  message: FlespiMessage,
  configuredDeviceId: string,
): SensorReading {
  const serverTimestampEpoch = finiteNumber(message["server.timestamp"]);
  if (serverTimestampEpoch === null) {
    throw new Error("Flespi message is missing a valid server.timestamp");
  }

  const recordedValue = message["time.Recorded"];
  let recordedTimestampEpoch: number | null = null;
  if (typeof recordedValue === "string") {
    const trimmedRecordedValue = recordedValue.trim();
    if (trimmedRecordedValue) {
      const recordedAt = new Date(trimmedRecordedValue);
      if (!Number.isFinite(recordedAt.getTime())) {
        throw new Error('Flespi field "time.Recorded" must be a valid date');
      }
      recordedTimestampEpoch = recordedAt.getTime() / 1_000;
    }
  } else if (typeof recordedValue === "number") {
    if (!Number.isFinite(recordedValue)) {
      throw new Error('Flespi field "time.Recorded" must be a finite timestamp');
    }
    recordedTimestampEpoch =
      Math.abs(recordedValue) >= 100_000_000_000
        ? recordedValue / 1_000
        : recordedValue;
    if (
      !Number.isFinite(
        new Date(recordedTimestampEpoch * 1_000).getTime(),
      )
    ) {
      throw new Error('Flespi field "time.Recorded" must be a valid timestamp');
    }
  } else if (recordedValue !== null && recordedValue !== undefined) {
    throw new Error(
      'Flespi field "time.Recorded" must be a string, number, or null',
    );
  }
  const sourceTimestampEpoch =
    message.timestamp === undefined || message.timestamp === null
      ? serverTimestampEpoch
      : finiteNumber(message.timestamp);
  const eventTimestampEpoch =
    message["valid.Recorded"] === true && recordedTimestampEpoch !== null
      ? recordedTimestampEpoch
      : sourceTimestampEpoch;
  if (eventTimestampEpoch === null) {
    throw new Error("Flespi message contains an invalid timestamp");
  }
  if (
    !Number.isFinite(new Date(eventTimestampEpoch * 1_000).getTime()) ||
    !Number.isFinite(new Date(serverTimestampEpoch * 1_000).getTime())
  ) {
    throw new Error("Flespi message contains an out-of-range timestamp");
  }

  return {
    deviceId: configuredDeviceId,
    source: "flespi",
    ident:
      typeof message.ident === "string" || typeof message.ident === "number"
        ? String(message.ident)
        : null,
    eventTimestampEpoch,
    serverTimestampEpoch,
    sensors: {
      tempC: optionalNumber(message["sensors.temp_c"], "sensors.temp_c"),
      pressureKpa: optionalNumber(
        message["sensors.press_kpa"],
        "sensors.press_kpa",
      ),
      mq135Ppm: optionalNumber(message["sensors.mq135_ppm"], "sensors.mq135_ppm"),
      mq4Ppm: optionalNumber(message["sensors.mq4_ppm"], "sensors.mq4_ppm"),
      flowRateAvgLMin: optionalNumber(
        message["sensors.flow_rate_avg_l_min"],
        "sensors.flow_rate_avg_l_min",
      ),
      flowVolumeIntervalL: optionalNumber(
        message["sensors.flow_volume_interval_l"],
        "sensors.flow_volume_interval_l",
      ),
      flowVolumeTotalL: optionalNumber(
        message["sensors.flow_volume_total_l"],
        "sensors.flow_volume_total_l",
      ),
      flowPulsesInterval: optionalNumber(
        message["sensors.flow_pulses_interval"],
        "sensors.flow_pulses_interval",
      ),
    },
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

// Fungsi GET MESSAGE flespi
async function fetchPage(
  deviceId: string,
  token: string,
  checkpoint: ImportCheckpoint,
): Promise<FlespiMessage[]> {
  const data = {
    count: PAGE_SIZE,
    reverse: false,
    filter: `$server.timestamp >= ${checkpoint.from} && $server.timestamp <= ${checkpoint.to}`,
  };
  const url = new URL(`${FLESPI_MESSAGES_URL}/${encodeURIComponent(deviceId)}/messages`);
  url.searchParams.set("data", JSON.stringify(data));

  const headers = { Authorization: `FlespiToken ${token}` };
  const cache = "no-store";
  console.info("Flespi request:", {
    method: "GET",
    url: url.toString(),
    headers: { Authorization: "FlespiToken [REDACTED]" },
    cache,
    signal: { timeoutMs: FLESPI_REQUEST_TIMEOUT_MS },
  });
  const response = await fetch(url, {
    headers,
    cache,
    signal: AbortSignal.timeout(FLESPI_REQUEST_TIMEOUT_MS),
  });
  console.info("Flespi response:", {
    status: response.status,
  });
  if (!response.ok) {
    throw new Error(`Flespi request failed with HTTP ${response.status}`);
  }

  const payload = (await response.json()) as FlespiResponse;
  if (!Array.isArray(payload.result)) {
    throw new Error("Flespi response did not contain a result array");
  }
  return payload.result;
}

async function runImport(
  deviceId: string,
  token: string,
  checkpointId: string,
): Promise<ImportResult> {
  const readings = await getSensorReadings();
  const database = await getDatabase();
  const state = database.collection<ImportCheckpoint>("import_state");
  let checkpoint = await state.findOne({ _id: checkpointId });
  let checkpointSource = "MongoDB import_state";
  let mongoLatestServerTimestampEpoch: number | null = null;

  if (!checkpoint) {
    const latest = await readings
      .find({ deviceId })
      .sort({ serverTimestampEpoch: -1 })
      .limit(1)
      .next();
    if (!latest) {
      throw new Error(
        "No seed data found in MongoDB; run the CSV seed script before REST import",
      );
    }
    mongoLatestServerTimestampEpoch = latest.serverTimestampEpoch;
    const from = Math.max(
      0,
      latest.serverTimestampEpoch - CURSOR_OVERLAP_SECONDS,
    );
    checkpoint = {
      _id: checkpointId,
      from,
      to: Date.now() / 1_000,
    };
    await state.insertOne(checkpoint);
    checkpointSource = "MongoDB sensor_readings latest serverTimestampEpoch";
  }

  console.info("Flespi import checkpoint:", {
    deviceId,
    source: checkpointSource,
    mongoLatestServerTimestampEpoch,
    fromEpochSeconds: checkpoint.from,
    fromIso: new Date(checkpoint.from * 1_000).toISOString(),
    toEpochSeconds: checkpoint.to,
    toIso: new Date(checkpoint.to * 1_000).toISOString(),
  });

  let pagesRead = 0;
  let recordsRead = 0;
  let inserted = 0;
  let updated = 0;
  let hasMore = true;

  while (pagesRead < MAX_PAGES_PER_RUN) {
    const messages = await fetchPage(deviceId, token, checkpoint);
    pagesRead += 1;
    recordsRead += messages.length;

    const normalized = messages.map((message) =>
      normalizeMessage(message, deviceId),
    );

    if (normalized.length > 0) {
      const operations = normalized.map((reading) => ({
        updateOne: {
          filter: {
            deviceId: reading.deviceId,
            serverTimestampEpoch: reading.serverTimestampEpoch,
          },
          update: [
            {
              $set: {
                deviceId: reading.deviceId,
                source: reading.source,
                ident: reading.ident,
                eventTimestampEpoch: reading.eventTimestampEpoch,
                serverTimestampEpoch: reading.serverTimestampEpoch,
                sensors: reading.sensors,
                createdAt: { $ifNull: ["$createdAt", reading.createdAt] },
                updatedAt: new Date(),
              },
            },
            {
              $unset: [
                "timestamp",
                "serverTimestamp",
                "times",
                "validity",
                "etc",
                "sourceMetadata",
              ],
            },
          ],
          upsert: true,
        },
      }));
      const writeResult = await readings.bulkWrite(operations, { ordered: true });
      inserted += writeResult.upsertedCount;
      updated += writeResult.modifiedCount;
    }

    if (messages.length < PAGE_SIZE) {
      await state.deleteOne({ _id: checkpointId });
      hasMore = false;
      break;
    }

    checkpoint = {
      ...checkpoint,
      from: normalized[normalized.length - 1].serverTimestampEpoch,
    };
    await state.replaceOne({ _id: checkpointId }, checkpoint, { upsert: true });
  }

  return { pagesRead, recordsRead, inserted, updated, hasMore };
}
// Fungsi utama
export async function importFlespiMessages(
  options: { manual?: boolean } = {},
): Promise<ImportResult> {
  const token = process.env.FLESPI_TOKEN?.trim();
  if (!token) throw new Error("FLESPI_TOKEN is not configured");

  const deviceId = getConfiguredDeviceId();
  const database = await getDatabase();
  const checkpointId = `flespi:${deviceId}`;
  const lockOwner = randomUUID();
  const locks = database.collection<{
    _id: string;
    owner: string;
    leaseUntil: Date;
  }>("import_locks");

  try {
    const lock = await locks.findOneAndUpdate(
      {
        _id: checkpointId,
        $or: [
          { leaseUntil: { $lte: new Date() } },
          { leaseUntil: { $exists: false } },
        ],
      },
      {
        $set: {
          owner: lockOwner,
          leaseUntil: new Date(Date.now() + 120_000),
        },
      },
      { upsert: true, returnDocument: "after" },
    );
    if (!lock) {
      throw new ImportAlreadyRunningError("Another Flespi import is already running");
    }
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === 11_000
    ) {
      throw new ImportAlreadyRunningError(
        "Another Flespi import is already running",
      );
    }
    throw error;
  }

  try {
    if (options.manual) await claimManualImportSlot(database);

    const readings = await getSensorReadings();
    await readings.createIndex(
      { deviceId: 1, serverTimestampEpoch: 1 },
      { unique: true, name: "device_server_timestamp_unique" },
    );
    await readings.createIndex(
      { deviceId: 1, eventTimestampEpoch: 1 },
      { name: "device_event_timestamp" },
    );

    return await runImport(deviceId, token, checkpointId);
  } finally {
    await locks.updateOne(
      { _id: checkpointId, owner: lockOwner },
      { $set: { leaseUntil: new Date(0) }, $unset: { owner: "" } },
    );
  }
}
