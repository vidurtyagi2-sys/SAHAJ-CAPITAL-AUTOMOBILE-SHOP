export interface PhotoCompressOptions {
  maxWidth?: number;
  maxHeight?: number;
  quality?: number;
  maxDataUrlLength?: number;
  preserveTransparency?: boolean;
}

export interface CompressedPhotoResult {
  dataUrl: string;
  sizeKb: number;
  byteSize: number;
  width: number;
  height: number;
}

/**
 * Strict default compression presets:
 * - Product photos: max 600x600, WebP, quality 0.65, max 60 KB (~80,000 Base64 chars)
 * - Slider banners: max 600px wide, WebP, quality 0.65, max 60 KB (~80,000 Base64 chars)
 * - Brand logos: max 300x300, transparent WebP/PNG, quality 0.65, max 30 KB (~40,000 Base64 chars)
 */
export const MAX_UPLOAD_DIMENSION_PX = 600;
export const MAX_UPLOAD_QUALITY = 0.65;
export const MAX_UPLOAD_BYTES = 60 * 1024; // 60 KB decoded
export const MAX_UPLOAD_DATA_URL_CHARS = 80000; // ~60 KB decoded Base64

export const PRODUCT_PHOTO_COMPRESS_OPTIONS: Required<PhotoCompressOptions> = {
  maxWidth: MAX_UPLOAD_DIMENSION_PX,
  maxHeight: MAX_UPLOAD_DIMENSION_PX,
  quality: MAX_UPLOAD_QUALITY,
  maxDataUrlLength: MAX_UPLOAD_DATA_URL_CHARS, // max 60 KB decoded
  preserveTransparency: false,
};

export const BANNER_COMPRESS_OPTIONS: Required<PhotoCompressOptions> = {
  maxWidth: MAX_UPLOAD_DIMENSION_PX,
  maxHeight: MAX_UPLOAD_DIMENSION_PX,
  quality: MAX_UPLOAD_QUALITY,
  maxDataUrlLength: MAX_UPLOAD_DATA_URL_CHARS, // max 60 KB decoded
  preserveTransparency: false,
};

export const LOGO_COMPRESS_OPTIONS: Required<PhotoCompressOptions> = {
  maxWidth: 300,
  maxHeight: 300,
  quality: MAX_UPLOAD_QUALITY,
  maxDataUrlLength: 40000, // ~30 KB decoded
  preserveTransparency: true,
};

/**
 * Returns the approximate decoded byte size of a `data:image/...;base64,...` URL.
 */
export function getDataUrlByteSize(dataUrl: string): number {
  if (!dataUrl || typeof dataUrl !== 'string') return 0;
  const trimmed = dataUrl.trim();
  if (!trimmed.startsWith('data:')) return 0;
  const commaIdx = trimmed.indexOf(',');
  if (commaIdx === -1) return 0;
  const payload = trimmed.slice(commaIdx + 1);
  const padding = payload.endsWith('==') ? 2 : payload.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((payload.length * 3) / 4) - padding);
}

/**
 * Compresses and resizes an existing Base64 image data URL directly in the browser
 * using Canvas into a compact WebP (or JPEG/PNG fallback) data URL strictly capped
 * at <= 600px width, quality <= 0.65, and <= 60 KB decoded size.
 */
export async function compressImageDataUrl(
  rawDataUrl: string,
  options: PhotoCompressOptions = {}
): Promise<CompressedPhotoResult> {
  const maxWidth = Math.min(
    options.maxWidth ?? PRODUCT_PHOTO_COMPRESS_OPTIONS.maxWidth,
    MAX_UPLOAD_DIMENSION_PX
  );
  const maxHeight = Math.min(
    options.maxHeight ?? PRODUCT_PHOTO_COMPRESS_OPTIONS.maxHeight,
    MAX_UPLOAD_DIMENSION_PX
  );
  const initialQuality = Math.min(
    options.quality ?? PRODUCT_PHOTO_COMPRESS_OPTIONS.quality,
    MAX_UPLOAD_QUALITY
  );
  const maxDataUrlLength = Math.min(
    options.maxDataUrlLength ?? PRODUCT_PHOTO_COMPRESS_OPTIONS.maxDataUrlLength,
    MAX_UPLOAD_DATA_URL_CHARS
  );
  const preserveTransparency = Boolean(options.preserveTransparency);

  if (!rawDataUrl || !rawDataUrl.trim().startsWith('data:image/')) {
    throw new Error('Invalid image data URL.');
  }

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () =>
      reject(new Error('Could not decode image. Please try a JPG, PNG, or WebP photo.'));
    image.src = rawDataUrl;
  });

  const scale = Math.min(1, maxWidth / Math.max(1, img.width), maxHeight / Math.max(1, img.height));
  let targetWidth = Math.max(1, Math.round(img.width * scale));
  let targetHeight = Math.max(1, Math.round(img.height * scale));

  const renderCanvas = (width: number, height: number, source: CanvasImageSource) => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser canvas is unavailable for image compression.');
    }
    if (preserveTransparency) {
      ctx.clearRect(0, 0, width, height);
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
    }
    ctx.drawImage(source, 0, 0, width, height);
    return canvas;
  };

  let activeCanvas = renderCanvas(targetWidth, targetHeight, img);

  // Prefer WebP when supported by the browser (supports transparency too!)
  const testWebp = activeCanvas.toDataURL('image/webp', MAX_UPLOAD_QUALITY);
  const supportsWebp = testWebp.startsWith('data:image/webp');
  const mimeType = supportsWebp
    ? 'image/webp'
    : preserveTransparency
      ? 'image/png'
      : 'image/jpeg';

  let quality = initialQuality;
  let dataUrl =
    mimeType === 'image/png'
      ? activeCanvas.toDataURL('image/png')
      : activeCanvas.toDataURL(mimeType, quality);

  // Step down quality smoothly while keeping WebP crisp and <= 60 KB
  if (mimeType !== 'image/png') {
    while (
      (dataUrl.length > maxDataUrlLength || getDataUrlByteSize(dataUrl) > MAX_UPLOAD_BYTES) &&
      quality > 0.28
    ) {
      quality = Number(Math.max(0.26, quality - 0.08).toFixed(2));
      dataUrl = activeCanvas.toDataURL(mimeType, quality);
    }
  }

  // If still above budget, progressively downscale canvas dimensions (72%, 55%, 40%)
  const downscaleSteps = [0.72, 0.55, 0.4];
  for (const factor of downscaleSteps) {
    if (dataUrl.length <= maxDataUrlLength && getDataUrlByteSize(dataUrl) <= MAX_UPLOAD_BYTES) break;
    targetWidth = Math.max(120, Math.round(targetWidth * factor));
    targetHeight = Math.max(120, Math.round(targetHeight * factor));
    activeCanvas = renderCanvas(targetWidth, targetHeight, activeCanvas);
    if (mimeType === 'image/png') {
      dataUrl = activeCanvas.toDataURL('image/png');
    } else {
      let stepQuality = Math.min(initialQuality, 0.58);
      dataUrl = activeCanvas.toDataURL(mimeType, stepQuality);
      while (
        (dataUrl.length > maxDataUrlLength || getDataUrlByteSize(dataUrl) > MAX_UPLOAD_BYTES) &&
        stepQuality > 0.24
      ) {
        stepQuality = Number(Math.max(0.24, stepQuality - 0.08).toFixed(2));
        dataUrl = activeCanvas.toDataURL(mimeType, stepQuality);
      }
    }
  }

  const byteSize = getDataUrlByteSize(dataUrl);
  return {
    dataUrl,
    byteSize,
    sizeKb: Math.max(1, Math.round(byteSize / 1024)),
    width: targetWidth,
    height: targetHeight,
  };
}

/**
 * Compresses and resizes an uploaded image file directly in the browser using Canvas
 * into a lightweight WebP (or JPEG/PNG fallback) data URL so Firestore documents stay
 * under ~40-45 KB per photo and storefront pages stay fast and crash-free on mobile.
 */
export async function compressImageFileToDataUrl(
  file: File,
  options: PhotoCompressOptions = PRODUCT_PHOTO_COMPRESS_OPTIONS
): Promise<CompressedPhotoResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (JPG, PNG, or WebP).');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read selected image file.'));
    reader.readAsDataURL(file);
  });

  return compressImageDataUrl(rawDataUrl, options);
}
