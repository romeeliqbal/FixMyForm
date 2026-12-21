export class GeminiServiceError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly isRetryable: boolean;

  constructor(
    message: string,
    code: string,
    statusCode = 502,
    isRetryable = false
  ) {
    super(message);
    this.name = 'GeminiServiceError';
    this.code = code;
    this.statusCode = statusCode;
    this.isRetryable = isRetryable;
  }
}

export function mapGeminiError(err: unknown): GeminiServiceError {
  if (err instanceof GeminiServiceError) {
    return err;
  }

  const rawMessage = err instanceof Error ? err.message : String(err);
  const lower = rawMessage.toLowerCase();

  if (lower.includes('api_key') || lower.includes('api key') || lower.includes('unauthorized') || lower.includes('401')) {
    return new GeminiServiceError(
      'Gemini API authentication failed. Please check the backend GEMINI_API_KEY configuration.',
      'GEMINI_AUTH_ERROR',
      502,
      false
    );
  }

  if (lower.includes('quota') || lower.includes('resource_exhausted')) {
    return new GeminiServiceError(
      'Gemini API quota has been reached. Please try again later or check your API quota.',
      'GEMINI_QUOTA_EXCEEDED',
      429,
      false
    );
  }

  if (lower.includes('429') || lower.includes('rate limit') || lower.includes('too many requests')) {
    return new GeminiServiceError(
      'The AI service is currently busy. Please wait a moment and try again.',
      'GEMINI_RATE_LIMITED',
      429,
      true
    );
  }

  if (lower.includes('not found') || lower.includes('model') && lower.includes('unavailable')) {
    return new GeminiServiceError(
      'The configured Gemini model is unavailable. Please verify GEMINI_MODEL in server configuration.',
      'GEMINI_MODEL_UNAVAILABLE',
      502,
      false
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
    'Document analysis failed due to an AI service error. Please try again.',
    'GEMINI_ERROR',
    502,
    false
  );
}
