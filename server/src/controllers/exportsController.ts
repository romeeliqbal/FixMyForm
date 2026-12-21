import type { Response, NextFunction } from 'express';
import type { ExtractedField, ExtractedRequirement } from '@fixmyform/shared';
import type { AuthenticatedRequest } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { getSupabaseAdmin } from '../config/supabase.js';
import { assertApplicationOwnership } from '../utils/ownership.js';
import {
  createSignedDownloadUrl,
  downloadFromPrivateStorage,
  uploadToPrivateStorage,
} from '../services/storage/storageService.js';
import { generateApplicationDraft } from '../services/pdf/pdfGenerator.js';

export async function generateDraft(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const applicationId = String(req.params.id);
    const application = await assertApplicationOwnership(applicationId, req.user!.id);
    const supabase = getSupabaseAdmin();

    const [{ data: doc }, { data: rawFields }, { data: rawAnswers }, { data: rawReqs }] =
      await Promise.all([
        supabase
          .from('documents')
          .select('*')
          .eq('application_id', applicationId)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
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
        supabase
          .from('requirements')
          .select('*')
          .eq('application_id', applicationId)
          .order('page_number', { ascending: true }),
      ]);

    const answerMap = new Map((rawAnswers ?? []).map((a) => [a.extracted_field_id, a]));

    const fields: ExtractedField[] = (rawFields ?? []).map((f) => {
      const ans = answerMap.get(f.id);
      return {
        id: f.field_key || f.id,
        label: f.label,
        type: f.field_type,
        required: f.required,
        section: f.section,
        page: f.page_number,
        instructions: f.instructions,
        explanation: { en: f.explanation_en, ur: f.explanation_ur },
        options: f.options ?? undefined,
        confidence: Number(f.confidence),
        answer: ans?.answer_value ?? null,
        status: ans?.verification_status ?? 'unanswered',
      };
    });

    const requirements: ExtractedRequirement[] = (rawReqs ?? []).map((r) => ({
      id: r.id,
      name: r.name,
      required: r.required,
      evidence: r.source_evidence,
      page: r.page_number,
      status: r.status,
    }));

    let originalBuffer: Buffer | null = null;
    if (doc?.storage_path) {
      originalBuffer = await downloadFromPrivateStorage(doc.storage_path).catch(() => null);
    }

    const generated = await generateApplicationDraft({
      applicationTitle: application.title,
      originalBuffer,
      originalMimeType: doc?.mime_type ?? null,
      documentKind: doc?.document_kind ?? 'flat_pdf',
      fields,
      requirements,
    });

    const exportStoragePath = await uploadToPrivateStorage({
      userId: req.user!.id,
      applicationId,
      originalFilename: generated.filename,
      buffer: generated.buffer,
      mimeType: 'application/pdf',
    });

    const { data: exportRow, error: exportErr } = await supabase
      .from('exports')
      .insert({
        application_id: applicationId,
        user_id: req.user!.id,
        export_type: generated.exportType,
        storage_path: exportStoragePath,
        filename: generated.filename,
      })
      .select()
      .single();

    if (exportErr || !exportRow) {
      throw new AppError(500, 'EXPORT_SAVE_FAILED', 'Failed to save generated draft.');
    }

    const downloadUrl = await createSignedDownloadUrl(exportStoragePath, 3600);

    await supabase
      .from('applications')
      .update({ status: 'completed' })
      .eq('id', applicationId)
      .eq('user_id', req.user!.id);

    res.status(201).json({
      export: exportRow,
      downloadUrl,
      filledFieldCount: generated.filledFieldCount,
      totalAcroFormFields: generated.totalAcroFormFields,
      note: generated.note,
    });
  } catch (err) {
    next(err);
  }
}

export async function listExports(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const applicationId = String(req.params.id);
    await assertApplicationOwnership(applicationId, req.user!.id);
    const supabase = getSupabaseAdmin();

    const { data, error } = await supabase
      .from('exports')
      .select('*')
      .eq('application_id', applicationId)
      .eq('user_id', req.user!.id)
      .order('created_at', { ascending: false });

    if (error) {
      throw new AppError(500, 'DB_ERROR', error.message);
    }

    const exportsWithUrls = await Promise.all(
      (data ?? []).map(async (item) => ({
        ...item,
        downloadUrl: await createSignedDownloadUrl(item.storage_path, 3600).catch(
          () => null
        ),
      }))
    );

    res.json({ exports: exportsWithUrls });
  } catch (err) {
    next(err);
  }
}
