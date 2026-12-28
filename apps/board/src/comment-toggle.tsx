import type { JSX } from 'react';

import { Badge } from '@soba/ui/components/ui/badge';
import { BoardIcon } from '@soba/ui/components/ui/board-icon';
import { Button } from '@soba/ui/components/ui/button';
import { Tooltip, TooltipTrigger } from '@soba/ui/components/ui/tooltip';
import { cn } from '@soba/ui/lib/utils';

import { capsuleVariants } from './capsule-variants.ts';
import { switchCommentList, useIsCommentListOpen } from './open-comment-list.ts';
import { useTeam } from './team.ts';
import { useThreads } from './threads.ts';
import { ToolHint } from './tool-hint.tsx';

const TOGGLE = (
  <Button className={cn(capsuleVariants(), 'relative')} size="icon-sm" variant="outline" />
);

// The badge has room for one digit.
const MAX_SHOWN_COUNT = 9;

function toShownCount(count: number): string {
  return count > MAX_SHOWN_COUNT ? `${MAX_SHOWN_COUNT}+` : String(count);
}

function describeButton(openCount: number, mentionCount: number): string {
  return [
    'Comments',
    ...(openCount > 0 ? [`${openCount} open`] : []),
    ...(mentionCount > 0 ? [`${mentionCount} for you`] : []),
  ].join(', ');
}

// Shows the list of comments, and the number of open ones.
export function CommentToggle(): JSX.Element {
  const isOpen = useIsCommentListOpen();
  const threads = useThreads();
  const mentionCount = useTeam(({ unreadThreadIds }) => unreadThreadIds.size);
  const openCount = [...threads.values()].filter(({ status }) => status === 'open').length;

  return (
    <Tooltip>
      <TooltipTrigger
        aria-expanded={isOpen}
        aria-label={describeButton(openCount, mentionCount)}
        onClick={switchCommentList}
        render={TOGGLE}
      >
        <BoardIcon symbol="bubble.left" />

        {openCount > 0 && (
          <Badge className="absolute -top-0.5 left-4.5 min-w-4 px-0.5 tabular-nums" size="xs">
            {mentionCount > 0 && '@'}
            {toShownCount(mentionCount > 0 ? mentionCount : openCount)}
          </Badge>
        )}
      </TooltipTrigger>

      <ToolHint label="Comments" shortcut="⇧C" />
    </Tooltip>
  );
}
