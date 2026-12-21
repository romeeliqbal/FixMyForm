import type { Response, NextFunction } from 'express';
import { ALLOWED_MIME_TYPES, MAX_FILE_SIZE_BYTES } from '@fixmyform/shared';
import type { AuthenticatedRequest } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { verifyFileSignature } from '../middleware/upload.js';
import { getSupabaseAdmin } from '../config/supabase.js';
import { assertApplicationOwnership } from '../utils/ownership.js';
import {
  createSignedDownloadUrl,
  deleteFromPrivateStorage,
  uploadToPrivateStorage,
} from '../services/storage/storageService.js';
import { processDocumentBuffer } from '../services/documents/documentProcessor.js';

export async function uploadDocument(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const file = req.file;
    const applicationId = req.body?.applicationId;

    if (!file) {
      throw new AppError(400, 'FILE_REQUIRED', 'Please select a PDF or image file to upload.');
    }

    if (!applicationId || typeof applicationId !== 'string') {
      throw new AppError(400, 'APPLICATION_ID_REQUIRED', 'applicationId is required.');
    }

    if (!ALLOWED_MIME_TYPES.includes(file.mimetype as (typeof ALLOWED_MIME_TYPES)[number])) {
      throw new AppError(400, 'UNSUPPORTED_FILE_TYPE', 'Only PDF, JPG, JPEG, and PNG files are allowed.');
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      throw new AppError(400, 'FILE_TOO_LARGE', 'File exceeds the 15 MB limit.');
    }

    if (!verifyFileSignature(file.buffer, file.mimetype)) {
      throw new AppError(
        400,
        'INVALID_FILE_SIGNATURE',
        'File contents do not match its declared file type.'
      );
    }

    await assertApplicationOwnership(applicationId, req.user!.id);

    const processed = await processDocumentBuffer(file.buffer, file.mimetype);

    const storagePath = await uploadToPrivateStorage({
      userId: req.user!.id,
      applicationId,
      originalFilename: file.originalname,
      buffer: file.buffer,
      mimeType: file.mimetype,
    });

    const supabase = getSupabaseAdmin();
    const { data: doc, error } = await supabase
      .from('documents')
      .insert({
        application_id: applicationId,
        user_id: req.user!.id,
        original_filename: file.originalname,
        storage_path: storagePath,
        mime_type: file.mimetype,
        file_size: file.size,
        page_count: processed.pageCount,
        document_kind: processed.kind,
        processing_status: 'uploaded',
      })
      .select()
      .single();

    if (error || !doc) {
      await deleteFromPrivateStorage(storagePath).catch(() => {});
      throw new AppError(500, 'DB_ERROR', error?.message ?? 'Failed to save document record.');
    }

    await supabase
      .from('applications')
      .update({ status: 'uploaded' })
      .eq('id', applicationId)
      .eq('user_id', req.user!.id);

    const previewUrl = await createSignedDownloadUrl(storagePath, 3600);

    res.status(201).json({
      document: doc,
      previewUrl,
    });
  } catch (err) {
    next(err);
  }
}

export async function getDocument(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const documentId = String(req.params.id);
    const supabase = getSupabaseAdmin();

    const { data: doc, error } = await supabase
      .from('documents')
      .select('*')
      .eq('id', documentId)
      .eq('user_id', req.user!.id)
      .single();

    if (error || !doc) {
      throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Document not found.');
    }

    const previewUrl = await createSignedDownloadUrl(doc.storage_path, 3600);
    res.json({ document: doc, previewUrl });
  } catch (err) {
    next(err);
  }
}

export async function deleteDocument(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const documentId = String(req.params.id);
    const supabase = getSupabaseAdmin();

    const { data: doc, error } = await supabase
      .from('documents')
      .select('*')
      .eq('id', documentId)
      .eq('user_id', req.user!.id)
      .single();

    if (error || !doc) {
      throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Document not found.');
    }

    await deleteFromPrivateStorage(doc.storage_path);
    await supabase.from('documents').delete().eq('id', documentId).eq('user_id', req.user!.id);

    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
}
