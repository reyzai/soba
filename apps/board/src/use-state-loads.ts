import { useStoreApi } from '@xyflow/react';
import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';

import type { LoadResult, StateLoads } from './load-states.ts';
import type { ScreenState } from './screens.ts';
import type { PagesInUse } from './use-pages-in-use.ts';

import { loadStates } from './load-states.ts';
import { closePage } from './page-messages.ts';
import { room } from './room.ts';

// The states that ended their load, by name.
export type LoadResults = ReadonlyMap<string, LoadResult>;

// How many times each state lost its page.
type UnloadCounts = ReadonlyMap<string, number>;

interface StateLoadsOptions extends PagesInUse {
  // A new key loads every state again.
  readonly loadKey: string;
  readonly states: readonly ScreenState[];
  // The card that has to fill the window.
  readonly requestedCard: string | null;
}

interface Loads {
  // The states in view without a page. The board holds only so many.
  readonly unloadedNames: ReadonlySet<string>;
  readonly results: LoadResults;
}

const NO_LOADS: Loads = { unloadedNames: new Set(), results: new Map() };

export interface ShownLoads extends Loads {
  readonly readFrameKey: (name: string) => string;
  readonly setFrame: (frameKey: string, frame: HTMLIFrameElement | null) => void;
}

// A new load gives the state a new frame, so the key names both.
function toFrameKey(loadKey: string, unloadCounts: UnloadCounts, name: string): string {
  return `${loadKey}|${name}|${String(unloadCounts.get(name) ?? 0)}`;
}

// React also lets go of a frame that stays, and takes it again before the microtasks run.
function closeIfRemoved(frame: HTMLIFrameElement | undefined): void {
  queueMicrotask(() => {
    if (frame?.isConnected === false) {
      closePage(frame);
    }
  });
}

// The canvas tells of each movement, of its size and of its nodes.
function watchCanvas(
  store: ReturnType<typeof useStoreApi>,
  { checkSoon, followMovement }: StateLoads,
): () => void {
  return store.subscribe(({ transform }, { transform: before }) => {
    if (transform === before) {
      checkSoon();
    } else {
      followMovement();
    }
  });
}

// Loads the frames of the states.
export function useStateLoads(options: StateLoadsOptions): ShownLoads {
  const { commentedCard, loadKey, states, requestedCard } = options;
  const loader = useRef<StateLoads | null>(null);
  const store = useStoreApi();
  const frames = useRef(new Map<string, HTMLIFrameElement>());
  const latestCounts = useRef<UnloadCounts>(new Map());
  const [loaded, setLoaded] = useState({ loadKey, loads: NO_LOADS });
  const [unloadCounts, setUnloadCounts] = useState<UnloadCounts>(new Map());

  const setFrame = useCallback((frameKey: string, frame: HTMLIFrameElement | null) => {
    if (frame === null) {
      closeIfRemoved(frames.current.get(frameKey));
      frames.current.delete(frameKey);
    } else {
      frames.current.set(frameKey, frame);
    }
  }, []);

  const readStates = useEffectEvent(() => states);
  const isInPartnerView = useEffectEvent((name: string) => options.isInPartnerView(name));
  const isInUse = useEffectEvent((name: string) => options.isInUse(name));

  const readPriorityNames = useEffectEvent(() => options.readPriorityNames());

  useEffect(() => {
    const load = new AbortController();

    function changeLoads(change: (loads: Loads) => Partial<Loads>): void {
      setLoaded((shown) => {
        const loads = shown.loadKey === loadKey ? shown.loads : NO_LOADS;

        return { loadKey, loads: { ...loads, ...change(loads) } };
      });
    }

    loader.current = loadStates(readStates(), {
      findFrame: (name) => frames.current.get(toFrameKey(loadKey, latestCounts.current, name)),
      hasSession: () => room.state.connection !== 'signed-out',
      isBoardVisible: () => document.visibilityState === 'visible',
      isInPartnerView,
      isInUse,
      measureCanvas: () => store.getState().domNode?.getBoundingClientRect() ?? new DOMRect(),
      onEnd: (name, result) => {
        changeLoads(({ results }) => ({ results: new Map(results).set(name, result) }));
      },
      onUnloadedChange: (unloadedNames) => {
        changeLoads(() => ({ unloadedNames }));
      },
      onUnload: (name) => {
        const count = latestCounts.current.get(name) ?? 0;

        latestCounts.current = new Map(latestCounts.current).set(name, count + 1);
        setUnloadCounts(latestCounts.current);

        changeLoads(({ results }) => ({
          results: new Map([...results].filter(([other]) => other !== name)),
        }));
      },
      readPriorityNames,
      signal: load.signal,
    });

    const stopWatch = watchCanvas(store, loader.current);
    const stopFollow = room.subscribe(loader.current.followSession);

    // A picked state can already be in view, and then nothing moves.
    globalThis.addEventListener('hashchange', loader.current.checkSoon, { signal: load.signal });

    return (): void => {
      load.abort();
      loader.current = null;
      stopFollow();
      stopWatch();
    };
  }, [loadKey, store]);

  // The changes of a branch can come after its stories, and they add or change a page side by side.
  useEffect(() => {
    loader.current?.changeStates(states);
  }, [states]);

  // The person can need a page that is already in view, and then nothing on the canvas moves.
  useEffect(() => {
    if (commentedCard !== undefined || requestedCard !== null) {
      loader.current?.checkSoon();
    }
  }, [commentedCard, requestedCard]);

  return {
    ...(loaded.loadKey === loadKey ? loaded.loads : NO_LOADS),
    readFrameKey: (name) => toFrameKey(loadKey, unloadCounts, name),
    setFrame,
  };
}
