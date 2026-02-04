"use client"

import { Button } from "@/component/button"
import { cn } from "@/lib/utils"

type TimeRange = "1d" | "1w" | "1m"

interface TimeRangeFilterProps {
  value: TimeRange
  onChange: (value: TimeRange) => void
}

const timeRangeLabels: Record<TimeRange, string> = {
  "1d": "1 Hari",
  "1w": "1 Minggu",
  "1m": "1 Bulan",
}

export function TimeRangeFilter({ value, onChange }: TimeRangeFilterProps) {
  return (
    <div className="flex items-center gap-1 rounded-lg bg-secondary p-1">
      {(Object.keys(timeRangeLabels) as TimeRange[]).map((range) => (
        <Button
          key={range}
          variant="ghost"
          size="sm"
          onClick={() => onChange(range)}
          className={cn(
            "text-xs transition-all",
            value === range
              ? "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          {timeRangeLabels[range]}
        </Button>
      ))}
    </div>
  )
}
