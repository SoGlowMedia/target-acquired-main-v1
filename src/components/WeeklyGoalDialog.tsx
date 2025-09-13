import { useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Target, Clock, CheckCircle } from 'lucide-react';
import { useUserPreferences } from '@/hooks/useUserPreferences';

interface WeeklyGoalDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function WeeklyGoalDialog({ open, onOpenChange }: WeeklyGoalDialogProps) {
  const { preferences, setWeeklyFocusGoal } = useUserPreferences();
  const [goalHours, setGoalHours] = useState((preferences.weeklyFocusGoal / 60).toString());
  const [error, setError] = useState('');

  const handleSave = () => {
    const hours = parseFloat(goalHours);
    
    if (isNaN(hours) || hours < 0) {
      setError('Please enter a valid number of hours');
      return;
    }
    
    if (hours > 168) {
      setError('Weekly goal cannot exceed 168 hours (7 days × 24 hours)');
      return;
    }

    const minutes = Math.round(hours * 60);
    setWeeklyFocusGoal(minutes);
    setError('');
    onOpenChange(false);
  };

  const handleOpenChange = (open: boolean) => {
    if (!open) {
      // Reset to current preference when closing
      setGoalHours((preferences.weeklyFocusGoal / 60).toString());
      setError('');
    }
    onOpenChange(open);
  };

  const presetGoals = [
    { label: '5 hours', hours: 5, description: 'Light focus' },
    { label: '10 hours', hours: 10, description: 'Part-time' },
    { label: '20 hours', hours: 20, description: 'Half-time' },
    { label: '40 hours', hours: 40, description: 'Full-time' },
  ];

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Target className="h-5 w-5 text-primary" />
            Set Weekly Focus Goal
          </DialogTitle>
          <DialogDescription>
            Set your target for focused work hours per week. This helps track your productivity progress.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          <div className="space-y-4">
            <div>
              <Label htmlFor="goal-hours" className="text-sm font-medium">
                Weekly Goal (Hours)
              </Label>
              <div className="mt-1 relative">
                <Input
                  id="goal-hours"
                  type="number"
                  min="0"
                  max="168"
                  step="0.5"
                  value={goalHours}
                  onChange={(e) => {
                    setGoalHours(e.target.value);
                    setError('');
                  }}
                  className="pr-12"
                  placeholder="Enter hours..."
                />
                <div className="absolute inset-y-0 right-3 flex items-center">
                  <Clock className="h-4 w-4 text-muted-foreground" />
                </div>
              </div>
              {error && (
                <p className="text-sm text-destructive mt-1">{error}</p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              {presetGoals.map((preset) => (
                <Button
                  key={preset.hours}
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setGoalHours(preset.hours.toString());
                    setError('');
                  }}
                  className="flex flex-col items-center gap-1 h-auto py-3"
                >
                  <span className="font-medium">{preset.label}</span>
                  <span className="text-xs text-muted-foreground">{preset.description}</span>
                </Button>
              ))}
            </div>
          </div>

          <div className="bg-muted/50 p-4 rounded-lg space-y-3">
            <div className="flex items-center gap-2">
              <CheckCircle className="h-4 w-4 text-primary" />
              <span className="text-sm font-medium">Current Setting</span>
            </div>
            <div className="pl-6 space-y-1">
              <p className="text-sm">
                <span className="font-medium">{(preferences.weeklyFocusGoal / 60).toFixed(1)} hours per week</span>
              </p>
              <p className="text-xs text-muted-foreground">
                That's about {(preferences.weeklyFocusGoal / 60 / 5).toFixed(1)} hours per workday
              </p>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => handleOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleSave}>
            Save Goal
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}