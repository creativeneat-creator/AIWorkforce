import { useEffect, useRef } from 'react';

const activeLocks = new Set<symbol>();

function syncBodyScrollLock() {
  if (typeof document === 'undefined') return;
  if (activeLocks.size > 0) {
    document.body.style.overflow = 'hidden';
  } else {
    document.body.style.removeProperty('overflow');
    document.documentElement.style.removeProperty('overflow');
  }
}

export function resetAllBodyScrollLocks() {
  activeLocks.clear();
  syncBodyScrollLock();
}

export function useBodyScrollLock(locked: boolean) {
  const tokenRef = useRef<symbol | null>(null);
  if (!tokenRef.current) {
    tokenRef.current = Symbol('body-scroll-lock');
  }

  useEffect(() => {
    const token = tokenRef.current!;
    if (locked) {
      activeLocks.add(token);
      syncBodyScrollLock();
    } else {
      activeLocks.delete(token);
      syncBodyScrollLock();
    }
    return () => {
      activeLocks.delete(token);
      syncBodyScrollLock();
    };
  }, [locked]);
}
