import { createReadStream } from "node:fs";
import { createInterface } from "node:readline";
import { resolve, join } from "node:path";
import { MongoClient } from "mongodb";

const BATCH_SIZE = 500;
const DEFAULT_CSV_PATH = join(
  process.cwd(),
  "coretan",
  "flespi_ESP32_history.csv",
);

function parseCsvLine(line) {
  const values = [];
  let value = "";
  let quoted = false;

  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    if (character === '"') {
      if (quoted && line[index + 1] === '"') {
        value += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (character === "," && !quoted) {
      values.push(value);
      value = "";
    } else {
      value += character;
    }
  }
  values.push(value);
  return values;
}

function readNumber(value, field, { required = false } = {}) {
  if (value === undefined || value.trim() === "") {
    if (required) throw new Error(`CSV field "${field}" is required`);
    return null;
  }
  const number = Number(value);
  if (!Number.isFinite(number)) {
    throw new Error(`CSV field "${field}" must be a finite number`);
  }
  return number;
}

function normalizeRow(row, columns, deviceId, lineNumber) {
  const get = (name) => row[columns.get(name)];
  const csvDeviceId = get("device.id");
  if (csvDeviceId && csvDeviceId !== deviceId) {
    throw new Error(
      `CSV line ${lineNumber} has device.id ${csvDeviceId}, expected ${deviceId}`,
    );
  }

  const serverTimestampEpoch = readNumber(
    get("server.timestamp"),
    "server.timestamp",
    { required: true },
  );
  let eventTimestampEpoch = serverTimestampEpoch;
  const sourceTimestampEpoch = readNumber(get("timestamp"), "timestamp");
  if (sourceTimestampEpoch !== null) eventTimestampEpoch = sourceTimestampEpoch;

  const recorded = get("time.Recorded")?.trim();
  if (get("valid.Recorded")?.toLowerCase() === "true" && recorded) {
    const recordedDate = new Date(recorded);
    if (!Number.isFinite(recordedDate.getTime())) {
      throw new Error(`CSV line ${lineNumber} has invalid time.Recorded`);
    }
    eventTimestampEpoch = recordedDate.getTime() / 1_000;
  }

  return {
    deviceId,
    source: "flespi",
    ident: get("ident") || null,
    eventTimestampEpoch,
    serverTimestampEpoch,
    sensors: {
      tempC: readNumber(get("sensors.temp_c"), "sensors.temp_c"),
      pressureKpa: readNumber(get("sensors.press_kpa"), "sensors.press_kpa"),
      mq135Ppm: readNumber(get("sensors.mq135_ppm"), "sensors.mq135_ppm"),
      mq4Ppm: readNumber(get("sensors.mq4_ppm"), "sensors.mq4_ppm"),
      flowRateAvgLMin: readNumber(
        get("sensors.flow_rate_avg_l_min"),
        "sensors.flow_rate_avg_l_min",
      ),
      flowVolumeIntervalL: readNumber(
        get("sensors.flow_volume_interval_l"),
        "sensors.flow_volume_interval_l",
      ),
      flowVolumeTotalL: readNumber(
        get("sensors.flow_volume_total_l"),
        "sensors.flow_volume_total_l",
      ),
      flowPulsesInterval: readNumber(
        get("sensors.flow_pulses_interval"),
        "sensors.flow_pulses_interval",
      ),
    },
  };
}

function makeUpsert(reading) {
  return {
    updateOne: {
      filter: {
        deviceId: reading.deviceId,
        serverTimestampEpoch: reading.serverTimestampEpoch,
      },
      update: {
        $set: { ...reading, updatedAt: new Date() },
        $setOnInsert: { createdAt: new Date() },
        $unset: {
          timestamp: "",
          serverTimestamp: "",
          times: "",
          validity: "",
          etc: "",
          sourceMetadata: "",
        },
      },
      upsert: true,
    },
  };
}

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const csvArgument = args.find((argument) => argument !== "--dry-run");
  const uri = process.env.MONGODB_URI;
  const dbName = process.env.MONGODB_DB || "biodigester";
  const deviceId = process.env.FLESPI_DEVICE_ID?.trim();
  if (!uri && !dryRun) throw new Error("MONGODB_URI is not configured");
  if (!deviceId) throw new Error("FLESPI_DEVICE_ID is not configured");

  const csvPath = resolve(csvArgument || DEFAULT_CSV_PATH);
  const client = dryRun ? null : new MongoClient(uri);

  try {
    let readings;
    if (client) {
      await client.connect();
      readings = client.db(dbName).collection("sensor_readings");
      await readings.createIndex(
        { deviceId: 1, serverTimestampEpoch: 1 },
        { unique: true, name: "device_server_timestamp_unique" },
      );
      await readings.createIndex(
        { deviceId: 1, eventTimestampEpoch: 1 },
        { name: "device_event_timestamp" },
      );
    }

    const lines = createInterface({
      input: createReadStream(csvPath),
      crlfDelay: Infinity,
    });

    let columns;
    let lineNumber = 0;
    let recordsRead = 0;
    let inserted = 0;
    let updated = 0;
    let operations = [];

    async function flush() {
      if (operations.length === 0) return;
      if (dryRun) {
        operations = [];
        return;
      }
      const result = await readings.bulkWrite(operations, { ordered: true });
      inserted += result.upsertedCount;
      updated += result.modifiedCount;
      operations = [];
    }

    for await (const line of lines) {
      lineNumber += 1;
      if (lineNumber === 1) {
        const headers = parseCsvLine(line).map((header) => header.trim());
        columns = new Map(headers.map((header, index) => [header, index]));
        for (const required of [
          "device.id",
          "ident",
          "timestamp",
          "server.timestamp",
          "sensors.temp_c",
          "sensors.press_kpa",
          "sensors.mq135_ppm",
          "sensors.mq4_ppm",
          "sensors.flow_rate_avg_l_min",
          "sensors.flow_volume_interval_l",
          "sensors.flow_volume_total_l",
          "sensors.flow_pulses_interval",
        ]) {
          if (!columns.has(required)) {
            throw new Error(`CSV is missing required column "${required}"`);
          }
        }
        continue;
      }
      if (!line.trim()) continue;

      const row = parseCsvLine(line);
      if (row.length !== columns.size) {
        throw new Error(`CSV line ${lineNumber} has an unexpected number of columns`);
      }
      const reading = normalizeRow(row, columns, deviceId, lineNumber);
      operations.push(makeUpsert(reading));
      recordsRead += 1;

      if (operations.length >= BATCH_SIZE) await flush();
    }
    await flush();

    console.log(
      JSON.stringify(
        {
          csvPath,
          deviceId,
          dryRun,
          recordsRead,
          inserted: dryRun ? null : inserted,
          updated: dryRun ? null : updated,
        },
        null,
        2,
      ),
    );
  } finally {
    if (client) await client.close();
  }
}

main().catch((error) => {
  console.error("CSV seed failed:", error);
  process.exitCode = 1;
});
