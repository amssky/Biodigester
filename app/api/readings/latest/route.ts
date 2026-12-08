import { NextResponse } from "next/server";
import { getSensorReadings } from "@/lib/mongodb";
import {
  getConfiguredDeviceId,
  parseLimitParameter,
  RequestValidationError,
} from "@/lib/sensor-reading";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const limit = parseLimitParameter(url.searchParams.get("limit"), 24, 100);
    const readings = await getSensorReadings();
    const result = await readings
      .find({ deviceId: getConfiguredDeviceId() })
      .sort({ eventTimestampEpoch: -1 })
      .limit(limit)
      .toArray();

    return NextResponse.json(
      { readings: result.reverse() },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to fetch latest readings";
    if (!(error instanceof RequestValidationError)) {
      console.error("Latest readings API failed:", error);
    }
    return NextResponse.json(
      { error: message },
      { status: error instanceof RequestValidationError ? 400 : 500 },
    );
  }
}
