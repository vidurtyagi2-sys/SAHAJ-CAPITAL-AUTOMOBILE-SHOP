const DEFAULT_BACKEND_URL = 'https://sahaj-capital-automobile-shop.onrender.com';

function resolveApiBase(): string {
  const explicit = ((import.meta.env.VITE_API_URL as string | undefined) || '').trim();
  if (explicit) {
    return explicit.replace(/\/$/, '');
  }

  if (typeof window !== 'undefined' && window.location) {
    const host = (window.location.hostname || '').toLowerCase();
    const isSameOriginFullStackHost =
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host.endsWith('.run.app') ||
      host.endsWith('.onrender.com');
    if (isSameOriginFullStackHost) {
      return '';
    }
  }

  return DEFAULT_BACKEND_URL;
}

export const API_BASE = resolveApiBase();

export function apiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE}${normalizedPath}`;
}
