import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  FileText,
  FolderOpen,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';

interface AppShellProps {
  children: React.ReactNode;
  title?: string;
  actions?: React.ReactNode;
}

export function AppShell({ children, title, actions }: AppShellProps) {
  const { user, signOut } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems = [
    { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard },
    { label: 'My Profile', to: '/profile', icon: User },
    { label: 'My Documents', to: '/documents', icon: FolderOpen },
    { label: 'Auto Fill Application', to: '/autofill', icon: Sparkles },
    { label: 'Application History', to: '/history', icon: History },
    { label: 'Settings', to: '/settings', icon: Settings },
  ];

  const handleSignOut = async () => {
    await signOut();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
      {/* Top navigation */}
      <header className="sticky top-0 z-30 h-14 border-b border-[#E2E8F0] bg-white px-4 lg:px-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button
            type="button"
            className="lg:hidden p-1.5 rounded-md text-[#64748B] hover:bg-[#F1F5F9]"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
          <Link to="/dashboard" className="flex items-center gap-2 font-semibold text-[#111827]">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#2563EB] text-white text-sm font-bold">
              F
            </span>
            <span>FixMyForm</span>
          </Link>
          {title && (
            <>
              <span className="text-[#CBD5E1] hidden sm:inline">/</span>
              <span className="text-sm font-medium text-[#64748B] hidden sm:inline truncate max-w-[260px]">
                {title}
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-3">
          {actions}
          <span className="hidden md:inline text-xs text-[#64748B] truncate max-w-[180px]">
            {user?.email}
          </span>
          <Button variant="ghost" size="sm" onClick={handleSignOut}>
            <LogOut className="h-4 w-4" />
            <span className="hidden sm:inline">Sign out</span>
          </Button>
        </div>
      </header>

      <div className="flex flex-1">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex w-60 flex-col border-r border-[#E2E8F0] bg-white p-4 gap-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              location.pathname === item.to ||
              (item.to === '/dashboard' && location.pathname.startsWith('/applications')) ||
              (item.to === '/autofill' && location.pathname.startsWith('/autofill'));
            return (
              <Link
                key={item.label}
                to={item.to}
                className={cn(
                  'flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                  active
                    ? 'bg-[#EFF6FF] text-[#2563EB]'
                    : 'text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#111827]'
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {item.label}
              </Link>
            );
          })}
          <div className="mt-auto pt-4 border-t border-[#F1F5F9]">
            <Link
              to="/dashboard"
              className="flex items-center gap-2 text-xs text-[#64748B] hover:text-[#111827] px-3 py-1.5"
            >
              <FileText className="h-3.5 w-3.5" />
              PDF Form Analyzer
            </Link>
          </div>
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div
            className="fixed inset-0 z-40 lg:hidden bg-black/20"
            onClick={() => setMobileMenuOpen(false)}
          >
            <aside
              className="w-64 h-full bg-white border-r border-[#E2E8F0] p-4 flex flex-col gap-1"
              onClick={(e) => e.stopPropagation()}
            >
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.label}
                    to={item.to}
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-[#111827] hover:bg-[#F1F5F9]"
                  >
                    <Icon className="h-4 w-4 text-[#64748B]" />
                    {item.label}
                  </Link>
                );
              })}
            </aside>
          </div>
        )}

        {/* Main Content */}
        <main className="flex-1 min-w-0">{children}</main>
      </div>
    </div>
  );
}
