import type { z } from 'zod';

import { startTransition, useEffect, useState } from 'react';

import type { ScopeStart, VersionChanges } from '#server/version-changes.ts';

import { SCOPE_STARTS, VERSION_CHANGES } from '#server/version-changes.ts';

import type { BoardVersion } from './screens.ts';

import { room } from './room.ts';
import { readJson } from './screens.ts';

interface Reading<Answer> {
  readonly address: string;
  // Null when the server has none.
  readonly answer: Answer | null;
}

// Two versions of one board.
export interface VersionPair {
  readonly before: string;
  readonly board: string;
  readonly now: string;
}

// The server hears nothing when the computer that compares goes away, so only another look tells it.
const RECHECK_MS = 30_000;

const NO_STARTS: readonly ScopeStart[] = [];

function toVersionAddress(board: string, version: string): string {
  return `/api/boards/${encodeURIComponent(board)}/versions/${version}`;
}

// Reads the address now, each time that the publisher compared more pages, and once in a while.
function useComparison<Schema extends z.ZodType>(
  address: string | null,
  schema: Schema,
): z.infer<Schema> | null {
  const [reading, setReading] = useState<Reading<z.infer<Schema>> | null>(null);

  useEffect(() => {
    if (address === null) {
      return undefined;
    }

    const shown = address;
    let { changesCount } = room.state;
    let isLatest = true;

    function readAgain(): void {
      startTransition(async () => {
        const answer = await readJson(shown, schema).catch(() => null);

        if (isLatest) {
          setReading({ address: shown, answer });
        }
      });
    }

    readAgain();

    const unsubscribe = room.subscribe(() => {
      if (room.state.changesCount !== changesCount) {
        ({ changesCount } = room.state);
        readAgain();
      }
    });

    const timer = setInterval(readAgain, RECHECK_MS);

    return (): void => {
      isLatest = false;
      clearInterval(timer);
      unsubscribe();
    };
  }, [address, schema]);

  return reading !== null && reading.address === address ? reading.answer : null;
}

// The versions that the publisher compares this one with. They come some time after it.
export function useVersionStarts(version: BoardVersion | null): readonly ScopeStart[] {
  const address =
    version === null ? null : `${toVersionAddress(version.board, version.version)}/starts`;

  return useComparison(address, SCOPE_STARTS)?.starts ?? NO_STARTS;
}

// What the publisher found in two versions until now. Null while nobody knows it.
export function usePairChanges(pair: VersionPair | null): VersionChanges | null {
  const address =
    pair === null ? null : `${toVersionAddress(pair.board, pair.now)}/changes?since=${pair.before}`;

  return useComparison(address, VERSION_CHANGES);
}
