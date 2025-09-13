import React, { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Bot, TrendingUp, BarChart3, ChevronRight, ChevronLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

interface AITourModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const AITourModal: React.FC<AITourModalProps> = ({ open, onOpenChange }) => {
  const [currentStep, setCurrentStep] = useState(0);
  const navigate = useNavigate();

  const steps = [
    {
      icon: Bot,
      title: 'AI Project Creation',
      description: 'Create complete project structures with AI assistance. Upload files, describe your requirements, and let AI generate detailed project plans with milestones and tasks.',
      cta: 'Open Projects',
      action: () => navigate('/projects')
    },
    {
      icon: TrendingUp,
      title: 'AI-Adjusted Estimates',
      description: 'Get intelligent suggestions to improve task estimates based on your historical performance. All adjustments require your approval before being applied.',
      cta: 'View Suggestions',
      action: () => navigate('/projects')
    },
    {
      icon: BarChart3,
      title: 'AI Strategy Insights',
      description: 'Receive strategic analysis of your project performance, workload balancing recommendations, and risk assessments based on variance trends.',
      cta: 'Open Analytics',
      action: () => navigate('/analytics?tab=ai')
    }
  ];

  const currentStepData = steps[currentStep];

  const handleNext = () => {
    if (currentStep < steps.length - 1) {
      setCurrentStep(currentStep + 1);
    }
  };

  const handlePrevious = () => {
    if (currentStep > 0) {
      setCurrentStep(currentStep - 1);
    }
  };

  const handleFinish = () => {
    localStorage.setItem('aiTourSeen_v1', 'true');
    setCurrentStep(0); // Reset for next time it's opened manually
    onOpenChange(false);
  };

  const handleCTA = () => {
    currentStepData.action();
    handleFinish();
  };

  // Reset step when modal opens
  const handleOpenChange = (open: boolean) => {
    if (open) {
      setCurrentStep(0);
    }
    onOpenChange(open);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Bot className="h-5 w-5 text-primary" />
            New AI Features
          </DialogTitle>
        </DialogHeader>
        
        <div className="space-y-6">
          {/* Progress indicator */}
          <div className="flex justify-center gap-2">
            {steps.map((_, index) => (
              <div
                key={index}
                className={`h-2 w-8 rounded-full transition-colors ${
                  index === currentStep ? 'bg-primary' : 'bg-muted'
                }`}
              />
            ))}
          </div>

          {/* Step content */}
          <div className="text-center space-y-4">
            <div className="flex justify-center">
              <div className="p-3 rounded-full bg-primary/10">
                <currentStepData.icon className="h-8 w-8 text-primary" />
              </div>
            </div>
            
            <div className="space-y-2">
              <h3 className="text-lg font-semibold">{currentStepData.title}</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">
                {currentStepData.description}
              </p>
            </div>

            <Badge variant="secondary" className="text-xs">
              {currentStep + 1} of {steps.length}
            </Badge>
          </div>

          {/* Navigation */}
          <div className="flex justify-between items-center pt-4">
            <Button
              variant="ghost"
              size="sm"
              onClick={handlePrevious}
              disabled={currentStep === 0}
              className="flex items-center gap-1"
            >
              <ChevronLeft className="h-3 w-3" />
              Previous
            </Button>

            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handleFinish}
              >
                Skip
              </Button>
              
              {currentStep === steps.length - 1 ? (
                <Button
                  variant="brand"
                  size="sm"
                  onClick={handleCTA}
                  className="flex items-center gap-1"
                >
                  {currentStepData.cta}
                  <ChevronRight className="h-3 w-3" />
                </Button>
              ) : (
                <Button
                  variant="brand"
                  size="sm"
                  onClick={handleNext}
                  className="flex items-center gap-1"
                >
                  Next
                  <ChevronRight className="h-3 w-3" />
                </Button>
              )}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};