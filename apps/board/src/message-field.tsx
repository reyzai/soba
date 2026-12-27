import type { JSX } from 'react';

import { HistoryExtension } from '@lexical/history';
import { PlainTextExtension } from '@lexical/plain-text';
import { ContentEditable } from '@lexical/react/LexicalContentEditable';
import { LexicalExtensionComposer } from '@lexical/react/LexicalExtensionComposer';
import { cn } from '@soba/ui/lib/utils';
import { defineExtension } from 'lexical';

import type { MessageSyncProps } from './message-sync.ts';

import { MessageSync } from './message-sync.ts';
import { MissingVariables } from './missing-variables.tsx';
import { VariableNode } from './variable-node.ts';

const MESSAGE_EDITOR = defineExtension({
  dependencies: [PlainTextExtension, HistoryExtension],
  name: 'message',
  nodes: [VariableNode],
});

interface MessageFieldProps extends MessageSyncProps {
  readonly describedBy: string;
  readonly isInvalid: boolean;
  readonly labelledBy: string;
  readonly locale: string;
  readonly missingVariables: readonly string[];
}

// The field of one text of a message. Enter sends it, and Shift with Enter starts a line.
export function MessageField(props: MessageFieldProps): JSX.Element {
  const { describedBy, isInvalid, isReadOnly, labelledBy, locale } = props;
  const { missingVariables } = props;
  const { onChange, onSubmit, placeholders, value } = props;

  return (
    <LexicalExtensionComposer contentEditable={null} extension={MESSAGE_EDITOR}>
      <ContentEditable
        aria-describedby={describedBy}
        aria-invalid={isInvalid}
        aria-labelledby={labelledBy}
        className={cn(
          'max-h-40 min-h-8 overflow-y-auto rounded-lg border border-input bg-card px-2 py-1.5 text-sm wrap-anywhere whitespace-pre-wrap transition-colors outline-none dark:bg-input/30',
          'focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 aria-readonly:text-muted-foreground',
        )}
        lang={locale}
      />

      <MessageSync
        isReadOnly={isReadOnly}
        placeholders={placeholders}
        value={value}
        onChange={onChange}
        onSubmit={onSubmit}
      />

      {!isReadOnly && missingVariables.length > 0 && <MissingVariables names={missingVariables} />}
    </LexicalExtensionComposer>
  );
}
