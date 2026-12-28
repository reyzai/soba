import type { JSX } from 'react';

import { Badge } from '@soba/ui/components/ui/badge';
import { BoardIcon } from '@soba/ui/components/ui/board-icon';
import { Button } from '@soba/ui/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@soba/ui/components/ui/dropdown-menu';
import { useRef, useState } from 'react';

import type { Comment } from '#server/thread.ts';

import { AuthorAvatar } from './author-avatar.tsx';
import { readAuthorName } from './board-thread.ts';
import { capsuleVariants } from './capsule-variants.ts';
import { CommentForm } from './comment-form.tsx';
import { CommentTime } from './comment-time.tsx';
import { DeleteCommentDialog } from './delete-comment-dialog.tsx';
import { readDraft, toEditDraftName } from './drafts.ts';
import { useMyPersonId } from './use-my-person-id.ts';
import { useThreadActions } from './use-thread-actions.ts';

const MENU_BUTTON = (
  <Button className={capsuleVariants({ variant: 'plain' })} size="icon-xs" variant="ghost" />
);

interface CommentItemProps {
  readonly comment: Comment;
  // Takes the focus after the deletion of the comment.
  readonly findNextFocus: () => HTMLElement | null;
  // The replies that go with the comment. Only the first comment of a thread has some.
  readonly replyCount: number;
  readonly threadId: number;
}

export function CommentItem(props: CommentItemProps): JSX.Element {
  const { comment, findNextFocus, replyCount, threadId } = props;
  const { author, createdAt, editedAt, id, text } = comment;
  const address = { commentId: id, threadId };
  const { editComment } = useThreadActions();
  const field = useRef<HTMLTextAreaElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const draftName = toEditDraftName(id);

  // An edit that nobody saved goes on where it was.
  const [isEditing, setIsEditing] = useState(() => readDraft(draftName) !== undefined);
  const myId = useMyPersonId();
  const isMine = author.kind === 'person' && author.id === myId;

  function endEdit(): void {
    setIsEditing(false);
    menuButton.current?.focus();
  }

  return (
    <li className="flex gap-2">
      <AuthorAvatar author={author} />

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex gap-2">
          {/* The time goes to the next line before it takes room from the name. */}
          <div className="flex min-h-6 min-w-0 flex-1 flex-wrap items-center gap-x-2">
            <span className="flex min-w-0 items-center gap-2 font-medium wrap-anywhere">
              {readAuthorName(author)}
              {author.kind === 'person' && author.isAgent && <Badge variant="outline">Agent</Badge>}
            </span>

            <CommentTime editedAt={editedAt} time={createdAt} />
          </div>

          {isMine && (
            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label="Edit or delete"
                className="-mr-1"
                ref={menuButton}
                render={MENU_BUTTON}
              >
                <BoardIcon className="size-3" symbol="ellipsis" />
              </DropdownMenuTrigger>

              <DropdownMenuContent
                align="end"
                // The field or the dialog that a choice opens has the focus by then.
                finalFocus={() => (isEditing ? field.current : !isDeleting)}
              >
                <DropdownMenuItem
                  onClick={() => {
                    setIsEditing(true);
                  }}
                >
                  Edit
                </DropdownMenuItem>

                <DropdownMenuItem
                  variant="destructive"
                  onClick={() => {
                    setIsDeleting(true);
                  }}
                >
                  Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>

        {isEditing ? (
          <CommentForm
            cancelLabel="Cancel"
            field={field}
            firstText={text}
            draftName={draftName}
            label="Edit your comment"
            sendLabel="Save"
            onCancel={endEdit}
            onSend={async (changed) => {
              const answer = await editComment(address, changed);

              if (!('error' in answer)) {
                endEdit();
              }

              return answer;
            }}
          />
        ) : (
          <p className="wrap-anywhere whitespace-pre-wrap">{text}</p>
        )}
      </div>

      <DeleteCommentDialog
        address={address}
        findNextFocus={findNextFocus}
        isOpen={isDeleting}
        menuButton={menuButton}
        onOpenChange={setIsDeleting}
        replyCount={replyCount}
      />
    </li>
  );
}
