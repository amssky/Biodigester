import { NextResponse } from "next/server";
import { hasValidBearerToken } from "@/lib/import-authorization";
import {
  importFlespiMessages,
  ImportAlreadyRunningError,
} from "@/lib/flespi-import";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: Request) {
  if (!hasValidBearerToken(request, process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const result = await importFlespiMessages();
    return NextResponse.json(result);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Scheduled Flespi import failed";
    if (error instanceof ImportAlreadyRunningError) {
      return NextResponse.json({ error: message }, { status: 409 });
    }
    console.error("Scheduled Flespi import failed:", error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
