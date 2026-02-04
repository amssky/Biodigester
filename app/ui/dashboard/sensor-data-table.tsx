"use client"

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/component/table"
import { Card, CardContent, CardHeader, CardTitle } from "@/component/card"
import { Badge } from "@/component/badge"

interface SensorReading {
  id: string
  timestamp: string
  temperature: number
  pressure: number
  gasVolume: number
  methane: number
  status: "normal" | "warning" | "critical"
}

interface SensorDataTableProps {
  data: SensorReading[]
}

export function SensorDataTable({ data }: SensorDataTableProps) {
  const getStatusBadge = (status: SensorReading["status"]) => {
    const variants = {
      normal: "bg-primary/20 text-primary border-primary/30",
      warning: "bg-warning/20 text-warning border-warning/30",
      critical: "bg-destructive/20 text-destructive border-destructive/30",
    }
    const labels = {
      normal: "Normal",
      warning: "Peringatan",
      critical: "Kritis",
    }
    return (
      <Badge variant="outline" className={variants[status]}>
        {labels[status]}
      </Badge>
    )
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-medium">
          Riwayat Pembacaan Sensor
        </CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="border-border hover:bg-transparent">
                <TableHead className="text-muted-foreground">Waktu</TableHead>
                <TableHead className="text-muted-foreground text-right">Suhu</TableHead>
                <TableHead className="text-muted-foreground text-right">Tekanan</TableHead>
                <TableHead className="text-muted-foreground text-right">Volume Gas</TableHead>
                <TableHead className="text-muted-foreground text-right">Metana</TableHead>
                <TableHead className="text-muted-foreground text-center">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.map((reading) => (
                <TableRow key={reading.id} className="border-border">
                  <TableCell className="font-medium">{reading.timestamp}</TableCell>
                  <TableCell className="text-right">{reading.temperature}°C</TableCell>
                  <TableCell className="text-right">{reading.pressure} bar</TableCell>
                  <TableCell className="text-right">{reading.gasVolume} m³/h</TableCell>
                  <TableCell className="text-right">{reading.methane}%</TableCell>
                  <TableCell className="text-center">{getStatusBadge(reading.status)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  )
}
