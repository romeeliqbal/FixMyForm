import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  Globe,
  HelpCircle,
  Lock,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type { ReviewCategoryGroup } from '@fixmyform/shared';
import { apiRequest, ApiError } from '@/services/api';
import { AppShell } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';

export interface AutofillReviewMapping {
  id: string;
  field_id: string;
  field_label: string;
  field_type: string;
  profile_key: string | null;
  document_id: string | null;
  category_group: ReviewCategoryGroup;
  confidence: 'high' | 'medium' | 'low';
  sensitive: boolean;
  needs_confirmation: boolean;
  included: boolean;
  fill_status: string;
  reason: string | null;
}

export interface AutofillSessionRecord {
  id: string;
  target_url: string;
  target_origin: string;
  page_title: string | null;
  status: string;
  step_number: number;
  approved_at: string | null;
  approved_origin: string | null;
}

interface SessionResponse {
  session: AutofillSessionRecord;
  items: AutofillReviewMapping[];
}

const GROUP_CONFIG: Array<{
  key: ReviewCategoryGroup;
  title: string;
  description: string;
  icon: typeof CheckCircle2;
  badgeVariant: 'success' | 'warning' | 'destructive' | 'default';
}> = [
  {
    key: 'verified',
    title: 'Verified',
    description: 'High-confidence matches ready to fill.',
    icon: CheckCircle2,
    badgeVariant: 'success',
  },
  {
    key: 'needs_review',
    title: 'Needs Review',
    description: 'Sensitive, uncertain, or manual-only controls requiring your decision.',
    icon: AlertTriangle,
    badgeVariant: 'warning',
  },
  {
    key: 'missing',
    title: 'Missing',
    description: 'No matching value in your Personal Information Vault. Enter an override or skip.',
    icon: HelpCircle,
    badgeVariant: 'destructive',
  },
  {
    key: 'documents',
    title: 'Documents',
    description: 'File upload inputs matched against your Document Vault.',
    icon: FileText,
    badgeVariant: 'default',
  },
];

export function AutofillReviewPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();

  const [includedMap, setIncludedMap] = useState<Record<string, boolean>>({});
  const [overrides, setOverrides] = useState<Record<string, string>>({});

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['autofill-session', sessionId],
    queryFn: () => apiRequest<SessionResponse>(`/autofill/sessions/${sessionId}`),
    enabled: Boolean(sessionId),
  });

  useEffect(() => {
    if (!data?.items) return;
    const initialIncluded: Record<string, boolean> = {};
    for (const item of data.items) {
      initialIncluded[item.field_id] = item.included && item.fill_status !== 'manual';
    }
    setIncludedMap(initialIncluded);
  }, [data?.items]);

  const approveMutation = useMutation({
    mutationFn: async () => {
      if (!data?.session) throw new Error('Session not loaded');
      const includedFieldIds = Object.entries(includedMap)
        .filter(([, v]) => v)
        .map(([k]) => k);

      return apiRequest<{
        approved: boolean;
        approvedOrigin: string;
        stepNumber: number;
        fillInstructions: unknown[];
      }>(`/autofill/sessions/${data.session.id}/approve`, {
        method: 'POST',
        body: JSON.stringify({
          approvedOrigin: data.session.target_origin,
          stepNumber: data.session.step_number,
          includedFieldIds,
          overrides,
        }),
      });
    },
    onSuccess: (res) => {
      toast.success(
        `Approved ${res.fillInstructions.length} fields for ${res.approvedOrigin} (Step ${res.stepNumber}).`
      );
      refetch();
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : 'Approval failed.');
    },
  });

  const cancelMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/autofill/sessions/${sessionId}/cancel`, { method: 'POST' }),
    onSuccess: () => {
      toast.info('Autofill session cancelled.');
      navigate('/dashboard');
    },
  });

  if (isLoading) {
    return (
      <AppShell title="Autofill Review">
        <div className="p-8 text-center text-sm text-[#64748B]">
          Loading autofill review...
        </div>
      </AppShell>
    );
  }

  if (error || !data?.session) {
    return (
      <AppShell title="Autofill Review">
        <div className="p-8 text-center space-y-3">
          <p className="text-sm text-[#DC2626]">Could not load autofill session.</p>
          <Button variant="secondary" onClick={() => navigate('/dashboard')}>
            Back to Dashboard
          </Button>
        </div>
      </AppShell>
    );
  }

  const { session, items } = data;
  const includedCount = Object.values(includedMap).filter(Boolean).length;

  return (
    <AppShell title="Review & Approve">
      <div className="mx-auto max-w-5xl p-4 sm:p-6 lg:p-8 space-y-6">
        {/* Domain & Approval Banner */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold text-[#111827]">
                  Review Proposed Autofill
                </h1>
                <Badge variant="default">Step {session.step_number}</Badge>
                {session.approved_at && <Badge variant="success">Approved</Badge>}
              </div>
              <p className="text-xs text-[#64748B] flex items-center gap-1.5">
                <Globe className="h-3.5 w-3.5 text-[#2563EB]" />
                Destination domain:{' '}
                <strong className="text-[#111827]">{session.target_origin}</strong>
              </p>
              <p className="text-xs text-[#64748B]">
                Nothing is written to the website until you approve. Approval applies only
                to this session, domain, and step. FixMyForm will never click Submit or
                agree to legal declarations.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                type="button"
                variant="outline"
                onClick={() => cancelMutation.mutate()}
                disabled={cancelMutation.isPending}
              >
                <XCircle className="h-4 w-4" />
                Cancel
              </Button>
              <Button
                type="button"
                onClick={() => approveMutation.mutate()}
                disabled={approveMutation.isPending || includedCount === 0}
              >
                <ShieldCheck className="h-4 w-4" />
                {approveMutation.isPending
                  ? 'Approving...'
                  : `Approve ${includedCount} Items for ${session.target_origin}`}
              </Button>
            </div>
          </div>
        </div>

        {/* Grouped Sections */}
        {GROUP_CONFIG.map((group) => {
          const groupItems = items.filter((i) => i.category_group === group.key);
          const Icon = group.icon;

          return (
            <div
              key={group.key}
              className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-[#111827] flex items-center gap-2">
                    <Icon className="h-4 w-4 text-[#2563EB]" />
                    {group.title} ({groupItems.length})
                  </h2>
                  <p className="text-xs text-[#64748B]">{group.description}</p>
                </div>
                <Badge variant={group.badgeVariant}>{group.title}</Badge>
              </div>

              {groupItems.length === 0 ? (
                <p className="text-xs text-[#94A3B8] py-2">No fields in this group.</p>
              ) : (
                <div className="divide-y divide-[#F1F5F9]">
                  {groupItems.map((item) => {
                    const isManualOnly = item.fill_status === 'manual';
                    const isIncluded = Boolean(includedMap[item.field_id]);

                    return (
                      <div
                        key={item.id}
                        className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="space-y-1 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-medium text-[#111827]">
                              {item.field_label}
                            </span>
                            <Badge variant="secondary">{item.field_type}</Badge>
                            {item.sensitive && (
                              <Badge variant="warning">
                                <Lock className="h-3 w-3 mr-1" />
                                Sensitive
                              </Badge>
                            )}
                            {item.profile_key && (
                              <Badge variant="secondary">Source: {item.profile_key}</Badge>
                            )}
                          </div>
                          {item.reason && (
                            <p className="text-xs text-[#64748B]">{item.reason}</p>
                          )}

                          {!isManualOnly && item.field_type !== 'file' && (
                            <div className="pt-1 max-w-md">
                              <Input
                                value={overrides[item.field_id] ?? ''}
                                onChange={(e) =>
                                  setOverrides((prev) => ({
                                    ...prev,
                                    [item.field_id]: e.target.value,
                                  }))
                                }
                                placeholder={
                                  item.sensitive
                                    ? 'Keep encrypted vault value or enter session override'
                                    : item.profile_key
                                    ? 'Use vault value or type override'
                                    : 'Enter value for this session'
                                }
                                className="h-8 text-xs"
                              />
                            </div>
                          )}
                        </div>

                        <label className="flex items-center gap-2 text-xs font-medium text-[#111827] shrink-0 cursor-pointer">
                          <input
                            type="checkbox"
                            disabled={isManualOnly}
                            checked={isIncluded}
                            onChange={(e) =>
                              setIncludedMap((prev) => ({
                                ...prev,
                                [item.field_id]: e.target.checked,
                              }))
                            }
                            className="h-4 w-4 rounded border-[#CBD5E1] text-[#2563EB]"
                          />
                          {isManualOnly ? 'Manual Only' : isIncluded ? 'Include' : 'Skip'}
                        </label>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </AppShell>
  );
}
