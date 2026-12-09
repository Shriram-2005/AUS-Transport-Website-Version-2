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
      className={`flex flex-col items-center justify-center gap-3 text-gray-600 dark:text-zinc-300 select-none ${
        fullScreen ? 'min-h-[60vh] w-full' : 'py-16 px-4 w-full'
      } ${className}`}
    >
      <Loader2 className="w-7 h-7 animate-spin text-blue-600 dark:text-cyan-400" />
      {label && <span className="text-xs sm:text-sm font-semibold tracking-wide">{label}</span>}
    </div>
  );
}

