import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';

interface TaskDetailControlProps {
  value: 'lite' | 'standard' | 'detailed';
  onValueChange: (value: 'lite' | 'standard' | 'detailed') => void;
}

export function TaskDetailControl({ value, onValueChange }: TaskDetailControlProps) {
  return (
    <div>
      <label className="text-sm font-medium mb-2 block">
        Task Detail Level
      </label>
      <ToggleGroup 
        type="single" 
        value={value} 
        onValueChange={(val) => val && onValueChange(val as 'lite' | 'standard' | 'detailed')}
        className="grid grid-cols-3 w-full"
      >
        <ToggleGroupItem value="lite" className="text-xs">
          Lite
          <div className="text-[10px] text-muted-foreground">2-4 tasks</div>
        </ToggleGroupItem>
        <ToggleGroupItem value="standard" className="text-xs">
          Standard  
          <div className="text-[10px] text-muted-foreground">5-8 tasks</div>
        </ToggleGroupItem>
        <ToggleGroupItem value="detailed" className="text-xs">
          Detailed
          <div className="text-[10px] text-muted-foreground">9-15 tasks</div>
        </ToggleGroupItem>
      </ToggleGroup>
    </div>
  );
}