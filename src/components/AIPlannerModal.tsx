import { useState, useEffect } from 'react';
import { Bot, Sparkles, Clock, Target, Lightbulb, Paperclip } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { useAIPlanner, Plan, UploadedFile } from '@/hooks/useAIPlanner';
import { PlanFormExample } from '@/components/PlanFormExample';
// import { FileUploadZone } from '@/components/FileUploadZone';
import { TaskDetailControl } from '@/components/TaskDetailControl';
import { applyPlan } from '@/lib/applyPlan';
import { useToast } from '@/hooks/use-toast';
import { format, addDays } from 'date-fns';
import { Project } from '@/hooks/useProjectTree';

interface AIPlannerModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: 'new' | 'update';
  projectContext?: Project | null;
  onPlanApplied?: () => void;
  workspaceId?: string | 'personal';
  workspaceType?: 'personal' | 'shared';
}

export function AIPlannerModal({ 
  open, 
  onOpenChange, 
  mode, 
  projectContext, 
  onPlanApplied,
  workspaceId,
  workspaceType
}: AIPlannerModalProps) {
  const [prompt, setPrompt] = useState('');
  const [plan, setPlan] = useState<Plan | null>(null);
  const [attachedFiles, setAttachedFiles] = useState<UploadedFile[]>([]);
  const [taskDetail, setTaskDetail] = useState<'lite' | 'standard' | 'detailed'>('standard');
  const [strictMode, setStrictMode] = useState(false);
  const { chat, loading, error } = useAIPlanner();
  const { toast } = useToast();

  // Initialize plan based on mode
  useEffect(() => {
    if (!open) return;

    const today = format(new Date(), 'yyyy-MM-dd');
    const futureDate = format(addDays(new Date(), 30), 'yyyy-MM-dd');

    if (mode === 'new') {
      setPlan({
        action: 'propose_plan',
        project: {
          title: '',
          description: '',
          color: '#7957ff',
          startDate: today,
          dueDate: futureDate,
          id: null
        },
        milestones: [],
        notes: ''
      });
      setPrompt('');
      setAttachedFiles([]);
    } else if (mode === 'update' && projectContext) {
      setPlan({
        action: 'update',
        project: {
          title: projectContext.title,
          description: '',
          color: projectContext.color || '#7957ff',
          startDate: projectContext.start_date || today,
          dueDate: projectContext.due_date || futureDate,
          id: projectContext.id
        },
        milestones: projectContext.milestones.map(m => ({
          title: m.title,
          description: '',
          color: m.color || '#7957ff',
          startDate: m.start_date || today,
          dueDate: m.due_date || futureDate,
          id: m.id,
          checklistItems: m.checklist.map(c => ({
            title: c.title,
            description: '',
            estMinutes: c.est_minutes || 0,
            id: c.id
          }))
        })),
        notes: ''
      });
      setPrompt(`Please refine this existing project: "${projectContext.title}"`);
      setAttachedFiles([]);
    }
  }, [open, mode, projectContext]);

  const handleProposePlan = async () => {
    if (!prompt.trim()) {
      toast({
        title: 'Prompt required',
        description: 'Please describe what you want to plan',
        variant: 'destructive'
      });
      return;
    }

    // Guard rail: prevent creating shared projects without selecting a workspace
    if (mode === 'new' && workspaceType === 'shared' && workspaceId === 'personal') {
      toast({
        title: 'Select a Shared Workspace',
        description: 'Please select a specific shared workspace before creating a project with AI.',
        variant: 'destructive'
      });
      return;
    }

    try {
      let messages;
      
      if (mode === 'new') {
        let content = `Create a project plan for: ${prompt}. Use reasonable defaults for dates and colors if not specified.`;
        
        // Add task detail level
        const detailLevels = {
          lite: '2-4 tasks per milestone',
          standard: '5-8 tasks per milestone', 
          detailed: '9-15 tasks per milestone'
        };
        content += `\n\nTask detail level: ${taskDetail} (${detailLevels[taskDetail]}).`;
        
        // Add strict mode if enabled
        if (strictMode) {
          content += `\n\nSTRICT MODE: Only create tasks supported by uploaded content or user prompt. Use "TBD" for missing information rather than assumptions.`;
        }
        
        // Add file context if files are attached
        if (attachedFiles.length > 0) {
          content += `\n\nI have attached ${attachedFiles.length} file(s) for additional context:`;
          attachedFiles.forEach(file => {
            content += `\n- ${file.name} (${file.type})`;
          });
          content += `\nPlease analyze these files and incorporate relevant information into the project plan.`;
        }
        
        messages = [
          {
            role: 'user' as const,
            content
          }
        ];
      } else {
        // Include existing project context for updates
        const contextStr = projectContext ? JSON.stringify({
          project: projectContext,
          milestones: projectContext.milestones
        }, null, 2) : '';
        
        let content = `Update this existing project based on: "${prompt}"\n\nCurrent project context:\n${contextStr}\n\nOnly modify the specified aspects, keep existing IDs.`;
        
        // Add file context for updates
        if (attachedFiles.length > 0) {
          content += `\n\nI have attached ${attachedFiles.length} file(s) with additional information:`;
          attachedFiles.forEach(file => {
            content += `\n- ${file.name} (${file.type})`;
          });
          content += `\nPlease analyze these files and incorporate relevant updates to the project plan.`;
        }
        
        messages = [
          {
            role: 'user' as const,
            content
          }
        ];
      }

      // Include files in the request
      const result = await chat(messages, attachedFiles.length > 0 ? attachedFiles : undefined);
      if (result) {
        setPlan(result);
        toast({
          title: 'Plan generated',
          description: 'Review and edit the plan below, then apply when ready'
        });
      }
    } catch (error) {
      console.error('Failed to generate plan:', error);
    }
  };

  const handlePlanApplied = async (result: any) => {
    toast({
      title: 'Plan applied successfully',
      description: `${mode === 'new' ? 'Created' : 'Updated'} project with ${result.milestoneIds?.length || 0} milestones and ${result.checklistItemIds?.length || 0} tasks`
    });
    
    onOpenChange(false);
    onPlanApplied?.();
  };

  const promptExamples = [
    { 
      icon: <Target className="h-4 w-4" />,
      title: "Product Launch", 
      text: "Create a 6-week product launch plan with research, development, testing, and marketing phases" 
    },
    { 
      icon: <Clock className="h-4 w-4" />,
      title: "Sprint Planning", 
      text: "Plan a 2-week development sprint with 3 milestones and 12 focused tasks" 
    },
    { 
      icon: <Lightbulb className="h-4 w-4" />,
      title: "Learning Project", 
      text: "Design a 4-week learning plan to master React with daily practice tasks" 
    }
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-7xl h-[90vh] p-0 gap-0">
        <DialogHeader className="p-6 pb-4">
          <DialogTitle className="flex items-center gap-2">
            <Bot className="h-5 w-5 text-primary" />
            {mode === 'new' ? 'Plan with AI' : `Refine "${projectContext?.title}"`}
          </DialogTitle>
          <DialogDescription>
            {mode === 'new' 
              ? 'Describe your project goals and let AI create a structured plan with milestones and tasks'
              : 'Describe how you want to improve or modify this existing project'
            }
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-hidden">
          <div className="h-full flex flex-col lg:flex-row">
            {/* Left Panel: Prompt Input */}
            <div className="w-full lg:w-1/3 p-6 pt-0 border-r border-border/50 flex flex-col gap-4 overflow-y-auto max-h-[calc(90vh-200px)]">
              <div className="space-y-4">
                <div>
                  <label className="text-sm font-medium mb-2 block">
                    Describe your {mode === 'new' ? 'project' : 'changes'}
                  </label>
                  <Textarea
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    placeholder={mode === 'new' 
                      ? "e.g., Create a mobile app launch plan with design, development, and marketing phases over 8 weeks"
                      : "e.g., Add more research tasks, extend the timeline by 2 weeks, focus on user testing"
                    }
                    className="min-h-[120px] resize-none"
                  />
                </div>

                <TaskDetailControl
                  value={taskDetail}
                  onValueChange={setTaskDetail}
                />

                <div className="flex items-center justify-between">
                  <label htmlFor="strict-mode" className="text-sm font-medium">
                    Strictly from attachments
                  </label>
                  <Switch
                    id="strict-mode"
                    checked={strictMode}
                    onCheckedChange={setStrictMode}
                  />
                </div>
                {strictMode && (
                  <p className="text-xs text-muted-foreground">
                    Only create tasks supported by uploaded files. Missing info will be marked as "TBD".
                  </p>
                )}

                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <Paperclip className="h-4 w-4" />
                    <label className="text-sm font-medium">
                      Attach Files (Optional)
                    </label>
                  </div>
                  {/* File upload temporarily disabled */}
                  {/* <FileUploadZone
                    files={attachedFiles}
                    onFilesChange={setAttachedFiles}
                    maxFiles={5}
                    maxFileSize={15}
                  /> */}
                </div>

                <Button 
                  onClick={handleProposePlan}
                  disabled={loading || !prompt.trim()}
                  className="w-full"
                >
                  {loading ? (
                    <div className="flex items-center gap-2">
                      <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                      Generating...
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <Sparkles className="h-4 w-4" />
                      {mode === 'new' ? 'Generate Plan' : 'Refine Plan'}
                    </div>
                  )}
                </Button>

                {error && (
                  <Card className="border-destructive/50 bg-destructive/5">
                    <CardContent className="p-4">
                      <p className="text-sm text-destructive">{error}</p>
                    </CardContent>
                  </Card>
                )}
              </div>

              {mode === 'new' && (
                <>
                  <Separator />
                  <div className="space-y-3">
                    <h4 className="text-sm font-medium">Quick Examples</h4>
                    {promptExamples.map((example, index) => (
                      <button
                        key={index}
                        onClick={() => setPrompt(example.text)}
                        className="w-full text-left p-3 rounded-lg border border-border/50 hover:border-primary/50 hover:bg-accent/50 transition-colors"
                      >
                        <div className="flex items-start gap-3">
                          <div className="text-muted-foreground mt-0.5">
                            {example.icon}
                          </div>
                          <div>
                            <div className="font-medium text-sm mb-1">{example.title}</div>
                            <div className="text-xs text-muted-foreground line-clamp-2">
                              {example.text}
                            </div>
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>

            {/* Right Panel: Plan Preview */}
            <div className="flex-1 p-6 pt-0 overflow-y-auto max-h-[calc(90vh-200px)]">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-medium">Plan Preview</h3>
                  {plan && (
                    <Badge variant="outline" className="text-xs">
                      {plan.action === 'propose_plan' ? 'New Project' : 'Update Existing'}
                    </Badge>
                  )}
                </div>

                {plan ? (
                  <PlanFormExample
                    initialPlan={plan}
                    onPlanApplied={handlePlanApplied}
                    workspaceId={workspaceId}
                  />
                ) : (
                  <Card className="border-dashed">
                    <CardContent className="p-8 text-center">
                      <Bot className="h-12 w-12 text-muted-foreground/50 mx-auto mb-4" />
                      <p className="text-muted-foreground">
                        {mode === 'new' 
                          ? 'Enter your project description and click "Generate Plan" to see the preview'
                          : 'Describe your changes and click "Refine Plan" to see the updated preview'
                        }
                      </p>
                    </CardContent>
                  </Card>
                )}
              </div>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}