import type { JSX } from 'react';

import { Dialog, DialogContent } from '@soba/ui/components/ui/dialog';
import { useState } from 'react';

import type { Project, ProjectsContextValue } from './projects-context.ts';

import { NewProjectArrival } from './new-project-arrival.tsx';
import { NewProjectForm } from './new-project-form.tsx';
import { closeDialog, useOpenDialog } from './open-dialog.ts';
import { EMPTY_DRAFT, readDraftId } from './project-draft.ts';
import { useRoom } from './room.ts';
import { UnnamedServer } from './unnamed-server.tsx';
import { useFirstBoard } from './use-first-board.ts';
import { useNewProjectRefusal } from './use-new-project-refusal.ts';

// The server refuses another project while its default one has no ID.
function findUnnamedProject({ projects }: ProjectsContextValue): Project | undefined {
  return projects.find(({ id, isDefault }) => isDefault && id === null);
}

interface AddProjectDialogProps {
  readonly context: ProjectsContextValue;
}

// Only a server has a list to add to. The board of a computer shows the product in whose folder it started.
export function AddProjectDialog({ context }: AddProjectDialogProps): JSX.Element {
  const { onOpen, serverName } = context;
  const isOpen = useOpenDialog() === 'add-project';
  // It stays while the sheet is closed, so a person who comes back finds the same steps.
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const { copiedId } = draft;
  const id = readDraftId(draft);
  const isSignedOut = useRoom(({ connection }) => connection === 'signed-out');
  const isListed = context.projects.some((project) => project.id === id);
  const refusal = useNewProjectRefusal(isOpen && !isSignedOut && !isListed ? id : '');
  const project = useFirstBoard(copiedId === id ? copiedId : null, isOpen && !isSignedOut, context);
  const unnamedProject = findUnnamedProject(context);

  function renderContent(): JSX.Element {
    if (unnamedProject !== undefined || refusal === 'NO_DEFAULT_PROJECT') {
      return (
        <UnnamedServer
          firstProjectName={unnamedProject?.name}
          serverName={serverName}
          onClose={closeDialog}
        />
      );
    }

    if (project !== undefined) {
      return (
        <NewProjectArrival
          project={project}
          serverName={serverName}
          onClose={closeDialog}
          onOpen={() => {
            onOpen(project);
          }}
        />
      );
    }

    return (
      <NewProjectForm
        context={context}
        draft={draft}
        refusal={refusal}
        onChange={setDraft}
        onClose={closeDialog}
      />
    );
  }

  return (
    <Dialog
      open={isOpen}
      onOpenChange={closeDialog}
      onOpenChangeComplete={(isStillOpen) => {
        // The next project starts with empty fields. Before the end of the closing, the person would see them.
        if (!isStillOpen && project !== undefined) {
          setDraft(EMPTY_DRAFT);
        }
      }}
    >
      <DialogContent
        className="flex max-h-11/12 flex-col gap-0 overflow-hidden rounded-panel p-0 sm:max-w-xl"
        showCloseButton={false}
      >
        {renderContent()}
      </DialogContent>
    </Dialog>
  );
}
