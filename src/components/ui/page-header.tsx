import { cn } from "@/lib/utils"
import { LucideIcon } from "lucide-react"

interface PageHeaderProps {
  icon: LucideIcon
  title: string
  description: string
  className?: string
}

export function PageHeader({ icon: Icon, title, description, className }: PageHeaderProps) {
  return (
    <div className={cn("flex items-center gap-6 mb-8 relative", className)}>
      {/* Enhanced icon container with consistent visual weight */}
      <div className="relative group">
        {/* Background glow effect */}
        <div className="absolute inset-0 bg-gradient-brand rounded-2xl blur-xl opacity-20 group-hover:opacity-30 transition-all duration-500"></div>
        
        {/* Icon container with consistent sizing */}
        <div className="relative flex items-center justify-center w-16 h-16 bg-gradient-brand rounded-2xl shadow-primary hover:shadow-lg transition-all duration-300 group-hover:scale-105">
          <Icon className="h-8 w-8 text-white drop-shadow-sm" strokeWidth={2} />
        </div>
        
        {/* Decorative elements */}
        <div className="absolute -top-1 -right-1 w-4 h-4 bg-gradient-accent rounded-full opacity-80 animate-pulse"></div>
      </div>
      
      <div className="flex-1 space-y-3">
        {/* Enhanced title with gradient and animation */}
        <h3 className="text-3xl md:text-4xl font-bold bg-gradient-brand bg-clip-text text-transparent animate-brand-gradient leading-tight">
          {title}
        </h3>
        
        {/* Enhanced description with better typography */}
        <p className="text-base md:text-lg text-muted-foreground font-medium max-w-2xl leading-relaxed">
          {description}
        </p>
        
        {/* Decorative underline */}
        <div className="h-1 w-20 bg-gradient-brand rounded-full opacity-60"></div>
      </div>
    </div>
  )
}