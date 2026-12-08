"use client";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/component/table";
import { Card, CardContent, CardHeader, CardTitle } from "@/component/card";

export interface SensorTableReading {
  id: string;
  timestamp: string;
  tempC: number | null;
  pressureKpa: number | null;
  mq135Ppm: number | null;
  mq4Ppm: number | null;
  flowRateAvgLMin: number | null;
  flowVolumeIntervalL: number | null;
  flowVolumeTotalL: number | null;
}

interface SensorDataTableProps {
  data: SensorTableReading[];
}

function formatValue(value: number | null, digits = 2) {
  return value === null ? "—" : value.toLocaleString("id-ID", {
    maximumFractionDigits: digits,
  });
}

export function SensorDataTable({ data }: SensorDataTableProps) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-medium">
          Riwayat Pembacaan Sensor
        </CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        {data.length === 0 ? (
          <p className="px-6 pb-6 text-sm text-muted-foreground">
            Belum ada data pada rentang ini.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="border-border hover:bg-transparent">
                  <TableHead>Waktu (WITA)</TableHead>
                  <TableHead className="text-right">Suhu (°C)</TableHead>
                  <TableHead className="text-right">Tekanan (kPa)</TableHead>
                  <TableHead className="text-right">MQ-135 (ppm)</TableHead>
                  <TableHead className="text-right">MQ-4 (ppm)</TableHead>
                  <TableHead className="text-right">Aliran (L/min)</TableHead>
                  <TableHead className="text-right">Volume (L)</TableHead>
                  <TableHead className="text-right">Total (L)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.map((reading) => (
                  <TableRow key={reading.id} className="border-border">
                    <TableCell className="whitespace-nowrap font-medium">
                      {reading.timestamp}
                    </TableCell>
                    <TableCell className="text-right">{formatValue(reading.tempC)}</TableCell>
                    <TableCell className="text-right">{formatValue(reading.pressureKpa)}</TableCell>
                    <TableCell className="text-right">{formatValue(reading.mq135Ppm)}</TableCell>
                    <TableCell className="text-right">{formatValue(reading.mq4Ppm)}</TableCell>
                    <TableCell className="text-right">{formatValue(reading.flowRateAvgLMin)}</TableCell>
                    <TableCell className="text-right">{formatValue(reading.flowVolumeIntervalL)}</TableCell>
                    <TableCell className="text-right">{formatValue(reading.flowVolumeTotalL)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
