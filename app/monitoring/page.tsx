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

interface MqttConfig {
  brokerUrl: string;
  deviceId: string;
  topic: string;
}

interface LiveReading {
  timestamp: number;
  tempC: number | null;
  pressureKpa: number | null;
  mq135Ppm: number | null;
  mq4Ppm: number | null;
  flowRateAvgLMin: number | null;
  flowVolumeIntervalL: number | null;
  flowVolumeTotalL: number | null;
  flowPulsesInterval: number | null;
}

type LiveSensorKey = Exclude<keyof LiveReading, "timestamp">;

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

type ConnectionState =
  | "loading"
  | "disconnected"
  | "connecting"
  | "connected"
  | "reconnecting"
  | "error";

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
  const [config, setConfig] = useState<MqttConfig | null>(null);
  const [token, setToken] = useState("");
  const [connectionState, setConnectionState] =
    useState<ConnectionState>("loading");
  const [reading, setReading] = useState<LiveReading | null>(null);
  const [recentReadings, setRecentReadings] = useState<LiveReading[]>([]);
  const [chartSensor, setChartSensor] = useState<LiveSensorKey>("tempC");
  const [lastMessageAt, setLastMessageAt] = useState<number | null>(null);
  const [clock, setClock] = useState(Date.now());
  const [messageError, setMessageError] = useState("");
  const [connectionError, setConnectionError] = useState("");
  const clientRef = useRef<MqttClient | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reconnectAttemptRef = useRef(0);
  const shouldReconnectRef = useRef(false);
  const recentReadingsRef = useRef<LiveReading[]>([]);

  useEffect(() => {
    let active = true;
    fetch("/api/mqtt-config", { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "Konfigurasi MQTT gagal");
        if (active) {
          setConfig(body as MqttConfig);
          setConnectionState("disconnected");
        }
      })
      .catch((error: unknown) => {
        if (!active) return;
        setConnectionError(
          error instanceof Error ? error.message : "Konfigurasi MQTT gagal",
        );
        setConnectionState("error");
      });
    return () => {
      active = false;
    };
  }, []);

  const disconnect = useCallback(() => {
    shouldReconnectRef.current = false;
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    clientRef.current?.end(true);
    clientRef.current = null;
    setToken("");
    setConnectionState("disconnected");
  }, []);

  useEffect(() => disconnect, [disconnect]);

  useEffect(() => {
    if (lastMessageAt === null) return;
    const interval = setInterval(() => setClock(Date.now()), 1_000);
    return () => clearInterval(interval);
  }, [lastMessageAt]);

  const connect = useCallback(() => {
    if (!config || !token.trim()) return;
    shouldReconnectRef.current = true;
    reconnectAttemptRef.current = 0;
    setConnectionError("");
    setMessageError("");
    setConnectionState("connecting");

    const openConnection = () => {
      if (!shouldReconnectRef.current) return;
      const client = mqtt.connect(config.brokerUrl, {
        username: token.trim(),
        clientId: `biodi_${crypto.randomUUID().replaceAll("-", "").slice(0, 20)}`,
        clean: true,
        connectTimeout: 10_000,
        reconnectPeriod: 0,
      });
      clientRef.current = client;

      client.on("connect", () => {
        reconnectAttemptRef.current = 0;
        setConnectionState("connected");
        client.subscribe(config.topic, { qos: 0 }, (error) => {
          if (error) {
            setConnectionError(`Gagal subscribe ke topic: ${error.message}`);
          }
        });
      });

      client.on("message", (_topic, payload) => {
        try {
          const parsed = JSON.parse(payload.toString()) as unknown;
          const normalized = normalizeLiveMessage(parsed);
          setReading(normalized);
          recentReadingsRef.current = [
            ...recentReadingsRef.current,
            normalized,
          ].slice(-60);
          setRecentReadings(recentReadingsRef.current);
          setLastMessageAt(Date.now());
          setMessageError("");
        } catch (error) {
          setMessageError(
            error instanceof Error ? error.message : "Payload MQTT tidak valid",
          );
        }
      });

      client.on("error", (error) => {
        setConnectionError(error.message);
      });

      client.on("close", () => {
        if (!shouldReconnectRef.current || reconnectTimerRef.current) return;
        const delay = Math.min(
          1_000 * 2 ** reconnectAttemptRef.current,
          30_000,
        );
        reconnectAttemptRef.current += 1;
        setConnectionState("reconnecting");
        reconnectTimerRef.current = setTimeout(() => {
          reconnectTimerRef.current = null;
          openConnection();
        }, delay);
      });
    };

    openConnection();
  }, [config, token]);

  const statusLabel: Record<ConnectionState, string> = {
    loading: "Memuat konfigurasi",
    disconnected: "Terputus",
    connecting: "Menghubungkan",
    connected: "Terhubung",
    reconnecting: "Mencoba menghubungkan kembali",
    error: "Kesalahan",
  };
  const chartDefinition = liveSensorDefinitions[chartSensor];
  const chartData = recentReadings.map((item) => ({
    time: new Intl.DateTimeFormat("id-ID", {
      timeZone: "Asia/Makassar",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }).format(new Date(item.timestamp * 1_000)),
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
                {config ? ` · Device ${config.deviceId}` : ""}
              </p>
              <p className="break-all text-xs text-muted-foreground">
                Broker: {config?.brokerUrl ?? "Memuat..."}
                {config ? ` · Topic: ${config.topic}` : ""}
              </p>
              <form
                className="flex flex-col gap-3 sm:flex-row"
                onSubmit={(event) => {
                  event.preventDefault();
                  connect();
                }}
              >
                <input
                  type="password"
                  autoComplete="off"
                  aria-label="Flespi MQTT read-only token"
                  placeholder="Token Flespi read-only untuk subscribe"
                  value={token}
                  onChange={(event) => setToken(event.target.value)}
                  disabled={
                    connectionState === "connected" ||
                    connectionState === "connecting" ||
                    connectionState === "reconnecting"
                  }
                  className="min-w-0 flex-1 rounded-md border border-input bg-background px-3 py-2 text-sm"
                />
                {connectionState === "connected" ||
                connectionState === "connecting" ||
                connectionState === "reconnecting" ? (
                  <Button type="button" variant="outline" onClick={disconnect}>
                    Putuskan
                  </Button>
                ) : (
                  <Button type="submit" disabled={!config || !token.trim()}>
                    Hubungkan
                  </Button>
                )}
              </form>
              <p className="text-xs text-muted-foreground">
                Masukkan token Flespi read-only khusus untuk subscribe realtime.
                Token ini terpisah dari token import dan hanya berada di memori
                tab browser; token tidak disimpan di server atau local storage.
              </p>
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
                  Waktu data:{" "}
                  {new Intl.DateTimeFormat("id-ID", {
                    timeZone: "Asia/Makassar",
                    dateStyle: "medium",
                    timeStyle: "medium",
                  }).format(new Date(reading.timestamp * 1_000))}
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
              memiliki izin subscribe ke topic device tersebut.
            </p>
          )}
        </main>
      </div>
    </div>
  );
}
