/**
 * Validate external recipe source URLs before navigation.
 * Rejects missing, non-https, and known placeholder hosts (e.g. example.com).
 */

const BLOCKED_HOST_SUFFIXES = [
  "example.com",
  "example.org",
  "example.net",
  "invalid",
  "localhost",
  "127.0.0.1",
  "0.0.0.0",
] as const;

function hostIsBlocked(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  return BLOCKED_HOST_SUFFIXES.some(
    (blocked) => host === blocked || host.endsWith(`.${blocked}`),
  );
}

/**
 * Returns a normalised https URL safe to open, or `null` when navigation
 * must be disabled (missing, invalid, or fabricated placeholder).
 */
export function resolveOpenableExternalSourceUrl(
  raw: string | null | undefined,
): string | null {
  if (raw == null) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== "https:") return null;
  if (!parsed.hostname) return null;
  if (hostIsBlocked(parsed.hostname)) return null;
  // Block credentials in URL
  if (parsed.username || parsed.password) return null;

  return parsed.toString();
}

/** True when Open original may navigate. */
export function canOpenExternalSourceUrl(
  raw: string | null | undefined,
): boolean {
  return resolveOpenableExternalSourceUrl(raw) != null;
}
