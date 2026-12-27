// Safari deletes the service worker of a site that nobody pressed in, also under an open page. A page
// without a secure connection has none.
export function watchLostWorker(onLoss: () => void, signal: AbortSignal): void {
  if (!('serviceWorker' in navigator)) {
    return;
  }

  function reportLoss(): void {
    if (navigator.serviceWorker.controller === null) {
      onLoss();
    }
  }

  navigator.serviceWorker.addEventListener('controllerchange', reportLoss, { signal });
}
