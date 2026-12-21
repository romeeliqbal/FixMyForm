import type { Response, NextFunction } from 'express';
import { ExplainFieldSchema } from '@fixmyform/shared';
import type { AuthenticatedRequest } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { getSupabaseAdmin } from '../config/supabase.js';
import { logger } from '../config/logger.js';
import { assertApplicationOwnership } from '../utils/ownership.js';
import { downloadFromPrivateStorage } from '../services/storage/storageService.js';
import { processDocumentBuffer } from '../services/documents/documentProcessor.js';
import { analyzeDocumentWithGemini } from '../services/gemini/documentAnalyzer.js';
import { explainFieldWithGemini } from '../services/gemini/fieldExplainer.js';

async function runAnalysisJob(params: {
  jobId: string;
  applicationId: string;
  documentId: string;
  userId: string;
  storagePath: string;
  mimeType: string;
  preferredLanguage: string;
}) {
  const supabase = getSupabaseAdmin();

  const updateJobStage = async (stage: string, extra?: Record<string, unknown>) => {
    await supabase
      .from('analysis_jobs')
      .update({ status: stage, ...extra })
      .eq('id', params.jobId);
  };

  try {
    await updateJobStage('preparing_document', { started_at: new Date().toISOString() });
    await supabase
      .from('applications')
      .update({ status: 'analyzing' })
      .eq('id', params.applicationId);

    const fileBuffer = await downloadFromPrivateStorage(params.storagePath);

    await updateJobStage('extracting_content');
    const processed = await processDocumentBuffer(fileBuffer, params.mimeType);

    await updateJobStage('analyzing_with_gemini');
    const analysis = await analyzeDocumentWithGemini({
      fileBuffer: processed.normalizedBuffer,
      mimeType: processed.normalizedMimeType,
      extractedText: processed.extractedText,
      acroFormFieldNames: processed.acroFormFieldNames,
      pageCount: processed.pageCount,
      preferredLanguage: params.preferredLanguage,
    });

    await updateJobStage('saving_results');

    // Replace previous extracted fields and requirements for this application
    await supabase.from('extracted_fields').delete().eq('application_id', params.applicationId);
    await supabase.from('requirements').delete().eq('application_id', params.applicationId);

    if (analysis.fields.length > 0) {
      const fieldRows = analysis.fields.map((f, idx) => ({
        application_id: params.applicationId,
        document_id: params.documentId,
        field_key: f.id,
        label: f.label,
        field_type: f.type,
        required: f.required,
        section: f.section,
        instructions: f.instructions,
        explanation_en: f.explanation.en,
        explanation_ur: f.explanation.ur,
        options: f.options ?? null,
        page_number: f.page,
        confidence: f.confidence,
        sort_order: idx,
      }));

      const { error: fieldsErr } = await supabase.from('extracted_fields').insert(fieldRows);
      if (fieldsErr) {
        throw new Error(`Failed to save extracted fields: ${fieldsErr.message}`);
      }
    }

    if (analysis.requirements.length > 0) {
      const reqRows = analysis.requirements.map((r) => ({
        application_id: params.applicationId,
        name: r.name,
        required: r.required,
        source_evidence: r.evidence,
        page_number: r.page,
        status: 'not_provided',
      }));

      const { error: reqErr } = await supabase.from('requirements').insert(reqRows);
      if (reqErr) {
        throw new Error(`Failed to save requirements: ${reqErr.message}`);
      }
    }

    await supabase
      .from('documents')
      .update({
        processing_status: 'analyzed',
        page_count: processed.pageCount,
        document_kind: processed.kind,
      })
      .eq('id', params.documentId);

    await supabase
      .from('applications')
      .update({
        document_type: analysis.documentType,
        summary: analysis.summary,
        sections: analysis.sections,
        deadlines: analysis.deadlines,
        warnings: analysis.warnings,
        status: 'in_progress',
      })
      .eq('id', params.applicationId);

    await updateJobStage('completed', { completed_at: new Date().toISOString() });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Document analysis failed unexpectedly.';
    logger.error({ err, jobId: params.jobId }, 'Analysis job failed');

    await updateJobStage('failed', {
      error_message: message,
      completed_at: new Date().toISOString(),
    });
    await supabase
      .from('documents')
      .update({ processing_status: 'failed' })
      .eq('id', params.documentId);
    await supabase
      .from('applications')
      .update({ status: 'uploaded' })
      .eq('id', params.applicationId);
  }
}

export async function startAnalysis(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const applicationId = String(req.params.id);
    await assertApplicationOwnership(applicationId, req.user!.id);
    const supabase = getSupabaseAdmin();

    const { data: doc, error: docErr } = await supabase
      .from('documents')
      .select('*')
      .eq('application_id', applicationId)
      .eq('user_id', req.user!.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (docErr || !doc) {
      throw new AppError(
        400,
        'NO_DOCUMENT_UPLOADED',
        'Please upload a PDF or image form before starting analysis.'
      );
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('preferred_language')
      .eq('id', req.user!.id)
      .maybeSingle();

    const { data: job, error: jobErr } = await supabase
      .from('analysis_jobs')
      .insert({
        application_id: applicationId,
        document_id: doc.id,
        user_id: req.user!.id,
        status: 'queued',
      })
      .select()
      .single();

    if (jobErr || !job) {
      throw new AppError(500, 'JOB_CREATE_FAILED', 'Failed to queue analysis job.');
    }

    // Trigger asynchronous background processing
    void runAnalysisJob({
      jobId: job.id,
      applicationId,
      documentId: doc.id,
      userId: req.user!.id,
      storagePath: doc.storage_path,
      mimeType: doc.mime_type,
      preferredLanguage: profile?.preferred_language ?? 'en',
    });

    res.status(202).json({ job });
  } catch (err) {
    next(err);
  }
}

export async function getJobStatus(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const jobId = String(req.params.jobId);
    const supabase = getSupabaseAdmin();

    const { data: job, error } = await supabase
      .from('analysis_jobs')
      .select('*')
      .eq('id', jobId)
      .eq('user_id', req.user!.id)
      .single();

    if (error || !job) {
      throw new AppError(404, 'JOB_NOT_FOUND', 'Analysis job not found.');
    }

    res.json({ job });
  } catch (err) {
    next(err);
  }
}

export async function getApplicationFields(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const applicationId = String(req.params.id);
    await assertApplicationOwnership(applicationId, req.user!.id);
    const supabase = getSupabaseAdmin();

    const [{ data: fields, error: fErr }, { data: answers, error: aErr }] =
      await Promise.all([
        supabase
          .from('extracted_fields')
          .select('*')
          .eq('application_id', applicationId)
          .order('sort_order', { ascending: true }),
        supabase
          .from('answers')
          .select('*')
          .eq('application_id', applicationId)
          .eq('user_id', req.user!.id),
      ]);

    if (fErr || aErr) {
      throw new AppError(500, 'DB_ERROR', 'Failed to load application fields.');
    }

    const answerMap = new Map((answers ?? []).map((a) => [a.extracted_field_id, a]));

    const combined = (fields ?? []).map((f) => {
      const ans = answerMap.get(f.id);
      return {
        id: f.id,
        fieldKey: f.field_key,
        label: f.label,
        type: f.field_type,
        required: f.required,
        section: f.section,
        page: f.page_number,
        instructions: f.instructions,
        explanation: {
          en: f.explanation_en,
          ur: f.explanation_ur,
        },
        options: f.options ?? undefined,
        confidence: Number(f.confidence),
        answer: ans?.answer_value ?? null,
        status: ans?.verification_status ?? 'unanswered',
      };
    });

    res.json({ fields: combined });
  } catch (err) {
    next(err);
  }
}

export async function getApplicationRequirements(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const applicationId = String(req.params.id);
    await assertApplicationOwnership(applicationId, req.user!.id);
    const supabase = getSupabaseAdmin();

    const { data, error } = await supabase
      .from('requirements')
      .select('*')
      .eq('application_id', applicationId)
      .order('page_number', { ascending: true });

    if (error) {
      throw new AppError(500, 'DB_ERROR', error.message);
    }

    const requirements = (data ?? []).map((r) => ({
      id: r.id,
      name: r.name,
      required: r.required,
      evidence: r.source_evidence,
      page: r.page_number,
      status: r.status,
    }));

    res.json({ requirements });
  } catch (err) {
    next(err);
  }
}

export async function explainField(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const input = ExplainFieldSchema.parse(req.body);
    const result = await explainFieldWithGemini(input);
    res.json({ explanation: result });
  } catch (err) {
    next(err);
  }
}
