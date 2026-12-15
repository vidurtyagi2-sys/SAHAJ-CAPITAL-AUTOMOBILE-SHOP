const DEFAULT_BACKEND_URL = 'https://sahaj-capital-automobile-shop.onrender.com';

export const API_BASE = (
  ((import.meta.env.VITE_API_URL as string | undefined) || '').trim() ||
  DEFAULT_BACKEND_URL
).replace(/\/$/, '');

export function apiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE}${normalizedPath}`;
}
