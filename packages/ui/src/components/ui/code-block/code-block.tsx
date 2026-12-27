import type { ComponentProps, ReactElement } from 'react';

import { cn } from '#lib/utils';

type CodeBlockProps = ComponentProps<'div'> & { size?: 'default' | 'sm' };

export function CodeBlock({ className, size = 'default', ...props }: CodeBlockProps): ReactElement {
  return (
    <div
      {...props}
      className={cn(
        'group/code-block relative flex w-full min-w-0 flex-col overflow-hidden rounded-lg border border-input bg-background text-sm text-foreground data-[size=sm]:text-xs dark:bg-input/30',
        className,
      )}
      data-size={size}
      data-slot="code-block"
    />
  );
}

// A long line wraps, so no part of the code hides behind a scroll that a keyboard cannot reach.
export function CodeBlockContent({
  children,
  className,
  ...props
}: ComponentProps<'pre'>): ReactElement {
  return (
    <pre
      dir="ltr"
      {...props}
      className={cn(
        'min-w-0 p-3 text-left font-mono leading-relaxed wrap-break-word whitespace-pre-wrap group-data-[size=sm]/code-block:p-2.5',
        // The text ends before the actions, so they never cover its last characters.
        'group-has-data-[slot=code-block-actions]/code-block:pr-10',
        className,
      )}
      data-slot="code-block-content"
    >
      <code data-slot="code-block-code">{children}</code>
    </pre>
  );
}

export function CodeBlockActions({ className, ...props }: ComponentProps<'div'>): ReactElement {
  return (
    <div
      {...props}
      className={cn('absolute top-2 right-2 z-10 flex items-center gap-1', className)}
      data-slot="code-block-actions"
    />
  );
}
