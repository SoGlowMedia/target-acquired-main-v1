
import { AuthProvider } from '@/contexts/AuthProvider';
import { SubscriptionProvider } from '@/contexts/SubscriptionProvider';
import { AccessibilityProvider } from '@/contexts/AccessibilityProvider';
import { WorkspaceProvider } from '@/contexts/WorkspaceContext';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppLayout } from '@/components/layout/AppLayout';
import Index from '@/pages/Index';
import Focus from '@/pages/Focus';
import Analytics from '@/pages/Analytics';
import Projects from '@/pages/Projects';
import Calendar from '@/pages/Calendar';
import Auth from '@/pages/Auth';
import AuthCallback from '@/pages/AuthCallback';
import Demo from '@/pages/Demo';
import Profile from '@/pages/Profile';
import Admin from '@/pages/Admin';
import Knowledge from '@/pages/Knowledge';
import Todos from '@/pages/Todos';
import SubscriptionSuccess from '@/pages/SubscriptionSuccess';
import OAuthCallback from '@/pages/OAuthCallback';
import WorkspaceMembersPage from '@/pages/workspaces/WorkspaceMembersPage';

const qc = new QueryClient();
export default function App(){
  return (
    <QueryClientProvider client={qc}>
      <AuthProvider>
        <SubscriptionProvider>
          <AccessibilityProvider>
            <WorkspaceProvider>
              <TooltipProvider>
                <div className="min-h-screen bg-background font-sans antialiased">
                  <Toaster />
                  <Sonner />
                      <BrowserRouter>
                        <Routes>
                          <Route path="/auth" element={<Auth />} />
                          <Route path="/auth/callback" element={<AuthCallback />} />
                          <Route path="/demo" element={<Demo />} />
                          <Route path="/oauth-callback" element={<OAuthCallback />} />
                          <Route path="/workspaces/:workspaceId/members" element={<WorkspaceMembersPage />} />
                          <Route path="/" element={<AppLayout />}>
                            <Route index element={<Index />} />
                            <Route path="focus" element={<Focus />} />
                            <Route path="analytics" element={<Analytics />} />
                            <Route path="projects" element={<Projects />} />
                            <Route path="calendar" element={<Calendar />} />
                            <Route path="knowledge" element={<Knowledge />} />
                            <Route path="todos" element={<Todos />} />
                            <Route path="profile" element={<Profile />} />
                            <Route path="admin" element={<Admin />} />
                            <Route path="subscription-success" element={<SubscriptionSuccess />} />
                          </Route>
                          <Route path="*" element={<Navigate replace to="/" />} />
                        </Routes>
                      </BrowserRouter>
                </div>
              </TooltipProvider>
            </WorkspaceProvider>
          </AccessibilityProvider>
        </SubscriptionProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}
