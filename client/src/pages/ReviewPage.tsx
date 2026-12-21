import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  FileCheck,
  Info,
  Loader2,
  ShieldAlert,
} from 'lucide-react';
import type { ReadinessReport, RequirementStatus } from '@fixmyform/shared';
import { apiRequest, ApiError } from '@/services/api';
import { AppShell } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Input } from '@/components/ui/input';
import type {
  ApplicationRecord,
  ExportRecord,
  WorkspaceField,
  WorkspaceRequirement,
} from '@/types/app';
import { toast } from 'sonner';

export function ReviewPage() {
  const { id: applicationId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [generating, setGenerating] = useState(false);
  const [validating, setValidating] = useState(false);
  const [generationNote, setGenerationNote] = useState<string | null>(null);
  const [editingFieldId, setEditingFieldId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');

  const { data: appData } = useQuery({
    queryKey: ['application', applicationId],
    queryFn: () =>
      apiRequest<{ application: ApplicationRecord }>(`/applications/${applicationId}`),
    enabled: Boolean(applicationId),
  });

  const { data: fieldsData, refetch: refetchFields } = useQuery({
    queryKey: ['fields', applicationId],
    queryFn: () =>
      apiRequest<{ fields: WorkspaceField[] }>(`/applications/${applicationId}/fields`),
    enabled: Boolean(applicationId),
  });

  const { data: reqData, refetch: refetchReqs } = useQuery({
    queryKey: ['requirements', applicationId],
    queryFn: () =>
      apiRequest<{ requirements: WorkspaceRequirement[] }>(
        `/applications/${applicationId}/requirements`
      ),
    enabled: Boolean(applicationId),
  });

  const { data: readinessData, refetch: refetchReadiness } = useQuery({
    queryKey: ['readiness', applicationId],
    queryFn: () =>
      apiRequest<{ readiness: ReadinessReport }>(
        `/applications/${applicationId}/readiness`
      ),
    enabled: Boolean(applicationId),
  });

  const { data: exportsData, refetch: refetchExports } = useQuery({
    queryKey: ['exports', applicationId],
    queryFn: () =>
      apiRequest<{ exports: ExportRecord[] }>(`/applications/${applicationId}/exports`),
    enabled: Boolean(applicationId),
  });

  const handleRunValidation = async () => {
    setValidating(true);
    try {
      await apiRequest(`/applications/${applicationId}/validate`, { method: 'POST' });
      await refetchReadiness();
      toast.success('Validation checks completed.');
    } catch {
      toast.error('Failed to run validation.');
    } finally {
      setValidating(false);
    }
  };

  const handleSaveInlineAnswer = async (fieldId: string) => {
    try {
      await apiRequest(`/applications/${applicationId}/answers/${fieldId}`, {
        method: 'PUT',
        body: JSON.stringify({
          answerValue: editValue.trim() === '' ? null : editValue,
        }),
      });
      setEditingFieldId(null);
      await Promise.all([refetchFields(), refetchReadiness()]);
      queryClient.invalidateQueries({ queryKey: ['applications'] });
      toast.success('Answer updated.');
    } catch {
      toast.error('Failed to update answer.');
    }
  };

  const handleRequirementStatus = async (reqId: string, status: RequirementStatus) => {
    try {
      await apiRequest(`/applications/${applicationId}/requirements/${reqId}`, {
        method: 'PUT',
        body: JSON.stringify({ status }),
      });
      await Promise.all([refetchReqs(), refetchReadiness()]);
      toast.success('Requirement checklist updated.');
    } catch {
      toast.error('Could not update requirement status.');
    }
  };

  const handleGenerateDraft = async () => {
    if (
      !window.confirm(
        'Have you reviewed your answers and supporting documents? This will generate a downloadable PDF draft.'
      )
    ) {
      return;
    }

    setGenerating(true);
    setGenerationNote(null);
    try {
      const res = await apiRequest<{
        export: ExportRecord;
        downloadUrl: string;
        note: string;
      }>(`/applications/${applicationId}/generate`, { method: 'POST' });

      setGenerationNote(res.note);
      await refetchExports();
      toast.success('Draft generated successfully!');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to generate draft.');
    } finally {
      setGenerating(false);
    }
  };

  const application = appData?.application;
  const fields = fieldsData?.fields ?? [];
  const requirements = reqData?.requirements ?? [];
  const readiness = readinessData?.readiness;
  const exportsList = exportsData?.exports ?? [];

  return (
    <AppShell
      title={application ? `${application.title} — Review` : 'Review'}
      actions={
        <Button
          size="sm"
          variant="secondary"
          onClick={() => navigate(`/applications/${applicationId}`)}
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Workspace
        </Button>
      }
    >
      <div className="mx-auto max-w-5xl p-4 sm:p-6 lg:p-8 space-y-6">
        {/* Completeness & Readiness Card */}
        {readiness && (
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="text-xl font-bold text-[#111827]">
                  Application Completeness: {readiness.completenessPercentage}%
                </h1>
                <p className="text-xs text-[#64748B] mt-1">{readiness.disclaimer}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleRunValidation}
                  disabled={validating}
                >
                  {validating ? 'Checking...' : 'Run Consistency Check'}
                </Button>
                <Button onClick={handleGenerateDraft} disabled={generating}>
                  {generating ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Generating...
                    </>
                  ) : (
                    <>
                      <FileCheck className="h-4 w-4" />
                      Generate Draft PDF
                    </>
                  )}
                </Button>
              </div>
            </div>

            <Progress value={readiness.completenessPercentage} className="h-3" />

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="rounded-lg border border-[#E2E8F0] p-3">
                <p className="text-[#64748B]">Required Fields (40%)</p>
                <p className="text-sm font-semibold text-[#111827] mt-1">
                  {readiness.breakdown.requiredFields.completed} /{' '}
                  {readiness.breakdown.requiredFields.total}
                </p>
              </div>
              <div className="rounded-lg border border-[#E2E8F0] p-3">
                <p className="text-[#64748B]">Format Checks (25%)</p>
                <p className="text-sm font-semibold text-[#111827] mt-1">
                  {readiness.breakdown.formatAndConsistency.passed} /{' '}
                  {readiness.breakdown.formatAndConsistency.total}
                </p>
              </div>
              <div className="rounded-lg border border-[#E2E8F0] p-3">
                <p className="text-[#64748B]">Supporting Docs (25%)</p>
                <p className="text-sm font-semibold text-[#111827] mt-1">
                  {readiness.breakdown.requiredDocuments.provided} /{' '}
                  {readiness.breakdown.requiredDocuments.total}
                </p>
              </div>
              <div className="rounded-lg border border-[#E2E8F0] p-3">
                <p className="text-[#64748B]">Declarations (10%)</p>
                <p className="text-sm font-semibold text-[#111827] mt-1">
                  {readiness.breakdown.declarations.confirmed} /{' '}
                  {readiness.breakdown.declarations.total}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Generated Exports */}
        {(generationNote || exportsList.length > 0) && (
          <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#16A34A]">
              <CheckCircle2 className="h-4 w-4" />
              Generated Drafts
            </div>
            {generationNote && (
              <p className="text-xs text-[#166534]">{generationNote}</p>
            )}
            <div className="space-y-2">
              {exportsList.map((exp) => (
                <div
                  key={exp.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white border border-[#DCFCE7] p-3"
                >
                  <div>
                    <p className="text-sm font-medium text-[#111827]">{exp.filename}</p>
                    <p className="text-xs text-[#64748B]">
                      {exp.export_type === 'filled_pdf'
                        ? 'Interactive Filled PDF'
                        : 'Structured Answer & Checklist PDF'}{' '}
                      • {new Date(exp.created_at).toLocaleString()}
                    </p>
                  </div>
                  {exp.downloadUrl && (
                    <Button size="sm" asChild>
                      <a href={exp.downloadUrl} target="_blank" rel="noreferrer" download>
                        <Download className="h-4 w-4" />
                        Download PDF
                      </a>
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Validation Warnings & Human Verification */}
        {readiness &&
          (readiness.warnings.length > 0 || readiness.needsReviewItems.length > 0) && (
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-4">
              <h2 className="text-base font-semibold text-[#111827] flex items-center gap-2">
                <ShieldAlert className="h-5 w-5 text-[#D97706]" />
                Issues & Items Requiring Review
              </h2>

              <div className="space-y-2.5">
                {readiness.warnings.map((w) => (
                  <div
                    key={w.id}
                    className={`flex items-start gap-2.5 rounded-lg border p-3 text-sm ${
                      w.severity === 'error'
                        ? 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]'
                        : 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]'
                    }`}
                  >
                    {w.severity === 'error' ? (
                      <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
                    )}
                    <div className="space-y-0.5">
                      <p className="font-medium">
                        <span className="uppercase text-[10px] tracking-wider mr-2 opacity-75">
                          [{w.category.replace(/_/g, ' ')}]
                        </span>
                        {w.message}
                      </p>
                      {w.suggestion && <p className="text-xs opacity-90">{w.suggestion}</p>}
                    </div>
                  </div>
                ))}

                {readiness.needsReviewItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-start gap-2.5 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] p-3 text-sm text-[#1E3A8A]"
                  >
                    <Info className="h-4 w-4 mt-0.5 shrink-0" />
                    <div>
                      <p className="font-medium">{item.message}</p>
                      {item.suggestion && (
                        <p className="text-xs opacity-90">{item.suggestion}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

        {/* Supporting Documents Checklist */}
        {requirements.length > 0 && (
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-4">
            <h2 className="text-base font-semibold text-[#111827]">
              Supporting Documents Checklist
            </h2>
            <div className="divide-y divide-[#F1F5F9]">
              {requirements.map((req) => (
                <div
                  key={req.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-sm text-[#111827]">{req.name}</span>
                      <Badge variant={req.required ? 'warning' : 'secondary'}>
                        {req.required ? 'Required' : 'Optional'}
                      </Badge>
                      <Badge variant="secondary">Page {req.page}</Badge>
                    </div>
                    <p className="text-xs text-[#64748B]">Evidence: {req.evidence}</p>
                  </div>

                  <select
                    aria-label={`Status for ${req.name}`}
                    value={req.status}
                    onChange={(e) =>
                      handleRequirementStatus(req.id, e.target.value as RequirementStatus)
                    }
                    className="h-9 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-xs font-medium text-[#111827]"
                  >
                    <option value="not_provided">Not Ready</option>
                    <option value="provided">Ready / Attached</option>
                    <option value="verified">Verified</option>
                    <option value="not_applicable">Not Applicable</option>
                  </select>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Editable Answers Table */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-4">
          <h2 className="text-base font-semibold text-[#111827]">
            Extracted Fields & Answers ({fields.length})
          </h2>

          <div className="divide-y divide-[#F1F5F9]">
            {fields.map((field) => {
              const isEditing = editingFieldId === field.id;
              return (
                <div
                  key={field.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 max-w-xl">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-[#111827]">
                        {field.label}
                      </span>
                      <Badge variant="secondary">Page {field.page}</Badge>
                      {field.required && <Badge variant="warning">Required</Badge>}
                    </div>

                    {isEditing ? (
                      <div className="flex items-center gap-2 pt-1">
                        <Input
                          value={editValue}
                          onChange={(e) => setEditValue(e.target.value)}
                          className="h-9"
                        />
                        <Button
                          size="sm"
                          onClick={() => handleSaveInlineAnswer(field.id)}
                        >
                          Save
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setEditingFieldId(null)}
                        >
                          Cancel
                        </Button>
                      </div>
                    ) : (
                      <p
                        className={`text-sm ${
                          field.answer ? 'text-[#111827]' : 'text-[#DC2626] italic'
                        }`}
                      >
                        {field.answer || 'Not answered yet'}
                      </p>
                    )}
                  </div>

                  {!isEditing && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setEditingFieldId(field.id);
                        setEditValue(field.answer ?? '');
                      }}
                    >
                      Edit
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
