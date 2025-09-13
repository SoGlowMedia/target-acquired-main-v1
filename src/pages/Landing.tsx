import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Link } from 'react-router-dom';
import { 
  Timer, 
  BarChart3, 
  FolderOpen, 
  CheckCircle2, 
  Target, 
  TrendingUp,
  Users,
  Clock,
  Zap,
  Star,
  ArrowRight
} from 'lucide-react';

export default function Landing() {
  const features = [
    {
      icon: Timer,
      title: "Focus Sessions",
      description: "Deep work sessions with task tracking and distraction blocking to maximize productivity.",
      color: "text-primary"
    },
    {
      icon: FolderOpen,
      title: "Project Management",
      description: "Organize work into projects and milestones with visual progress tracking.",
      color: "text-accent"
    },
    {
      icon: BarChart3,
      title: "Analytics & Insights",
      description: "Detailed productivity analytics to understand your work patterns and improve performance.",
      color: "text-primary"
    },
    {
      icon: Target,
      title: "Goal Tracking",
      description: "Set and track productivity goals with intelligent performance monitoring.",
      color: "text-accent"
    }
  ];

  const benefits = [
    { icon: CheckCircle2, text: "Increase focus by up to 3x" },
    { icon: TrendingUp, text: "Track productivity trends" },
    { icon: Clock, text: "Time blocking & scheduling" },
    { icon: Zap, text: "Eliminate distractions" }
  ];

  const testimonials = [
    {
      name: "Sarah Chen",
      role: "Software Developer", 
      text: "Target Acquired transformed how I work. My productivity increased dramatically with structured focus sessions.",
      rating: 5
    },
    {
      name: "Marcus Rodriguez",
      role: "Product Manager",
      text: "The project management features help me keep teams aligned and projects on track effortlessly.",
      rating: 5
    },
    {
      name: "Emily Watson",
      role: "Designer",
      text: "Beautiful interface and powerful analytics. It's the perfect balance of simplicity and functionality.",
      rating: 5
    }
  ];

  return (
    <div className="min-h-screen bg-gradient-subtle">
      {/* Header */}
      <header className="border-b border-primary/10 bg-white/50 backdrop-blur-sm sticky top-0 z-50">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img 
              src="/lovable-uploads/e5a3f4d0-28d9-4e6c-8cd3-bbb6ce244047.png" 
              alt="Target Acquired Logo" 
              className="h-10 w-10 drop-shadow-lg"
            />
            <span className="text-2xl font-bold bg-gradient-brand bg-clip-text text-transparent">
              Target Acquired
            </span>
          </div>
          <div className="flex items-center gap-4">
            <Link to="/auth">
              <Button variant="ghost" className="font-medium">
                Sign In
              </Button>
            </Link>
            <Link to="/auth">
              <Button variant="brand" className="font-medium shadow-primary">
                Get Started
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="py-20 px-4">
        <div className="container mx-auto text-center space-y-8 max-w-4xl">
          <Badge variant="outline" className="mb-6 px-4 py-2 text-primary border-primary/20">
            <Star className="w-4 h-4 mr-2" />
            Boost Your Productivity
          </Badge>
          
          <h1 className="text-5xl md:text-7xl font-bold leading-tight">
            Master Your
            <span className="block bg-gradient-brand bg-clip-text text-transparent animate-brand-gradient bg-size-200">
              Focus & Flow
            </span>
          </h1>
          
          <p className="text-xl md:text-2xl text-muted-foreground max-w-3xl mx-auto leading-relaxed">
            Transform your productivity with intelligent focus sessions, project management, 
            and deep analytics. Join thousands of professionals achieving their peak performance.
          </p>
          
          <div className="flex flex-col sm:flex-row gap-4 justify-center items-center mt-12">
            <Link to="/auth">
              <Button size="lg" variant="brand" className="text-lg px-8 py-6 shadow-primary animate-glow-pulse">
                Start Free Today
                <ArrowRight className="ml-2 h-5 w-5" />
              </Button>
            </Link>
            <Link to="/demo">
              <Button size="lg" variant="outline" className="text-lg px-8 py-6 border-primary/20 hover:border-primary">
                Watch Demo
              </Button>
            </Link>
          </div>

          {/* Quick Benefits */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6 mt-16 pt-8 border-t border-primary/10">
            {benefits.map((benefit, index) => (
              <div key={index} className="flex items-center gap-3 text-sm font-medium">
                <benefit.icon className="h-5 w-5 text-accent" />
                <span>{benefit.text}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section className="py-20 px-4 bg-white/30 backdrop-blur-sm">
        <div className="container mx-auto max-w-6xl">
          <div className="text-center mb-16">
            <Badge variant="outline" className="mb-6 px-4 py-2 text-accent border-accent/20">
              <Zap className="w-4 h-4 mr-2" />
              Powerful Features
            </Badge>
            <h2 className="text-4xl md:text-5xl font-bold mb-6">
              Everything You Need to
              <span className="block text-primary">Maximize Productivity</span>
            </h2>
            <p className="text-xl text-muted-foreground max-w-2xl mx-auto">
              Comprehensive tools designed to help you focus, track progress, and achieve your goals.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {features.map((feature, index) => (
              <Card key={index} className="group hover:shadow-elegant transition-all duration-300 brand-hover border-primary/10">
                <CardContent className="p-8">
                  <div className="flex items-start gap-4">
                    <div className={`p-3 rounded-xl bg-gradient-subtle ${feature.color}`}>
                      <feature.icon className="h-8 w-8" />
                    </div>
                    <div className="flex-1">
                      <h3 className="text-2xl font-semibold mb-3">{feature.title}</h3>
                      <p className="text-muted-foreground leading-relaxed">{feature.description}</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Testimonials Section */}
      <section className="py-20 px-4">
        <div className="container mx-auto max-w-6xl">
          <div className="text-center mb-16">
            <Badge variant="outline" className="mb-6 px-4 py-2 text-primary border-primary/20">
              <Users className="w-4 h-4 mr-2" />
              Loved by Professionals
            </Badge>
            <h2 className="text-4xl md:text-5xl font-bold mb-6">
              What Our Users Say
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {testimonials.map((testimonial, index) => (
              <Card key={index} className="group hover:shadow-elegant transition-all duration-300">
                <CardContent className="p-8">
                  <div className="flex mb-4">
                    {[...Array(testimonial.rating)].map((_, i) => (
                      <Star key={i} className="h-5 w-5 text-accent fill-current" />
                    ))}
                  </div>
                  <p className="text-muted-foreground mb-6 leading-relaxed italic">
                    "{testimonial.text}"
                  </p>
                  <div>
                    <p className="font-semibold">{testimonial.name}</p>
                    <p className="text-sm text-muted-foreground">{testimonial.role}</p>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20 px-4 bg-gradient-brand">
        <div className="container mx-auto text-center max-w-4xl">
          <h2 className="text-4xl md:text-5xl font-bold text-white mb-6">
            Ready to Transform Your Productivity?
          </h2>
          <p className="text-xl text-white/90 mb-12 max-w-2xl mx-auto">
            Join thousands of professionals who have already unlocked their potential. 
            Start your free account today and experience the difference.
          </p>
          
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link to="/auth">
              <Button size="lg" variant="secondary" className="text-lg px-8 py-6 bg-white text-primary hover:bg-white/90 shadow-elegant">
                Start Free Account
                <ArrowRight className="ml-2 h-5 w-5" />
              </Button>
            </Link>
            <Link to="/demo">
              <Button size="lg" variant="outline" className="text-lg px-8 py-6 border-white/30 text-white hover:bg-white/10">
                Watch Demo
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-12 px-4 border-t border-primary/10 bg-white/50">
        <div className="container mx-auto">
          <div className="flex flex-col md:flex-row justify-between items-center gap-8">
            <div className="flex items-center gap-3">
              <img 
                src="/lovable-uploads/e5a3f4d0-28d9-4e6c-8cd3-bbb6ce244047.png" 
                alt="Target Acquired Logo" 
                className="h-8 w-8"
              />
              <span className="text-xl font-bold bg-gradient-brand bg-clip-text text-transparent">
                Target Acquired
              </span>
            </div>
            <div className="flex gap-6 text-muted-foreground">
              <Link to="#" className="hover:text-primary transition-colors">Privacy</Link>
              <Link to="#" className="hover:text-primary transition-colors">Terms</Link>
              <Link to="#" className="hover:text-primary transition-colors">Support</Link>
            </div>
          </div>
          <div className="text-center mt-8 pt-8 border-t border-primary/10 text-muted-foreground">
            <p>© 2024 Target Acquired. Built for productivity professionals worldwide.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}