'use client';

import React, { useState, useEffect, useRef } from 'react';
import { ChevronDown, Check } from 'lucide-react';

export interface StyledSelectOption {
  value: string;
  label: string;
}

interface StyledSelectDropdownProps {
  value: string;
  onChange: (value: string) => void;
  options: StyledSelectOption[];
  title: string;
  icon?: React.ReactNode;
  defaultValue?: string;
  className?: string;
  buttonClassName?: string;
  menuWidthClass?: string;
}

export function StyledSelectDropdown({
  value,
  onChange,
  options,
  title,
  icon,
  defaultValue = 'all',
  className = '',
  buttonClassName = '',
  menuWidthClass = 'w-60',
}: StyledSelectDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isOpen]);

  const selectedOption = options.find((o) => o.value === value) || options[0];
  const isActive = value !== defaultValue;

  return (
    <div ref={containerRef} className={`relative shrink-0 ${className}`}>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setIsOpen((prev) => !prev);
        }}
        className={`h-9 inline-flex items-center gap-1.5 px-3 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
          isActive
            ? 'bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/40 dark:hover:bg-blue-900/50 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800 shadow-xs'
            : 'bg-white hover:bg-gray-50 dark:bg-zinc-900 dark:hover:bg-zinc-800 text-gray-700 dark:text-zinc-300 border-gray-300 dark:border-zinc-700'
        } ${buttonClassName}`}
      >
        {icon && <span className="shrink-0 flex items-center">{icon}</span>}
        <span className="truncate max-w-[140px]">{selectedOption?.label || title}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 opacity-60 shrink-0 transition-transform ${
            isOpen ? 'rotate-180 text-blue-600 dark:text-blue-400' : ''
          }`}
        />
      </button>

      {isOpen && (
        <div
          onClick={(e) => e.stopPropagation()}
          className={`absolute left-0 top-full mt-1.5 ${menuWidthClass} max-w-[calc(100vw-2rem)] rounded-2xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 shadow-2xl z-50 p-2.5 text-xs box-border animate-in fade-in-50 zoom-in-95 duration-100`}
        >
          <div className="flex items-center justify-between pb-2 mb-1.5 border-b border-gray-100 dark:border-zinc-800 px-1">
            <span className="font-bold text-gray-800 dark:text-zinc-200 text-xs">{title}</span>
            {isActive && (
              <button
                type="button"
                onClick={() => {
                  onChange(defaultValue);
                  setIsOpen(false);
                }}
                className="text-[11px] font-semibold text-red-500 hover:text-red-700 hover:underline cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          <div className="max-h-56 overflow-y-auto space-y-0.5">
            {options.map((opt) => {
              const isSelected = opt.value === value;
              return (
                <div
                  key={opt.value}
                  onClick={() => {
                    onChange(opt.value);
                    setIsOpen(false);
                  }}
                  className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-bold'
                      : 'hover:bg-gray-100 dark:hover:bg-zinc-800 text-gray-700 dark:text-zinc-300'
                  }`}
                >
                  <span className="truncate">{opt.label}</span>
                  {isSelected && <Check className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

