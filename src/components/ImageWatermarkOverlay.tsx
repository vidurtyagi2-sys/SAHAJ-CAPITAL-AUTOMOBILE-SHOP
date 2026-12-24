import React from 'react';
import { isCloudinaryImageUrl } from '../utils/imageUrl';

interface ImageWatermarkOverlayProps {
  imageUrl?: string | null;
  size?: 'sm' | 'md' | 'lg';
}

/**
 * Subtle bottom-right CSS copyright watermark overlay rendered ONLY for
 * non-Cloudinary product images (e.g., local `/assets/*.webp` images).
 * Cloudinary images already receive the URL transformation watermark.
 */
export const ImageWatermarkOverlay: React.FC<ImageWatermarkOverlayProps> = ({
  imageUrl,
  size = 'md',
}) => {
  if (isCloudinaryImageUrl(imageUrl)) {
    return null;
  }

  const sizeClass =
    size === 'sm'
      ? 'bottom-1.5 right-1.5 text-[7.5px] sm:text-[8.5px] tracking-normal'
      : size === 'lg'
        ? 'bottom-3 right-3.5 text-[11px] sm:text-xs tracking-wide'
        : 'bottom-2 right-2.5 text-[9px] sm:text-[10.5px] tracking-wide';

  return (
    <span
      aria-hidden="true"
      className={`absolute ${sizeClass} z-[5] pointer-events-none select-none font-bold text-white opacity-60 whitespace-nowrap [text-shadow:0_1px_3px_rgba(0,0,0,0.85),0_0_4px_rgba(0,0,0,0.55)]`}
    >
      © SAHAJ CAPITAL AUTOMOBILE
    </span>
  );
};
