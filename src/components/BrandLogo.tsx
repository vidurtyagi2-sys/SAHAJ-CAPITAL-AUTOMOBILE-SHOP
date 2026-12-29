import React, { useState, useEffect } from 'react';
import { resolvePublicAssetUrl } from '../utils/imageUrl';
import { useStore } from '../context/StoreContext';

interface BrandLogoProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showText?: boolean;
  crossOrigin?: '' | 'anonymous' | 'use-credentials';
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  className = '',
  size = 'md',
  showText = false,
  crossOrigin,
}) => {
  const { settings } = useStore();
  const [imgError, setImgError] = useState(false);

  const logoSrc =
    (settings.logoUrl && settings.logoUrl.trim()) ||
    resolvePublicAssetUrl('assets/aistudio/logo-transparent-png_2e6cd935.png');

  useEffect(() => {
    setImgError(false);
  }, [logoSrc]);

  const sizeMap = {
    sm: { img: 'h-9 w-auto max-w-[110px]', box: 'w-9 h-9', font1: 'text-[8px]', font2: 'text-[6px]', font3: 'text-[5px]' },
    md: { img: 'h-11 sm:h-12 w-auto max-w-[140px]', box: 'w-10 h-10', font1: 'text-[10px]', font2: 'text-[8px]', font3: 'text-[6.5px]' },
    lg: { img: 'h-16 w-auto max-w-[180px]', box: 'w-14 h-14', font1: 'text-[14px]', font2: 'text-[11px]', font3: 'text-[9px]' },
    xl: { img: 'h-24 w-auto max-w-[260px]', box: 'w-24 h-24', font1: 'text-[22px]', font2: 'text-[17px]', font3: 'text-[14px]' },
  };

  const currentSize = sizeMap[size] || sizeMap.md;

  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      {/* Authentic Sahaj Capital Automobile Logo Asset */}
      {!imgError ? (
        <img
          src={logoSrc}
          alt="Sahaj Capital Automobile Logo"
          width={140}
          height={44}
          decoding="async"
          draggable={false}
          crossOrigin={crossOrigin}
          onError={() => setImgError(true)}
          className={`${currentSize.img} object-contain select-none shrink-0`}
        />
      ) : (
        <div
          className={`${currentSize.box} rounded-[22%] bg-gradient-to-br from-red-600 to-red-700 flex flex-col items-center justify-center text-white font-extrabold shadow-md shadow-red-500/30 border border-red-400 select-none shrink-0 tracking-tight leading-none text-center p-1`}
          style={{
            boxShadow: '0 4px 12px rgba(220, 38, 38, 0.35)',
          }}
          aria-label="Sahaj Capital Automobile Logo"
        >
          <span className={`${currentSize.font1} font-black tracking-wider block text-white drop-shadow-sm`}>
            SAHAJ
          </span>
          <span className={`${currentSize.font2} font-bold tracking-tight block text-white/95 mt-0.5`}>
            CAPITAL
          </span>
          <span className={`${currentSize.font3} font-extrabold tracking-tighter block text-white/90 scale-95`}>
            AUTOMOBILE
          </span>
        </div>
      )}

      {showText && (
        <div className="flex flex-col text-left">
          <span className="text-base sm:text-lg font-black tracking-tight text-black leading-tight">
            SAHAJ CAPITAL AUTOMOBILE
          </span>
          <span className="text-[10px] text-slate-500 tracking-wider uppercase font-semibold">
            Genuine Bike Spare Parts
          </span>
        </div>
      )}
    </div>
  );
};
