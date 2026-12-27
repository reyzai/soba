import type { JSX } from 'react';

import { BoardIcon } from '@soba/ui/components/ui/board-icon';
import { Button } from '@soba/ui/components/ui/button';
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@soba/ui/components/ui/empty';
import { ItemGroup } from '@soba/ui/components/ui/item';
import { useRef, useState } from 'react';

import type { ThreadStatus } from '#server/thread.ts';

import type { BoardThread, ThreadPlace } from './board-thread.ts';
import type { Canvas } from './canvas.ts';
import type { Screen } from './screens.ts';

import { isOnPage } from './board-thread.ts';
import { capsuleVariants } from './capsule-variants.ts';
import { closePin, toPinName, useOpenComment } from './open-comment.ts';
import { toTitle } from './place.ts';
import { ThreadItem } from './thread-item.tsx';
import { ThreadNote } from './thread-note.tsx';
import { ThreadView } from './thread-view.tsx';
import { useThreads } from './threads.ts';
import { ViewToggle } from './view-toggle.tsx';

const FILTERS = [
  { label: 'All', value: 'all' },
  { label: 'Open', value: 'open' },
  { label: 'Resolved', value: 'resolved' },
] as const;

type Filter = (typeof FILTERS)[number]['value'];

const EMPTY_TEXTS = {
  all: { text: 'Press C, then press a page to write the first one.', title: 'No comments yet' },
  open: { text: 'Every comment on this board is resolved.', title: 'No open comments' },
  resolved: {
    text: 'A comment moves here when someone resolves it.',
    title: 'No resolved comments',
  },
} as const satisfies Record<Filter, { readonly text: string; readonly title: string }>;

const STATUS_ORDER = { open: 0, resolved: 1 } as const satisfies Record<ThreadStatus, number>;

function readLastTime({ comments }: BoardThread): string {
  return comments.at(-1)?.createdAt ?? '';
}

// The open threads, then the resolved ones. In each part, the newest comment comes first.
function toSortedThreads(threads: readonly BoardThread[]): readonly BoardThread[] {
  return threads.toSorted(
    (one, other) =>
      STATUS_ORDER[one.status] - STATUS_ORDER[other.status] ||
      readLastTime(other).localeCompare(readLastTime(one)),
  );
}

function hasState(screens: readonly Screen[], place: ThreadPlace | null): boolean {
  const screen = screens.find(({ path }) => toTitle(path) === place?.screen);

  return screen?.states.some(({ name }) => name === place?.state) === true;
}

// The open flow, when the state of the thread stands in it.
function findFlow({ addressFlow, cards }: Canvas, place: ThreadPlace | null): string | null {
  const isHere = cards.some((card) => isOnPage(place, card));

  return isHere ? addressFlow : null;
}

interface CommentListProps {
  readonly canvas: Canvas;
  readonly onClose: () => void;
  readonly screens: readonly Screen[];
}

// Every thread of the board. A press goes to its state.
export function CommentList({ canvas, onClose, screens }: CommentListProps): JSX.Element {
  const threads = useThreads();
  const openPinName = useOpenComment((comment) => comment.openPinName);
  const list = useRef<HTMLElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const [filter, setFilter] = useState<Filter>('all');

  const shownThreads = [...threads.values()].filter(
    ({ status }) => filter === 'all' || status === filter,
  );

  const { text, title } = EMPTY_TEXTS[threads.size === 0 ? 'all' : filter];

  // A thread whose state is gone has no pin, so it opens here.
  const openThread = [...threads.values()].find(
    ({ id, place }) => toPinName(id) === openPinName && !hasState(screens, place),
  );

  return (
    <aside
      aria-label="Comments"
      className="flex w-80 shrink-0 flex-col overflow-y-auto border-l bg-card outline-none"
      data-panel-align="end"
      ref={list}
      tabIndex={-1}
    >
      <header className="sticky top-0 z-10 flex flex-col gap-2 border-b bg-card p-4">
        <div className="flex h-6 items-center justify-between">
          <h2 className="text-sm font-medium">Comments</h2>

          <Button
            className={capsuleVariants()}
            aria-label="Close comments"
            onClick={onClose}
            size="icon-xs"
            variant="ghost"
          >
            <BoardIcon className="size-3" symbol="xmark" />
          </Button>
        </div>

        <ViewToggle items={FILTERS} label="Show" onValueChange={setFilter} value={filter} />
      </header>

      {openThread && (
        <div className="border-b">
          <ThreadView
            field={field}
            findNextFocus={() => list.current}
            thread={openThread}
            onClose={() => {
              closePin(toPinName(openThread.id));
            }}
          >
            <ThreadNote>The page state of this comment is not on the board now.</ThreadNote>
          </ThreadView>
        </div>
      )}

      {shownThreads.length === 0 ? (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>{title}</EmptyTitle>
            <EmptyDescription>{text}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <ItemGroup className="gap-0 divide-y has-data-[size=xs]:gap-0">
          {toSortedThreads(shownThreads).map((thread) => (
            <ThreadItem
              flow={findFlow(canvas, thread.place)}
              hasPage={hasState(screens, thread.place)}
              key={thread.id}
              thread={thread}
            />
          ))}
        </ItemGroup>
      )}
    </aside>
  );
}
