import type { Response, NextFunction } from 'express';
import { z } from 'zod';
import { AnalyzePagePayloadSchema, type VaultDocumentCategory } from '@fixmyform/shared';
import type { AuthenticatedRequest } from '../middleware/auth.js';
import type { ExtensionAuthRequest } from '../middleware/extensionAuth.js';
import { getSupabaseAdmin } from '../config/supabase.js';
import { AppError } from '../middleware/errorHandler.js';
import { mapDatabaseError } from '../utils/dbError.js';
import { validateApplicationUrl } from '../utils/urlValidator.js';
import { lookupVaultValue, matchDetectedFields } from '../services/autofill/fieldMatcher.js';
import { createSignedDownloadUrl } from '../services/storage/storageService.js';

export type DualAuthRequest = AuthenticatedRequest & ExtensionAuthRequest;

function getAuthenticatedUserId(req: DualAuthRequest): string {
  const id = req.extensionUser?.id ?? req.user?.id;
  if (!id) {
    throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
  }
  return id;
}

export async function analyzeDetectedPage(
  req: DualAuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = getAuthenticatedUserId(req);
    const payload = AnalyzePagePayloadSchema.parse(req.body);

    const urlCheck = validateApplicationUrl(payload.targetUrl);
    if (!urlCheck.valid || !urlCheck.origin) {
      throw new AppError(400, 'INVALID_TARGET_URL', urlCheck.error ?? 'Invalid URL.');
    }

    const supabase = getSupabaseAdmin();

    const [
      { data: profile, error: pErr },
      { data: education, error: edErr },
      { data: employment, error: emErr },
      { data: documents, error: dErr },
    ] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
      supabase
        .from('education_records')
        .select('*')
        .eq('user_id', userId)
        .order('start_date', { ascending: false }),
      supabase
        .from('employment_records')
        .select('*')
        .eq('user_id', userId)
        .order('start_date', { ascending: false }),
      supabase
        .from('user_documents')
        .select('id, category, title, original_filename, mime_type, file_size')
        .eq('user_id', userId),
    ]);

    if (pErr) throw mapDatabaseError(pErr, 'analyzeDetectedPage.profile');
    if (edErr) throw mapDatabaseError(edErr, 'analyzeDetectedPage.education');
    if (emErr) throw mapDatabaseError(emErr, 'analyzeDetectedPage.employment');
    if (dErr) throw mapDatabaseError(dErr, 'analyzeDetectedPage.documents');

    const reviewItems = await matchDetectedFields({
      fields: payload.fields,
      vault: {
        profile: profile ?? null,
        education: education ?? [],
        employment: employment ?? [],
        documents: (documents ?? []) as Array<{
          id: string;
          category: VaultDocumentCategory;
          title: string;
          original_filename: string;
          mime_type: string;
          file_size: number;
        }>,
      },
      useGemini: true,
    });

    const needsReviewCount = reviewItems.filter(
      (i) => i.categoryGroup === 'needs_review' || i.categoryGroup === 'missing'
    ).length;

    const { data: session, error: sErr } = await supabase
      .from('autofill_sessions')
      .insert({
        user_id: userId,
        target_url: payload.targetUrl,
        target_origin: urlCheck.origin,
        page_title: payload.pageTitle || urlCheck.origin,
        status: 'awaiting_review',
        fields_identified: reviewItems.length,
        fields_needing_review: needsReviewCount,
        step_number: payload.stepNumber,
      })
      .select()
      .single();

    if (sErr || !session) {
      if (sErr) throw mapDatabaseError(sErr, 'analyzeDetectedPage.session');
      throw new AppError(500, 'DB_ERROR', 'Failed to create autofill session.');
    }

    if (reviewItems.length > 0) {
      const mappingRows = reviewItems.map((item) => ({
        session_id: session.id,
        user_id: userId,
        field_id: item.fieldId,
        field_label: item.fieldLabel,
        field_type: item.fieldType,
        profile_key: item.profileKey,
        document_id: item.documentId,
        category_group: item.categoryGroup,
        confidence: item.confidence,
        sensitive: item.sensitive,
        needs_confirmation: item.needsConfirmation,
        included: item.included,
        fill_status: item.blockedBySafety ? 'manual' : 'pending',
        reason: item.reason,
      }));

      const { error: mErr } = await supabase
        .from('autofill_field_mappings')
        .insert(mappingRows);
      if (mErr) throw mapDatabaseError(mErr, 'analyzeDetectedPage.mappings');
    }

    await supabase.from('activity_logs').insert({
      user_id: userId,
      session_id: session.id,
      event_type: 'page_analyzed',
      summary: `Analyzed ${reviewItems.length} fields on ${urlCheck.origin} (step ${payload.stepNumber}).`,
    });

    res.status(201).json({
      session,
      reviewItems,
      unsupportedControls: payload.unsupportedControls,
    });
  } catch (err) {
    next(err);
  }
}

export async function getAutofillSession(
  req: DualAuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = getAuthenticatedUserId(req);
    const sessionId = String(req.params.id);
    const supabase = getSupabaseAdmin();

    const [{ data: session, error: sErr }, { data: mappings, error: mErr }] =
      await Promise.all([
        supabase
          .from('autofill_sessions')
          .select('*')
          .eq('id', sessionId)
          .eq('user_id', userId)
          .maybeSingle(),
        supabase
          .from('autofill_field_mappings')
          .select('*')
          .eq('session_id', sessionId)
          .eq('user_id', userId)
          .order('created_at', { ascending: true }),
      ]);

    if (sErr) throw mapDatabaseError(sErr, 'getAutofillSession.session');
    if (mErr) throw mapDatabaseError(mErr, 'getAutofillSession.mappings');
    if (!session) throw new AppError(404, 'SESSION_NOT_FOUND', 'Autofill session not found.');

    res.json({ session, items: mappings ?? [] });
  } catch (err) {
    next(err);
  }
}

const ApproveSessionSchema = z.object({
  approvedOrigin: z.string().min(1),
  stepNumber: z.number().int().min(1),
  includedFieldIds: z.array(z.string()).default([]),
  overrides: z.record(z.string(), z.string()).default({}),
});

export function assertSessionApprovalInvariant(params: {
  sessionOrigin: string;
  sessionStep: number;
  approvedOrigin: string;
  stepNumber: number;
}): void {
  if (params.sessionOrigin !== params.approvedOrigin) {
    throw new AppError(
      409,
      'ORIGIN_MISMATCH',
      `Destination domain changed from ${params.sessionOrigin} to ${params.approvedOrigin}. Re-analyze and approve again.`
    );
  }
  if (params.sessionStep !== params.stepNumber) {
    throw new AppError(
      409,
      'STEP_MISMATCH',
      'Form step changed after analysis. Please review and approve the current step.'
    );
  }
}

export async function approveAutofillSession(
  req: DualAuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = getAuthenticatedUserId(req);
    const sessionId = String(req.params.id);
    const input = ApproveSessionSchema.parse(req.body);
    const supabase = getSupabaseAdmin();

    const { data: session, error: sErr } = await supabase
      .from('autofill_sessions')
      .select('*')
      .eq('id', sessionId)
      .eq('user_id', userId)
      .maybeSingle();

    if (sErr) throw mapDatabaseError(sErr, 'approveAutofillSession.session');
    if (!session) throw new AppError(404, 'SESSION_NOT_FOUND', 'Autofill session not found.');

    assertSessionApprovalInvariant({
      sessionOrigin: session.target_origin,
      sessionStep: session.step_number,
      approvedOrigin: input.approvedOrigin,
      stepNumber: input.stepNumber,
    });

    const [{ data: mappings, error: mErr }, { data: profile }, { data: education }, { data: employment }, { data: documents }] =
      await Promise.all([
        supabase
          .from('autofill_field_mappings')
          .select('*')
          .eq('session_id', sessionId)
          .eq('user_id', userId),
        supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
        supabase
          .from('education_records')
          .select('*')
          .eq('user_id', userId)
          .order('start_date', { ascending: false }),
        supabase
          .from('employment_records')
          .select('*')
          .eq('user_id', userId)
          .order('start_date', { ascending: false }),
        supabase.from('user_documents').select('*').eq('user_id', userId),
      ]);

    if (mErr) throw mapDatabaseError(mErr, 'approveAutofillSession.mappings');

    const includedSet = new Set(input.includedFieldIds);
    const vaultCtx = {
      profile: profile ?? null,
      education: education ?? [],
      employment: employment ?? [],
      documents: (documents ?? []) as Array<{
        id: string;
        category: VaultDocumentCategory;
        title: string;
        original_filename: string;
        mime_type: string;
        file_size: number;
      }>,
    };

    const approvedFillInstructions: Array<{
      fieldId: string;
      fieldType: string;
      value: string | null;
      documentDownloadUrl: string | null;
      documentFilename: string | null;
      documentMimeType: string | null;
      documentSize: number | null;
    }> = [];

    for (const m of mappings ?? []) {
      const isIncluded = includedSet.has(m.field_id) && m.fill_status !== 'manual';
      await supabase
        .from('autofill_field_mappings')
        .update({ included: isIncluded })
        .eq('id', m.id)
        .eq('user_id', userId);

      if (!isIncluded) continue;

      if (m.field_type === 'file' && m.document_id) {
        const docRow = (documents ?? []).find((d) => d.id === m.document_id);
        if (docRow) {
          const signedUrl = await createSignedDownloadUrl(docRow.storage_path, 300);
          approvedFillInstructions.push({
            fieldId: m.field_id,
            fieldType: 'file',
            value: null,
            documentDownloadUrl: signedUrl,
            documentFilename: docRow.original_filename,
            documentMimeType: docRow.mime_type,
            documentSize: docRow.file_size,
          });
        }
        continue;
      }

      const overrideVal = input.overrides[m.field_id];
      const finalValue =
        typeof overrideVal === 'string'
          ? overrideVal
          : lookupVaultValue(m.profile_key, vaultCtx).value;

      if (finalValue !== null && finalValue.length > 0) {
        approvedFillInstructions.push({
          fieldId: m.field_id,
          fieldType: m.field_type,
          value: finalValue,
          documentDownloadUrl: null,
          documentFilename: null,
          documentMimeType: null,
          documentSize: null,
        });
      }
    }

    const approvedAt = new Date().toISOString();
    await supabase
      .from('autofill_sessions')
      .update({
        approved_at: approvedAt,
        approved_origin: input.approvedOrigin,
        status: 'filling',
      })
      .eq('id', sessionId)
      .eq('user_id', userId);

    await supabase.from('activity_logs').insert({
      user_id: userId,
      session_id: sessionId,
      event_type: 'session_approved',
      summary: `Approved ${approvedFillInstructions.length} items for ${input.approvedOrigin} (step ${input.stepNumber}).`,
    });

    res.json({
      approved: true,
      sessionId,
      approvedOrigin: input.approvedOrigin,
      stepNumber: input.stepNumber,
      approvedAt,
      fillInstructions: approvedFillInstructions,
    });
  } catch (err) {
    next(err);
  }
}

export async function cancelAutofillSession(
  req: DualAuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = getAuthenticatedUserId(req);
    const sessionId = String(req.params.id);
    const supabase = getSupabaseAdmin();

    const { data, error } = await supabase
      .from('autofill_sessions')
      .update({ status: 'cancelled' })
      .eq('id', sessionId)
      .eq('user_id', userId)
      .select('id, status')
      .maybeSingle();

    if (error) throw mapDatabaseError(error, 'cancelAutofillSession');
    if (!data) throw new AppError(404, 'SESSION_NOT_FOUND', 'Autofill session not found.');

    await supabase.from('activity_logs').insert({
      user_id: userId,
      session_id: sessionId,
      event_type: 'session_cancelled',
      summary: 'Autofill session cancelled by user.',
    });

    res.json({ cancelled: true, session: data });
  } catch (err) {
    next(err);
  }
}

const CompleteSessionSchema = z.object({
  status: z.enum(['completed', 'partially_completed', 'failed']),
  results: z
    .array(
      z.object({
        fieldId: z.string().min(1),
        status: z.enum(['filled', 'skipped', 'manual', 'failed', 'mismatch']),
      })
    )
    .default([]),
  documentsAttached: z.number().int().min(0).default(0),
  errorMessage: z.string().max(400).optional(),
});

export async function completeAutofillSession(
  req: DualAuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = getAuthenticatedUserId(req);
    const sessionId = String(req.params.id);
    const input = CompleteSessionSchema.parse(req.body);
    const supabase = getSupabaseAdmin();

    const { data: session, error: sErr } = await supabase
      .from('autofill_sessions')
      .select('id, approved_at, target_origin')
      .eq('id', sessionId)
      .eq('user_id', userId)
      .maybeSingle();

    if (sErr) throw mapDatabaseError(sErr, 'completeAutofillSession.fetch');
    if (!session) throw new AppError(404, 'SESSION_NOT_FOUND', 'Autofill session not found.');
    if (!session.approved_at) {
      throw new AppError(
        409,
        'SESSION_NOT_APPROVED',
        'Cannot complete an autofill session that was never approved.'
      );
    }

    let filledCount = 0;
    for (const r of input.results) {
      if (r.status === 'filled') filledCount++;
      await supabase
        .from('autofill_field_mappings')
        .update({ fill_status: r.status })
        .eq('session_id', sessionId)
        .eq('user_id', userId)
        .eq('field_id', r.fieldId);
    }

    const { data: updated, error: uErr } = await supabase
      .from('autofill_sessions')
      .update({
        status: input.status,
        fields_filled: filledCount,
        documents_attached: input.documentsAttached,
        error_message: input.errorMessage ?? null,
      })
      .eq('id', sessionId)
      .eq('user_id', userId)
      .select()
      .single();

    if (uErr) throw mapDatabaseError(uErr, 'completeAutofillSession.update');

    await supabase.from('activity_logs').insert({
      user_id: userId,
      session_id: sessionId,
      event_type: 'session_completed',
      summary: `Autofill ${input.status} on ${session.target_origin}: ${filledCount} fields filled, ${input.documentsAttached} documents attached. User must review and submit manually.`,
    });

    res.json({ session: updated });
  } catch (err) {
    next(err);
  }
}
