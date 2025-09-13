import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Link } from 'react-router-dom';
import { Play, Plus, BarChart3, FolderOpen, Zap } from 'lucide-react';

export function QuickActions() {
  return (
    <Card className="border-primary/20 shadow-elegant bg-gradient-subtle backdrop-blur-sm overflow-hidden relative">
      {/* Decorative gradient overlay */}
      <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-accent/5"></div>
      
      <CardContent className="p-8 relative z-10">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-gradient-brand">
              <Zap className="h-5 w-5 text-white" />
            </div>
            <h3 className="font-bold text-foreground text-xl bg-gradient-brand bg-clip-text text-transparent">
              Quick Actions
            </h3>
          </div>
          <div className="h-2 w-20 bg-gradient-brand rounded-full opacity-60"></div>
        </div>
        
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Link to="/focus" className="block group">
            <Button 
              variant="brand" 
              size="lg" 
              className="w-full h-16 flex-col gap-2 shadow-primary hover:shadow-lg transition-all duration-[2000ms] group-hover:scale-105 animate-breathe"
            >
              <Play className="h-6 w-6" />
              <span className="text-sm font-semibold">Start Focus</span>
            </Button>
          </Link>
          
          <Link to="/projects" className="block group">
            <Button 
              variant="accent" 
              size="lg" 
              className="w-full h-16 flex-col gap-2 transition-all duration-1000 group-hover:scale-105"
            >
              <Plus className="h-6 w-6" />
              <span className="text-sm font-semibold">New Project</span>
            </Button>
          </Link>
          
          <Link to="/projects" className="block group">
            <Button 
              variant="outline" 
              size="lg" 
              className="w-full h-16 flex-col gap-2 hover:bg-primary/5 hover:border-primary/30 transition-all duration-1000 group-hover:scale-105 backdrop-blur-sm bg-white/5"
            >
              <FolderOpen className="h-6 w-6 text-primary" />
              <span className="text-sm font-semibold">Projects</span>
            </Button>
          </Link>
          
          <Link to="/analytics" className="block group">
            <Button 
              variant="outline" 
              size="lg" 
              className="w-full h-16 flex-col gap-2 hover:bg-accent/5 hover:border-accent/30 transition-all duration-1000 group-hover:scale-105 backdrop-blur-sm bg-white/5"
            >
              <BarChart3 className="h-6 w-6 text-accent" />
              <span className="text-sm font-semibold">Analytics</span>
            </Button>
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}