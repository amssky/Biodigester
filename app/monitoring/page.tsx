"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import mqtt, { type MqttClient } from "mqtt";
import { Flame, Gauge, Thermometer, Wind } from "lucide-react";
import { DashboardHeader } from "@/app/ui/dashboard/dashboard-header";
import { DashboardSidebar } from "@/app/ui/dashboard/dashboard-sidebar";
import { MobileNav } from "@/app/ui/dashboard/mobile.nav";
import { SensorCard } from "@/app/ui/dashboard/sensor-card";
import { SensorHistoryChart } from "@/app/ui/dashboard/sensor-history-chart";
import { Button } from "@/component/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/component/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/component/select";
import {
  cacheLiveReading,
  getCachedLiveReadings,
  type LiveReading,
} from "@/lib/live-readings-cache";
import {
  formatChartTime,
  formatChartTooltipTime,
  formatReadingTime,
} from "@/lib/readings-client";

type LiveSensorKey = Exclude<keyof LiveReading, "timestamp">;
type ConnectionState = "disconnected" | "connecting" | "connected" | "reconnecting";

const MQTT_BROKER = "wss://mqtt.flespi.io:443";
const MQTT_TOPIC = "flespi/message/gw/channels/1479173/+";
const MQTT_TOKEN = "y0RFHf5B661oS8vqPJaUG2khDHR0rpeSunZgxdl5kfvx6xEuMEjJGNAl8HyDCXqD"; // Isi token Flespi read-only di sini.

const liveSensorDefinitions: Record<
  LiveSensorKey,
  { label: string; unit: string; color: string }
> = {
  tempC: { label: "Suhu", unit: "°C", color: "#4ade80" },
  pressureKpa: { label: "Tekanan", unit: "kPa", color: "#60a5fa" },
  mq135Ppm: { label: "MQ-135", unit: "ppm", color: "#f472b6" },
  mq4Ppm: { label: "MQ-4", unit: "ppm", color: "#c084fc" },
  flowRateAvgLMin: { label: "Laju aliran", unit: "L/min", color: "#facc15" },
  flowVolumeIntervalL: {
    label: "Volume interval",
    unit: "L",
    color: "#fb923c",
  },
  flowVolumeTotalL: { label: "Volume total", unit: "L", color: "#f97316" },
  flowPulsesInterval: {
    label: "Pulsa interval",
    unit: "pulsa",
    color: "#38bdf8",
  },
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function optionalSensorValue(
  payload: Record<string, unknown>,
  key: string,
): number | null {
  const value = payload[key];
  if (value === undefined || value === null) return null;
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`Field "${key}" bukan angka yang valid`);
  }
  return value;
}

function normalizeLiveMessage(payload: unknown): LiveReading {
  if (!isRecord(payload)) throw new Error("Payload MQTT harus berupa object JSON");
  const timestamp = payload["time.Recorded"];
  const timestampValid = payload["valid.Recorded"] === true;
  const sourceTimestamp = payload.timestamp;

  let timestampSeconds: number | null = null;
  if (timestampValid && typeof timestamp === "string") {
    const parsedDate = new Date(timestamp);
    if (Number.isFinite(parsedDate.getTime())) {
      timestampSeconds = parsedDate.getTime() / 1_000;
    }
  }
  if (timestampSeconds === null) {
    const serverTimestamp = payload["server.timestamp"];
    if (
      typeof sourceTimestamp === "number" &&
      Number.isFinite(sourceTimestamp)
    ) {
      timestampSeconds = sourceTimestamp;
    } else if (
      typeof serverTimestamp === "number" &&
      Number.isFinite(serverTimestamp)
    ) {
      timestampSeconds = serverTimestamp;
    }
  }
  if (timestampSeconds === null) {
    throw new Error("Pesan tidak memiliki timestamp yang valid");
  }

  return {
    timestamp: timestampSeconds,
    tempC: optionalSensorValue(payload, "sensors.temp_c"),
    pressureKpa: optionalSensorValue(payload, "sensors.press_kpa"),
    mq135Ppm: optionalSensorValue(payload, "sensors.mq135_ppm"),
    mq4Ppm: optionalSensorValue(payload, "sensors.mq4_ppm"),
    flowRateAvgLMin: optionalSensorValue(
      payload,
      "sensors.flow_rate_avg_l_min",
    ),
    flowVolumeIntervalL: optionalSensorValue(
      payload,
      "sensors.flow_volume_interval_l",
    ),
    flowVolumeTotalL: optionalSensorValue(
      payload,
      "sensors.flow_volume_total_l",
    ),
    flowPulsesInterval: optionalSensorValue(
      payload,
      "sensors.flow_pulses_interval",
    ),
  };
}

function formatValue(value: number | null, unit: string) {
  return value === null
    ? "—"
    : `${value.toLocaleString("id-ID", { maximumFractionDigits: 2 })} ${unit}`;
}

export default function MonitoringPage() {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [connectionState, setConnectionState] =
    useState<ConnectionState>("disconnected");
  const [reading, setReading] = useState<LiveReading | null>(null);
  const [recentReadings, setRecentReadings] = useState<LiveReading[]>([]);
  const [chartSensor, setChartSensor] = useState<LiveSensorKey>("tempC");
  const [lastMessageAt, setLastMessageAt] = useState<number | null>(null);
  const [clock, setClock] = useState(Date.now());
  const [messageError, setMessageError] = useState("");
  const [connectionError, setConnectionError] = useState("");
  const clientRef = useRef<MqttClient | null>(null);
  const recentReadingsRef = useRef<LiveReading[]>([]);
  const latestReadingRef = useRef<LiveReading | null>(null);
  const latestMessageAtRef = useRef<number | null>(null);
  const pendingRenderRef = useRef(false);
  const pendingConsoleRowsRef = useRef<Record<string, unknown>[]>([]);
  const hasReceivedMessage = lastMessageAt !== null;

  useEffect(() => {
    const cached = getCachedLiveReadings(MQTT_TOPIC);
    if (!cached) return;
    latestReadingRef.current = cached.reading;
    recentReadingsRef.current = cached.recentReadings;
    latestMessageAtRef.current = cached.lastMessageAt;
    setReading(cached.reading);
    setRecentReadings(cached.recentReadings);
    setLastMessageAt(cached.lastMessageAt);
  }, []);

  useEffect(() => () => {
    clientRef.current?.end(true);
    clientRef.current = null;
  }, []);

  function disconnect() {
    clientRef.current?.end(true);
    clientRef.current = null;
    setConnectionState("disconnected");
  }

  useEffect(() => {
    if (!hasReceivedMessage) return;
    const interval = setInterval(() => setClock(Date.now()), 1_000);
    return () => clearInterval(interval);
  }, [hasReceivedMessage]);

  useEffect(() => {
    const interval = setInterval(() => {
      if (!pendingRenderRef.current) return;
      pendingRenderRef.current = false;
      if (latestReadingRef.current) setReading(latestReadingRef.current);
      setRecentReadings([...recentReadingsRef.current]);
      setLastMessageAt(latestMessageAtRef.current);
    }, 100);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!reading || pendingConsoleRowsRef.current.length === 0) return;
    const displayedAtUnix = (Date.now() / 1_000).toFixed(6);
    const rows = pendingConsoleRowsRef.current.splice(0).map((row) => ({
      ...row,
      "web.displayedAt": displayedAtUnix,
    }));
    console.table(rows);
  }, [reading]);

  const connect = useCallback(() => {
    if (!MQTT_TOKEN.trim()) return;
    setConnectionError("");
    setMessageError("");
    setConnectionState("connecting");
    const client = mqtt.connect(MQTT_BROKER, {
      username: `FlespiToken ${MQTT_TOKEN.trim()}`,
      clientId: `biodi_${Math.random().toString(16).slice(2, 10)}`,
      clean: true,
      reconnectPeriod: 1_000,
    });
    clientRef.current = client;

    client.on("connect", () => {
      setConnectionState("connected");
      client.subscribe(MQTT_TOPIC, (error) => {
        if (error) setConnectionError(`Gagal subscribe: ${error.message}`);
      });
    });
    client.on("reconnect", () => setConnectionState("reconnecting"));
    client.on("message", (_topic, payload) => {
      const receivedAtUnix = (Date.now() / 1_000).toFixed(6);
      try {
        const parsedPayload: unknown = JSON.parse(payload.toString());
        if (!isRecord(parsedPayload)) {
          throw new Error("Payload MQTT harus berupa object JSON");
        }
        const normalized = normalizeLiveMessage(
          parsedPayload,
        );
        pendingConsoleRowsRef.current.push({
          ...parsedPayload,
          "client.receivedAt": receivedAtUnix,
        });
        latestReadingRef.current = normalized;
        latestMessageAtRef.current = Date.now();
        const cached = cacheLiveReading(
          MQTT_TOPIC,
          normalized,
          latestMessageAtRef.current,
        );
        recentReadingsRef.current = cached.recentReadings;
        pendingRenderRef.current = true;
        setMessageError("");
      } catch (error) {
        setMessageError(
          error instanceof Error ? error.message : "Payload MQTT tidak valid",
        );
      }
    });
    client.on("error", (error) => setConnectionError(error.message));
  }, []);

  useEffect(() => {
    if (MQTT_TOKEN.trim()) connect();
  }, [connect]);

  const statusLabel: Record<ConnectionState, string> = {
    disconnected: "Terputus",
    connecting: "Menghubungkan",
    connected: "Terhubung",
    reconnecting: "Mencoba menghubungkan kembali",
  };
  const chartDefinition = liveSensorDefinitions[chartSensor];
  const chartData = recentReadings.map((item) => ({
    timestamp: item.timestamp,
    time: formatChartTime(item.timestamp, "live"),
    tooltipTime: formatChartTooltipTime(item.timestamp),
    value: item[chartSensor],
  }));

  return (
    <div className="min-h-screen bg-background">
      <DashboardSidebar />
      <MobileNav open={mobileNavOpen} onOpenChange={setMobileNavOpen} />
      <div className="lg:pl-64">
        <DashboardHeader
          title="Monitoring"
          subtitle="Pantau kondisi biodigester secara realtime"
          onMenuClick={() => setMobileNavOpen(true)}
        />
        <main className="space-y-6 p-4 lg:p-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Koneksi MQTT browser</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Status: <strong>{statusLabel[connectionState]}</strong>
              </p>
              <p className="break-all text-xs text-muted-foreground">
                Broker: {MQTT_BROKER} · Topic: {MQTT_TOPIC}
              </p>
              {connectionState === "connected" ||
              connectionState === "connecting" ||
              connectionState === "reconnecting" ? (
                <Button type="button" variant="outline" onClick={disconnect}>
                  Putuskan
                </Button>
              ) : (
                <Button
                  type="button"
                  onClick={connect}
                  disabled={!MQTT_TOKEN.trim()}
                >
                  Hubungkan
                </Button>
              )}
            
              {connectionError && (
                <p role="alert" className="text-sm text-destructive">
                  Koneksi: {connectionError}
                </p>
              )}
              {messageError && (
                <p role="alert" className="text-sm text-warning">
                  Pesan: {messageError}
                </p>
              )}
            </CardContent>
          </Card>

          {reading ? (
            <>
              <div className="flex flex-col justify-between gap-2 text-sm text-muted-foreground sm:flex-row sm:items-center">
                <p>
                  Waktu data: {formatReadingTime(reading.timestamp)} WITA
                </p>
                <p>
                  Diterima{" "}
                  {lastMessageAt
                    ? `${Math.max(0, Math.floor((clock - lastMessageAt) / 1_000))} detik lalu`
                    : "—"}
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <SensorCard
                  title="Suhu"
                  value={reading.tempC}
                  unit="°C"
                  icon={<Thermometer className="h-4 w-4" />}
                />
                <SensorCard
                  title="Tekanan"
                  value={reading.pressureKpa}
                  unit="kPa"
                  icon={<Gauge className="h-4 w-4" />}
                />
                <SensorCard
                  title="Laju Aliran"
                  value={reading.flowRateAvgLMin}
                  unit="L/min"
                  icon={<Wind className="h-4 w-4" />}
                />
                <SensorCard
                  title="MQ-4"
                  value={reading.mq4Ppm}
                  unit="ppm"
                  icon={<Flame className="h-4 w-4" />}
                />
              </div>
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <p className="text-sm font-medium">Grafik realtime</p>
                <label className="flex items-center gap-3 text-sm text-muted-foreground">
                  Sensor:
                  <Select
                    value={chartSensor}
                    onValueChange={(value) =>
                      setChartSensor(value as LiveSensorKey)
                    }
                  >
                    <SelectTrigger className="w-[200px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(liveSensorDefinitions).map(
                        ([value, item]) => (
                          <SelectItem key={value} value={value}>
                            {item.label}
                          </SelectItem>
                        ),
                      )}
                    </SelectContent>
                  </Select>
                </label>
              </div>
              <SensorHistoryChart
                title={`Realtime ${chartDefinition.label} · ${recentReadings.length} sampel terakhir`}
                data={chartData}
                unit={chartDefinition.unit}
                color={chartDefinition.color}
                gradientId={`live-${chartSensor}`}
              />
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Detail batch terakhir</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
                  <p>MQ-135: {formatValue(reading.mq135Ppm, "ppm")}</p>
                  <p>Volume interval: {formatValue(reading.flowVolumeIntervalL, "L")}</p>
                  <p>Volume total: {formatValue(reading.flowVolumeTotalL, "L")}</p>
                  <p>Pulsa interval: {formatValue(reading.flowPulsesInterval, "pulsa")}</p>
                </CardContent>
              </Card>
            </>
          ) : (
            <p className="rounded-md border border-border p-6 text-sm text-muted-foreground">
              Menunggu pesan sensor. Pastikan device mengirim data dan token
              memiliki izin subscribe ke topic {MQTT_TOPIC}.
            </p>
          )}
        </main>
      </div>
    </div>
  );
}
