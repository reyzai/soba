const openRequests = new Set<object>();

// The page waits for an answer, also for one that its mocked network gives late.
export function hasOpenRequest(): boolean {
  return openRequests.size > 0;
}

// The browser tells of a request only at its end. So this stands before the two ways to start one.
export function watchRequests(): void {
  const { fetch } = globalThis;

  globalThis.fetch = async (...options: Parameters<typeof fetch>): Promise<Response> => {
    openRequests.add(options);

    try {
      return await fetch(...options);
    } finally {
      openRequests.delete(options);
    }
  };

  globalThis.XMLHttpRequest = class extends XMLHttpRequest {
    public constructor() {
      super();

      this.addEventListener('loadstart', () => {
        openRequests.add(this);
      });

      this.addEventListener('loadend', () => {
        openRequests.delete(this);
      });
    }
  };
}
