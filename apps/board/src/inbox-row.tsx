import type { JSX } from 'react';

import {
  Item,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from '@soba/ui/components/ui/item';
import { useMemo } from 'react';

import type { InboxItem, InboxReason } from '#server/inbox.ts';
import type { Author } from '#server/thread.ts';

import { AuthorAvatar } from './author-avatar.tsx';
import { readAuthorName } from './board-thread.ts';
import { PublishTime } from './publish-time.tsx';

const REASON_TEXTS = {
  comment: 'commented',
  mention: 'mentioned you',
  reply: 'replied',
} as const satisfies Record<InboxReason, string>;

function readWriterName(author: Author): string {
  return (author.kind === 'person' ? author.agentName : undefined) ?? readAuthorName(author);
}

interface InboxRowProps {
  readonly isOpen: boolean;
  readonly item: InboxItem;
  readonly onOpen: () => void;
  // The branch, and its project when it is not the open one.
  readonly place: string;
}

export function InboxRow({ isOpen, item, onOpen, place }: InboxRowProps): JSX.Element {
  const { author, createdAt, reason, text } = item;

  // The button holds the row's content, because its own content wins over the item's.
  const button = useMemo(
    () => (
      <button type="button" onClick={onOpen}>
        <ItemMedia>
          <AuthorAvatar author={author} />
        </ItemMedia>

        <ItemContent className="min-w-0">
          <ItemTitle className="w-full">
            <span className="min-w-0 truncate">
              {readWriterName(author)}
              <span className="font-normal text-muted-foreground">{` ${REASON_TEXTS[reason]}`}</span>
            </span>
          </ItemTitle>

          <ItemDescription className="text-wrap text-foreground">{text}</ItemDescription>

          <ItemDescription className="flex gap-1 text-xs text-muted-foreground">
            <span className="truncate">{place}</span>
            <span aria-hidden="true">·</span>

            <span className="shrink-0">
              <PublishTime isShort time={createdAt} />
            </span>
          </ItemDescription>
        </ItemContent>
      </button>
    ),
    [author, createdAt, onOpen, place, reason, text],
  );

  return (
    <li>
      <Item
        aria-current={isOpen ? 'true' : undefined}
        className="px-2 text-left hover:bg-sidebar-accent focus-visible:ring-inset aria-current:bg-raised aria-current:shadow-raised"
        render={button}
        size="xs"
      />
    </li>
  );
}
