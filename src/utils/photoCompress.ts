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
 * - Product photos: max 480x480, WebP, quality 0.65, target under ~45 KB (60,000 Base64 chars)
 * - Slider banners: max 1000px wide, WebP, quality 0.70, target under ~120 KB (160,000 Base64 chars)
 * - Brand logos: max 300x300, transparent WebP/PNG, target under ~30 KB (40,000 Base64 chars)
 */
export const PRODUCT_PHOTO_COMPRESS_OPTIONS: Required<PhotoCompressOptions> = {
  maxWidth: 480,
  maxHeight: 480,
  quality: 0.65,
  maxDataUrlLength: 60000, // ~45 KB decoded
  preserveTransparency: false,
};

export const BANNER_COMPRESS_OPTIONS: Required<PhotoCompressOptions> = {
  maxWidth: 1000,
  maxHeight: 1000,
  quality: 0.7,
  maxDataUrlLength: 160000, // ~120 KB decoded
  preserveTransparency: false,
};

export const LOGO_COMPRESS_OPTIONS: Required<PhotoCompressOptions> = {
  maxWidth: 300,
  maxHeight: 300,
  quality: 0.75,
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
 * using Canvas into a compact WebP (or JPEG/PNG fallback) data URL.
 */
export async function compressImageDataUrl(
  rawDataUrl: string,
  options: PhotoCompressOptions = {}
): Promise<CompressedPhotoResult> {
  const maxWidth = options.maxWidth ?? PRODUCT_PHOTO_COMPRESS_OPTIONS.maxWidth;
  const maxHeight = options.maxHeight ?? PRODUCT_PHOTO_COMPRESS_OPTIONS.maxHeight;
  const initialQuality = options.quality ?? PRODUCT_PHOTO_COMPRESS_OPTIONS.quality;
  const maxDataUrlLength =
    options.maxDataUrlLength ?? PRODUCT_PHOTO_COMPRESS_OPTIONS.maxDataUrlLength;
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
  const testWebp = activeCanvas.toDataURL('image/webp', 0.65);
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

  // Step down quality smoothly while keeping WebP crisp
  if (mimeType !== 'image/png') {
    while (dataUrl.length > maxDataUrlLength && quality > 0.3) {
      quality = Number(Math.max(0.28, quality - 0.08).toFixed(2));
      dataUrl = activeCanvas.toDataURL(mimeType, quality);
    }
  }

  // If still above budget, progressively downscale canvas dimensions (72%, then 55%)
  const downscaleSteps = [0.72, 0.55];
  for (const factor of downscaleSteps) {
    if (dataUrl.length <= maxDataUrlLength) break;
    targetWidth = Math.max(120, Math.round(targetWidth * factor));
    targetHeight = Math.max(120, Math.round(targetHeight * factor));
    activeCanvas = renderCanvas(targetWidth, targetHeight, activeCanvas);
    if (mimeType === 'image/png') {
      dataUrl = activeCanvas.toDataURL('image/png');
    } else {
      let stepQuality = Math.min(initialQuality, 0.58);
      dataUrl = activeCanvas.toDataURL(mimeType, stepQuality);
      while (dataUrl.length > maxDataUrlLength && stepQuality > 0.25) {
        stepQuality = Number(Math.max(0.25, stepQuality - 0.08).toFixed(2));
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

export const MAX_RAW_UPLOAD_FILE_BYTES = 2 * 1024 * 1024; // 2 MB raw input limit
export const MAX_COMPRESSED_WEBP_BYTES = 150 * 1024; // 150 KB (0.15 MB) strict post-compression cap

export const STRICT_PRODUCT_WEBP_UPLOAD_OPTIONS = {
  maxWidth: 800,
  maxHeight: 800,
  quality: 0.75,
  maxRawBytes: MAX_RAW_UPLOAD_FILE_BYTES,
  maxCompressedBytes: MAX_COMPRESSED_WEBP_BYTES,
} as const;

/**
 * Strictly converts a direct Admin product photo upload to WebP
 * (max width/height: 800x800px, quality: 0.75).
 * - Rejects raw input files larger than 2 MB before processing.
 * - Enforces a strict 150 KB (0.15 MB) post-compression limit:
 *   if the compressed WebP still exceeds 150 KB, throws with exact KB size so upload is blocked.
 */
export async function compressProductUploadToWebp(
  file: File
): Promise<CompressedPhotoResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Only valid image files can be converted to WebP.');
  }

  if (file.size > STRICT_PRODUCT_WEBP_UPLOAD_OPTIONS.maxRawBytes) {
    const rawMb = (file.size / (1024 * 1024)).toFixed(2);
    throw new Error(
      `File "${file.name}" is ${rawMb} MB (max allowed raw upload: 2.00 MB). Upload rejected — please pick a smaller image.`
    );
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read selected image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () =>
      reject(new Error('Could not decode image. Please select a valid JPG, PNG, or WebP file.'));
    image.src = rawDataUrl;
  });

  const maxW = STRICT_PRODUCT_WEBP_UPLOAD_OPTIONS.maxWidth;
  const maxH = STRICT_PRODUCT_WEBP_UPLOAD_OPTIONS.maxHeight;
  const scale = Math.min(1, maxW / Math.max(1, img.width), maxH / Math.max(1, img.height));
  const targetWidth = Math.max(1, Math.round(img.width * scale));
  const targetHeight = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser canvas is unavailable for WebP conversion.');
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetWidth, targetHeight);
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  const webpDataUrl = canvas.toDataURL('image/webp', STRICT_PRODUCT_WEBP_UPLOAD_OPTIONS.quality);
  if (!webpDataUrl.startsWith('data:image/webp')) {
    throw new Error(
      'This browser could not encode WebP format directly. Please paste a hosted .webp HTTPS URL instead.'
    );
  }

  const byteSize = getDataUrlByteSize(webpDataUrl);
  const sizeKb = Math.max(1, Math.round(byteSize / 1024));

  if (byteSize > STRICT_PRODUCT_WEBP_UPLOAD_OPTIONS.maxCompressedBytes) {
    throw new Error(
      `Compressed WebP size is ${sizeKb} KB, which exceeds the 150 KB (0.15 MB) limit. Upload blocked — please choose a smaller image.`
    );
  }

  return {
    dataUrl: webpDataUrl,
    byteSize,
    sizeKb,
    width: targetWidth,
    height: targetHeight,
  };
}
