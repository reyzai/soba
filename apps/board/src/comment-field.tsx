import type { JSX, RefObject } from 'react';

import { HistoryExtension } from '@lexical/history';
import { PlainTextExtension } from '@lexical/plain-text';
import { ContentEditable } from '@lexical/react/LexicalContentEditable';
import { LexicalExtensionComposer } from '@lexical/react/LexicalExtensionComposer';
import { defineExtension } from 'lexical';
import { useMemo } from 'react';

import type { CommentSyncProps } from './comment-sync.ts';

import { CommentSync } from './comment-sync.ts';
import { MentionNode } from './mention-node.ts';
import { MentionPicker } from './mention-picker.tsx';

const COMMENT_EDITOR = defineExtension({
  dependencies: [PlainTextExtension, HistoryExtension],
  name: 'comment',
  nodes: [MentionNode],
});

interface CommentFieldProps extends CommentSyncProps {
  readonly describedBy: string | undefined;
  readonly field: RefObject<HTMLDivElement | null>;
  readonly isEdit: boolean;
  readonly isInvalid: boolean;
  readonly labelledBy: string;
  readonly participantIds: readonly string[];
  readonly placeholder: string;
}

// The field of a comment. Enter sends it, and Shift with Enter starts a line.
export function CommentField(props: CommentFieldProps): JSX.Element {
  const { describedBy, field, isEdit, isInvalid, isReadOnly, labelledBy } = props;
  const { onChange, onSubmit, participantIds, placeholder, value } = props;

  const hint = useMemo(
    () => (
      <span
        aria-hidden
        className="pointer-events-none absolute top-2 left-2 text-sm text-muted-foreground"
      >
        {placeholder}
      </span>
    ),
    [placeholder],
  );

  return (
    <LexicalExtensionComposer contentEditable={null} extension={COMMENT_EDITOR}>
      <div className="relative w-full">
        <ContentEditable
          aria-describedby={describedBy}
          aria-invalid={isInvalid}
          aria-labelledby={labelledBy}
          aria-multiline
          aria-placeholder={placeholder}
          ariaAutoComplete="list"
          className="max-h-40 min-h-9 overflow-y-auto p-2 text-sm wrap-anywhere whitespace-pre-wrap outline-none"
          data-slot="input-group-control"
          placeholder={hint}
          ref={field}
          // The field keeps the focus while its text goes to the server.
          tabIndex={0}
        />
      </div>

      <CommentSync isReadOnly={isReadOnly} value={value} onChange={onChange} onSubmit={onSubmit} />
      <MentionPicker field={field} isEdit={isEdit} participantIds={participantIds} />
    </LexicalExtensionComposer>
  );
}
