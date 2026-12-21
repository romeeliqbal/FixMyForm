import { getSupabaseAdmin, getSupabaseUserClient } from '../config/supabase.js';
import { AppError } from '../middleware/errorHandler.js';

export async function assertApplicationOwnership(
  applicationId: string,
  userId: string,
  accessToken?: string
) {
  const supabase = accessToken
    ? getSupabaseUserClient(accessToken)
    : getSupabaseAdmin();

  const { data, error } = await supabase
    .from('applications')
    .select('*')
    .eq('id', applicationId)
    .eq('user_id', userId)
    .single();

  if (error || !data) {
    throw new AppError(404, 'APPLICATION_NOT_FOUND', 'Application not found.');
  }

  return data;
}
