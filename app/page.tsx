"use client"

import { useState, useEffect, useCallback } from "react"
import { Thermometer, Gauge, Wind, Flame } from "lucide-react"
import { DashboardSidebar } from "./ui/dashboard/dashboard-sidebar"
import { DashboardHeader } from "./ui/dashboard/dashboard-header"
import { MobileNav } from "./ui/dashboard/mobile.nav"
import { SensorCard } from "./ui/dashboard/sensor-card"
import { SensorHistoryChart } from "./ui/dashboard/sensor-history-chart"
import { SensorDataTable } from "./ui/dashboard/sensor-data-table"

type TimeRange = "1d" | "1w" | "1m"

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
function generateTableData() {
  const data = []
  const now = new Date()

  for (let i = 0; i < 10; i++) {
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

export default function DashboardPage() {
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [timeRange, setTimeRange] = useState<TimeRange>("1d")
  const [historyData, setHistoryData] = useState(generateSensorData("1d"))
  const [tableData, setTableData] = useState(generateTableData())
  const [currentValues, setCurrentValues] = useState({
    temperature: 37.2,
    pressure: 1.35,
    gasVolume: 18.5,
    methane: 62.3,
  })

  const refreshData = useCallback(() => {
    setHistoryData(generateSensorData(timeRange))
    setTableData(generateTableData())
    setCurrentValues({
      temperature: Number((35 + Math.random() * 5).toFixed(1)),
      pressure: Number((1.2 + Math.random() * 0.3).toFixed(2)),
      gasVolume: Number((15 + Math.random() * 8).toFixed(1)),
      methane: Number((55 + Math.random() * 10).toFixed(1)),
    })
  }, [timeRange])

  useEffect(() => {
    setHistoryData(generateSensorData(timeRange))
  }, [timeRange])

  // Auto refresh every 30 seconds
  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentValues({
        temperature: Number((35 + Math.random() * 5).toFixed(1)),
        pressure: Number((1.2 + Math.random() * 0.3).toFixed(2)),
        gasVolume: Number((15 + Math.random() * 8).toFixed(1)),
        methane: Number((55 + Math.random() * 10).toFixed(1)),
      })
    }, 30000)
    return () => clearInterval(interval)
  }, [])

  const getTemperatureStatus = (value: number) => {
    if (value > 42) return "critical"
    if (value > 39) return "warning"
    return "normal"
  }

  const getPressureStatus = (value: number) => {
    if (value > 1.5) return "critical"
    if (value > 1.4) return "warning"
    return "normal"
  }

  return (
    <div className="min-h-screen bg-background">
      <DashboardSidebar />
      <MobileNav open={mobileNavOpen} onOpenChange={setMobileNavOpen} />

      <div className="lg:pl-64">
        <DashboardHeader
          title="Dashboard"
          subtitle="Monitoring Biodigester Real-time"
          showTimeFilter
          timeRange={timeRange}
          onTimeRangeChange={setTimeRange}
          onRefresh={refreshData}
          onMenuClick={() => setMobileNavOpen(true)}
        />

        <main className="p-4 lg:p-6 space-y-6">
          {/* Sensor Cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <SensorCard
              title="Suhu"
              value={currentValues.temperature}
              unit="°C"
              icon={<Thermometer className="h-4 w-4" />}
              trend="up"
              trendValue="+0.5°C dari 1 jam lalu"
              status={getTemperatureStatus(currentValues.temperature)}
              min={25}
              max={50}
            />
            <SensorCard
              title="Tekanan"
              value={currentValues.pressure}
              unit="bar"
              icon={<Gauge className="h-4 w-4" />}
              trend="stable"
              trendValue="Stabil"
              status={getPressureStatus(currentValues.pressure)}
              min={0.5}
              max={2}
            />
            <SensorCard
              title="Volume Gas"
              value={currentValues.gasVolume}
              unit="m³/h"
              icon={<Wind className="h-4 w-4" />}
              trend="up"
              trendValue="+2.3 m³/h dari kemarin"
              status="normal"
              min={0}
              max={30}
            />
            <SensorCard
              title="Metana (CH₄)"
              value={currentValues.methane}
              unit="%"
              icon={<Flame className="h-4 w-4" />}
              trend="up"
              trendValue="+1.2% dari kemarin"
              status="normal"
              min={40}
              max={75}
            />
          </div>

          {/* Charts Grid */}
          <div className="grid gap-4 md:grid-cols-2">
            <SensorHistoryChart
              title="Riwayat Suhu"
              data={historyData.map((d) => ({ time: d.time, value: d.temperature }))}
              unit="°C"
              color="#4ade80"
              gradientId="temperature-gradient"
            />
            <SensorHistoryChart
              title="Riwayat Tekanan"
              data={historyData.map((d) => ({ time: d.time, value: d.pressure }))}
              unit="bar"
              color="#60a5fa"
              gradientId="pressure-gradient"
            />
            <SensorHistoryChart
              title="Riwayat Volume Gas"
              data={historyData.map((d) => ({ time: d.time, value: d.gasVolume }))}
              unit="m³/h"
              color="#facc15"
              gradientId="gas-gradient"
            />
            <SensorHistoryChart
              title="Riwayat Metana"
              data={historyData.map((d) => ({ time: d.time, value: d.methane }))}
              unit="%"
              color="#f472b6"
              gradientId="methane-gradient"
            />
          </div>

          {/* Data Table */}
          <SensorDataTable data={tableData} />
        </main>
      </div>
    </div>
  )
}
