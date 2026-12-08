"use client"

import React from "react"

import { Card, CardContent, CardHeader, CardTitle } from "@/component/card"
import { cn } from "@/lib/utils"
import { TrendingUp, TrendingDown, Minus } from "lucide-react"

interface SensorCardProps {
  title: string
  value: number | null
  unit: string
  icon: React.ReactNode
  trend?: "up" | "down" | "stable"
  trendValue?: string
  status?: "normal" | "warning" | "critical"
  min?: number
  max?: number
}

export function SensorCard({
  title,
  value,
  unit,
  icon,
  trend = "stable",
  trendValue,
  status = "normal",
  min,
  max,
}: SensorCardProps) {
  const statusColors = {
    normal: "text-primary",
    warning: "text-warning",
    critical: "text-destructive",
  }

  const statusBgColors = {
    normal: "bg-primary/10",
    warning: "bg-warning/10",
    critical: "bg-destructive/10",
  }

  const TrendIcon = trend === "up" ? TrendingUp : trend === "down" ? TrendingDown : Minus

  return (
    <Card className="relative overflow-hidden">
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">
          {title}
        </CardTitle>
        <div className={cn("rounded-lg p-2", statusBgColors[status])}>
          <div className={statusColors[status]}>{icon}</div>
        </div>
      </CardHeader>
      <CardContent>
        <div className="flex items-baseline gap-2">
          <span className={cn("text-3xl font-bold", statusColors[status])}>
            {value === null
              ? "—"
              : value.toLocaleString("id-ID", { maximumFractionDigits: 2 })}
          </span>
          <span className="text-sm text-muted-foreground">{unit}</span>
        </div>
        
        {trendValue && (
          <div className="mt-2 flex items-center gap-1">
            <TrendIcon className={cn(
              "h-4 w-4",
              trend === "up" ? "text-primary" : trend === "down" ? "text-destructive" : "text-muted-foreground"
            )} />
            <span className={cn(
              "text-xs",
              trend === "up" ? "text-primary" : trend === "down" ? "text-destructive" : "text-muted-foreground"
            )}>
              {trendValue}
            </span>
          </div>
        )}

        {value !== null && min !== undefined && max !== undefined && (
          <div className="mt-3">
            <div className="flex justify-between text-xs text-muted-foreground mb-1">
              <span>Min: {min}</span>
              <span>Max: {max}</span>
            </div>
            <div className="h-1.5 bg-secondary rounded-full overflow-hidden">
              <div 
                className={cn("h-full rounded-full transition-all", statusBgColors[status].replace('/10', ''))}
                style={{ 
                  width: `${Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100))}%` 
                }}
              />
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
