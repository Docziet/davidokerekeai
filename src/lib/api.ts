/**
 * Safely normalizes an optional API base URL from environment configuration.
 * - Accepts only http:// or https:// absolute origins/paths
 * - Strips trailing slashes
 * - Returns '' when unset or invalid so relative '/api/...' routes work in local/unified hosting
 */
export function normalizeApiBaseUrl(raw?: string): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return '';
    }
    return trimmed.replace(/\/+$/, '');
  } catch {
    return '';
  }
}

/**
 * Returns the configured backend API base URL for Vite frontend builds.
 * Unset in unified AI Studio preview -> relative same-origin '/api/...'.
 * Set on Vercel -> 'https://api.davidokereke.com.ng'.
 */
export function getApiBaseUrl(): string {
  const raw =
    typeof import.meta !== 'undefined' && import.meta.env
      ? (import.meta.env.VITE_API_BASE_URL as string | undefined)
      : undefined;
  return normalizeApiBaseUrl(raw);
}

/**
 * Resolves a frontend API path against the configured backend base URL.
 * Already-absolute http(s) URLs are returned unchanged.
 */
export function buildApiUrl(path: string, baseUrl: string = getApiBaseUrl()): string {
  if (/^https?:\/\//i.test(path)) {
    return path;
  }
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const normalizedBase = normalizeApiBaseUrl(baseUrl);
  return normalizedBase ? `${normalizedBase}${normalizedPath}` : normalizedPath;
}
