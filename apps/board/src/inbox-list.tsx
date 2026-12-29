import type { JSX } from 'react';

import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@soba/ui/components/ui/empty';
import { ItemGroup } from '@soba/ui/components/ui/item';
import { useState } from 'react';

import type { InboxItem } from '#server/inbox.ts';

import { dropProjectId, findProjectId } from '#server/project-board.ts';

import { useBoard } from './board-context.ts';
import { useBoardVisit } from './board-visit.ts';
import { loadBoard, toBoardLabel } from './boards.ts';
import { visitThread } from './comment-address.ts';
import { InboxRow } from './inbox-row.tsx';
import { toPinName, useOpenComment } from './open-comment.ts';
import { useProjects } from './projects-context.ts';

function isSameThread(one: InboxItem, other: InboxItem): boolean {
  return one.board === other.board && one.threadId === other.threadId;
}

interface InboxListProps {
  readonly items: readonly InboxItem[];
}

// What waits for this person on every board, also on a branch that nobody told them about.
export function InboxList({ items }: InboxListProps): JSX.Element {
  const { name: openBoard = '', projectBoards } = useBoard();
  const { visitBoard } = useBoardVisit();
  const projects = useProjects()?.projects ?? [];
  const openPinName = useOpenComment((comment) => comment.openPinName);
  const [pickedItem, setPickedItem] = useState<InboxItem | null>(null);
  const openProjectId = findProjectId(openBoard);

  // The look at a thread takes it out of the Inbox. Its row stays while the person reads it.
  const openItem =
    pickedItem?.board === openBoard && toPinName(pickedItem.threadId) === openPinName
      ? pickedItem
      : null;

  const others = items.filter((item) => openItem === null || !isSameThread(item, openItem));

  const shownItems = [...others, ...(openItem === null ? [] : [openItem])].toSorted((one, other) =>
    other.createdAt.localeCompare(one.createdAt),
  );

  function toPlace({ board: name }: InboxItem): string {
    const board = projectBoards.boards.find((one) => one.name === name);
    const projectId = findProjectId(name);

    if (projectId === openProjectId) {
      return board === undefined ? 'Another branch' : toBoardLabel(board);
    }

    const project = projects.find(({ id, isDefault }) =>
      projectId === null ? isDefault : id === projectId,
    );

    return project?.name ?? projectId ?? dropProjectId(name);
  }

  function pickItem(item: InboxItem): void {
    const { board, threadId } = item;

    setPickedItem(item);

    if (board === openBoard) {
      visitThread(threadId);
    } else if (findProjectId(board) === openProjectId) {
      visitBoard(board, threadId);
    } else {
      loadBoard(board, threadId);
    }
  }

  if (shownItems.length === 0) {
    return (
      <Empty className="p-4">
        <EmptyHeader>
          <EmptyTitle>Nothing new</EmptyTitle>

          <EmptyDescription>
            Mentions, replies to you and comments on your branches show here.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <ItemGroup className="gap-0.5 has-data-[size=xs]:gap-0.5">
      {shownItems.map((item) => (
        <InboxRow
          isOpen={item === openItem}
          item={item}
          key={`${item.board} ${item.threadId}`}
          place={toPlace(item)}
          onOpen={() => {
            pickItem(item);
          }}
        />
      ))}
    </ItemGroup>
  );
}
