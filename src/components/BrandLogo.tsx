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

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'w-7 h-7 rounded-lg',
  md: 'w-8 h-8 sm:w-9 sm:h-9 rounded-xl',
  lg: 'w-11 h-11 rounded-xl',
};

export function BrandLogo({
  size = 'md',
  showText = true,
  label = 'AUS Transport',
  className = '',
  textClassName = '',
}: BrandLogoProps) {
  const [imgError, setImgError] = useState(false);

  return (
    <span className={`inline-flex items-center gap-2 sm:gap-2.5 min-w-0 ${className}`}>
      <span
        className={`${SIZE_CLASSES[size]} shrink-0 overflow-hidden flex items-center justify-center bg-black/5 dark:bg-white/10 border border-black/10 dark:border-white/15 shadow-xs`}
      >
        {!imgError ? (
          <img
            src="/images/logo.png"
            alt={label}
            onError={() => setImgError(true)}
            className="w-full h-full object-contain"
          />
        ) : (
          <Truck className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
        )}
      </span>
      {showText && (
        <span className={`truncate ${textClassName}`}>{label}</span>
      )}
    </span>
  );
}
