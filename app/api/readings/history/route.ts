import { NextResponse } from "next/server";
import { getSensorReadings } from "@/lib/mongodb";
import {
  getConfiguredDeviceId,
  parseDateParameter,
  parseCursorParameter,
  parseLimitParameter,
  RequestValidationError,
} from "@/lib/sensor-reading";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_RANGE_MS = 31 * 24 * 60 * 60 * 1_000;
const MAX_LIMIT = 1_000;

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const from = parseDateParameter(url.searchParams.get("from"), "from");
    const to = parseDateParameter(url.searchParams.get("to"), "to");
    const limit = parseLimitParameter(
      url.searchParams.get("limit"),
      500,
      MAX_LIMIT,
    );
    const before = parseCursorParameter(url.searchParams.get("before"));

    if (from > to) {
      throw new RequestValidationError(
        '"from" must be earlier than or equal to "to"',
      );
    }
    if (to.getTime() - from.getTime() > MAX_RANGE_MS) {
      throw new RequestValidationError("Date range cannot exceed 31 days");
    }

    const timeRange: {
      $gte: number;
      $lte: number;
      $lt?: number;
    } = {
      $gte: from.getTime() / 1_000,
      $lte: to.getTime() / 1_000,
    };
    if (before !== undefined) timeRange.$lt = before;

    const readings = await getSensorReadings();
    const result = await readings
      .find({
        deviceId: getConfiguredDeviceId(),
        eventTimestampEpoch: timeRange,
      })
      .sort({ eventTimestampEpoch: -1 })
      .limit(limit + 1)
      .toArray();
    const hasMore = result.length > limit;
    const page = result.slice(0, limit).reverse();

    return NextResponse.json(
      {
        readings: page,
        hasMore,
        nextBefore:
          hasMore && page.length > 0 ? page[0].eventTimestampEpoch : null,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to fetch history";
    if (!(error instanceof RequestValidationError)) {
      console.error("History API failed:", error);
    }
    return NextResponse.json(
      { error: message },
      { status: error instanceof RequestValidationError ? 400 : 500 },
    );
  }
}
