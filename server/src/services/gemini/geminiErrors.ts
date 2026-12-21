export class GeminiServiceError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly isRetryable: boolean;
  public readonly upstreamCode?: string;

  constructor(
    message: string,
    code: string,
    statusCode = 502,
    isRetryable = false,
    upstreamCode?: string
  ) {
    super(message);
    this.name = 'GeminiServiceError';
    this.code = code;
    this.statusCode = statusCode;
    this.isRetryable = isRetryable;
    this.upstreamCode = upstreamCode;
  }
}

function sanitizeMessage(msg: string): string {
  return msg
    .replace(/AQ\.[A-Za-z0-9_-]+/g, '[REDACTED_KEY]')
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED_KEY]')
    .slice(0, 300);
}

function extractStatusCode(err: unknown): number | undefined {
  if (typeof err === 'object' && err !== null) {
    if ('status' in err && typeof err.status === 'number') return err.status;
    if ('statusCode' in err && typeof err.statusCode === 'number') return err.statusCode;
  }
  return undefined;
}

export function mapGeminiError(err: unknown): GeminiServiceError {
  if (err instanceof GeminiServiceError) {
    return err;
  }

  const rawMessage = err instanceof Error ? err.message : String(err);
  const safeMsg = sanitizeMessage(rawMessage);
  const lower = rawMessage.toLowerCase();
  const httpStatus = extractStatusCode(err);

  // Invalid API key (401 or explicit API key error)
  if (
    httpStatus === 401 ||
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('invalid api key') ||
    lower.includes('unauthorized')
  ) {
    return new GeminiServiceError(
      'Gemini API authentication failed (401). Please verify GEMINI_API_KEY in server/.env.',
      'GEMINI_AUTH_ERROR',
      401,
      false,
      '401'
    );
  }

  // Free-tier access denied / permission denied (403)
  if (
    httpStatus === 403 ||
    lower.includes('403') ||
    lower.includes('permission_denied') ||
    lower.includes('permission denied') ||
    lower.includes('free tier') ||
    lower.includes('billing')
  ) {
    return new GeminiServiceError(
      `Gemini API access denied (403): ${safeMsg}`,
      'GEMINI_ACCESS_DENIED',
      403,
      false,
      '403'
    );
  }

  // Model not found or unavailable (404)
  if (
    httpStatus === 404 ||
    lower.includes('404') ||
    lower.includes('not_found') ||
    (lower.includes('model') &&
      (lower.includes('not found') ||
        lower.includes('not supported') ||
        lower.includes('unavailable')))
  ) {
    return new GeminiServiceError(
      `Configured Gemini model is not found or unavailable: ${safeMsg}`,
      'GEMINI_MODEL_UNAVAILABLE',
      502,
      false,
      '404'
    );
  }

  // Rate limit exceeded / Quota (429)
  if (
    httpStatus === 429 ||
    lower.includes('429') ||
    lower.includes('rate limit') ||
    lower.includes('too many requests') ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota')
  ) {
    const isHardQuota = lower.includes('quota') && !lower.includes('rate');
    return new GeminiServiceError(
      `Gemini API rate limit or quota exceeded (429): ${safeMsg}`,
      isHardQuota ? 'GEMINI_QUOTA_EXCEEDED' : 'GEMINI_RATE_LIMITED',
      429,
      !isHardQuota,
      '429'
    );
  }

  if (lower.includes('timeout') || lower.includes('aborted')) {
    return new GeminiServiceError(
      'Document analysis timed out. Please try again with a smaller or clearer document.',
      'GEMINI_TIMEOUT',
      504,
      true
    );
  }

  if (lower.includes('network') || lower.includes('fetch failed') || lower.includes('econnreset')) {
    return new GeminiServiceError(
      'Network error communicating with Gemini API. Please try again.',
      'GEMINI_NETWORK_ERROR',
      503,
      true
    );
  }

  if (lower.includes('json') || lower.includes('syntaxerror')) {
    return new GeminiServiceError(
      'The AI returned an unexpected response format. Please retry the analysis.',
      'GEMINI_MALFORMED_OUTPUT',
      502,
      true
    );
  }

  return new GeminiServiceError(
    `Document analysis failed due to a Gemini API error: ${safeMsg}`,
    'GEMINI_ERROR',
    502,
    false
  );
}
