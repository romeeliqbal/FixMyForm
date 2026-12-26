import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  FileText,
  FolderOpen,
  Laptop,
  Plus,
  Sparkles,
  Trash2,
  User,
} from 'lucide-react';
import { apiRequest } from '@/services/api';
import { useAuth } from '@/contexts/AuthContext';
import { AppShell } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { CreateApplicationDialog } from '@/components/dashboard/CreateApplicationDialog';
import type { ApplicationRecord } from '@/types/app';
import { toast } from 'sonner';

interface DashboardSummary {
  profileCompleteness: number;
  documentCount: number;
  recentSessions: Array<{
    id: string;
    target_origin: string;
    page_title: string | null;
    status: string;
    fields_filled: number;
    fields_identified: number;
    created_at: string;
  }>;
  recentActivity: Array<{
    id: string;
    event_type: string;
    summary: string;
    created_at: string;
  }>;
}

const STATUS_BADGE: Record<
  string,
  { label: string; variant: 'default' | 'secondary' | 'success' | 'warning' }
> = {
  draft: { label: 'Draft', variant: 'secondary' },
  uploaded: { label: 'Uploaded', variant: 'default' },
  analyzing: { label: 'Analyzing', variant: 'warning' },
  in_progress: { label: 'In Progress', variant: 'default' },
  ready_for_review: { label: 'Ready for Review', variant: 'success' },
  completed: { label: 'Completed', variant: 'success' },
};

export function DashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);

  const { data: summaryData } = useQuery({
    queryKey: ['dashboard-summary'],
    queryFn: () => apiRequest<DashboardSummary>('/dashboard/summary'),
  });

  const { data, isLoading, error } = useQuery({
    queryKey: ['applications'],
    queryFn: () => apiRequest<{ applications: ApplicationRecord[] }>('/applications'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/applications/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['applications'] });
      toast.success('Application deleted.');
    },
    onError: () => {
      toast.error('Could not delete application.');
    },
  });

  const applications = data?.applications ?? [];
  const displayName =
    (user?.user_metadata?.full_name as string | undefined) || user?.email || 'Applicant';

  return (
    <AppShell
      title="Dashboard"
      actions={
        <Button size="sm" onClick={() => navigate('/autofill')}>
          <Sparkles className="h-4 w-4" />
          Start New Application
        </Button>
      }
    >
      <div className="mx-auto max-w-5xl p-4 sm:p-6 lg:p-8 space-y-6">
        {/* Mobile notice */}
        <div className="md:hidden rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] p-3.5 flex items-start gap-2.5 text-xs text-[#1E3A8A]">
          <Laptop className="h-4 w-4 shrink-0 mt-0.5" />
          <span>
            The FixMyForm web app works on mobile, but Chrome extension autofill requires
            desktop Chrome.
          </span>
        </div>

        {/* Welcome Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-[#E2E8F0] bg-white p-6">
          <div>
            <h1 className="text-2xl font-bold text-[#111827]">
              Welcome, {displayName}
            </h1>
            <p className="text-sm text-[#64748B] mt-1">
              Save your personal info and documents once, then autofill online
              applications with full review and control.
            </p>
          </div>
          <Button onClick={() => navigate('/autofill')} className="shrink-0">
            <Sparkles className="h-4 w-4" />
            Start New Application
          </Button>
        </div>

        {/* Vault Overview Cards */}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-[#111827] flex items-center gap-2">
                <User className="h-4 w-4 text-[#2563EB]" />
                Profile Completeness
              </span>
              <span className="text-sm font-bold text-[#2563EB]">
                {summaryData?.profileCompleteness ?? 0}%
              </span>
            </div>
            <Progress value={summaryData?.profileCompleteness ?? 0} />
            <Link
              to="/profile"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:underline"
            >
              Update My Profile <ArrowRight className="h-3 w-3" />
            </Link>
          </div>

          <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-[#111827] flex items-center gap-2">
                <FolderOpen className="h-4 w-4 text-[#2563EB]" />
                Document Vault
              </span>
              <span className="text-lg font-bold text-[#111827]">
                {summaryData?.documentCount ?? 0} files
              </span>
            </div>
            <p className="text-xs text-[#64748B]">
              Stored privately in Supabase Storage with signed-URL session access.
            </p>
            <Link
              to="/documents"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:underline"
            >
              Manage My Documents <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        </div>

        {/* Recent Autofill Sessions & Activity */}
        {summaryData &&
          (summaryData.recentSessions.length > 0 ||
            summaryData.recentActivity.length > 0) && (
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-[#111827]">
                    Recent Autofill Sessions
                  </h2>
                  <Link
                    to="/history"
                    className="text-xs font-medium text-[#2563EB] hover:underline"
                  >
                    View all
                  </Link>
                </div>
                <div className="divide-y divide-[#F1F5F9]">
                  {summaryData.recentSessions.map((s) => (
                    <div
                      key={s.id}
                      className="py-2.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <p className="font-medium text-[#111827]">
                          {s.page_title || s.target_origin}
                        </p>
                        <p className="text-[#64748B]">
                          {s.fields_filled}/{s.fields_identified} filled • {s.status}
                        </p>
                      </div>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => navigate(`/autofill/review/${s.id}`)}
                      >
                        Review
                      </Button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-3">
                <h2 className="text-sm font-semibold text-[#111827]">Recent Activity</h2>
                <div className="divide-y divide-[#F1F5F9]">
                  {summaryData.recentActivity.map((act) => (
                    <div key={act.id} className="py-2 text-xs">
                      <p className="text-[#111827]">{act.summary}</p>
                      <p className="text-[#94A3B8]">
                        {new Date(act.created_at).toLocaleString()}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

        {/* PDF Form Applications Section */}
        <div className="flex items-center justify-between pt-2">
          <h2 className="text-base font-semibold text-[#111827]">
            Uploaded PDF Form Drafts
          </h2>
          <Button size="sm" variant="secondary" onClick={() => setDialogOpen(true)}>
            <Plus className="h-4 w-4" />
            Upload PDF Form
          </Button>
        </div>

        {isLoading && (
          <div className="grid gap-4 sm:grid-cols-2">
            {[1, 2].map((n) => (
              <div
                key={n}
                className="h-40 rounded-xl border border-[#E2E8F0] bg-white p-5 animate-pulse"
              />
            ))}
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-sm text-[#DC2626]">
            Failed to load applications. Check your backend and Supabase connection.
          </div>
        )}

        {!isLoading && !error && applications.length === 0 && (
          <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-white p-10 text-center space-y-3">
            <FileText className="h-9 w-9 text-[#94A3B8] mx-auto" />
            <div className="space-y-1">
              <h3 className="text-base font-semibold text-[#111827]">
                No uploaded PDF forms yet
              </h3>
              <p className="text-xs text-[#64748B] max-w-md mx-auto">
                Prefer filling a live website? Use{' '}
                <Link to="/autofill" className="text-[#2563EB] underline">
                  Auto Fill Application
                </Link>
                , or upload a PDF/image form here.
              </p>
            </div>
          </div>
        )}

        {!isLoading && applications.length > 0 && (
          <div className="grid gap-4 sm:grid-cols-2">
            {applications.map((app) => {
              const statusInfo = STATUS_BADGE[app.status] ?? {
                label: app.status,
                variant: 'secondary' as const,
              };

              return (
                <div
                  key={app.id}
                  className="rounded-xl border border-[#E2E8F0] bg-white p-5 flex flex-col justify-between gap-4 hover:border-[#CBD5E1] transition-colors"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-semibold text-[#111827] line-clamp-2">
                        {app.title}
                      </h3>
                      <Badge variant={statusInfo.variant}>{statusInfo.label}</Badge>
                    </div>
                    <p className="text-xs text-[#64748B] capitalize">
                      {(app.document_type ?? 'official_form').replace(/_/g, ' ')} • Updated{' '}
                      {new Date(app.updated_at).toLocaleDateString()}
                    </p>
                  </div>

                  <div className="space-y-2">
                    <div className="flex justify-between text-xs">
                      <span className="text-[#64748B]">Completeness</span>
                      <span className="font-medium text-[#111827]">
                        {app.completeness_percentage}%
                      </span>
                    </div>
                    <Progress value={app.completeness_percentage} />
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-[#F1F5F9]">
                    <button
                      type="button"
                      onClick={() => {
                        if (
                          window.confirm(
                            `Delete "${app.title}" and its uploaded documents? This cannot be undone.`
                          )
                        ) {
                          deleteMutation.mutate(app.id);
                        }
                      }}
                      className="inline-flex items-center gap-1 text-xs text-[#64748B] hover:text-[#DC2626] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </button>

                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => navigate(`/applications/${app.id}`)}
                    >
                      Open Workspace
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <CreateApplicationDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        onCreated={(app) => {
          setDialogOpen(false);
          queryClient.invalidateQueries({ queryKey: ['applications'] });
          navigate(`/applications/${app.id}`);
        }}
      />
    </AppShell>
  );
}
