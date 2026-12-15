export const API_BASE = (
  (import.meta.env.VITE_API_URL as string | undefined) ||
  'https://sahaj-capital-automobile-shop.onrender.com'
)
  .trim()
  .replace(/\/$/, '');

export function apiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return API_BASE ? `${API_BASE}${normalizedPath}` : normalizedPath;
}
