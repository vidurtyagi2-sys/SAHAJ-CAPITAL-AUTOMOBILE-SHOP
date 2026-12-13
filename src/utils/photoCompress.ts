export interface PhotoCompressOptions {
  maxWidth?: number;
  maxHeight?: number;
  quality?: number;
  maxDataUrlLength?: number;
}

export interface CompressedPhotoResult {
  dataUrl: string;
  sizeKb: number;
  width: number;
  height: number;
}

/**
 * Compresses and resizes an uploaded image file directly in the browser using Canvas
 * into a lightweight WebP (or JPEG fallback) data URL so Firestore documents stay compact
 * and storefront pages load fast on mobile data.
 */
export async function compressImageFileToDataUrl(
  file: File,
  options: PhotoCompressOptions = {}
): Promise<CompressedPhotoResult> {
  const maxWidth = options.maxWidth ?? 480;
  const maxHeight = options.maxHeight ?? 480;
  const initialQuality = options.quality ?? 0.8;
  const maxDataUrlLength = options.maxDataUrlLength ?? 140000;

  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (JPG, PNG, or WebP).');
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
    image.onerror = () => reject(new Error('Could not decode image. Please try a JPG or PNG photo.'));
    image.src = rawDataUrl;
  });

  const scale = Math.min(1, maxWidth / img.width, maxHeight / img.height);
  const targetWidth = Math.max(1, Math.round(img.width * scale));
  const targetHeight = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser canvas is unavailable for image compression.');
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetWidth, targetHeight);
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  // Prefer WebP when supported by the browser, otherwise fall back to JPEG
  const testWebp = canvas.toDataURL('image/webp', 0.8);
  const mimeType = testWebp.startsWith('data:image/webp') ? 'image/webp' : 'image/jpeg';

  let quality = initialQuality;
  let dataUrl = canvas.toDataURL(mimeType, quality);

  while (dataUrl.length > maxDataUrlLength && quality > 0.35) {
    quality = Number((quality - 0.1).toFixed(2));
    dataUrl = canvas.toDataURL(mimeType, quality);
  }

  // If still above budget, scale canvas down slightly once more
  if (dataUrl.length > maxDataUrlLength) {
    const shrunkCanvas = document.createElement('canvas');
    shrunkCanvas.width = Math.max(160, Math.round(targetWidth * 0.72));
    shrunkCanvas.height = Math.max(160, Math.round(targetHeight * 0.72));
    const shrunkCtx = shrunkCanvas.getContext('2d');
    if (shrunkCtx) {
      shrunkCtx.fillStyle = '#ffffff';
      shrunkCtx.fillRect(0, 0, shrunkCanvas.width, shrunkCanvas.height);
      shrunkCtx.drawImage(canvas, 0, 0, shrunkCanvas.width, shrunkCanvas.height);
      dataUrl = shrunkCanvas.toDataURL(mimeType, 0.65);
    }
  }

  if (dataUrl.length > maxDataUrlLength) {
    throw new Error('Image is still too large after compression. Please pick a smaller photo or paste an image URL.');
  }

  const approxBytes = Math.round((dataUrl.length * 3) / 4);
  return {
    dataUrl,
    sizeKb: Math.max(1, Math.round(approxBytes / 1024)),
    width: targetWidth,
    height: targetHeight,
  };
}
