import { useEffect } from 'react';
import { refreshPlatformSession } from './api';
import { usePlatformStore } from './store';

export function usePlatformSession() {
  const status = usePlatformStore((state) => state.status);
  useEffect(() => {
    if (status === 'loading') refreshPlatformSession();
  }, [status]);
  return status;
}
