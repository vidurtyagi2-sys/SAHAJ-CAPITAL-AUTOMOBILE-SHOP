import { resolvePublicAssetUrl } from './imageUrl';

/**
 * Default Authorized Signatory stamp & signature asset bundled in `/public/assets/aistudio/`.
 * Referenced directly so every invoice displays the authentic stamp out of the box.
 */
export const DEFAULT_SIGNATORY_STAMP_URL = resolvePublicAssetUrl(
  'assets/aistudio/WhatsApp_Image_2026-12-29_at_3.01.44_PM__2__0dd6e9a2.jpg'
);

const processedStampCache = new Map<string, string>();

/**
 * Estimates a coarse paper-background color grid using bright pixels in each tile
 * so uneven lighting/shadows in a photographed rubber stamp are flattened cleanly.
 */
function buildPaperBackgroundGrid(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  cols: number,
  rows: number
): Float32Array {
  const grid = new Float32Array(cols * rows * 3);
  const tileW = width / cols;
  const tileH = height / rows;

  for (let ty = 0; ty < rows; ty += 1) {
    const y0 = Math.floor(ty * tileH);
    const y1 = Math.min(height, Math.ceil((ty + 1) * tileH));
    for (let tx = 0; tx < cols; tx += 1) {
      const x0 = Math.floor(tx * tileW);
      const x1 = Math.min(width, Math.ceil((tx + 1) * tileW));

      const lums: number[] = [];
      // Subsample inside tile for speed
      for (let y = y0; y < y1; y += 2) {
        const rowOff = y * width * 4;
        for (let x = x0; x < x1; x += 2) {
          const i = rowOff + x * 4;
          const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
          lums.push(lum);
        }
      }
      lums.sort((a, b) => a - b);
      // Use 82nd percentile luminance as the tile's paper baseline (robust against ink)
      const qIdx = Math.min(lums.length - 1, Math.floor(lums.length * 0.82));
      const targetLum = lums[qIdx] ?? 180;

      let rSum = 0;
      let gSum = 0;
      let bSum = 0;
      let count = 0;
      for (let y = y0; y < y1; y += 2) {
        const rowOff = y * width * 4;
        for (let x = x0; x < x1; x += 2) {
          const i = rowOff + x * 4;
          const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
          if (Math.abs(lum - targetLum) <= 14) {
            rSum += data[i];
            gSum += data[i + 1];
            bSum += data[i + 2];
            count += 1;
          }
        }
      }

      const gIdx = (ty * cols + tx) * 3;
      if (count > 0) {
        grid[gIdx] = rSum / count;
        grid[gIdx + 1] = gSum / count;
        grid[gIdx + 2] = bSum / count;
      } else {
        grid[gIdx] = targetLum;
        grid[gIdx + 1] = targetLum;
        grid[gIdx + 2] = targetLum;
      }
    }
  }

  return grid;
}

function sampleGridBilinear(
  grid: Float32Array,
  cols: number,
  rows: number,
  u: number,
  v: number
): [number, number, number] {
  const gx = Math.max(0, Math.min(cols - 1, u * cols - 0.5));
  const gy = Math.max(0, Math.min(rows - 1, v * rows - 0.5));
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const x1 = Math.min(cols - 1, x0 + 1);
  const y1 = Math.min(rows - 1, y0 + 1);
  const fx = gx - x0;
  const fy = gy - y0;

  const idx = (x: number, y: number) => (y * cols + x) * 3;
  const i00 = idx(x0, y0);
  const i10 = idx(x1, y0);
  const i01 = idx(x0, y1);
  const i11 = idx(x1, y1);

  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  const r = lerp(lerp(grid[i00], grid[i10], fx), lerp(grid[i01], grid[i11], fx), fy);
  const g = lerp(lerp(grid[i00 + 1], grid[i10 + 1], fx), lerp(grid[i01 + 1], grid[i11 + 1], fx), fy);
  const b = lerp(lerp(grid[i00 + 2], grid[i10 + 2], fx), lerp(grid[i01 + 2], grid[i11 + 2], fx), fy);
  return [r, g, b];
}

/**
 * Converts a photographed stamp/signature on uneven gray/white paper into a clean
 * transparent-background PNG data URL in the browser so it prints and exports cleanly
 * in PDFs (`html2canvas`) without a gray photo box.
 * - If the source image already has transparency, returns `src` unchanged.
 * - If loading or canvas access fails (e.g. strict CORS), returns `src` unchanged.
 */
export async function prepareTransparentStampUrl(src: string): Promise<string> {
  const cleanSrc = (src || '').trim();
  if (!cleanSrc) return '';
  if (processedStampCache.has(cleanSrc)) {
    return processedStampCache.get(cleanSrc)!;
  }

  return new Promise<string>((resolve) => {
    const img = new Image();
    if (!cleanSrc.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
    const timer = window.setTimeout(() => resolve(cleanSrc), 4000);

    img.onload = () => {
      window.clearTimeout(timer);
      try {
        const natW = img.naturalWidth;
        const natH = img.naturalHeight;
        if (!natW || !natH) {
          resolve(cleanSrc);
          return;
        }

        const maxDim = 640;
        const scale = Math.min(1, maxDim / Math.max(natW, natH));
        const width = Math.max(1, Math.round(natW * scale));
        const height = Math.max(1, Math.round(natH * scale));

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          resolve(cleanSrc);
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);
        const imageData = ctx.getImageData(0, 0, width, height);
        const { data } = imageData;

        // Skip processing if image already contains transparent pixels
        let transparentCount = 0;
        const sampleStep = 16;
        let sampleTotal = 0;
        for (let i = 3; i < data.length; i += 4 * sampleStep) {
          sampleTotal += 1;
          if (data[i] < 210) transparentCount += 1;
        }
        if (sampleTotal > 0 && transparentCount / sampleTotal > 0.05) {
          processedStampCache.set(cleanSrc, cleanSrc);
          resolve(cleanSrc);
          return;
        }

        const cols = 8;
        const rows = 6;
        const grid = buildPaperBackgroundGrid(data, width, height, cols, rows);

        for (let y = 0; y < height; y += 1) {
          const v = (y + 0.5) / height;
          const rowOff = y * width * 4;
          for (let x = 0; x < width; x += 1) {
            const u = (x + 0.5) / width;
            const i = rowOff + x * 4;
            const r = data[i];
            const g = data[i + 1];
            const b = data[i + 2];

            const [brRaw, bgRaw, bbRaw] = sampleGridBilinear(grid, cols, rows, u, v);
            const br = Math.max(60, brRaw);
            const bg = Math.max(60, bgRaw);
            const bb = Math.max(60, bbRaw);

            // Normalize pixel relative to estimated local paper color
            const nr = Math.min(255, (r * 255) / br);
            const ng = Math.min(255, (g * 255) / bg);
            const nb = Math.min(255, (b * 255) / bb);

            // Ink signal captures both dark (black signature) and colored (blue rubber stamp) ink
            const minNorm = Math.min(nr, ng, nb);
            const maxNorm = Math.max(nr, ng, nb);
            const darkness = (255 - minNorm) / 255; // 0 on paper, high on black/blue ink
            const chroma = (maxNorm - minNorm) / 255; // boosts faint blue stamp edges
            const inkSignal = Math.max(darkness, chroma * 0.95);

            // Smooth deadzone removes gray JPEG background blocks while preserving sharp ink
            const lowCut = 0.14;
            const highCut = 0.34;
            let alphaNorm = (inkSignal - lowCut) / (highCut - lowCut);
            alphaNorm = Math.max(0, Math.min(1, alphaNorm));
            // Slightly deepen mid-tones so fine signature & GST digits print crisply
            const alpha = Math.round(Math.pow(alphaNorm, 0.85) * 255);

            if (alpha <= 4) {
              data[i] = 255;
              data[i + 1] = 255;
              data[i + 2] = 255;
              data[i + 3] = 0;
            } else {
              // Gentle contrast enhancement keeping blue stamp vivid & black signature dark
              const enhance = (val: number) =>
                Math.max(0, Math.min(255, Math.round(Math.pow(val / 255, 1.35) * 255)));
              data[i] = enhance(nr);
              data[i + 1] = enhance(ng);
              data[i + 2] = enhance(nb);
              data[i + 3] = alpha;
            }
          }
        }

        ctx.putImageData(imageData, 0, 0);
        const outUrl = canvas.toDataURL('image/png');
        processedStampCache.set(cleanSrc, outUrl);
        resolve(outUrl);
      } catch {
        resolve(cleanSrc);
      }
    };

    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(cleanSrc);
    };

    img.src = cleanSrc;
  });
}
