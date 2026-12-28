import type { JSX, SubmitEvent } from 'react';

import { Button } from '@soba/ui/components/ui/button';
import { DialogDescription, DialogTitle } from '@soba/ui/components/ui/dialog';
import { Field, FieldDescription, FieldError, FieldLabel } from '@soba/ui/components/ui/field';
import { Input } from '@soba/ui/components/ui/input';
import { useCopyToClipboard } from '@soba/ui/hooks/use-copy-to-clipboard';
import { useId, useState } from 'react';

import type { ProjectAvailability } from '#server/project.ts';

import type { SetupPhase } from './add-project-status.tsx';
import type { ProjectDraft } from './project-draft.ts';
import type { ProjectsContextValue } from './projects-context.ts';

import { AddProjectStatus } from './add-project-status.tsx';
import { AgentSetup } from './agent-setup.tsx';
import { capsuleVariants } from './capsule-variants.ts';
import { ManualSetup } from './manual-setup.tsx';
import { findIdFault, toAgentPrompt } from './new-project.ts';
import { readDraftId } from './project-draft.ts';
import { useRoom } from './room.ts';
import { ViewToggle } from './view-toggle.tsx';

const WAYS = [
  { label: 'With an Agent', value: 'agent' },
  { label: 'By Hand', value: 'hand' },
] as const;

type Way = (typeof WAYS)[number]['value'];

const EXAMPLE = { id: 'press-kit', name: 'Press kit' };
const LONGEST_NAME = 60;

interface NewProjectFormProps {
  readonly context: ProjectsContextValue;
  readonly draft: ProjectDraft;
  readonly onChange: (draft: ProjectDraft) => void;
  readonly onClose: () => void;
  readonly refusal: ProjectAvailability['refusal'];
}

export function NewProjectForm(props: NewProjectFormProps): JSX.Element {
  const { context, draft, onChange, onClose, refusal } = props;
  const { isReachable, projects, serverAddress, serverName } = context;
  const [way, setWay] = useState<Way>('agent');
  const isSignedOut = useRoom(({ connection }) => connection === 'signed-out');
  const nameId = useId();
  const idId = useId();
  const noteId = useId();

  const name = draft.name.trim();
  const id = readDraftId(draft);
  const isEmpty = name === '' && id === '';
  const fault = isEmpty ? null : findIdFault(id, projects, refusal);
  const isReady = name !== '' && fault === null;

  const project = {
    id: isReady ? id : EXAMPLE.id,
    name: isReady ? name : EXAMPLE.name,
    serverAddress,
  };

  function findPhase(): SetupPhase {
    if (isSignedOut) {
      return 'signed-out';
    }

    if (!isReachable) {
      return 'offline';
    }

    if (draft.copiedId === null) {
      return 'start';
    }

    return draft.copiedId === id ? 'waiting' : 'changed';
  }

  const phase = findPhase();
  const prompt = toAgentPrompt(project);

  function saveCopy(): void {
    onChange({ ...draft, copiedId: id });
  }

  const { copyToClipboard, isCopied } = useCopyToClipboard({ onCopy: saveCopy });

  // Return in a field presses the filled button, and By Hand has none.
  async function copyPrompt(event: SubmitEvent): Promise<void> {
    event.preventDefault();

    if (isReady && way === 'agent') {
      await copyToClipboard(prompt);
    }
  }

  return (
    <form className="flex min-h-0 flex-col" onSubmit={copyPrompt}>
      <div className="flex flex-col gap-4 px-5 pt-5">
        <div>
          <DialogTitle>Add Project</DialogTitle>

          <DialogDescription>
            A project is one product. Its first board brings it to <bdi>{serverName}</bdi>.
          </DialogDescription>
        </div>

        <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
          <Field>
            <FieldLabel htmlFor={nameId}>Name</FieldLabel>

            <Input
              autoComplete="off"
              id={nameId}
              maxLength={LONGEST_NAME}
              placeholder={`Such as ${EXAMPLE.name}`}
              value={draft.name}
              onValueChange={(text) => {
                onChange({ ...draft, name: text });
              }}
            />
          </Field>

          <Field>
            <FieldLabel htmlFor={idId}>ID</FieldLabel>

            <Input
              aria-describedby={noteId}
              aria-invalid={fault !== null}
              autoCapitalize="off"
              autoComplete="off"
              autoCorrect="off"
              id={idId}
              placeholder="Made from the name"
              spellCheck={false}
              value={id}
              onValueChange={(text) => {
                onChange({ ...draft, typedId: text === '' ? null : text });
              }}
            />
          </Field>

          <div className="col-span-2" id={noteId}>
            {fault === null ? (
              <FieldDescription className="text-xs">
                You can change the name later. The ID stays.
              </FieldDescription>
            ) : (
              <FieldError className="text-xs">{fault}</FieldError>
            )}
          </div>
        </div>

        <ViewToggle
          className="w-full *:flex-1"
          items={WAYS}
          label="How to set it up"
          value={way}
          onValueChange={setWay}
        />
      </div>

      {/* The steps show what comes, and wait for a name. */}
      <div
        className="min-h-0 flex-1 overflow-y-auto px-5 py-4 transition-opacity inert:opacity-40"
        inert={!isReady}
      >
        {way === 'agent' ? (
          <AgentSetup isCopied={isCopied} prompt={prompt} />
        ) : (
          <ManualSetup project={project} onCopy={saveCopy} />
        )}
      </div>

      <div className="flex min-h-15 items-center gap-3 border-t px-5 py-2.5">
        <AddProjectStatus phase={phase} serverName={serverName} />

        <Button className={capsuleVariants()} variant="outline" onClick={onClose}>
          {draft.copiedId === null ? 'Cancel' : 'Close'}
        </Button>
      </div>
    </form>
  );
}
