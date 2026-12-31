import type { z } from 'zod';

import { startTransition, useEffect, useState } from 'react';

import type { ScopeStart } from '#server/version-changes.ts';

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

const NO_STARTS: readonly ScopeStart[] = [];

function toVersionAddress(board: string, version: string): string {
  return `/api/boards/${encodeURIComponent(board)}/versions/${version}`;
}

// Reads the address now, and again each time that the publisher compared more pages.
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

    return (): void => {
      isLatest = false;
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

// The states that look different in two versions. Null while nobody knows them.
export function useChangedIds(pair: VersionPair | null): readonly string[] | null {
  const address =
    pair === null ? null : `${toVersionAddress(pair.board, pair.now)}/changes?since=${pair.before}`;

  return useComparison(address, VERSION_CHANGES)?.changedIds ?? null;
}
