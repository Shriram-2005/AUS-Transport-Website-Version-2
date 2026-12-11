'use client';

import React from 'react';
import { Loader2 } from 'lucide-react';

interface LoadingSpinnerProps {
  label?: string;
  fullScreen?: boolean;
  className?: string;
}

export function LoadingSpinner({
  label = 'Loading...',
  fullScreen = false,
  className = '',
}: LoadingSpinnerProps) {
  return (
    <div
      className={`flex flex-col items-center justify-center gap-3 text-gray-700 dark:text-zinc-200 select-none text-center ${
        fullScreen
          ? 'fixed inset-0 z-[70] bg-white/80 dark:bg-[#09090b]/80 backdrop-blur-[2px] px-4'
          : 'py-16 px-4 w-full'
      } ${className}`}
    >
      <Loader2 className="w-8 h-8 animate-spin text-blue-600 dark:text-cyan-400" />
      {label && <span className="text-xs sm:text-sm font-semibold tracking-wide">{label}</span>}
    </div>
  );
}
