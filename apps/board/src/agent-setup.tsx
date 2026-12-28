import type { JSX } from 'react';

import { BoardIcon } from '@soba/ui/components/ui/board-icon';
import { Button } from '@soba/ui/components/ui/button';
import { Textarea } from '@soba/ui/components/ui/textarea';

import { capsuleVariants } from './capsule-variants.ts';
import { SetupStep } from './setup-step.tsx';

interface AgentSetupProps {
  readonly isCopied: boolean;
  readonly prompt: string;
}

// Its button sends the form around it.
export function AgentSetup({ isCopied, prompt }: AgentSetupProps): JSX.Element {
  return (
    <ol className="flex flex-col gap-4">
      <SetupStep
        number={1}
        title="Open Udon, Claude Code or Codex in the folder of your product."
      />

      <SetupStep
        number={2}
        title="Paste this prompt. The agent does the rest, and asks you to sign in."
      >
        <div className="overflow-hidden rounded-lg border border-input bg-background dark:bg-input/30">
          <Textarea
            aria-label="Prompt"
            className="field-sizing-fixed h-44 resize-none rounded-none border-0 bg-transparent p-2.5 font-mono text-xs leading-relaxed focus-visible:ring-inset dark:bg-transparent"
            readOnly
            value={prompt}
          />

          <div className="flex justify-end border-t border-input p-2">
            <Button className={capsuleVariants({ variant: 'filled' })} size="sm" type="submit">
              <BoardIcon className="size-4" symbol={isCopied ? 'checkmark' : 'doc.on.doc'} />
              {isCopied ? 'Copied' : 'Copy Prompt'}
            </Button>
          </div>
        </div>
      </SetupStep>
    </ol>
  );
}
