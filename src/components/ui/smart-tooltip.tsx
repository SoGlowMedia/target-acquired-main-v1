import * as React from "react"
import { cn } from "@/lib/utils"

interface SmartTooltipProps {
  active?: boolean
  payload?: any[]
  label?: string
  content?: React.ReactNode
  className?: string
}

export const SmartTooltip = React.forwardRef<
  HTMLDivElement,
  SmartTooltipProps
>(({ active, payload, label, content, className, ...props }, ref) => {
  if (!active || !content) {
    return null
  }

  return (
    <div
      ref={ref}
      className={cn(
        "absolute top-0 left-1/2 -translate-x-1/2 -translate-y-full z-50",
        "bg-background border border-border rounded-lg p-3 shadow-lg",
        "pointer-events-none animate-in fade-in-0 zoom-in-95 duration-200",
        "max-w-xs text-sm",
        className
      )}
      {...props}
    >
      {content}
    </div>
  )
})
SmartTooltip.displayName = "SmartTooltip"