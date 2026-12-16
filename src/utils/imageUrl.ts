import type React from 'react';
import { API_BASE } from './apiBase';

const LEGACY_SUBPATH_RE = /^\/?SAHAJ-CAPITAL-AUTOMOBILE-SHOP(?=\/|$)/i;

/**
 * Resolves any local public asset path (e.g. "assets/aistudio/logo.png" or
 * "/assets/aistudio/logo.png") cleanly from the custom domain root "/"
 * and strips any legacy repository subpath prefix from cached/database records.
 */
export function resolvePublicAssetUrl(path: string): string {
  if (!path) return '';
  if (/^(data:|blob:)/i.test(path)) return path;

  if (/^https?:\/\//i.test(path)) {
    return path.replace(/\/SAHAJ-CAPITAL-AUTOMOBILE-SHOP(?=\/)/i, '');
  }

  const baseRaw = import.meta.env.BASE_URL || '/';
  const baseWithSlash = baseRaw.endsWith('/') ? baseRaw : `${baseRaw}/`;
  const strippedLegacy = path.trim().replace(LEGACY_SUBPATH_RE, '');
  const cleanRel = strippedLegacy.replace(/^\/+/, '');

  return `${baseWithSlash}${cleanRel}`;
}

const DISC_BRAKE_WEBP = resolvePublicAssetUrl('assets/aistudio/fallback_disc_brake_rotor.webp');
const ENGINE_PISTON_WEBP = resolvePublicAssetUrl('assets/aistudio/fallback_engine_piston.webp');
const DRIVE_CHAIN_WEBP = resolvePublicAssetUrl('assets/aistudio/fallback_drive_chain.webp');
const WORKSHOP_HERO_WEBP = resolvePublicAssetUrl('assets/aistudio/hero_motorcycle_workshop.webp');

const LEGACY_LOCAL_ASSET_MAP: Record<string, string> = {
  '/src/assets/images/product_disc_brake_rotor_1792011135564.jpg': DISC_BRAKE_WEBP,
  '/src/assets/images/product_engine_cylinder_piston_1792011136649.jpg': ENGINE_PISTON_WEBP,
  '/src/assets/images/product_drive_chain_sprocket_1792011136474.jpg': DRIVE_CHAIN_WEBP,
  '/src/assets/images/hero_motorcycle_workshop_1792011134944.jpg': WORKSHOP_HERO_WEBP,
  '/brake_rotor.webp': DISC_BRAKE_WEBP,
  'brake_rotor.webp': DISC_BRAKE_WEBP,
  '/engine_piston.webp': ENGINE_PISTON_WEBP,
  'engine_piston.webp': ENGINE_PISTON_WEBP,
  '/drive_chain.webp': DRIVE_CHAIN_WEBP,
  'drive_chain.webp': DRIVE_CHAIN_WEBP,
  '/workshop.webp': WORKSHOP_HERO_WEBP,
  'workshop.webp': WORKSHOP_HERO_WEBP,
};

export const FALLBACK_PRODUCT_IMAGE = ENGINE_PISTON_WEBP;
export const DEFAULT_PART_IMAGE = FALLBACK_PRODUCT_IMAGE;

/** 40 KB ceiling for inline Base64 data:image strings in runtime memory */
export const MAX_INLINE_BASE64_IMAGE_BYTES = 40 * 1024;

/**
 * Returns true when an image string is an inline `data:image` Base64 string exceeding 40 KB.
 */
export function isHeavyBase64Image(rawUrl: unknown): boolean {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!/^data:image\//i.test(trimmed)) return false;
  return trimmed.length > MAX_INLINE_BASE64_IMAGE_BYTES;
}

/**
 * Estimates the size in KB of a `data:image` Base64 string (0 for non-Base64 strings).
 */
export function getBase64ImageSizeKb(rawUrl: unknown): number {
  if (typeof rawUrl !== 'string') return 0;
  const trimmed = rawUrl.trim();
  if (!/^data:image\//i.test(trimmed)) return 0;
  return Math.round(trimmed.length / 1024);
}

/**
 * Replaces any >40 KB Base64 `data:image` string with the lightweight local WebP fallback
 * in runtime memory only (never modifies Firestore documents).
 */
export function sanitizeRuntimeProductImage(rawUrl: unknown): string {
  if (typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (isHeavyBase64Image(trimmed)) {
    return FALLBACK_PRODUCT_IMAGE;
  }
  return trimmed;
}

/**
 * Normalizes any pasted image address / URL so it loads cleanly in <img> tags.
 * Supports:
 * - Compressed WebP / AVIF / PNG / JPEG URLs (Cloudinary, ImgBB i.ibb.co, Amazon, Flipkart, IndiaMART)
 * - Cloudinary auto-optimization (`f_auto,q_auto`) preserved cleanly
 * - Data URLs (data:image/...) copied via "Copy image address"
 * - Local paths (/src/assets/..., assets/..., /assets/...) resolved cleanly from root "/"
 * - Google Images redirect links (google.com/imgres?imgurl=...)
 * - Google Drive share links (drive.google.com/file/d/... or open?id=...)
 * - Dropbox share links (?dl=0 -> ?raw=1)
 * - Protocol-relative URLs (//...) and bare www. URLs
 */
export function normalizeImageUrl(rawUrl: string | undefined | null): string {
  if (!rawUrl) return '';

  let url = rawUrl.trim().replace(/^["']+|["']+$/g, '').trim();
  if (!url) return '';

  // Strip any legacy repository subpath prefix so custom domain root "/" loads cleanly
  if (LEGACY_SUBPATH_RE.test(url)) {
    url = url.replace(LEGACY_SUBPATH_RE, '') || '/';
  }

  // Map legacy /src/assets/images/... or short filename aliases to root WebP assets
  if (LEGACY_LOCAL_ASSET_MAP[url]) {
    return LEGACY_LOCAL_ASSET_MAP[url];
  }

  // Allow safe local asset paths resolved against root "/"
  if ((url.startsWith('/') && !url.startsWith('//')) || url.startsWith('assets/')) {
    return resolvePublicAssetUrl(url);
  }
  if (/^data:image\/[a-zA-Z0-9.+-]+;base64,/i.test(url)) {
    return url;
  }

  // Block dangerous protocols
  if (/^(javascript|vbscript|data):/i.test(url)) {
    return '';
  }

  // Handle protocol-relative URLs
  if (url.startsWith('//')) {
    url = `https:${url}`;
  } else if (/^www\./i.test(url)) {
    url = `https://${url}`;
  }

  // Must be http:// or https:// from here on
  if (!/^https?:\/\//i.test(url)) {
    return '';
  }

  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();

    // 1. Cloudinary URLs: ensure automatic WebP/quality compression when upload segment has no transform
    if (host === 'res.cloudinary.com' && parsed.pathname.includes('/image/upload/')) {
      const parts = parsed.pathname.split('/image/upload/');
      if (parts.length === 2 && !parts[1].startsWith('f_auto') && !parts[1].includes(',f_auto')) {
        const afterUpload = parts[1];
        // Insert f_auto,q_auto right after /image/upload/ only if no existing format directive
        if (/^v\d+\//.test(afterUpload)) {
          parsed.pathname = `${parts[0]}/image/upload/f_auto,q_auto/${afterUpload}`;
          return parsed.toString();
        }
      }
      return parsed.toString();
    }

    // 2. ImgBB direct CDN URLs (i.ibb.co) — preserve compressed WebP/PNG/JPG cleanly over HTTPS
    if (host === 'i.ibb.co' || host.endsWith('.ibb.co')) {
      parsed.protocol = 'https:';
      return parsed.toString();
    }

    // 3. Google Images redirect URL -> extract actual imgurl
    if (host.includes('google.') && parsed.pathname.includes('/imgres')) {
      const imgurl = parsed.searchParams.get('imgurl');
      if (imgurl) {
        return normalizeImageUrl(imgurl);
      }
    }

    // 4. Google Drive share / view / open links -> direct displayable thumbnail URL
    if (host === 'drive.google.com' || host === 'docs.google.com') {
      const fileMatch = parsed.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
      const idParam = parsed.searchParams.get('id');
      const fileId = fileMatch?.[1] || idParam;
      if (fileId) {
        return `https://drive.google.com/thumbnail?id=${fileId}&sz=w1200`;
      }
    }

    // 5. Dropbox share links -> raw image
    if (host.includes('dropbox.com')) {
      parsed.searchParams.delete('dl');
      parsed.searchParams.set('raw', '1');
      return parsed.toString();
    }

    // 6. Imgur page link (not already i.imgur.com) -> direct image
    if (host === 'imgur.com' || host === 'www.imgur.com') {
      const singleMatch = parsed.pathname.match(/^\/([a-zA-Z0-9]{5,12})$/);
      if (singleMatch?.[1]) {
        return `https://i.imgur.com/${singleMatch[1]}.jpg`;
      }
    }
  } catch {
    return '';
  }

  return url;
}

/**
 * Routes any external http/https product image URL through the backend image optimizer
 * (`${API_BASE}/api/optimize-image?url=<encoded>&w=<width>`) so mobile browsers receive
 * resized WebP thumbnails (~30–50 KB) instead of multi-megabyte originals.
 * Local assets, data URLs, and already-proxied URLs are returned cleanly as-is.
 */
export function getOptimizedProductImageUrl(
  rawUrl: string | undefined | null,
  width: number = 320
): string {
  if (isHeavyBase64Image(rawUrl)) return FALLBACK_PRODUCT_IMAGE;
  const normalized = normalizeImageUrl(rawUrl);
  if (!normalized) return FALLBACK_PRODUCT_IMAGE;

  if (!/^https?:\/\//i.test(normalized)) {
    return normalized;
  }

  if (normalized.includes('/api/optimize-image?')) {
    return normalized;
  }

  const safeWidth =
    Number.isFinite(width) && width > 0 ? Math.max(80, Math.min(1200, Math.round(width))) : 320;

  return `${API_BASE}/api/optimize-image?url=${encodeURIComponent(normalized)}&w=${safeWidth}`;
}

/**
 * Safe React onError handler with two-tier fallback:
 * 1) If the failed image was a proxied `/api/optimize-image` URL, fall back to the original rawUrl.
 * 2) If that also fails (or no separate rawUrl exists), fall back to the local WebP fallback image.
 */
export function handleImageErrorFallback(
  e: React.SyntheticEvent<HTMLImageElement>,
  originalRawUrl?: string
): void {
  const img = e.currentTarget;
  const normalizedOriginal = normalizeImageUrl(originalRawUrl);
  const currentStage = img.dataset.fallbackStage || '0';

  if (
    currentStage === '0' &&
    normalizedOriginal &&
    img.src !== normalizedOriginal &&
    img.src.includes('/api/optimize-image')
  ) {
    img.dataset.fallbackStage = '1';
    img.src = normalizedOriginal;
    return;
  }

  if (img.dataset.fallbackApplied === '1') return;
  img.dataset.fallbackStage = '2';
  img.dataset.fallbackApplied = '1';
  img.src = FALLBACK_PRODUCT_IMAGE;
}

/**
 * Returns a deduplicated list of valid, non-empty, normalized product image URLs.
 */
export function getValidProductImages(imageUrl?: string, images?: string[]): string[] {
  const result: string[] = [];
  const seen = new Set<string>();

  const pushIfValid = (raw?: string) => {
    const clean = normalizeImageUrl(raw);
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      result.push(clean);
    }
  };

  if (images && images.length > 0) {
    images.forEach(pushIfValid);
  }
  if (imageUrl) {
    const cleanMain = normalizeImageUrl(imageUrl);
    if (cleanMain && !seen.has(cleanMain)) {
      result.unshift(cleanMain);
    }
  }

  return result.length > 0 ? result : [DEFAULT_PART_IMAGE];
}
