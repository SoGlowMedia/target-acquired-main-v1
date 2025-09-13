import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { Home, Timer, BarChart3, FolderOpen, Calendar, User, X, BookOpen, Shield } from 'lucide-react';
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerClose,
} from '@/components/ui/drawer';
import { Button } from '@/components/ui/button';
import { useUserRole } from '@/hooks/useUserRole';

const navigationItems = [
  { title: 'Dashboard', url: '/', icon: Home },
  { title: 'Focus', url: '/focus', icon: Timer },
  { title: 'Projects', url: '/projects', icon: FolderOpen },
  { title: 'Calendar', url: '/calendar', icon: Calendar },
  { title: 'Analytics', url: '/analytics', icon: BarChart3 },
  { title: 'Knowledge', url: '/knowledge', icon: BookOpen },
  { title: 'Profile', url: '/profile', icon: User },
];

interface MobileNavDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function MobileNavDrawer({ open, onOpenChange }: MobileNavDrawerProps) {
  const location = useLocation();
  const currentPath = location.pathname;
  const { isPrivileged } = useUserRole();

  const isActive = (path: string) => currentPath === path;

  const handleNavClick = () => {
    onOpenChange(false);
  };

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="h-[85vh] bg-background border-t">
        <DrawerHeader className="flex items-center justify-between border-b px-6 py-4">
          <DrawerTitle className="text-lg font-semibold">Navigation</DrawerTitle>
          <DrawerClose asChild>
            <Button
              variant="ghost"
              size="sm"
              aria-label="Close navigation menu"
              title="Close navigation menu"
              className="min-h-[44px] min-w-[44px]"
            >
              <X className="h-5 w-5" />
            </Button>
          </DrawerClose>
        </DrawerHeader>

        <nav className="flex-1 px-6 py-4" role="navigation">
          <ul className="space-y-2" role="list">
            {navigationItems.map((item) => (
              <li key={item.title}>
                <NavLink
                  to={item.url}
                  end
                  onClick={handleNavClick}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-4 py-3 rounded-lg text-base font-medium transition-colors min-h-[44px] ${
                      isActive
                        ? 'bg-primary text-primary-foreground'
                        : 'text-foreground hover:bg-muted'
                    }`
                  }
                  aria-current={isActive(item.url) ? 'page' : undefined}
                >
                  <item.icon className="h-5 w-5" />
                  <span>{item.title}</span>
                </NavLink>
              </li>
            ))}

            {/* Admin page - available to privileged users only */}
            {isPrivileged && (
              <li>
                <NavLink
                  to="/admin"
                  end
                  onClick={handleNavClick}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-4 py-3 rounded-lg text-base font-medium transition-colors min-h-[44px] ${
                      isActive
                        ? 'bg-primary text-primary-foreground'
                        : 'text-foreground hover:bg-muted'
                    }`
                  }
                  aria-current={isActive('/admin') ? 'page' : undefined}
                >
                  <Shield className="h-5 w-5" />
                  <span>Admin</span>
                </NavLink>
              </li>
            )}
          </ul>
        </nav>
      </DrawerContent>
    </Drawer>
  );
}