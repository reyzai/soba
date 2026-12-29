import type { JSX } from 'react';

import { Badge } from '@soba/ui/components/ui/badge';
import { BoardIcon } from '@soba/ui/components/ui/board-icon';
import { Button } from '@soba/ui/components/ui/button';
import { Tooltip, TooltipTrigger } from '@soba/ui/components/ui/tooltip';
import { cn } from '@soba/ui/lib/utils';

import { capsuleVariants } from './capsule-variants.ts';
import { switchCommentList, useIsCommentListOpen } from './open-comment-list.ts';
import { toShownCount } from './shown-count.ts';
import { useThreads, useUnreadThreadIds } from './threads.ts';
import { ToolHint } from './tool-hint.tsx';

const TOGGLE = (
  <Button className={cn(capsuleVariants(), 'relative')} size="icon-sm" variant="outline" />
);

function describeButton(openCount: number, unreadCount: number): string {
  return [
    'Comments',
    ...(openCount > 0 ? [`${openCount} open`] : []),
    ...(unreadCount > 0 ? [`${unreadCount} for you`] : []),
  ].join(', ');
}

// Shows the list of comments, and the number of open ones.
export function CommentToggle(): JSX.Element {
  const isOpen = useIsCommentListOpen();
  const threads = useThreads();
  const unreadCount = useUnreadThreadIds().size;
  const openCount = [...threads.values()].filter(({ status }) => status === 'open').length;

  return (
    <Tooltip>
      <TooltipTrigger
        aria-expanded={isOpen}
        aria-label={describeButton(openCount, unreadCount)}
        onClick={switchCommentList}
        render={TOGGLE}
      >
        <BoardIcon symbol="bubble.left" />

        {openCount + unreadCount > 0 && (
          <Badge
            className="absolute -top-0.5 left-4.5 min-w-4 px-0.5 tabular-nums"
            size="xs"
            variant={unreadCount > 0 ? 'default' : 'secondary'}
          >
            {toShownCount(unreadCount > 0 ? unreadCount : openCount)}
          </Badge>
        )}
      </TooltipTrigger>

      <ToolHint label="Comments" shortcut="⇧C" />
    </Tooltip>
  );
}
