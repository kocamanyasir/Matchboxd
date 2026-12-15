const RAW_API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL || "").trim().replace(/\/+$/, "");

/**
 * Hibrit kurulumda (Frontend Vercel, API Render) tam API URL'sini üretir.
 * NEXT_PUBLIC_API_BASE_URL tanımlı değilse aynı origin'de (/api/...) çalışmaya devam eder.
 */
export function getApiUrl(path: string): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return RAW_API_BASE ? `${RAW_API_BASE}${normalizedPath}` : normalizedPath;
}
