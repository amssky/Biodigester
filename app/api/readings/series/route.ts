import { NextResponse } from "next/server";
import type {
  HistoryStatistics,
  ReadingHistoryPoint,
} from "@/lib/readings-client";
import { getSeriesIntervalSeconds } from "@/lib/readings-client";
import { getSensorReadings } from "@/lib/mongodb";
import {
  getConfiguredDeviceId,
  parseDateParameter,
  RequestValidationError,
} from "@/lib/sensor-reading";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_RANGE_MS = 32 * 24 * 60 * 60 * 1_000;

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const from = parseDateParameter(url.searchParams.get("from"), "from");
    const to = parseDateParameter(url.searchParams.get("to"), "to");
    const requestedRange = url.searchParams.get("timeRange") ?? "1d";
    if (
      requestedRange !== "1d" &&
      requestedRange !== "1w" &&
      requestedRange !== "1m"
    ) {
      throw new RequestValidationError(
        'Query parameter "timeRange" must be one of "1d", "1w", or "1m"',
      );
    }
    const intervalSeconds = getSeriesIntervalSeconds(requestedRange);

    if (from > to) {
      throw new RequestValidationError(
        '"from" must be earlier than or equal to "to"',
      );
    }
    if (to.getTime() - from.getTime() > MAX_RANGE_MS) {
      throw new RequestValidationError("Date range cannot exceed 31 days");
    }

    const fromEpoch = from.getTime() / 1_000;
    const toEpoch = to.getTime() / 1_000;
    const readings = await getSensorReadings();
    const [result] = await readings
      .aggregate<{
        points: ReadingHistoryPoint[];
        statistics: HistoryStatistics[];
      }>([
        {
          $match: {
            deviceId: getConfiguredDeviceId(),
            eventTimestampEpoch: { $gte: fromEpoch, $lte: toEpoch },
          },
        },
        {
          $facet: {
            points: [
              {
                $set: {
                  bucketEpoch: {
                    $multiply: [
                      {
                        $floor: {
                          $divide: [
                            "$eventTimestampEpoch",
                            intervalSeconds,
                          ],
                        },
                      },
                      intervalSeconds,
                    ],
                  },
                },
              },
              {
                $group: {
                  _id: "$bucketEpoch",
                  sampleCount: { $sum: 1 },
                  tempC: { $avg: "$sensors.tempC" },
                  pressureKpa: { $avg: "$sensors.pressureKpa" },
                  mq135Ppm: { $avg: "$sensors.mq135Ppm" },
                  mq4Ppm: { $avg: "$sensors.mq4Ppm" },
                  flowRateAvgLMin: { $avg: "$sensors.flowRateAvgLMin" },
                  flowVolumeIntervalL: {
                    $sum: "$sensors.flowVolumeIntervalL",
                  },
                  flowVolumeTotalL: { $max: "$sensors.flowVolumeTotalL" },
                  flowPulsesInterval: { $avg: "$sensors.flowPulsesInterval" },
                },
              },
              { $sort: { _id: 1 as const } },
              {
                $project: {
                  _id: 0,
                  timestamp: "$_id",
                  sampleCount: 1,
                  sensors: {
                    tempC: "$tempC",
                    pressureKpa: "$pressureKpa",
                    mq135Ppm: "$mq135Ppm",
                    mq4Ppm: "$mq4Ppm",
                    flowRateAvgLMin: "$flowRateAvgLMin",
                    flowVolumeIntervalL: "$flowVolumeIntervalL",
                    flowVolumeTotalL: "$flowVolumeTotalL",
                    flowPulsesInterval: "$flowPulsesInterval",
                  },
                },
              },
            ],
            statistics: [
              {
                $group: {
                  _id: null,
                  count: { $sum: 1 },
                  tempCAvg: { $avg: "$sensors.tempC" },
                  tempCMin: { $min: "$sensors.tempC" },
                  tempCMax: { $max: "$sensors.tempC" },
                  pressureKpaAvg: { $avg: "$sensors.pressureKpa" },
                  pressureKpaMin: { $min: "$sensors.pressureKpa" },
                  pressureKpaMax: { $max: "$sensors.pressureKpa" },
                  mq135PpmAvg: { $avg: "$sensors.mq135Ppm" },
                  mq135PpmMin: { $min: "$sensors.mq135Ppm" },
                  mq135PpmMax: { $max: "$sensors.mq135Ppm" },
                  mq4PpmAvg: { $avg: "$sensors.mq4Ppm" },
                  mq4PpmMin: { $min: "$sensors.mq4Ppm" },
                  mq4PpmMax: { $max: "$sensors.mq4Ppm" },
                  flowRateAvgLMinAvg: {
                    $avg: "$sensors.flowRateAvgLMin",
                  },
                  flowRateAvgLMinMin: {
                    $min: "$sensors.flowRateAvgLMin",
                  },
                  flowRateAvgLMinMax: {
                    $max: "$sensors.flowRateAvgLMin",
                  },
                  flowVolumeIntervalLAvg: {
                    $avg: "$sensors.flowVolumeIntervalL",
                  },
                  flowVolumeIntervalLMin: {
                    $min: "$sensors.flowVolumeIntervalL",
                  },
                  flowVolumeIntervalLMax: {
                    $max: "$sensors.flowVolumeIntervalL",
                  },
                  flowVolumeTotalLAvg: {
                    $avg: "$sensors.flowVolumeTotalL",
                  },
                  flowVolumeTotalLMin: {
                    $min: "$sensors.flowVolumeTotalL",
                  },
                  flowVolumeTotalLMax: {
                    $max: "$sensors.flowVolumeTotalL",
                  },
                },
              },
              {
                $project: {
                  _id: 0,
                  count: 1,
                  tempC: {
                    avg: "$tempCAvg",
                    min: "$tempCMin",
                    max: "$tempCMax",
                  },
                  pressureKpa: {
                    avg: "$pressureKpaAvg",
                    min: "$pressureKpaMin",
                    max: "$pressureKpaMax",
                  },
                  mq135Ppm: {
                    avg: "$mq135PpmAvg",
                    min: "$mq135PpmMin",
                    max: "$mq135PpmMax",
                  },
                  mq4Ppm: {
                    avg: "$mq4PpmAvg",
                    min: "$mq4PpmMin",
                    max: "$mq4PpmMax",
                  },
                  flowRateAvgLMin: {
                    avg: "$flowRateAvgLMinAvg",
                    min: "$flowRateAvgLMinMin",
                    max: "$flowRateAvgLMinMax",
                  },
                  flowVolumeIntervalL: {
                    avg: "$flowVolumeIntervalLAvg",
                    min: "$flowVolumeIntervalLMin",
                    max: "$flowVolumeIntervalLMax",
                  },
                  flowVolumeTotalL: {
                    avg: "$flowVolumeTotalLAvg",
                    min: "$flowVolumeTotalLMin",
                    max: "$flowVolumeTotalLMax",
                  },
                },
              },
            ],
          },
        },
      ])
      .toArray();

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

    return NextResponse.json(
      {
        points: result?.points ?? [],
        statistics: result?.statistics[0] ?? emptyStatistics,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to fetch sensor series";
    if (!(error instanceof RequestValidationError)) {
      console.error("Sensor series API failed:", error);
    }
    return NextResponse.json(
      { error: message },
      { status: error instanceof RequestValidationError ? 400 : 500 },
    );
  }
}
