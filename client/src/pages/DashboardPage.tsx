import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { FileText, Plus, Trash2, ArrowRight } from 'lucide-react';
import { apiRequest } from '@/services/api';
import { useAuth } from '@/contexts/AuthContext';
import { AppShell } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { CreateApplicationDialog } from '@/components/dashboard/CreateApplicationDialog';
import type { ApplicationRecord } from '@/types/app';
import { toast } from 'sonner';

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
        <Button size="sm" onClick={() => setDialogOpen(true)}>
          <Plus className="h-4 w-4" />
          New Application
        </Button>
      }
    >
      <div className="mx-auto max-w-5xl p-4 sm:p-6 lg:p-8 space-y-6">
        {/* Welcome Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-[#E2E8F0] bg-white p-6">
          <div>
            <h1 className="text-2xl font-bold text-[#111827]">
              Welcome, {displayName}
            </h1>
            <p className="text-sm text-[#64748B] mt-1">
              Upload a form to extract questions, read simple English or Urdu
              explanations, and prepare your application draft.
            </p>
          </div>
          <Button onClick={() => setDialogOpen(true)} className="shrink-0">
            <Plus className="h-4 w-4" />
            New Application
          </Button>
        </div>

        {/* Applications List */}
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
          <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-white p-12 text-center space-y-4">
            <FileText className="h-10 w-10 text-[#94A3B8] mx-auto" />
            <div className="space-y-1">
              <h2 className="text-lg font-semibold text-[#111827]">
                No applications yet
              </h2>
              <p className="text-sm text-[#64748B] max-w-md mx-auto">
                Start your first scholarship, university admission, or financial assistance
                application by uploading a form PDF or photo.
              </p>
            </div>
            <Button onClick={() => setDialogOpen(true)}>
              <Plus className="h-4 w-4" />
              Create Your First Application
            </Button>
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
