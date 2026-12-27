import { GlobalRegistrator } from '@happy-dom/global-registrator';

const { AbortController, AbortSignal } = globalThis;

GlobalRegistrator.register({
  // Each frame gets a blank page. The test runs the page of a story itself.
  settings: { enableIframePageLoading: true },
  url: 'http://localhost:3000/',
});

// The network mock gives the signal to the `BroadcastChannel` of Bun, which takes only one of its own.
Object.assign(globalThis, { AbortController, AbortSignal });
