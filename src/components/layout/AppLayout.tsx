import React from 'react';
import { Outlet, Link } from 'react-router-dom';
import { Menu } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar';
import { useIsMobile } from '@/hooks/use-mobile';
import { useAuth } from '@/contexts/AuthProvider';
import { AppSidebar } from '@/components/AppSidebar';
import { MobileNavDrawer } from "@/components/MobileNavDrawer";
import { ProfileDropdown } from '@/components/ProfileDropdown';
import { useRealtimeSync } from '@/hooks/useRealtimeSync';

export function AppLayout() {
  const isMobile = useIsMobile();
  const { user } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  
  // Enable global realtime sync for collaboration
  useRealtimeSync();

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full">
        {/* Skip to content link for keyboard users */}
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 bg-primary text-primary-foreground px-4 py-2 rounded-md"
        >
          Skip to content
        </a>

        {/* Only show header and sidebar for authenticated users */}
        {user && (
          <>
            {/* Global header */}
            <header className="fixed top-0 left-0 right-0 h-14 bg-gradient-brand border-b border-primary/20 z-50 flex items-center justify-between px-4 shadow-primary">
              <div className="flex items-center gap-2">
                {isMobile ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setMobileMenuOpen(true)}
                    aria-label="Open navigation menu"
                    title="Open navigation menu"
                    className="min-h-[44px] min-w-[44px] text-white hover:bg-white/10"
                  >
                    <Menu className="h-5 w-5" />
                  </Button>
                ) : (
                  <SidebarTrigger className="min-h-[44px] min-w-[44px] text-white hover:bg-white/10" />
                )}
                <Link to="/" className="flex items-center gap-2">
                  <div className="w-10 h-10 bg-white rounded-full flex items-center justify-center drop-shadow-lg">
                    <img 
                      src="/lovable-uploads/e5a3f4d0-28d9-4e6c-8cd3-bbb6ce244047.png" 
                      alt="Target Acquired Logo" 
                      className="h-8 w-8"
                    />
                  </div>
                  <span className="font-semibold text-lg hidden sm:inline text-white drop-shadow-sm">Target Acquired</span>
                </Link>
              </div>

              <ProfileDropdown />
            </header>

            {/* Desktop Sidebar */}
            {!isMobile && <AppSidebar />}

            {/* Mobile Navigation Drawer */}
            <MobileNavDrawer
              open={mobileMenuOpen}
              onOpenChange={setMobileMenuOpen}
            />
          </>
        )}

        {/* Main content area */}
        <main
          id="main-content"
          className={`flex-1 ${user ? 'pt-14' : ''} motion-safe:animate-fade-in overflow-auto bg-gradient-subtle`}
          style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
        >
          <Outlet />
        </main>
      </div>
    </SidebarProvider>
  );
}