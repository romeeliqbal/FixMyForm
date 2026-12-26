import crypto from 'crypto';
import type { Response, NextFunction } from 'express';
import { z } from 'zod';
import type { AuthenticatedRequest } from '../middleware/auth.js';
import {
  hashExtensionSecret,
  type ExtensionAuthRequest,
} from '../middleware/extensionAuth.js';
import { getSupabaseAdmin, getSupabaseUserClient } from '../config/supabase.js';
import { AppError } from '../middleware/errorHandler.js';
import { mapDatabaseError } from '../utils/dbError.js';

const PairExchangeSchema = z.object({
  code: z
    .string()
    .trim()
    .min(6)
    .max(16)
    .transform((c) => c.toUpperCase().replace(/[^A-Z0-9]/g, '')),
  extensionLabel: z.string().trim().max(80).optional().default('Chrome Extension'),
});

function generatePairingCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 8; i++) {
    code += chars[crypto.randomInt(0, chars.length)];
  }
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}

/**
 * Signed-in web user generates a short-lived (5-min), single-use pairing code.
 */
export async function createPairingCode(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const rawCode = generatePairingCode();
    const normalized = rawCode.replace(/-/g, '');
    const codeHash = hashExtensionSecret(normalized);
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();

    const supabase = getSupabaseUserClient(req.accessToken!);
    const { data, error } = await supabase
      .from('extension_pairings')
      .insert({
        user_id: req.user!.id,
        code_hash: codeHash,
        code_expires_at: expiresAt,
      })
      .select('id, code_expires_at')
      .single();

    if (error || !data) {
      if (error) throw mapDatabaseError(error, 'createPairingCode');
      throw new AppError(500, 'PAIRING_FAILED', 'Could not create pairing code.');
    }

    res.status(201).json({
      pairingId: data.id,
      code: rawCode,
      expiresAt: data.code_expires_at,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Chrome extension exchanges the single-use pairing code for a revocable token.
 */
export async function exchangePairingCode(
  req: ExtensionAuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const input = PairExchangeSchema.parse(req.body);
    const codeHash = hashExtensionSecret(input.code);
    const supabase = getSupabaseAdmin();

    const { data: pairing, error: fetchErr } = await supabase
      .from('extension_pairings')
      .select('*')
      .eq('code_hash', codeHash)
      .is('revoked_at', null)
      .maybeSingle();

    if (fetchErr) throw mapDatabaseError(fetchErr, 'exchangePairingCode.fetch');

    if (
      !pairing ||
      !pairing.code_expires_at ||
      new Date(pairing.code_expires_at) <= new Date()
    ) {
      throw new AppError(
        401,
        'INVALID_PAIRING_CODE',
        'Pairing code is invalid or has expired. Generate a new code in Settings.'
      );
    }

    const rawToken = `fmf_ext_${crypto.randomBytes(32).toString('hex')}`;
    const tokenHash = hashExtensionSecret(rawToken);
    const tokenExpiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

    // Consume the code (single-use: code_hash = null) and store token hash
    const { error: updateErr } = await supabase
      .from('extension_pairings')
      .update({
        code_hash: null,
        code_expires_at: null,
        token_hash: tokenHash,
        token_expires_at: tokenExpiresAt,
        extension_label: input.extensionLabel,
        last_used_at: new Date().toISOString(),
      })
      .eq('id', pairing.id);

    if (updateErr) throw mapDatabaseError(updateErr, 'exchangePairingCode.update');

    res.json({
      token: rawToken,
      pairingId: pairing.id,
      expiresAt: tokenExpiresAt,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Signed-in web user lists their active and revoked extension pairings.
 */
export async function listPairings(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const supabase = getSupabaseUserClient(req.accessToken!);
    const { data, error } = await supabase
      .from('extension_pairings')
      .select(
        'id, extension_label, token_expires_at, revoked_at, last_used_at, created_at, code_expires_at'
      )
      .eq('user_id', req.user!.id)
      .order('created_at', { ascending: false });

    if (error) throw mapDatabaseError(error, 'listPairings');
    res.json({ pairings: data ?? [] });
  } catch (err) {
    next(err);
  }
}

/**
 * Signed-in web user revokes a pairing.
 */
export async function revokePairing(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = String(req.params.id);
    const supabase = getSupabaseUserClient(req.accessToken!);
    const { data, error } = await supabase
      .from('extension_pairings')
      .update({ revoked_at: new Date().toISOString() })
      .eq('id', id)
      .eq('user_id', req.user!.id)
      .select('id, revoked_at')
      .maybeSingle();

    if (error) throw mapDatabaseError(error, 'revokePairing');
    if (!data) throw new AppError(404, 'PAIRING_NOT_FOUND', 'Pairing not found.');

    res.json({ revoked: true, pairing: data });
  } catch (err) {
    next(err);
  }
}

/**
 * Extension checks its own pairing status.
 */
export async function getExtensionStatus(
  req: ExtensionAuthRequest,
  res: Response
): Promise<void> {
  res.json({
    paired: true,
    pairingId: req.extensionUser!.pairingId,
    expiresAt: req.extensionUser!.expiresAt,
  });
}

/**
 * Extension self-unpairs and revokes its own token.
 */
export async function unpairExtension(
  req: ExtensionAuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const supabase = getSupabaseAdmin();
    const { error } = await supabase
      .from('extension_pairings')
      .update({ revoked_at: new Date().toISOString() })
      .eq('id', req.extensionUser!.pairingId)
      .eq('user_id', req.extensionUser!.id);

    if (error) throw mapDatabaseError(error, 'unpairExtension');
    res.json({ unpaired: true });
  } catch (err) {
    next(err);
  }
}
