const RAW_API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL || "").trim().replace(/\/+$/, "");

/**
 * Returns the full API URL when NEXT_PUBLIC_API_BASE_URL is configured;
 * otherwise falls back to relative same-origin paths (/api/...).
 */
export function getApiUrl(path: string): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return RAW_API_BASE ? `${RAW_API_BASE}${normalizedPath}` : normalizedPath;
}
