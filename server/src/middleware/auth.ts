import type { Request, Response, NextFunction } from 'express';
import { getSupabaseAdmin, SupabaseNotConfiguredError } from '../config/supabase.js';
import { logger } from '../config/logger.js';

export interface AuthenticatedUser {
  id: string;
  email: string;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
  accessToken?: string;
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({
        error: {
          code: 'UNAUTHORIZED',
          message: 'Authentication required. Please sign in.',
        },
      });
      return;
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      res.status(401).json({
        error: {
          code: 'UNAUTHORIZED',
          message: 'Invalid authorization token.',
        },
      });
      return;
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase.auth.getUser(token);

    if (error || !data.user) {
      res.status(401).json({
        error: {
          code: 'UNAUTHORIZED',
          message: 'Session expired or invalid. Please sign in again.',
        },
      });
      return;
    }

    req.user = {
      id: data.user.id,
      email: data.user.email ?? '',
    };
    req.accessToken = token;
    next();
  } catch (err) {
    if (err instanceof SupabaseNotConfiguredError) {
      res.status(503).json({
        error: {
          code: err.code,
          message: err.message,
        },
      });
      return;
    }
    logger.error({ err }, 'Authentication middleware error');
    res.status(500).json({
      error: {
        code: 'AUTH_ERROR',
        message: 'Failed to verify authentication.',
      },
    });
  }
}
