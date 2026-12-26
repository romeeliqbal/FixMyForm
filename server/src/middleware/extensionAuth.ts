import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';
import { getSupabaseAdmin, SupabaseNotConfiguredError } from '../config/supabase.js';
import { logger } from '../config/logger.js';

export interface ExtensionAuthRequest extends Request {
  extensionUser?: {
    id: string;
    pairingId: string;
    expiresAt: string;
  };
}

export function hashExtensionSecret(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

export async function requireExtensionAuth(
  req: ExtensionAuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer fmf_ext_')) {
      res.status(401).json({
        error: {
          code: 'EXTENSION_UNAUTHORIZED',
          message: 'Valid extension token required. Please pair your Chrome extension.',
        },
      });
      return;
    }

    const token = authHeader.slice(7).trim();
    const tokenHash = hashExtensionSecret(token);

    const supabase = getSupabaseAdmin();
    const { data: pairing, error } = await supabase
      .from('extension_pairings')
      .select('id, user_id, token_expires_at, revoked_at')
      .eq('token_hash', tokenHash)
      .maybeSingle();

    if (error || !pairing) {
      res.status(401).json({
        error: {
          code: 'EXTENSION_UNAUTHORIZED',
          message: 'Extension token is invalid or unrecognized.',
        },
      });
      return;
    }

    if (pairing.revoked_at) {
      res.status(401).json({
        error: {
          code: 'EXTENSION_TOKEN_REVOKED',
          message: 'This extension pairing has been revoked. Please pair again.',
        },
      });
      return;
    }

    if (!pairing.token_expires_at || new Date(pairing.token_expires_at) <= new Date()) {
      res.status(401).json({
        error: {
          code: 'EXTENSION_TOKEN_EXPIRED',
          message: 'Extension token has expired. Please pair again.',
        },
      });
      return;
    }

    // Update last_used_at asynchronously without blocking
    void supabase
      .from('extension_pairings')
      .update({ last_used_at: new Date().toISOString() })
      .eq('id', pairing.id);

    req.extensionUser = {
      id: pairing.user_id,
      pairingId: pairing.id,
      expiresAt: pairing.token_expires_at,
    };
    next();
  } catch (err) {
    if (err instanceof SupabaseNotConfiguredError) {
      res.status(503).json({
        error: { code: err.code, message: err.message },
      });
      return;
    }
    logger.error({ err }, 'Extension authentication error');
    res.status(500).json({
      error: { code: 'EXTENSION_AUTH_ERROR', message: 'Failed to verify extension token.' },
    });
  }
}
