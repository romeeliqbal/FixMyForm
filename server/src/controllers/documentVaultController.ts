import type { Response, NextFunction } from 'express';
import {
  ALLOWED_MIME_TYPES,
  MAX_FILE_SIZE_BYTES,
  UpdateVaultDocumentSchema,
  VaultDocumentCategorySchema,
  VaultDocumentMetadataSchema,
} from '@fixmyform/shared';
import type { AuthenticatedRequest } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { verifyFileSignature } from '../middleware/upload.js';
import { getSupabaseUserClient } from '../config/supabase.js';
import { mapDatabaseError } from '../utils/dbError.js';
import {
  createSignedDownloadUrl,
  deleteFromPrivateStorage,
  uploadToPrivateStorage,
} from '../services/storage/storageService.js';

function validateUploadedFile(file: Express.Multer.File | undefined): Express.Multer.File {
  if (!file) {
    throw new AppError(400, 'FILE_REQUIRED', 'Please select a PDF, JPG, JPEG, or PNG file.');
  }

  if (!ALLOWED_MIME_TYPES.includes(file.mimetype as (typeof ALLOWED_MIME_TYPES)[number])) {
    throw new AppError(
      400,
      'UNSUPPORTED_FILE_TYPE',
      'Only PDF, JPG, JPEG, and PNG files are supported.'
    );
  }

  if (file.size <= 0 || file.size > MAX_FILE_SIZE_BYTES) {
    throw new AppError(400, 'FILE_TOO_LARGE', 'File must be between 1 byte and 15 MB.');
  }

  if (!verifyFileSignature(file.buffer, file.mimetype)) {
    throw new AppError(
      400,
      'INVALID_FILE_SIGNATURE',
      'File signature does not match its declared file type.'
    );
  }

  return file;
}

export async function listVaultDocuments(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const supabase = getSupabaseUserClient(req.accessToken!);
    const { data, error } = await supabase
      .from('user_documents')
      .select('*')
      .eq('user_id', req.user!.id)
      .order('updated_at', { ascending: false });

    if (error) throw mapDatabaseError(error, 'listVaultDocuments');

    const documents = await Promise.all(
      (data ?? []).map(async (doc) => ({
        ...doc,
        previewUrl: await createSignedDownloadUrl(doc.storage_path, 900).catch(() => null),
      }))
    );

    res.json({ documents });
  } catch (err) {
    next(err);
  }
}

export async function uploadVaultDocument(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const file = validateUploadedFile(req.file);

    const category = VaultDocumentCategorySchema.parse(req.body?.category ?? 'other');
    const title =
      typeof req.body?.title === 'string' && req.body.title.trim().length > 0
        ? req.body.title.trim().slice(0, 160)
        : file.originalname;

    let rawMeta: unknown = {};
    if (typeof req.body?.metadata === 'string' && req.body.metadata.trim().length > 0) {
      try {
        rawMeta = JSON.parse(req.body.metadata);
      } catch {
        throw new AppError(400, 'INVALID_METADATA', 'Metadata must be valid JSON.');
      }
    }
    const metadata = VaultDocumentMetadataSchema.parse(rawMeta);

    const storagePath = await uploadToPrivateStorage({
      userId: req.user!.id,
      applicationId: 'vault',
      originalFilename: file.originalname,
      buffer: file.buffer,
      mimeType: file.mimetype,
    });

    const supabase = getSupabaseUserClient(req.accessToken!);
    const { data, error } = await supabase
      .from('user_documents')
      .insert({
        user_id: req.user!.id,
        category,
        title,
        original_filename: file.originalname,
        storage_path: storagePath,
        mime_type: file.mimetype,
        file_size: file.size,
        metadata,
      })
      .select()
      .single();

    if (error || !data) {
      await deleteFromPrivateStorage(storagePath).catch(() => {});
      if (error) throw mapDatabaseError(error, 'uploadVaultDocument');
      throw new AppError(500, 'DB_ERROR', 'Failed to save document metadata.');
    }

    const previewUrl = await createSignedDownloadUrl(storagePath, 900);
    res.status(201).json({ document: { ...data, previewUrl } });
  } catch (err) {
    next(err);
  }
}

export async function updateVaultDocument(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = String(req.params.id);
    const input = UpdateVaultDocumentSchema.parse(req.body);
    const supabase = getSupabaseUserClient(req.accessToken!);

    const updates: Record<string, unknown> = {};
    if (input.title !== undefined) updates.title = input.title;
    if (input.category !== undefined) updates.category = input.category;
    if (input.metadata !== undefined) updates.metadata = input.metadata;

    const { data, error } = await supabase
      .from('user_documents')
      .update(updates)
      .eq('id', id)
      .eq('user_id', req.user!.id)
      .select()
      .maybeSingle();

    if (error) throw mapDatabaseError(error, 'updateVaultDocument');
    if (!data) throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Document not found.');

    const previewUrl = await createSignedDownloadUrl(data.storage_path, 900).catch(() => null);
    res.json({ document: { ...data, previewUrl } });
  } catch (err) {
    next(err);
  }
}

export async function replaceVaultDocumentFile(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = String(req.params.id);
    const file = validateUploadedFile(req.file);
    const supabase = getSupabaseUserClient(req.accessToken!);

    const { data: existing, error: fetchErr } = await supabase
      .from('user_documents')
      .select('*')
      .eq('id', id)
      .eq('user_id', req.user!.id)
      .maybeSingle();

    if (fetchErr) throw mapDatabaseError(fetchErr, 'replaceVaultDocumentFile.fetch');
    if (!existing) throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Document not found.');

    const newStoragePath = await uploadToPrivateStorage({
      userId: req.user!.id,
      applicationId: 'vault',
      originalFilename: file.originalname,
      buffer: file.buffer,
      mimeType: file.mimetype,
    });

    const { data: updated, error: updateErr } = await supabase
      .from('user_documents')
      .update({
        original_filename: file.originalname,
        storage_path: newStoragePath,
        mime_type: file.mimetype,
        file_size: file.size,
      })
      .eq('id', id)
      .eq('user_id', req.user!.id)
      .select()
      .single();

    if (updateErr || !updated) {
      await deleteFromPrivateStorage(newStoragePath).catch(() => {});
      if (updateErr) throw mapDatabaseError(updateErr, 'replaceVaultDocumentFile.update');
      throw new AppError(500, 'DB_ERROR', 'Failed to replace document.');
    }

    await deleteFromPrivateStorage(existing.storage_path).catch(() => {});

    const previewUrl = await createSignedDownloadUrl(newStoragePath, 900);
    res.json({ document: { ...updated, previewUrl } });
  } catch (err) {
    next(err);
  }
}

export async function getVaultDocumentDownloadUrl(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = String(req.params.id);
    const supabase = getSupabaseUserClient(req.accessToken!);

    const { data, error } = await supabase
      .from('user_documents')
      .select('id, storage_path, original_filename, mime_type')
      .eq('id', id)
      .eq('user_id', req.user!.id)
      .maybeSingle();

    if (error) throw mapDatabaseError(error, 'getVaultDocumentDownloadUrl');
    if (!data) throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Document not found.');

    const signedUrl = await createSignedDownloadUrl(data.storage_path, 300);
    res.json({
      signedUrl,
      filename: data.original_filename,
      mimeType: data.mime_type,
      expiresInSeconds: 300,
    });
  } catch (err) {
    next(err);
  }
}

export async function deleteVaultDocument(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = String(req.params.id);
    const supabase = getSupabaseUserClient(req.accessToken!);

    const { data: existing, error: fetchErr } = await supabase
      .from('user_documents')
      .select('id, storage_path')
      .eq('id', id)
      .eq('user_id', req.user!.id)
      .maybeSingle();

    if (fetchErr) throw mapDatabaseError(fetchErr, 'deleteVaultDocument.fetch');
    if (!existing) throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Document not found.');

    await deleteFromPrivateStorage(existing.storage_path);
    const { error: delErr } = await supabase
      .from('user_documents')
      .delete()
      .eq('id', id)
      .eq('user_id', req.user!.id);

    if (delErr) throw mapDatabaseError(delErr, 'deleteVaultDocument.delete');

    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
}
