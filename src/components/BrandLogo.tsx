'use client';

import React, { useState } from 'react';
import { Truck } from 'lucide-react';

export type BrandLogoSize = 'sm' | 'md' | 'lg' | 'header' | 'dashboard' | 'footer' | 'hero';

interface BrandLogoProps {
  size?: BrandLogoSize;
  showText?: boolean;
  label?: string;
  className?: string;
  textClassName?: string;
}

const SIZE_CLASSES: Record<BrandLogoSize, string> = {
  sm: 'h-[clamp(1.65rem,2.6vw,2.25rem)] w-auto',
  md: 'h-[clamp(2.15rem,4vw,3.25rem)] w-auto',
  lg: 'h-[clamp(2.75rem,5.5vw,4.5rem)] w-auto',
  header: 'h-[clamp(2.25rem,4.5vw,3.5rem)] w-auto',
  dashboard: 'h-[clamp(1.85rem,3vw,2.75rem)] w-auto',
  footer: 'h-[clamp(1.85rem,3vw,2.5rem)] w-auto',
  hero: 'h-[clamp(3rem,6.5vw,5.25rem)] w-auto',
};

export function BrandLogo({
  size = 'md',
  showText = true,
  label = 'AUS Transport',
  className = '',
  textClassName = '',
}: BrandLogoProps) {
  const [imgError, setImgError] = useState(false);

  if (!imgError) {
    return (
      <span className={`inline-flex items-center shrink-0 min-w-0 ${className}`}>
        <img
          src="/images/logo.png"
          alt={label}
          onError={() => setImgError(true)}
          className={`${SIZE_CLASSES[size]} max-w-full object-contain select-none`}
        />
      </span>
    );
  }

  return (
    <span className={`inline-flex items-center gap-2 min-w-0 ${className}`}>
      <span className="w-8 h-8 rounded-xl shrink-0 flex items-center justify-center bg-black/5 dark:bg-white/10 border border-black/10 dark:border-white/15">
        <Truck className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
      </span>
      {showText && <span className={`truncate ${textClassName}`}>{label}</span>}
    </span>
  );
}
