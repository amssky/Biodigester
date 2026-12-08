import { NextResponse } from "next/server";
import { getConfiguredDeviceId } from "@/lib/sensor-reading";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const deviceId = getConfiguredDeviceId();
    return NextResponse.json(
      {
        brokerUrl: "wss://mqtt.flespi.io:443",
        deviceId,
        topic: `flespi/message/gw/devices/${deviceId}`,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "MQTT configuration is missing";
    console.error("MQTT config API failed:", error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
