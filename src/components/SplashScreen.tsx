'use client';

import React, { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Truck } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

const SPLASH_DURATION_MS = 3000;
const SESSION_ALIVE_KEY = 'aus_session_alive';
const SPLASH_DONE_KEY = 'aus_splash_done';
const BG_HIDDEN_AT_KEY = 'aus_bg_hidden_at';
const BACKGROUND_TIMEOUT_MS = 2 * 60 * 1000; // 2 minutes in background resets session

export function SplashScreen() {
  const router = useRouter();
  const pathname = usePathname();
  const [visible, setVisible] = useState<boolean>(true);
  const [fadingOut, setFadingOut] = useState<boolean>(false);
  const [progress, setProgress] = useState<number>(0);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const runSplashAnimation = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (timerRef.current) clearTimeout(timerRef.current);

    setFadingOut(false);
    setVisible(true);
    setProgress(0);

    const start = performance.now();
    const tick = (now: number) => {
      const elapsed = now - start;
      const pct = Math.min(100, (elapsed / SPLASH_DURATION_MS) * 100);
      setProgress(pct);
      if (elapsed < SPLASH_DURATION_MS) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        setFadingOut(true);
        try {
          sessionStorage.setItem(SPLASH_DONE_KEY, '1');
        } catch {
          // Ignore storage errors
        }
        timerRef.current = setTimeout(() => {
          setVisible(false);
          setFadingOut(false);
        }, 300);
      }
    };

    rafRef.current = requestAnimationFrame(tick);
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;

    let isReload = false;
    try {
      const navEntries = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
      if (navEntries.length > 0 && navEntries[0].type === 'reload') {
        isReload = true;
      }
    } catch {
      // Ignore performance API errors
    }

    const hasActiveSession = sessionStorage.getItem(SESSION_ALIVE_KEY) === '1';
    const splashAlreadyDone = sessionStorage.getItem(SPLASH_DONE_KEY) === '1';

    const resetSessionAndGoHome = async () => {
      try {
        sessionStorage.removeItem(SESSION_ALIVE_KEY);
        sessionStorage.removeItem(SPLASH_DONE_KEY);
        const supabase = createClient();
        await supabase.auth.signOut();
      } catch {
        // Ignore signOut errors
      }
      if (pathname !== '/') {
        router.replace('/');
      }
    };

    // On fresh launch, reload, or missing active session: clear any persisted login,
    // route to landing page, and play the 3-second splash screen.
    if (isReload || !hasActiveSession) {
      resetSessionAndGoHome();
      runSplashAnimation();
    } else if (!splashAlreadyDone) {
      runSplashAnimation();
    } else {
      setVisible(false);
    }

    // Listen for explicit splash trigger (e.g. on logout)
    const handleTriggerSplash = () => {
      runSplashAnimation();
    };
    window.addEventListener('aus:trigger-splash', handleTriggerSplash);

    // Clear session when app/tab is closed or unloaded
    const handlePageHide = () => {
      try {
        sessionStorage.removeItem(SESSION_ALIVE_KEY);
        sessionStorage.removeItem(SPLASH_DONE_KEY);
      } catch {
        // Ignore
      }
    };

    // If backgrounded beyond timeout, reset session and throw back to splash + landing page on resume
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        try {
          sessionStorage.setItem(BG_HIDDEN_AT_KEY, String(Date.now()));
        } catch {
          // Ignore
        }
      } else if (document.visibilityState === 'visible') {
        try {
          const hiddenAt = Number(sessionStorage.getItem(BG_HIDDEN_AT_KEY) || 0);
          sessionStorage.removeItem(BG_HIDDEN_AT_KEY);
          if (hiddenAt && Date.now() - hiddenAt > BACKGROUND_TIMEOUT_MS) {
            resetSessionAndGoHome();
            runSplashAnimation();
          }
        } catch {
          // Ignore
        }
      }
    };

    window.addEventListener('pagehide', handlePageHide);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.removeEventListener('aus:trigger-splash', handleTriggerSplash);
      window.removeEventListener('pagehide', handlePageHide);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (timerRef.current) clearTimeout(timerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!visible) return null;

  // Keep truck icon inside road track bounds (0% to 100%)
  const truckLeftPercent = Math.min(92, Math.max(0, progress * 0.92));

  return (
    <div
      aria-label="Loading AUS Transport"
      style={{ backgroundColor: 'rgba(11, 13, 19, 0.96)' }}
      className={`fixed inset-0 z-[200] flex items-center justify-center px-6 backdrop-blur-md transition-opacity duration-300 ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="w-full max-w-[300px] sm:max-w-[340px] flex flex-col items-center gap-6 select-none">
        {/* Centered Brand Logo */}
        <img
          src="/images/logo.png"
          alt="AUS Transport"
          className="h-16 sm:h-20 w-auto object-contain drop-shadow-[0_6px_24px_rgba(6,182,212,0.22)]"
        />

        {/* Road Track Loading Bar with Moving Truck Icon */}
        <div className="w-full space-y-2">
          <div className="relative w-full h-9 flex items-end">
            {/* Moving Truck Icon riding on the road */}
            <div
              style={{ left: `${truckLeftPercent}%` }}
              className="absolute bottom-3.5 z-10 flex items-center justify-center transition-none"
            >
              <div className="p-1.5 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 text-white shadow-[0_0_14px_rgba(6,182,212,0.6)]">
                <Truck className="w-4 h-4" />
              </div>
            </div>

            {/* Asphalt Road Bar */}
            <div className="relative w-full h-3 rounded-full bg-zinc-800 border border-white/15 overflow-hidden shadow-inner">
              {/* Road Progress Fill */}
              <div
                style={{ width: `${progress}%` }}
                className="h-full rounded-full bg-gradient-to-r from-cyan-500 via-blue-500 to-amber-400"
              />
              {/* Dashed Center Road Line */}
              <div
                style={{
                  backgroundImage:
                    'repeating-linear-gradient(90deg, rgba(255,255,255,0.65) 0 10px, transparent 10px 20px)',
                }}
                className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-[1.5px] pointer-events-none"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
