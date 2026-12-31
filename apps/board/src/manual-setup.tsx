import type { JSX } from 'react';

import type { NewProject } from './new-project.ts';

import { SHARE_COMMAND, toSettingsFile } from './new-project.ts';
import { SetupStep } from './setup-step.tsx';

interface ManualSetupProps {
  readonly onCopy: () => void;
  readonly project: NewProject;
}

const NOTE = 'text-xs text-muted-foreground';
const CODE = 'font-mono text-xs select-text';

const SETTINGS_TITLE = (
  <>
    Save this as <code className={CODE}>soba.config.json</code>, in the root of the repository.
  </>
);

export function ManualSetup({ onCopy, project }: ManualSetupProps): JSX.Element {
  return (
    <ol className="flex flex-col gap-4">
      <SetupStep
        code={toSettingsFile(project)}
        copyLabel="Copy the settings"
        number={1}
        title={SETTINGS_TITLE}
        onCopy={onCopy}
      >
        <p className={NOTE}>
          <code className={CODE}>app</code> is the folder with your{' '}
          <code className={CODE}>.storybook</code>. If you have this file already, add only its
          first three fields.
        </p>
      </SetupStep>

      <SetupStep
        code={SHARE_COMMAND}
        copyLabel="Copy the share command"
        number={2}
        title="Share the first board. Your browser asks you to sign in."
        onCopy={onCopy}
      >
        <p className={NOTE}>
          The sign-in needs cloudflared: <code className={CODE}>brew install cloudflared</code>
        </p>
      </SetupStep>
    </ol>
  );
}
