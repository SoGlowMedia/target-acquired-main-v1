import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Link } from 'react-router-dom';
import { Timer, Play, Square, Clock, Zap, Coffee } from 'lucide-react';
import { useTimer } from '@/hooks/useTimer';

export function CompactTimer() {
  const { 
    activeSession, 
    elapsedSeconds,
    isActive,
    startSession,
    endSession,
    formatTime: timerFormatTime
  } = useTimer();

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const getSessionType = () => {
    if (!activeSession) return 'Focus';
    return activeSession.kind === 'work' ? 'Focus' : 'Break';
  };

  const sessionIcon = getSessionType() === 'Focus' ? Zap : Coffee;
  const SessionIcon = sessionIcon;
  
  return (
    <Card className="border-primary/20 shadow-elegant bg-gradient-subtle backdrop-blur-sm card-hover overflow-hidden relative">
      <div className="absolute top-0 left-0 w-20 h-20 bg-gradient-accent opacity-8 rounded-full blur-2xl"></div>
      <CardHeader className="pb-4 relative z-10">
        <CardTitle className="text-sm font-semibold flex items-center gap-3">
          <div className="p-2 rounded-full bg-gradient-accent">
            <Timer className="h-4 w-4 text-white" />
          </div>
          <span className="bg-gradient-accent bg-clip-text text-transparent">Timer</span>
          {isActive && <div className="h-2 w-2 bg-primary rounded-full animate-pulse ml-auto"></div>}
        </CardTitle>
      </CardHeader>
      <CardContent className="relative z-10">
        {isActive ? (
          <div className="space-y-6">
            <div className="text-center space-y-4">
              <div className="relative mx-auto w-24 h-24 flex items-center justify-center">
                <div className="text-3xl font-bold bg-gradient-brand bg-clip-text text-transparent">
                  {formatTime(elapsedSeconds)}
                </div>
                <div className="absolute inset-0 rounded-full border-4 border-muted/30"></div>
                <div 
                  className="absolute inset-0 rounded-full border-4 border-primary transition-all duration-1000"
                  style={{
                    background: `conic-gradient(from 0deg, hsl(var(--primary)) ${(elapsedSeconds % 1500) / 1500 * 360}deg, transparent 0deg)`,
                    clipPath: 'circle(50% at 50% 50%)'
                  }}
                ></div>
              </div>
              
              <Badge variant="secondary" className="bg-gradient-accent text-white px-4 py-2 micro-interaction border-0">
                <SessionIcon className="h-4 w-4 mr-2" />
                {getSessionType()} Session
              </Badge>
            </div>
            
            <Button 
              onClick={endSession}
              variant="outline" 
              size="lg" 
              className="w-full micro-interaction hover:border-destructive/50 hover:text-destructive hover:bg-destructive/5 py-3"
            >
              <Square className="h-5 w-5 mr-2" />
              Stop Session
            </Button>
          </div>
        ) : (
          <div className="space-y-6 text-center">
            <div className="space-y-4">
              <div className="relative mx-auto w-20 h-20 flex items-center justify-center">
                <Clock className="h-10 w-10 text-accent float" />
                <div className="absolute inset-0 rounded-full border-2 border-dashed border-accent/30 animate-spin" style={{ animationDuration: '8s' }}></div>
              </div>
              <div className="space-y-2">
                <h3 className="text-base font-semibold text-foreground">Ready to focus?</h3>
                <p className="text-sm text-muted-foreground">Start a timer to track your progress</p>
              </div>
            </div>
            
            <Link to="/focus">
              <Button size="lg" className="w-full bg-gradient-brand text-white hover:shadow-primary micro-interaction py-3">
                <Play className="h-5 w-5 mr-2" />
                Start Focus Session
              </Button>
            </Link>
          </div>
        )}
      </CardContent>
    </Card>
  );
}