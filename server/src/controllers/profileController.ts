import type { Response, NextFunction } from 'express';
import { z } from 'zod';
import type { AuthenticatedRequest } from '../middleware/auth.js';
import { getSupabaseUserClient } from '../config/supabase.js';
import { AppError } from '../middleware/errorHandler.js';

const UpdateProfileSchema = z.object({
  fullName: z.string().trim().max(120).optional(),
  preferredLanguage: z.enum(['en', 'ur']).optional(),
});

export async function getProfile(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const supabase = getSupabaseUserClient(req.accessToken!);
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', req.user!.id)
      .maybeSingle();

    if (error) {
      throw new AppError(500, 'DB_ERROR', error.message);
    }

    res.json({
      profile: data ?? {
        id: req.user!.id,
        email: req.user!.email,
        full_name: '',
        preferred_language: 'en',
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function updateProfile(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const input = UpdateProfileSchema.parse(req.body);
    const supabase = getSupabaseUserClient(req.accessToken!);

    const { data, error } = await supabase
      .from('profiles')
      .upsert({
        id: req.user!.id,
        email: req.user!.email,
        ...(input.fullName !== undefined ? { full_name: input.fullName } : {}),
        ...(input.preferredLanguage !== undefined
          ? { preferred_language: input.preferredLanguage }
          : {}),
      })
      .select()
      .single();

    if (error || !data) {
      throw new AppError(500, 'DB_ERROR', error?.message ?? 'Failed to update profile.');
    }

    res.json({ profile: data });
  } catch (err) {
    next(err);
  }
}
