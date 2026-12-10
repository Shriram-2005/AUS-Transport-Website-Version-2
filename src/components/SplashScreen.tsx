'use client';

import React, { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useTheme } from '@/components/ThemeProvider';

const SPLASH_DURATION_MS = 3000;
const SESSION_ALIVE_KEY = 'aus_session_alive';
const SPLASH_DONE_KEY = 'aus_splash_done';
const BG_HIDDEN_AT_KEY = 'aus_bg_hidden_at';
const BACKGROUND_TIMEOUT_MS = 2 * 60 * 1000; // 2 minutes in background resets session

export function SplashScreen() {
  const router = useRouter();
  const pathname = usePathname();
  const { theme } = useTheme();
  const isDark = theme === 'dark';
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

    const resetSessionAndGoHome = async (forceRedirectToHome: boolean) => {
      try {
        sessionStorage.removeItem(SESSION_ALIVE_KEY);
        const supabase = createClient();
        await supabase.auth.signOut();
      } catch {
        // Ignore signOut errors
      }
      if (forceRedirectToHome && pathname !== '/') {
        router.replace('/');
      }
    };

    // Clear any stale login if no active session or on reload.
    // Never block /login when the user navigates there to sign in; only redirect /dashboard (or /login on hard reload).
    if (isReload) {
      try {
        sessionStorage.removeItem(SPLASH_DONE_KEY);
      } catch {
        // Ignore
      }
      resetSessionAndGoHome(pathname !== '/');
      runSplashAnimation();
    } else if (!hasActiveSession) {
      const shouldRedirectHome = Boolean(pathname && pathname.startsWith('/dashboard'));
      resetSessionAndGoHome(shouldRedirectHome);
      if (!splashAlreadyDone) {
        runSplashAnimation();
      } else {
        setVisible(false);
      }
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
            try {
              sessionStorage.removeItem(SPLASH_DONE_KEY);
            } catch {
              // Ignore
            }
            resetSessionAndGoHome(true);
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

  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (visible) {
      const prevHtmlOverflow = document.documentElement.style.overflow;
      const prevBodyOverflow = document.body.style.overflow;
      const prevBodyTouch = document.body.style.touchAction;
      document.documentElement.style.overflow = 'hidden';
      document.body.style.overflow = 'hidden';
      document.body.style.touchAction = 'none';
      return () => {
        document.documentElement.style.overflow = prevHtmlOverflow;
        document.body.style.overflow = prevBodyOverflow;
        document.body.style.touchAction = prevBodyTouch;
      };
    }
  }, [visible]);

  if (!visible) return null;

  return (
    <div
      aria-label="Loading AUS Transport"
      style={{ backgroundColor: isDark ? '#0b0d13' : '#ffffff' }}
      className={`fixed inset-0 z-[200] flex items-center justify-center px-6 overflow-hidden touch-none overscroll-none transition-opacity duration-300 ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="w-full max-w-[240px] sm:max-w-[280px] flex flex-col items-center gap-6 select-none">
        {/* Centered Brand Logo */}
        <img
          src="/images/logo.png"
          alt="AUS Transport"
          className="h-14 sm:h-16 w-auto object-contain"
        />

        {/* Minimalist Progress Bar */}
        <div
          className={`w-full h-[3px] rounded-full overflow-hidden ${
            isDark ? 'bg-white/15' : 'bg-black/15'
          }`}
        >
          <div
            style={{ width: `${progress}%` }}
            className={`h-full rounded-full ${isDark ? 'bg-white/90' : 'bg-zinc-900'}`}
          />
        </div>
      </div>
    </div>
  );
}

