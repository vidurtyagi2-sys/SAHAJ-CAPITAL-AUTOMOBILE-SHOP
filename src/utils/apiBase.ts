const DEFAULT_BACKEND_URL = 'https://sahaj-capital-automobile-shop.onrender.com';

function resolveApiBase(): string {
  const explicit = ((import.meta.env.VITE_API_URL as string | undefined) || '').trim();
  if (explicit) {
    return explicit.replace(/\/$/, '');
  }

  if (typeof window !== 'undefined' && window.location) {
    const host = (window.location.hostname || '').toLowerCase();
    // Static-only GitHub Pages and custom domain use the Render backend fallback
    if (
      host === 'sahajcapitalautomobile.com' ||
      host === 'www.sahajcapitalautomobile.com' ||
      host.endsWith('.sahajcapitalautomobile.com') ||
      host.endsWith('.github.io') ||
      host === 'github.io'
    ) {
      return DEFAULT_BACKEND_URL;
    }
  }

  // Same-origin for localhost, run.app, and onrender.com full-stack deployments
  return '';
}

export const API_BASE = resolveApiBase();

export function apiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE}${normalizedPath}`;
}
