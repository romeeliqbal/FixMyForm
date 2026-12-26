import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, History, Trash2 } from 'lucide-react';
import { apiRequest } from '@/services/api';
import { AppShell } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';

interface AutofillHistorySession {
  id: string;
  target_url: string;
  target_origin: string;
  page_title: string | null;
  status:
    | 'analyzing'
    | 'awaiting_review'
    | 'filling'
    | 'completed'
    | 'partially_completed'
    | 'failed'
    | 'cancelled';
  fields_identified: number;
  fields_filled: number;
  fields_needing_review: number;
  documents_attached: number;
  step_number: number;
  created_at: string;
}

const STATUS_BADGES: Record<
  AutofillHistorySession['status'],
  { label: string; variant: 'default' | 'secondary' | 'success' | 'warning' | 'destructive' }
> = {
  analyzing: { label: 'Analyzing', variant: 'warning' },
  awaiting_review: { label: 'Awaiting Review', variant: 'default' },
  filling: { label: 'Filling', variant: 'warning' },
  completed: { label: 'Completed (Filled)', variant: 'success' },
  partially_completed: { label: 'Partially Completed', variant: 'warning' },
  failed: { label: 'Failed', variant: 'destructive' },
  cancelled: { label: 'Cancelled', variant: 'secondary' },
};

export function HistoryPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data, isLoading, error } = useQuery({
    queryKey: ['autofill-history'],
    queryFn: () =>
      apiRequest<{ sessions: AutofillHistorySession[] }>('/autofill/history'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/autofill/history/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['autofill-history'] });
      toast.success('History entry deleted.');
    },
    onError: () => {
      toast.error('Failed to delete history entry.');
    },
  });

  const sessions = data?.sessions ?? [];

  return (
    <AppShell title="Application History">
      <div className="mx-auto max-w-5xl p-4 sm:p-6 lg:p-8 space-y-6">
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-2">
          <h1 className="text-xl font-bold text-[#111827]">Application History</h1>
          <p className="text-xs text-[#64748B]">
            &ldquo;Completed&rdquo; means FixMyForm finished filling the approved fields
            on the page—it never submits an application on your behalf.
          </p>
        </div>

        {isLoading && (
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-8 text-center text-sm text-[#64748B]">
            Loading application history...
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-sm text-[#DC2626]">
            Failed to load history. Ensure database migrations are applied.
          </div>
        )}

        {!isLoading && !error && sessions.length === 0 && (
          <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-white p-12 text-center space-y-3">
            <History className="h-10 w-10 text-[#94A3B8] mx-auto" />
            <p className="text-sm text-[#64748B]">No autofill sessions recorded yet.</p>
            <Button onClick={() => navigate('/autofill')}>Start New Application</Button>
          </div>
        )}

        {sessions.length > 0 && (
          <div className="space-y-3">
            {sessions.map((s) => {
              const badge = STATUS_BADGES[s.status] ?? {
                label: s.status,
                variant: 'secondary' as const,
              };
              return (
                <div
                  key={s.id}
                  className="rounded-xl border border-[#E2E8F0] bg-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold text-sm text-[#111827]">
                        {s.page_title || s.target_origin}
                      </h3>
                      <Badge variant={badge.variant}>{badge.label}</Badge>
                      <Badge variant="secondary">Step {s.step_number}</Badge>
                    </div>
                    <p className="text-xs text-[#64748B]">
                      {s.target_origin} • {new Date(s.created_at).toLocaleString()}
                    </p>
                    <p className="text-xs text-[#475569]">
                      Identified: <strong>{s.fields_identified}</strong> • Filled:{' '}
                      <strong>{s.fields_filled}</strong> • Needs Review:{' '}
                      <strong>{s.fields_needing_review}</strong> • Documents Attached:{' '}
                      <strong>{s.documents_attached}</strong>
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => navigate(`/autofill/review/${s.id}`)}
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Open Review
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => {
                        if (window.confirm('Delete this history record?')) {
                          deleteMutation.mutate(s.id);
                        }
                      }}
                      aria-label="Delete history record"
                    >
                      <Trash2 className="h-4 w-4 text-[#DC2626]" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}
