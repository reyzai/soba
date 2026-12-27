import { useSyncExternalStore } from 'react';

const MOBILE_QUERY = '(max-width: 767px)';

function subscribe(onChange: () => void): () => void {
  const query = globalThis.matchMedia(MOBILE_QUERY);

  query.addEventListener('change', onChange);

  return () => {
    query.removeEventListener('change', onChange);
  };
}

function readIsMobile(): boolean {
  return globalThis.matchMedia(MOBILE_QUERY).matches;
}

// The server has no viewport, so it renders the desktop layout.
function readServerIsMobile(): boolean {
  return false;
}

export function useIsMobile(): boolean {
  return useSyncExternalStore(subscribe, readIsMobile, readServerIsMobile);
}
