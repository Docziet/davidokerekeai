/**
 * Strict origin allowlist parser for cross-origin API access (Vercel -> Cloud Run).
 * Explicitly rejects wildcard '*' and non-HTTP(S) schemes so authenticated endpoints
 * never expose credentials to arbitrary origins.
 */
export function parseAllowedOrigins(
  rawEnv?: string,
  defaults: string[] = []
): string[] {
  const candidates = [
    ...defaults,
    ...(rawEnv ?? '').split(','),
  ];

  const normalized = new Set<string>();
  for (const entry of candidates) {
    const trimmed = entry.trim();
    if (!trimmed || trimmed === '*') continue;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') continue;
      normalized.add(parsed.origin);
    } catch {
      // Skip malformed origin entries safely
    }
  }
  return Array.from(normalized);
}

/**
 * Checks whether an incoming Origin header is permitted to call this API.
 * Localhost / 127.0.0.1 origins are allowed only when allowLocalDev is true.
 */
export function isOriginAllowed(
  origin: string | undefined,
  allowlist: string[],
  allowLocalDev: boolean
): boolean {
  if (!origin) return false;
  let parsed: URL;
  try {
    parsed = new URL(origin);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return false;
  }
  if (allowlist.includes(parsed.origin)) {
    return true;
  }
  if (
    allowLocalDev &&
    (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
  ) {
    return true;
  }
  return false;
}
