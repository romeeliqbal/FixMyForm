import crypto from 'crypto';
import path from 'path';
import { env } from '../../config/env.js';
import { getSupabaseAdmin } from '../../config/supabase.js';
import { AppError } from '../../middleware/errorHandler.js';

export async function uploadToPrivateStorage(params: {
  userId: string;
  applicationId: string;
  originalFilename: string;
  buffer: Buffer;
  mimeType: string;
}): Promise<string> {
  const supabase = getSupabaseAdmin();
  const ext = path.extname(params.originalFilename).toLowerCase() || '.bin';
  const safeName = `${crypto.randomUUID()}${ext}`;
  const storagePath = `${params.userId}/${params.applicationId}/${safeName}`;

  const { error } = await supabase.storage
    .from(env.SUPABASE_STORAGE_BUCKET)
    .upload(storagePath, params.buffer, {
      contentType: params.mimeType,
      upsert: false,
    });

  if (error) {
    throw new AppError(
      500,
      'STORAGE_UPLOAD_FAILED',
      `Failed to store document securely: ${error.message}`
    );
  }

  return storagePath;
}

export async function downloadFromPrivateStorage(storagePath: string): Promise<Buffer> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase.storage
    .from(env.SUPABASE_STORAGE_BUCKET)
    .download(storagePath);

  if (error || !data) {
    throw new AppError(
      404,
      'STORAGE_FILE_NOT_FOUND',
      'Document file could not be retrieved from storage.'
    );
  }

  const arrayBuffer = await data.arrayBuffer();
  return Buffer.from(arrayBuffer);
}

export async function createSignedDownloadUrl(
  storagePath: string,
  expiresInSeconds = 3600
): Promise<string> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase.storage
    .from(env.SUPABASE_STORAGE_BUCKET)
    .createSignedUrl(storagePath, expiresInSeconds);

  if (error || !data?.signedUrl) {
    throw new AppError(
      500,
      'SIGNED_URL_FAILED',
      'Could not generate secure download URL.'
    );
  }

  return data.signedUrl;
}

export async function deleteFromPrivateStorage(storagePath: string): Promise<void> {
  const supabase = getSupabaseAdmin();
  await supabase.storage.from(env.SUPABASE_STORAGE_BUCKET).remove([storagePath]);
}
