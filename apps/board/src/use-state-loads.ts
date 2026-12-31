import { useStoreApi } from '@xyflow/react';
import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';

import type { LoadResult, PictureState, StateLoads } from './load-states.ts';
import type { ScreenState } from './screens.ts';
import type { ShownPicture } from './use-card-pictures.ts';
import type { PagesInUse } from './use-pages-in-use.ts';

import { reportLeftPage } from './link-note.ts';
import { loadStates } from './load-states.ts';
import { closePage } from './page-messages.ts';
import { painter } from './painter.ts';
import { room } from './room.ts';

// The states that ended their load, by name.
export type LoadResults = ReadonlyMap<string, LoadResult>;

// A picture that is drawn this much larger than it is looks soft.
const LARGEST_SCALE = 1.5;

// How many times each state lost its page.
type UnloadCounts = ReadonlyMap<string, number>;

interface StateLoadsOptions extends PagesInUse {
  // A new key loads every state again.
  readonly loadKey: string;
  // The painter makes the pictures of these cards, so none of them needs a page for its picture.
  readonly paintedCards: ReadonlySet<string>;
  // By the name of the card.
  readonly pictures: ReadonlyMap<string, ShownPicture>;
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
  readonly wake: StateLoads['wake'];
}

// The page can have gone in the meantime.
function setDrawTurn({ results }: Loads, name: string, drawTurn: number | null): Partial<Loads> {
  const result = results.get(name);

  return result === undefined
    ? {}
    : { results: new Map(results).set(name, { ...result, drawTurn }) };
}

function removeResult({ results }: Loads, name: string): Partial<Loads> {
  return { results: new Map([...results].filter(([other]) => other !== name)) };
}

// A new load gives the state a new frame, so the key names both.
function toFrameKey(loadKey: string, unloadCounts: UnloadCounts, name: string): string {
  return `${loadKey}|${name}|${String(unloadCounts.get(name) ?? 0)}`;
}

// A picture has one pixel for each pixel of the page. The card has the scale of the zoom, and a page that loads
// does not.
function isLargerThanPicture(frame: HTMLIFrameElement | undefined): boolean {
  const card = frame?.closest<HTMLElement>('[data-card-name]');

  if (!card) {
    return false;
  }

  const zoom = card.getBoundingClientRect().width / card.offsetWidth;

  return zoom * devicePixelRatio > LARGEST_SCALE;
}

function readPicture(
  { paintedCards, pictures }: Pick<StateLoadsOptions, 'paintedCards' | 'pictures'>,
  name: string,
): PictureState {
  return paintedCards.has(name) ? 'shown' : (pictures.get(name)?.state ?? 'none');
}

// React also lets go of a frame that stays, and takes it again before the microtasks run.
function closeIfRemoved(frame: HTMLIFrameElement | undefined): void {
  queueMicrotask(() => {
    if (frame?.isConnected === false) {
      closePage(frame);
    }
  });
}

// The canvas tells of each movement, of its size and of its nodes, and the room of the end of the session.
function watchBoard(
  store: ReturnType<typeof useStoreApi>,
  { checkSoon, followMovement, followSession }: StateLoads,
  signal: AbortSignal,
): void {
  const stopFollow = room.subscribe(followSession);

  const stopWatch = store.subscribe(({ transform }, { transform: before }) => {
    if (transform === before) {
      checkSoon();
    } else {
      followMovement();
    }
  });

  // A picked state can already be in view, and then nothing moves.
  globalThis.addEventListener('hashchange', checkSoon, { signal });

  signal.addEventListener('abort', () => {
    stopFollow();
    stopWatch();
  });
}

// Loads the frames of the states.
export function useStateLoads(options: StateLoadsOptions): ShownLoads {
  const { commentedCard, loadKey, mirroredPages, paintedCards, pictures } = options;
  const { states, requestedCard } = options;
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

  const readOptions = useEffectEvent(() => options);

  useEffect(() => {
    const load = new AbortController();

    function changeLoads(change: (loads: Loads) => Partial<Loads>): void {
      setLoaded((shown) => {
        const loads = shown.loadKey === loadKey ? shown.loads : NO_LOADS;

        return { loadKey, loads: { ...loads, ...change(loads) } };
      });
    }

    loader.current = loadStates(readOptions().states, {
      findFrame: (name) => frames.current.get(toFrameKey(loadKey, latestCounts.current, name)),
      hasPainter: () => painter.isAvailable,
      hasSession: () => room.state.connection !== 'signed-out',
      isBoardVisible: () => document.visibilityState === 'visible',
      isInPartnerView: (name) => readOptions().isInPartnerView(name),
      isInUse: (name) => readOptions().isInUse(name),
      isLargerThanPicture: (name) =>
        isLargerThanPicture(frames.current.get(toFrameKey(loadKey, latestCounts.current, name))),
      measureCanvas: () => store.getState().domNode?.getBoundingClientRect() ?? new DOMRect(),
      onDrawChange: (name, drawTurn) => {
        changeLoads((loads) => setDrawTurn(loads, name, drawTurn));
      },
      onEnd: (name, result) => {
        changeLoads(({ results }) => ({ results: new Map(results).set(name, result) }));
      },
      onLeave: reportLeftPage,
      onUnloadedChange: (unloadedNames) => {
        changeLoads(() => ({ unloadedNames }));
      },
      onUnload: (name) => {
        const count = latestCounts.current.get(name) ?? 0;

        latestCounts.current = new Map(latestCounts.current).set(name, count + 1);
        setUnloadCounts(latestCounts.current);

        changeLoads((loads) => removeResult(loads, name));
      },
      readPicture: (name) => readPicture(readOptions(), name),
      readDrawKey: (name) => readOptions().pictures.get(name)?.drawKey ?? '',
      readPriorityNames: () => readOptions().readPriorityNames(),
      signal: load.signal,
    });

    watchBoard(store, loader.current, load.signal);

    return (): void => {
      load.abort();
      loader.current = null;
    };
  }, [loadKey, store]);

  // The changes of a branch can come after its stories, and they add or change a page side by side.
  useEffect(() => {
    loader.current?.changeStates(states);
  }, [states]);

  // A page goes once its picture stands in its place, and a card without a picture needs its page. The person can also
  // need a page that is already in view. Then nothing on the canvas moves.
  useEffect(() => {
    const hasCards = [mirroredPages, paintedCards, pictures].some(({ size }) => size > 0);

    if (hasCards || commentedCard !== undefined || requestedCard !== null) {
      loader.current?.checkSoon();
    }
  }, [commentedCard, mirroredPages, paintedCards, pictures, requestedCard]);

  const wake = useCallback<StateLoads['wake']>((name, reason) => {
    loader.current?.wake(name, reason);
  }, []);

  return {
    ...(loaded.loadKey === loadKey ? loaded.loads : NO_LOADS),
    readFrameKey: (name) => toFrameKey(loadKey, unloadCounts, name),
    setFrame,
    wake,
  };
}
