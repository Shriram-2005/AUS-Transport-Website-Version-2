import React from 'react';
import { LoadingSpinner } from '@/components/LoadingSpinner';

export default function RootLoading() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-white dark:bg-[#09090b]">
      <LoadingSpinner label="Loading..." />
    </div>
  );
}

