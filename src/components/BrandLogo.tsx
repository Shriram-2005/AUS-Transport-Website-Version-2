'use client';

import React, { useState } from 'react';
import { Truck } from 'lucide-react';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showText?: boolean;
  label?: string;
  className?: string;
  textClassName?: string;
}

const HEIGHT_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'h-7 sm:h-8 w-auto',
  md: 'h-9 sm:h-11 w-auto',
  lg: 'h-12 sm:h-14 w-auto',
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
          className={`${HEIGHT_CLASSES[size]} object-contain select-none`}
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
