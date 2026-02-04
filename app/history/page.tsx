"use client"

import { useState, useEffect, useCallback } from "react"
import { Download } from "lucide-react"
import { DashboardSidebar } from "@/app/ui/dashboard/dashboard-sidebar"
import { DashboardHeader } from "@/app/ui/dashboard/dashboard-header"
import { MobileNav } from "@/app/ui/dashboard/mobile.nav"
import { SensorHistoryChart } from "@/app/ui/dashboard/sensor-history-chart"
import { SensorDataTable } from "@/app/ui/dashboard/sensor-data-table"
import { Button } from "@/component/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/component/card"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/component/select"

type TimeRange = "1d" | "1w" | "1m"
type SensorType = "all" | "temperature" | "pressure" | "gasVolume" | "methane"

// Generate mock sensor data
function generateSensorData(timeRange: TimeRange) {
  const now = new Date()
  const points = timeRange === "1d" ? 24 : timeRange === "1w" ? 7 : 30
  const data = []

  for (let i = points - 1; i >= 0; i--) {
    const date = new Date(now)
    if (timeRange === "1d") {
      date.setHours(date.getHours() - i)
    } else {
      date.setDate(date.getDate() - i)
    }

    const baseTemp = 35 + Math.random() * 5
    const basePressure = 1.2 + Math.random() * 0.3
    const baseGas = 15 + Math.random() * 8
    const baseMethane = 55 + Math.random() * 10

    data.push({
      time: timeRange === "1d" 
        ? date.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })
        : date.toLocaleDateString("id-ID", { day: "2-digit", month: "short" }),
      temperature: Number(baseTemp.toFixed(1)),
      pressure: Number(basePressure.toFixed(2)),
      gasVolume: Number(baseGas.toFixed(1)),
      methane: Number(baseMethane.toFixed(1)),
    })
  }
  return data
}

// Generate table data
function generateTableData(count: number = 20) {
  const data = []
  const now = new Date()

  for (let i = 0; i < count; i++) {
    const date = new Date(now)
    date.setMinutes(date.getMinutes() - i * 30)

    const temp = 35 + Math.random() * 5
    const pressure = 1.2 + Math.random() * 0.3
    const gas = 15 + Math.random() * 8
    const methane = 55 + Math.random() * 10

    let status: "normal" | "warning" | "critical" = "normal"
    if (temp > 39 || pressure > 1.4) status = "warning"
    if (temp > 42 || pressure > 1.5) status = "critical"

    data.push({
      id: `reading-${i}`,
      timestamp: date.toLocaleString("id-ID", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      }),
      temperature: Number(temp.toFixed(1)),
      pressure: Number(pressure.toFixed(2)),
      gasVolume: Number(gas.toFixed(1)),
      methane: Number(methane.toFixed(1)),
      status,
    })
  }
  return data
}

const sensorLabels: Record<SensorType, string> = {
  all: "Semua Sensor",
  temperature: "Suhu",
  pressure: "Tekanan",
  gasVolume: "Volume Gas",
  methane: "Metana",
}

export default function HistoryPage() {
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [timeRange, setTimeRange] = useState<TimeRange>("1d")
  const [sensorType, setSensorType] = useState<SensorType>("all")
  const [historyData, setHistoryData] = useState(generateSensorData("1d"))
  const [tableData, setTableData] = useState(generateTableData(20))

  const refreshData = useCallback(() => {
    setHistoryData(generateSensorData(timeRange))
    setTableData(generateTableData(20))
  }, [timeRange])

  useEffect(() => {
    setHistoryData(generateSensorData(timeRange))
    setTableData(generateTableData(timeRange === "1d" ? 20 : timeRange === "1w" ? 50 : 100))
  }, [timeRange])

  const handleExport = () => {
    // Create CSV content
    const headers = ["Waktu", "Suhu (°C)", "Tekanan (bar)", "Volume Gas (m³/h)", "Metana (%)", "Status"]
    const rows = tableData.map((row) => [
      row.timestamp,
      row.temperature,
      row.pressure,
      row.gasVolume,
      row.methane,
      row.status,
    ])
    const csvContent = [headers, ...rows].map((row) => row.join(",")).join("\n")

    // Download
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" })
    const link = document.createElement("a")
    link.href = URL.createObjectURL(blob)
    link.download = `biodigester-data-${timeRange}.csv`
    link.click()
  }

  const getStatistics = () => {
    const temps = historyData.map((d) => d.temperature)
    const pressures = historyData.map((d) => d.pressure)
    const gases = historyData.map((d) => d.gasVolume)
    const methanes = historyData.map((d) => d.methane)

    return {
      temperature: {
        avg: (temps.reduce((a, b) => a + b, 0) / temps.length).toFixed(1),
        min: Math.min(...temps).toFixed(1),
        max: Math.max(...temps).toFixed(1),
      },
      pressure: {
        avg: (pressures.reduce((a, b) => a + b, 0) / pressures.length).toFixed(2),
        min: Math.min(...pressures).toFixed(2),
        max: Math.max(...pressures).toFixed(2),
      },
      gasVolume: {
        avg: (gases.reduce((a, b) => a + b, 0) / gases.length).toFixed(1),
        min: Math.min(...gases).toFixed(1),
        max: Math.max(...gases).toFixed(1),
      },
      methane: {
        avg: (methanes.reduce((a, b) => a + b, 0) / methanes.length).toFixed(1),
        min: Math.min(...methanes).toFixed(1),
        max: Math.max(...methanes).toFixed(1),
      },
    }
  }

  const stats = getStatistics()

  const showChart = (type: SensorType) =>
    sensorType === "all" || sensorType === type

  return (
    <div className="min-h-screen bg-background">
      <DashboardSidebar />
      <MobileNav open={mobileNavOpen} onOpenChange={setMobileNavOpen} />

      <div className="lg:pl-64">
        <DashboardHeader
          title="Data Historis"
          subtitle="Analisis data sensor dari waktu ke waktu"
          showTimeFilter
          timeRange={timeRange}
          onTimeRangeChange={setTimeRange}
          onRefresh={refreshData}
          onMenuClick={() => setMobileNavOpen(true)}
        />

        <main className="p-4 lg:p-6 space-y-6">
          {/* Filter and Export */}
          <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
            <div className="flex items-center gap-3">
              <span className="text-sm text-muted-foreground">Filter Sensor:</span>
              <Select value={sensorType} onValueChange={(v) => setSensorType(v as SensorType)}>
                <SelectTrigger className="w-[180px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(sensorLabels).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button onClick={handleExport} variant="outline" className="gap-2 bg-transparent">
              <Download className="h-4 w-4" />
              Export CSV
            </Button>
          </div>

          {/* Statistics Cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {showChart("temperature") && (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">
                    Statistik Suhu
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-1">
                  <div className="flex justify-between">
                    <span className="text-xs text-muted-foreground">Rata-rata</span>
                    <span className="text-sm font-medium">{stats.temperature.avg}°C</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-xs text-muted-foreground">Min</span>
                    <span className="text-sm font-medium">{stats.temperature.min}°C</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-xs text-muted-foreground">Max</span>
                    <span className="text-sm font-medium">{stats.temperature.max}°C</span>
                  </div>
                </CardContent>
              </Card>
            )}
            {showChart("pressure") && (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">
                    Statistik Tekanan
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-1">
                  <div className="flex justify-between">
                    <span className="text-xs text-muted-foreground">Rata-rata</span>
                    <span className="text-sm font-medium">{stats.pressure.avg} bar</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-xs text-muted-foreground">Min</span>
                    <span className="text-sm font-medium">{stats.pressure.min} bar</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-xs text-muted-foreground">Max</span>
                    <span className="text-sm font-medium">{stats.pressure.max} bar</span>
                  </div>
                </CardContent>
              </Card>
            )}
            {showChart("gasVolume") && (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">
                    Statistik Volume Gas
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-1">
                  <div className="flex justify-between">
                    <span className="text-xs text-muted-foreground">Rata-rata</span>
                    <span className="text-sm font-medium">{stats.gasVolume.avg} m³/h</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-xs text-muted-foreground">Min</span>
                    <span className="text-sm font-medium">{stats.gasVolume.min} m³/h</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-xs text-muted-foreground">Max</span>
                    <span className="text-sm font-medium">{stats.gasVolume.max} m³/h</span>
                  </div>
                </CardContent>
              </Card>
            )}
            {showChart("methane") && (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">
                    Statistik Metana
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-1">
                  <div className="flex justify-between">
                    <span className="text-xs text-muted-foreground">Rata-rata</span>
                    <span className="text-sm font-medium">{stats.methane.avg}%</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-xs text-muted-foreground">Min</span>
                    <span className="text-sm font-medium">{stats.methane.min}%</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-xs text-muted-foreground">Max</span>
                    <span className="text-sm font-medium">{stats.methane.max}%</span>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>

          {/* Charts */}
          <div className="grid gap-4 md:grid-cols-2">
            {showChart("temperature") && (
              <SensorHistoryChart
                title="Riwayat Suhu"
                data={historyData.map((d) => ({ time: d.time, value: d.temperature }))}
                unit="°C"
                color="#4ade80"
                gradientId="temperature-gradient-history"
              />
            )}
            {showChart("pressure") && (
              <SensorHistoryChart
                title="Riwayat Tekanan"
                data={historyData.map((d) => ({ time: d.time, value: d.pressure }))}
                unit="bar"
                color="#60a5fa"
                gradientId="pressure-gradient-history"
              />
            )}
            {showChart("gasVolume") && (
              <SensorHistoryChart
                title="Riwayat Volume Gas"
                data={historyData.map((d) => ({ time: d.time, value: d.gasVolume }))}
                unit="m³/h"
                color="#facc15"
                gradientId="gas-gradient-history"
              />
            )}
            {showChart("methane") && (
              <SensorHistoryChart
                title="Riwayat Metana"
                data={historyData.map((d) => ({ time: d.time, value: d.methane }))}
                unit="%"
                color="#f472b6"
                gradientId="methane-gradient-history"
              />
            )}
          </div>

          {/* Data Table */}
          <SensorDataTable data={tableData} />
        </main>
      </div>
    </div>
  )
}
