import type { JSX } from 'react';

import { CodeBlock, CodeBlockActions, CodeBlockContent } from '@soba/ui/components/ui/code-block';
import { CopyButton } from '@soba/ui/components/ui/copy-button';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from '@soba/ui/components/ui/empty';

import { config } from './config.ts';

const { commands } = config;

interface NoStoriesProps {
  readonly hasServer: boolean;
}

export function NoStories({ hasServer }: NoStoriesProps): JSX.Element {
  const command = hasServer ? `${commands.publish} --server ${location.origin}` : commands.start;

  return (
    <Empty>
      <EmptyHeader>
        <EmptyTitle>
          <h1>No stories yet</h1>
        </EmptyTitle>

        <EmptyDescription>
          {hasServer
            ? 'Nobody has published to this board yet. New stories show here without a reload. To share your branch on a board of your own, run this in its folder:'
            : 'This board shows built Storybooks. To build them, run:'}
        </EmptyDescription>
      </EmptyHeader>

      <EmptyContent className="max-w-xl">
        <CodeBlock>
          <CodeBlockContent>{command}</CodeBlockContent>

          <CodeBlockActions>
            <CopyButton
              copiedLabel="Copied"
              label="Copy the command"
              size="icon-sm"
              value={command}
            />
          </CodeBlockActions>
        </CodeBlock>
      </EmptyContent>
    </Empty>
  );
}
