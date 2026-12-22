import { useState, useEffect, useCallback, useRef } from 'react';

const INITIAL_CHECK_DELAY_MS = 5 * 1000;
const CHECK_INTERVAL_MS = 2 * 60 * 1000;
const COUNTDOWN_SECONDS = 5;
const FEEDBACK_DURATION_MS = 3 * 1000;

export function useAutoUpdate({ isBusy = false } = {}) {
  const currentVersion = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'dev';

  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [latestVersion, setLatestVersion] = useState(null);
  const [countdown, setCountdown] = useState(null);
  const [dismissed, setDismissed] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [checkStatus, setCheckStatus] = useState(null); // 'latest' | 'available' | 'error' | null
  const [isUpdating, setIsUpdating] = useState(false);

  const isUpdatingRef = useRef(false);
  const feedbackTimerRef = useRef(null);

  const applyUpdate = useCallback(async () => {
    if (isUpdatingRef.current) return;
    isUpdatingRef.current = true;
    setIsUpdating(true);

    try {
      if (typeof window !== 'undefined' && 'caches' in window) {
        const keys = await window.caches.keys();
        await Promise.all(keys.map((k) => window.caches.delete(k)));
      }
    } catch {
      // Ignore cache clear failures
    }

    try {
      if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        const registrations = await navigator.serviceWorker.getRegistrations();
        await Promise.all(
          registrations.map(async (reg) => {
            if (reg.waiting) {
              reg.waiting.postMessage({ type: 'SKIP_WAITING' });
            }
            try {
              await reg.update();
            } catch {
              // Ignore SW update check errors
            }
          })
        );
      }
    } catch {
      // Ignore service worker errors
    }

    window.location.reload();
  }, []);

  const checkVersion = useCallback(async () => {
    try {
      const res = await fetch(`/version.json?_t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) return 'error';
      const data = await res.json();
      const remoteVersion = typeof data?.version === 'string' ? data.version.trim() : '';
      if (!remoteVersion) return 'error';

      if (remoteVersion !== currentVersion) {
        setLatestVersion(remoteVersion);
        setUpdateAvailable(true);
        return 'available';
      }
      return 'latest';
    } catch {
      return 'error';
    }
  }, [currentVersion]);

  const checkNow = useCallback(async () => {
    setIsChecking(true);
    const status = await checkVersion();
    if (status === 'available') {
      setDismissed(false);
    }
    setIsChecking(false);
    setCheckStatus(status);

    if (feedbackTimerRef.current) {
      clearTimeout(feedbackTimerRef.current);
    }
    feedbackTimerRef.current = setTimeout(() => {
      setCheckStatus(null);
      feedbackTimerRef.current = null;
    }, FEEDBACK_DURATION_MS);

    return status;
  }, [checkVersion]);

  const dismiss = useCallback(() => {
    setDismissed(true);
    setCountdown(null);
  }, []);

  // Periodic & lifecycle checks (5s after mount, every 2 min, on visibilitychange, on online)
  useEffect(() => {
    const initialTimer = setTimeout(() => {
      checkVersion();
    }, INITIAL_CHECK_DELAY_MS);

    const intervalTimer = setInterval(() => {
      checkVersion();
    }, CHECK_INTERVAL_MS);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkVersion();
      }
    };

    const handleOnline = () => {
      checkVersion();
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('online', handleOnline);

    return () => {
      clearTimeout(initialTimer);
      clearInterval(intervalTimer);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('online', handleOnline);
    };
  }, [checkVersion]);

  // Countdown when idle; paused automatically while isBusy or dismissed
  useEffect(() => {
    if (!updateAvailable || isBusy || dismissed || isUpdating) return undefined;

    let remaining = COUNTDOWN_SECONDS;
    const initTimer = setTimeout(() => {
      setCountdown(remaining);
    }, 0);

    const interval = setInterval(() => {
      remaining -= 1;
      setCountdown(remaining);
      if (remaining <= 0) {
        clearInterval(interval);
        applyUpdate();
      }
    }, 1000);

    return () => {
      clearTimeout(initTimer);
      clearInterval(interval);
    };
  }, [updateAvailable, isBusy, dismissed, isUpdating, applyUpdate]);

  // Cleanup manual feedback timer on unmount
  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current) {
        clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  const activeCountdown =
    updateAvailable && !isBusy && !dismissed ? (countdown ?? COUNTDOWN_SECONDS) : null;

  return {
    currentVersion,
    latestVersion,
    updateAvailable,
    countdown: activeCountdown,
    isBusy,
    dismissed,
    isChecking,
    checkStatus,
    isUpdating,
    applyUpdate,
    checkNow,
    dismiss,
  };
}
