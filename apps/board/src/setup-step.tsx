import type { JSX, ReactNode } from 'react';

import { CodeBlock, CodeBlockActions, CodeBlockContent } from '@soba/ui/components/ui/code-block';
import { CopyButton } from '@soba/ui/components/ui/copy-button';

interface SetupStepProps {
  readonly children?: ReactNode;
  // What the person copies. Nothing for a step without a text.
  readonly code?: string;
  readonly copyLabel?: string;
  readonly number: number;
  readonly onCopy?: () => void;
  readonly title: ReactNode;
}

export function SetupStep(props: SetupStepProps): JSX.Element {
  const { children, code, copyLabel = 'Copy', number, onCopy, title } = props;

  return (
    <li className="flex gap-2.5">
      <span
        aria-hidden
        className="flex size-5 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold text-muted-foreground tabular-nums"
      >
        {number}
      </span>

      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <p className="leading-5">{title}</p>

        {code !== undefined && (
          <CodeBlock size="sm">
            <CodeBlockContent className="select-text">{code}</CodeBlockContent>

            <CodeBlockActions className="top-1 right-1">
              <CopyButton
                copiedLabel="Copied"
                label={copyLabel}
                size="icon-sm"
                value={code}
                onCopy={onCopy}
              />
            </CodeBlockActions>
          </CodeBlock>
        )}

        {children}
      </div>
    </li>
  );
}
