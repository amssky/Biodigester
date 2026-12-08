import { NextResponse } from "next/server";
import {
  importFlespiMessages,
  ImportAlreadyRunningError,
  ImportRateLimitError,
} from "@/lib/flespi-import";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST() {
  try {
    const result = await importFlespiMessages({ manual: true });
    return NextResponse.json(result, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Flespi import failed";
    if (error instanceof ImportAlreadyRunningError) {
      return NextResponse.json({ error: message }, { status: 409 });
    }
    if (error instanceof ImportRateLimitError) {
      return NextResponse.json(
        { error: message, retryAfterSeconds: error.retryAfterSeconds },
        {
          status: 429,
          headers: {
            "Cache-Control": "no-store",
            "Retry-After": String(error.retryAfterSeconds),
          },
        },
      );
    }
    console.error("Manual Flespi import failed:", error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
