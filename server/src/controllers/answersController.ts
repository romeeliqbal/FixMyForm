import type { Response, NextFunction } from 'express';
import {
  UpdateAnswerSchema,
  UpdateRequirementStatusSchema,
  type ExtractedField,
  type ExtractedRequirement,
} from '@fixmyform/shared';
import type { AuthenticatedRequest } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { getSupabaseAdmin } from '../config/supabase.js';
import { assertApplicationOwnership } from '../utils/ownership.js';
import { evaluateApplicationReadiness } from '../services/validation/readinessEngine.js';
import { checkSemanticConsistencyWithGemini } from '../services/gemini/consistencyChecker.js';

async function loadFieldsAndRequirements(applicationId: string, userId: string) {
  const supabase = getSupabaseAdmin();
  const [{ data: rawFields }, { data: rawAnswers }, { data: rawReqs }] =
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
        .eq('user_id', userId),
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
      id: f.id,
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

  return { fields, requirements };
}

export async function updateAnswer(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const applicationId = String(req.params.id);
    const fieldId = String(req.params.fieldId);
    const input = UpdateAnswerSchema.parse(req.body);

    await assertApplicationOwnership(applicationId, req.user!.id);
    const supabase = getSupabaseAdmin();

    // Verify field belongs to this application
    const { data: field, error: fieldErr } = await supabase
      .from('extracted_fields')
      .select('id')
      .eq('id', fieldId)
      .eq('application_id', applicationId)
      .single();

    if (fieldErr || !field) {
      throw new AppError(404, 'FIELD_NOT_FOUND', 'Form field not found.');
    }

    const derivedStatus =
      input.verificationStatus ??
      (input.answerValue && input.answerValue.trim().length > 0
        ? 'answered'
        : 'unanswered');

    const { data: answer, error } = await supabase
      .from('answers')
      .upsert(
        {
          application_id: applicationId,
          extracted_field_id: fieldId,
          user_id: req.user!.id,
          answer_value: input.answerValue,
          verification_status: derivedStatus,
        },
        { onConflict: 'extracted_field_id' }
      )
      .select()
      .single();

    if (error || !answer) {
      throw new AppError(500, 'DB_ERROR', error?.message ?? 'Failed to save answer.');
    }

    // Recompute deterministic completeness
    const { fields, requirements } = await loadFieldsAndRequirements(
      applicationId,
      req.user!.id
    );
    const readiness = evaluateApplicationReadiness({ fields, requirements });

    await supabase
      .from('applications')
      .update({
        completeness_percentage: readiness.completenessPercentage,
        status:
          readiness.completenessPercentage >= 100
            ? 'ready_for_review'
            : 'in_progress',
      })
      .eq('id', applicationId)
      .eq('user_id', req.user!.id);

    res.json({ answer, completenessPercentage: readiness.completenessPercentage });
  } catch (err) {
    next(err);
  }
}

export async function updateRequirementStatus(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const applicationId = String(req.params.id);
    const reqId = String(req.params.reqId);
    const input = UpdateRequirementStatusSchema.parse(req.body);

    await assertApplicationOwnership(applicationId, req.user!.id);
    const supabase = getSupabaseAdmin();

    const { data, error } = await supabase
      .from('requirements')
      .update({ status: input.status })
      .eq('id', reqId)
      .eq('application_id', applicationId)
      .select()
      .single();

    if (error || !data) {
      throw new AppError(404, 'REQUIREMENT_NOT_FOUND', 'Requirement not found.');
    }

    const { fields, requirements } = await loadFieldsAndRequirements(
      applicationId,
      req.user!.id
    );
    const readiness = evaluateApplicationReadiness({ fields, requirements });

    await supabase
      .from('applications')
      .update({ completeness_percentage: readiness.completenessPercentage })
      .eq('id', applicationId)
      .eq('user_id', req.user!.id);

    res.json({ requirement: data, readiness });
  } catch (err) {
    next(err);
  }
}

export async function getReadiness(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const applicationId = String(req.params.id);
    await assertApplicationOwnership(applicationId, req.user!.id);

    const { fields, requirements } = await loadFieldsAndRequirements(
      applicationId,
      req.user!.id
    );
    const readiness = evaluateApplicationReadiness({ fields, requirements });

    res.json({ readiness });
  } catch (err) {
    next(err);
  }
}

export async function validateApplication(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const applicationId = String(req.params.id);
    await assertApplicationOwnership(applicationId, req.user!.id);

    const { fields, requirements } = await loadFieldsAndRequirements(
      applicationId,
      req.user!.id
    );
    const readiness = evaluateApplicationReadiness({ fields, requirements });

    // Optional AI semantic consistency check on answered fields
    const answeredForAi = fields
      .filter((f) => f.answer && f.answer.trim().length > 0)
      .map((f) => ({
        id: f.id,
        label: f.label,
        type: f.type,
        answer: f.answer!,
      }));

    let aiIssues: Array<{
      fieldId?: string | null;
      fieldLabel?: string | null;
      message: string;
      suggestion: string;
    }> = [];

    try {
      aiIssues = await checkSemanticConsistencyWithGemini(answeredForAi);
    } catch {
      // Do not block validation if optional AI consistency check is unavailable
    }

    for (const issue of aiIssues) {
      readiness.warnings.push({
        id: `ai_consistency_${issue.fieldId ?? Math.random().toString(36).slice(2)}`,
        category: 'potential_inconsistency',
        severity: 'warning',
        fieldId: issue.fieldId ?? undefined,
        fieldLabel: issue.fieldLabel ?? undefined,
        message: issue.message,
        suggestion: issue.suggestion,
      });
    }

    res.json({ readiness });
  } catch (err) {
    next(err);
  }
}
