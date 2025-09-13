import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { 
  ArrowLeft, 
  Play, 
  Pause, 
  CheckCircle2, 
  Timer, 
  Target, 
  BarChart3,
  Users,
  Calendar,
  ChevronRight,
  ArrowRight
} from 'lucide-react';

const demoSteps = [
  {
    id: 1,
    title: "Create Your First Project",
    description: "Organize your work into projects with clear goals and deadlines",
    content: (
      <Card className="shadow-elegant border-primary/20">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-lg">📱 Mobile App Redesign</CardTitle>
            <Badge variant="secondary" className="bg-brand/10 text-brand">Active</Badge>
          </div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Calendar className="h-4 w-4" />
            <span>Due: Dec 30, 2024</span>
          </div>
        </CardHeader>
        <CardContent>
          <p className="text-sm mb-4">Complete redesign of our mobile application with modern UI/UX patterns</p>
          <div className="flex items-center gap-2">
            <Progress value={65} className="flex-1" />
            <span className="text-sm font-medium">65%</span>
          </div>
        </CardContent>
      </Card>
    )
  },
  {
    id: 2,
    title: "Break Down Into Milestones",
    description: "Divide your project into manageable milestones with specific goals",
    content: (
      <div className="space-y-3">
        {[
          { title: "Research & Analysis", progress: 100, status: "completed" },
          { title: "UI Design Phase", progress: 80, status: "active" },
          { title: "Development Phase", progress: 0, status: "pending" },
          { title: "Testing & Launch", progress: 0, status: "pending" }
        ].map((milestone, idx) => (
          <Card key={idx} className={`transition-all duration-300 ${milestone.status === 'active' ? 'ring-2 ring-brand/30 shadow-brand' : 'shadow-sm'}`}>
            <CardContent className="p-4">
              <div className="flex items-center justify-between mb-2">
                <h4 className="font-medium">{milestone.title}</h4>
                {milestone.status === 'completed' && (
                  <CheckCircle2 className="h-5 w-5 text-success" />
                )}
                {milestone.status === 'active' && (
                  <Badge variant="default" className="bg-brand">In Progress</Badge>
                )}
              </div>
              <Progress value={milestone.progress} className="h-2" />
            </CardContent>
          </Card>
        ))}
      </div>
    )
  },
  {
    id: 3,
    title: "Focus Sessions with Pomodoro",
    description: "Use timed focus sessions to maintain productivity and track your progress",
    content: (
      <Card className="shadow-elegant border-brand/30 bg-gradient-subtle">
        <CardContent className="p-6 text-center">
          <div className="mb-6">
            <div className="w-32 h-32 mx-auto rounded-full bg-gradient-brand flex items-center justify-center shadow-glow mb-4">
              <Timer className="h-12 w-12 text-white" />
            </div>
            <h3 className="text-2xl font-bold mb-2">25:00</h3>
            <p className="text-muted-foreground">Focus Session - UI Design</p>
          </div>
          
          <div className="flex justify-center gap-3 mb-6">
            <Button variant="brand" size="lg" className="flex items-center gap-2">
              <Play className="h-5 w-5" />
              Start Session
            </Button>
            <Button variant="outline" size="lg">
              <Pause className="h-5 w-5" />
            </Button>
          </div>
          
          <div className="grid grid-cols-3 gap-4 text-center">
            <div>
              <p className="text-2xl font-bold text-brand">8</p>
              <p className="text-xs text-muted-foreground">Sessions Today</p>
            </div>
            <div>
              <p className="text-2xl font-bold text-brand">3h 20m</p>
              <p className="text-xs text-muted-foreground">Focus Time</p>
            </div>
            <div>
              <p className="text-2xl font-bold text-brand">95%</p>
              <p className="text-xs text-muted-foreground">Success Rate</p>
            </div>
          </div>
        </CardContent>
      </Card>
    )
  },
  {
    id: 4,
    title: "Track Your Progress",
    description: "Monitor your productivity with detailed analytics and insights",
    content: (
      <div className="space-y-4">
        <Card className="shadow-elegant">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-lg">
              <BarChart3 className="h-5 w-5 text-brand" />
              Weekly Progress
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-7 gap-2 mb-4">
              {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day, idx) => (
                <div key={day} className="text-center">
                  <div className={`h-16 rounded-md mb-1 ${idx < 5 ? 'bg-gradient-brand' : 'bg-muted'}`} 
                       style={{height: `${Math.max(20, (idx + 1) * 10)}px`}} />
                  <span className="text-xs text-muted-foreground">{day}</span>
                </div>
              ))}
            </div>
            
            <div className="grid grid-cols-2 gap-4">
              <div className="text-center p-3 bg-brand/5 rounded-lg">
                <p className="text-lg font-bold text-brand">156</p>
                <p className="text-xs text-muted-foreground">Total Sessions</p>
              </div>
              <div className="text-center p-3 bg-accent/5 rounded-lg">
                <p className="text-lg font-bold text-accent">24h 30m</p>
                <p className="text-xs text-muted-foreground">Focus Time</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }
];

export default function Demo() {
  const [currentStep, setCurrentStep] = useState(0);
  const [isAutoPlaying, setIsAutoPlaying] = useState(false);

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (isAutoPlaying) {
      interval = setInterval(() => {
        setCurrentStep((prev) => (prev + 1) % demoSteps.length);
      }, 4000);
    }
    return () => clearInterval(interval);
  }, [isAutoPlaying]);

  const nextStep = () => {
    setCurrentStep((prev) => (prev + 1) % demoSteps.length);
  };

  const prevStep = () => {
    setCurrentStep((prev) => (prev - 1 + demoSteps.length) % demoSteps.length);
  };

  return (
    <div className="min-h-screen bg-gradient-subtle">
      {/* Header */}
      <header className="border-b bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/60">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <Link to="/" className="flex items-center gap-2">
              <ArrowLeft className="h-5 w-5" />
              <img 
                src="/lovable-uploads/e5a3f4d0-28d9-4e6c-8cd3-bbb6ce244047.png" 
                alt="Target Acquired Logo" 
                className="h-8 w-8 drop-shadow-lg"
              />
              <span className="font-semibold text-xl bg-gradient-brand bg-clip-text text-transparent">
                Target Acquired Demo
              </span>
            </Link>
            
            <div className="flex items-center gap-3">
              <Button
                variant={isAutoPlaying ? "default" : "outline"}
                size="sm"
                onClick={() => setIsAutoPlaying(!isAutoPlaying)}
                className="flex items-center gap-2"
              >
                {isAutoPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                {isAutoPlaying ? 'Pause' : 'Auto Play'}
              </Button>
              
              <Link to="/auth">
                <Button variant="brand" className="flex items-center gap-2">
                  Get Started
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </header>

      <div className="container mx-auto px-4 py-8">
        <div className="max-w-6xl mx-auto">
          {/* Progress Indicator */}
          <div className="mb-8">
            <div className="flex items-center justify-between mb-4">
              <h1 className="text-3xl font-bold">Interactive Walkthrough</h1>
              <span className="text-sm text-muted-foreground">
                Step {currentStep + 1} of {demoSteps.length}
              </span>
            </div>
            
            <div className="flex items-center gap-2 mb-6">
              {demoSteps.map((_, idx) => (
                <button
                  key={idx}
                  onClick={() => setCurrentStep(idx)}
                  className={`h-2 flex-1 rounded-full transition-all duration-300 ${
                    idx === currentStep 
                      ? 'bg-gradient-brand shadow-glow' 
                      : idx < currentStep 
                        ? 'bg-brand/60' 
                        : 'bg-muted'
                  }`}
                />
              ))}
            </div>
          </div>

          {/* Demo Content */}
          <div className="grid lg:grid-cols-2 gap-8 items-start">
            {/* Left Column - Description */}
            <div className="space-y-6">
              <div>
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-10 h-10 rounded-full bg-gradient-brand flex items-center justify-center text-white font-bold shadow-glow">
                    {currentStep + 1}
                  </div>
                  <h2 className="text-2xl font-bold">{demoSteps[currentStep].title}</h2>
                </div>
                <p className="text-lg text-muted-foreground leading-relaxed">
                  {demoSteps[currentStep].description}
                </p>
              </div>

              {/* Navigation */}
              <div className="flex items-center gap-3">
                <Button 
                  variant="outline" 
                  onClick={prevStep}
                  disabled={currentStep === 0}
                  className="flex items-center gap-2"
                >
                  ← Previous
                </Button>
                <Button 
                  variant="brand" 
                  onClick={nextStep}
                  className="flex items-center gap-2"
                >
                  {currentStep === demoSteps.length - 1 ? 'Start Over' : 'Next'}
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>

              {/* Features List */}
              <Card className="shadow-elegant">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Target className="h-5 w-5 text-brand" />
                    Key Features
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {[
                    { icon: Timer, text: "Pomodoro Timer & Focus Sessions" },
                    { icon: Target, text: "Project & Milestone Management" },
                    { icon: BarChart3, text: "Productivity Analytics" },
                    { icon: Users, text: "Team Collaboration Tools" }
                  ].map((feature, idx) => (
                    <div key={idx} className="flex items-center gap-3">
                      <feature.icon className="h-5 w-5 text-brand" />
                      <span>{feature.text}</span>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </div>

            {/* Right Column - Interactive Demo */}
            <div className="lg:sticky lg:top-8">
              <Card className="shadow-elegant border-primary/20 overflow-hidden">
                <CardHeader className="bg-gradient-brand text-white">
                  <CardTitle className="text-center">Live Preview</CardTitle>
                </CardHeader>
                <CardContent className="p-6">
                  <div className="animate-fade-in">
                    {demoSteps[currentStep].content}
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>

          {/* Call to Action */}
          <div className="mt-16 text-center">
            <Card className="max-w-2xl mx-auto shadow-elegant bg-gradient-subtle">
              <CardContent className="p-8">
                <h3 className="text-2xl font-bold mb-4">Ready to boost your productivity?</h3>
                <p className="text-muted-foreground mb-6">
                  Join thousands of users who have transformed their work habits with Target Acquired.
                </p>
                <div className="flex flex-col sm:flex-row gap-3 justify-center">
                  <Link to="/auth">
                    <Button variant="brand" size="lg" className="flex items-center gap-2">
                      Start Free Trial
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </Link>
                  <Button variant="outline" size="lg" onClick={() => setCurrentStep(0)}>
                    Restart Demo
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}