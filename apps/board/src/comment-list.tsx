import type { JSX } from 'react';

import { BoardIcon } from '@soba/ui/components/ui/board-icon';
import { Button } from '@soba/ui/components/ui/button';
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@soba/ui/components/ui/empty';
import { ItemGroup } from '@soba/ui/components/ui/item';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@soba/ui/components/ui/select';
import { cn } from '@soba/ui/lib/utils';
import { useRef, useState } from 'react';

import type { ThreadStatus } from '#server/thread.ts';

import type { BoardThread, ThreadPlace } from './board-thread.ts';
import type { Canvas } from './canvas.ts';
import type { Place } from './place.ts';
import type { Screen } from './screens.ts';

import { useBoard } from './board-context.ts';
import { isOnPage } from './board-thread.ts';
import { capsuleVariants } from './capsule-variants.ts';
import { hasState } from './has-state.ts';
import { isForPerson } from './mention.ts';
import { closePin, NEW_PIN, toPinName, useOpenComment } from './open-comment.ts';
import { ThreadItem } from './thread-item.tsx';
import { ThreadNote } from './thread-note.tsx';
import { ThreadView } from './thread-view.tsx';
import { useAreThreadsRead, useThreads } from './threads.ts';
import { useMyPersonId } from './use-my-person-id.ts';

const FILTERS = [
  { label: 'All', value: 'all' },
  { label: 'Open', value: 'open' },
  { label: 'Resolved', value: 'resolved' },
  { label: 'Mentions', value: 'mentions' },
] as const;

type Filter = (typeof FILTERS)[number]['value'];

const EMPTY_TEXTS = {
  all: { text: 'Press C, then press a page to write the first one.', title: 'No comments yet' },
  mentions: {
    text: 'A comment shows here when somebody mentions you, or when your agent answers.',
    title: 'No mentions',
  },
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

// The open flow or selection, when the state of the thread stands in it.
function findCanvasPlace(
  { addressFlow, addressSelection, cards }: Canvas,
  place: ThreadPlace | null,
): Pick<Place, 'flow' | 'selection'> {
  const isHere = cards.some((card) => isOnPage(place, card));

  return isHere ? { flow: addressFlow, selection: addressSelection } : { flow: null };
}

interface CommentListProps {
  readonly canvas: Canvas;
  readonly onClose: () => void;
  readonly screens: readonly Screen[];
}

// Every thread of the board. A press goes to its state.
export function CommentList({ canvas, onClose, screens }: CommentListProps): JSX.Element {
  const { name: board } = useBoard();
  const threads = useThreads();
  const areThreadsRead = useAreThreadsRead();
  const openPinName = useOpenComment((comment) => comment.openPinName);
  const list = useRef<HTMLElement>(null);
  const field = useRef<HTMLDivElement>(null);
  const [filter, setFilter] = useState<Filter>('all');

  const myId = useMyPersonId();

  const shownThreads = [...threads.values()].filter(
    ({ comments, status }) =>
      filter === 'all' ||
      status === filter ||
      (filter === 'mentions' && comments.some((comment) => isForPerson(comment, myId))),
  );

  const { text, title } = EMPTY_TEXTS[threads.size === 0 ? 'all' : filter];

  // A thread whose state is gone has no pin, so it opens here.
  const openThread = [...threads.values()].find(
    ({ id, place }) => toPinName(id) === openPinName && !hasState(screens, place),
  );

  const isThreadGone =
    areThreadsRead &&
    openPinName !== null &&
    openPinName !== NEW_PIN &&
    !threads.has(Number(openPinName));

  return (
    <aside
      aria-label="Comments"
      className="mt-1 mr-3 mb-3 flex w-80 shrink-0 flex-col overflow-y-auto rounded-panel bg-card shadow-raised outline-none"
      data-panel-align="end"
      ref={list}
      tabIndex={-1}
    >
      <header className="sticky top-0 z-10 flex items-center gap-2 border-b bg-card py-3 pr-3 pl-4">
        <h2 className="flex-1 text-sm font-medium">Comments</h2>

        <Select
          items={FILTERS}
          onValueChange={(picked) => {
            if (picked !== null) {
              setFilter(picked);
            }
          }}
          value={filter}
        >
          <SelectTrigger
            aria-label="Show"
            className={cn(capsuleVariants(), 'gap-1 pr-1.5 pl-2.5 text-xs font-medium')}
            size="sm"
          >
            <SelectValue />
          </SelectTrigger>

          <SelectContent align="end" alignItemWithTrigger={false}>
            <SelectGroup>
              {FILTERS.map(({ label, value }) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>

        <Button
          className={capsuleVariants()}
          aria-label="Close comments"
          onClick={onClose}
          size="icon-sm"
          variant="ghost"
        >
          <BoardIcon className="size-3.5" symbol="xmark" />
        </Button>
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

      {isThreadGone && (
        <div className="border-b p-3">
          <ThreadNote>Somebody deleted this comment.</ThreadNote>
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
              canvasPlace={findCanvasPlace(canvas, thread.place)}
              hasPage={hasState(screens, thread.place)}
              key={thread.id}
              shownComment={
                filter === 'mentions'
                  ? thread.comments.findLast((comment) => isForPerson(comment, myId))
                  : thread.comments[0]
              }
              thread={thread}
            />
          ))}
        </ItemGroup>
      )}

      {board === undefined && (
        <p className="mt-auto px-4 py-3 text-xs text-muted-foreground">
          These comments stay on your computer.
        </p>
      )}
    </aside>
  );
}
