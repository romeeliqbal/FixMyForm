import type { Response, NextFunction } from 'express';
import { CreateApplicationSchema } from '@fixmyform/shared';
import type { AuthenticatedRequest } from '../middleware/auth.js';
import { getSupabaseUserClient } from '../config/supabase.js';
import { AppError } from '../middleware/errorHandler.js';
import { assertApplicationOwnership } from '../utils/ownership.js';
import { mapDatabaseError } from '../utils/dbError.js';
import { deleteFromPrivateStorage } from '../services/storage/storageService.js';

export async function createApplication(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const input = CreateApplicationSchema.parse(req.body);
    const supabase = getSupabaseUserClient(req.accessToken!);

    const { data, error } = await supabase
      .from('applications')
      .insert({
        user_id: req.user!.id,
        title: input.title,
        document_type: input.documentType ?? null,
        status: 'draft',
        completeness_percentage: 0,
      })
      .select()
      .single();

    if (error) {
      throw mapDatabaseError(error, 'createApplication');
    }
    if (!data) {
      throw new AppError(500, 'DB_ERROR', 'Failed to create application.');
    }

    res.status(201).json({ application: data });
  } catch (err) {
    next(err);
  }
}

export async function listApplications(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const supabase = getSupabaseUserClient(req.accessToken!);
    const { data, error } = await supabase
      .from('applications')
      .select('*')
      .eq('user_id', req.user!.id)
      .order('updated_at', { ascending: false });

    if (error) {
      throw mapDatabaseError(error, 'listApplications');
    }

    res.json({ applications: data ?? [] });
  } catch (err) {
    next(err);
  }
}

export async function getApplication(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const applicationId = String(req.params.id);
    const application = await assertApplicationOwnership(
      applicationId,
      req.user!.id,
      req.accessToken
    );
    const supabase = getSupabaseUserClient(req.accessToken!);

    const [{ data: documents }, { data: latestJob }] = await Promise.all([
      supabase
        .from('documents')
        .select('*')
        .eq('application_id', applicationId)
        .order('created_at', { ascending: false }),
      supabase
        .from('analysis_jobs')
        .select('*')
        .eq('application_id', applicationId)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    res.json({
      application,
      documents: documents ?? [],
      latestJob: latestJob ?? null,
    });
  } catch (err) {
    next(err);
  }
}

export async function deleteApplication(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const applicationId = String(req.params.id);
    await assertApplicationOwnership(applicationId, req.user!.id, req.accessToken);
    const supabase = getSupabaseUserClient(req.accessToken!);

    // Clean up stored documents and exports before deleting application row
    const [{ data: docs }, { data: exportsList }] = await Promise.all([
      supabase.from('documents').select('storage_path').eq('application_id', applicationId),
      supabase.from('exports').select('storage_path').eq('application_id', applicationId),
    ]);

    for (const d of docs ?? []) {
      await deleteFromPrivateStorage(d.storage_path).catch(() => {});
    }
    for (const e of exportsList ?? []) {
      await deleteFromPrivateStorage(e.storage_path).catch(() => {});
    }

    const { error } = await supabase
      .from('applications')
      .delete()
      .eq('id', applicationId)
      .eq('user_id', req.user!.id);

    if (error) {
      throw mapDatabaseError(error, 'deleteApplication');
    }

    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
}
