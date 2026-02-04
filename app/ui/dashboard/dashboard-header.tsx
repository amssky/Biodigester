"use client"

import { Bell, Menu, RefreshCw } from "lucide-react"
import { Button } from "@/component/button"
import { Badge } from "@/component/badge"
import { TimeRangeFilter } from "./time-range-filter"

type TimeRange = "1d" | "1w" | "1m"

interface DashboardHeaderProps {
  title: string
  subtitle?: string
  showTimeFilter?: boolean
  timeRange?: TimeRange
  onTimeRangeChange?: (value: TimeRange) => void
  onRefresh?: () => void
  onMenuClick?: () => void
}

export function DashboardHeader({
  title,
  subtitle,
  showTimeFilter = false,
  timeRange = "1d",
  onTimeRangeChange,
  onRefresh,
  onMenuClick,
}: DashboardHeaderProps) {
  return (
    <header className="sticky top-0 z-10 flex h-16 items-center justify-between gap-4 border-b border-border bg-background/95 backdrop-blur px-4 lg:px-6">
      <div className="flex items-center gap-4">
        <Button 
          variant="ghost" 
          size="icon" 
          className="lg:hidden"
          onClick={onMenuClick}
        >
          <Menu className="h-5 w-5" />
          <span className="sr-only">Toggle menu</span>
        </Button>
        <div>
          <h1 className="text-lg font-semibold">{title}</h1>
          {subtitle && (
            <p className="text-sm text-muted-foreground">{subtitle}</p>
          )}
        </div>
      </div>
      <div className="flex items-center gap-3">
        {showTimeFilter && onTimeRangeChange && (
          <TimeRangeFilter value={timeRange} onChange={onTimeRangeChange} />
        )}
        {onRefresh && (
          <Button variant="outline" size="icon" onClick={onRefresh}>
            <RefreshCw className="h-4 w-4" />
            <span className="sr-only">Refresh data</span>
          </Button>
        )}
        <Button variant="outline" size="icon" className="relative bg-transparent">
          <Bell className="h-4 w-4" />
          <Badge className="absolute -top-1 -right-1 h-4 w-4 p-0 flex items-center justify-center text-[10px]">
            2
          </Badge>
          <span className="sr-only">Notifications</span>
        </Button>
      </div>
    </header>
  )
}
