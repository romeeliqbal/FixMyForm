import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { JOB_STAGE_LABELS, type JobStage } from '@fixmyform/shared';
import { apiRequest, ApiError } from '@/services/api';
import { AppShell } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { DocumentUploader } from '@/components/upload/DocumentUploader';
import { DocumentPreview } from '@/components/document/DocumentPreview';
import { GuidedAssistant } from '@/components/assistant/GuidedAssistant';
import type {
  AnalysisJobRecord,
  ApplicationRecord,
  DocumentRecord,
  WorkspaceField,
} from '@/types/app';
import { toast } from 'sonner';

export function WorkspacePage() {
  const { id: applicationId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [activePage, setActivePage] = useState<number>(1);
  const [startingAnalysis, setStartingAnalysis] = useState(false);

  const {
    data: appData,
    isLoading: loadingApp,
    refetch: refetchApp,
  } = useQuery({
    queryKey: ['application', applicationId],
    queryFn: () =>
      apiRequest<{
        application: ApplicationRecord;
        documents: DocumentRecord[];
        latestJob: AnalysisJobRecord | null;
      }>(`/applications/${applicationId}`),
    enabled: Boolean(applicationId),
  });

  const latestDoc = appData?.documents?.[0] ?? null;

  // Fetch signed preview URL when document exists
  useEffect(() => {
    if (!latestDoc?.id) return;
    apiRequest<{ previewUrl: string }>(`/documents/${latestDoc.id}`)
      .then((res) => setPreviewUrl(res.previewUrl))
      .catch(() => {});
  }, [latestDoc?.id]);

  // Resume active job polling if latest job is in progress
  useEffect(() => {
    const job = appData?.latestJob;
    if (job && job.status !== 'completed' && job.status !== 'failed') {
      setActiveJobId(job.id);
    }
  }, [appData?.latestJob?.id, appData?.latestJob?.status]);

  const { data: jobData } = useQuery({
    queryKey: ['job', activeJobId],
    queryFn: () => apiRequest<{ job: AnalysisJobRecord }>(`/jobs/${activeJobId}`),
    enabled: Boolean(activeJobId),
    refetchInterval: (query) => {
      const status = query.state.data?.job?.status;
      if (status === 'completed' || status === 'failed') return false;
      return 2000;
    },
  });

  const currentJob = jobData?.job ?? appData?.latestJob ?? null;

  useEffect(() => {
    if (jobData?.job?.status === 'completed') {
      toast.success('Document analysis complete!');
      setActiveJobId(null);
      refetchApp();
      queryClient.invalidateQueries({ queryKey: ['fields', applicationId] });
    } else if (jobData?.job?.status === 'failed') {
      toast.error(jobData.job.error_message || 'Document analysis failed.');
      setActiveJobId(null);
      refetchApp();
    }
  }, [jobData?.job?.status]);

  const { data: fieldsData, refetch: refetchFields } = useQuery({
    queryKey: ['fields', applicationId],
    queryFn: () =>
      apiRequest<{ fields: WorkspaceField[] }>(`/applications/${applicationId}/fields`),
    enabled: Boolean(applicationId) && latestDoc?.processing_status === 'analyzed',
  });

  const handleStartAnalysis = async () => {
    if (!applicationId) return;
    setStartingAnalysis(true);
    try {
      const res = await apiRequest<{ job: AnalysisJobRecord }>(
        `/applications/${applicationId}/analyze`,
        { method: 'POST' }
      );
      setActiveJobId(res.job.id);
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : 'Could not start document analysis.'
      );
    } finally {
      setStartingAnalysis(false);
    }
  };

  const handleAnswerSaved = async (fieldId: string, answerValue: string | null) => {
    await apiRequest(`/applications/${applicationId}/answers/${fieldId}`, {
      method: 'PUT',
      body: JSON.stringify({ answerValue }),
    });
    await refetchFields();
    queryClient.invalidateQueries({ queryKey: ['application', applicationId] });
  };

  if (loadingApp) {
    return (
      <AppShell title="Workspace">
        <div className="p-8 flex items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-[#2563EB]" />
        </div>
      </AppShell>
    );
  }

  const application = appData?.application;
  if (!application) {
    return (
      <AppShell title="Not Found">
        <div className="p-8 text-center space-y-3">
          <p className="text-sm text-[#64748B]">Application not found.</p>
          <Button onClick={() => navigate('/dashboard')}>Back to Dashboard</Button>
        </div>
      </AppShell>
    );
  }

  const fields = fieldsData?.fields ?? [];
  const isAnalyzing =
    Boolean(activeJobId) ||
    (currentJob &&
      currentJob.status !== 'completed' &&
      currentJob.status !== 'failed');

  return (
    <AppShell
      title={application.title}
      actions={
        fields.length > 0 ? (
          <Button
            size="sm"
            variant="secondary"
            onClick={() => navigate(`/applications/${application.id}/review`)}
          >
            <ClipboardCheck className="h-4 w-4" />
            Review & Export
          </Button>
        ) : null
      }
    >
      <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
        {/* Step 1: No document uploaded yet */}
        {!latestDoc && (
          <div className="max-w-2xl mx-auto">
            <DocumentUploader
              applicationId={application.id}
              onUploaded={(res) => {
                setPreviewUrl(res.previewUrl);
                refetchApp();
                toast.success('Document uploaded! Ready for Gemini analysis.');
              }}
            />
          </div>
        )}

        {/* Step 2: Document uploaded — Split Workspace */}
        {latestDoc && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left / Top: Document Preview */}
            <div className="lg:col-span-6">
              {previewUrl ? (
                <DocumentPreview
                  previewUrl={previewUrl}
                  mimeType={latestDoc.mime_type}
                  filename={latestDoc.original_filename}
                  activePage={activePage}
                  onPageChange={setActivePage}
                />
              ) : (
                <div className="rounded-xl border border-[#E2E8F0] bg-white p-8 text-center text-sm text-[#64748B]">
                  Loading document preview...
                </div>
              )}
            </div>

            {/* Right / Bottom: Analysis State or Guided Assistant */}
            <div className="lg:col-span-6 space-y-4">
              {isAnalyzing && currentJob && (
                <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-4">
                  <div className="flex items-center gap-3">
                    <Loader2 className="h-5 w-5 animate-spin text-[#2563EB]" />
                    <div>
                      <h2 className="font-semibold text-[#111827]">
                        Analyzing Form with Gemini
                      </h2>
                      <p className="text-xs text-[#64748B]">
                        Current stage:{' '}
                        <span className="font-medium text-[#2563EB]">
                          {JOB_STAGE_LABELS[currentJob.status as JobStage] ??
                            currentJob.status}
                        </span>
                      </p>
                    </div>
                  </div>
                  <p className="text-xs text-[#64748B]">
                    Extracting form fields, instructions, page references, and plain-English
                    explanations. This may take 10–30 seconds depending on page count.
                  </p>
                </div>
              )}

              {!isAnalyzing && latestDoc.processing_status !== 'analyzed' && (
                <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="text-lg font-semibold text-[#111827]">
                        Ready to Analyze Document
                      </h2>
                      <p className="text-sm text-[#64748B] mt-1">
                        {latestDoc.original_filename} ({latestDoc.page_count} page
                        {latestDoc.page_count === 1 ? '' : 's'})
                      </p>
                    </div>
                    <Badge variant="secondary">
                      {latestDoc.document_kind.replace(/_/g, ' ')}
                    </Badge>
                  </div>

                  {currentJob?.status === 'failed' && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-3 text-sm text-[#DC2626]"
                    >
                      <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
                      <span>
                        {currentJob.error_message ||
                          'Previous analysis attempt failed. Please try again.'}
                      </span>
                    </div>
                  )}

                  <Button
                    size="lg"
                    className="w-full"
                    onClick={handleStartAnalysis}
                    disabled={startingAnalysis}
                  >
                    <Sparkles className="h-4 w-4" />
                    {startingAnalysis
                      ? 'Starting Analysis...'
                      : currentJob?.status === 'failed'
                      ? 'Retry Gemini Analysis'
                      : 'Analyze Form with Gemini'}
                  </Button>
                </div>
              )}

              {!isAnalyzing &&
                latestDoc.processing_status === 'analyzed' &&
                fields.length > 0 && (
                  <>
                    {application.summary && (
                      <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#16A34A]">
                            <CheckCircle2 className="h-4 w-4" />
                            Extracted {fields.length} form fields
                          </span>
                          <button
                            type="button"
                            onClick={handleStartAnalysis}
                            disabled={startingAnalysis}
                            className="inline-flex items-center gap-1 text-xs text-[#64748B] hover:text-[#111827] cursor-pointer"
                          >
                            <RefreshCw className="h-3 w-3" />
                            Re-analyze
                          </button>
                        </div>
                        <p className="text-xs text-[#475569]">{application.summary}</p>
                      </div>
                    )}

                    <GuidedAssistant
                      applicationId={application.id}
                      fields={fields}
                      onAnswerSaved={handleAnswerSaved}
                      onActivePageChange={setActivePage}
                      onGoToReview={() =>
                        navigate(`/applications/${application.id}/review`)
                      }
                    />
                  </>
                )}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
