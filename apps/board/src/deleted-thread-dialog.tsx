import type { JSX } from 'react';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@soba/ui/components/ui/alert-dialog';
import { Button } from '@soba/ui/components/ui/button';
import { Label } from '@soba/ui/components/ui/label';
import { Textarea } from '@soba/ui/components/ui/textarea';
import { useCopyToClipboard } from '@soba/ui/hooks/use-copy-to-clipboard';
import { useId, useRef, useState } from 'react';

import { capsuleVariants } from './capsule-variants.ts';
import { dropDraft, useDraft } from './drafts.ts';

interface DeletedThreadDialogProps {
  readonly draftName: string;
}

// Someone deleted the thread while this person wrote in it. The dialog comes in the middle of a word,
// so the field takes the focus and the next keys do nothing. Escape does not drop the text either.
export function DeletedThreadDialog({ draftName }: DeletedThreadDialogProps): JSX.Element {
  const { copyToClipboard } = useCopyToClipboard();
  const field = useRef<HTMLTextAreaElement>(null);
  const fieldId = useId();
  const [isOpen, setIsOpen] = useState(true);
  const [isRefused, setIsRefused] = useState(false);
  const text = useDraft(draftName)?.text ?? '';

  async function copyText(): Promise<void> {
    const isCopied = await copyToClipboard(text);

    setIsRefused(!isCopied);
    setIsOpen(!isCopied);
  }

  return (
    <AlertDialog
      onOpenChangeComplete={(isNowOpen) => {
        if (!isNowOpen) {
          dropDraft(draftName);
        }
      }}
      open={isOpen}
    >
      <AlertDialogContent initialFocus={field}>
        <AlertDialogHeader>
          <AlertDialogTitle>This comment was deleted</AlertDialogTitle>
          <AlertDialogDescription>Copy your text to keep it.</AlertDialogDescription>
        </AlertDialogHeader>

        <div className="flex flex-col gap-0.5">
          <Label htmlFor={fieldId}>Your text</Label>

          <Textarea
            className="max-h-40"
            id={fieldId}
            onFocus={({ currentTarget }) => {
              currentTarget.select();
            }}
            readOnly
            ref={field}
            value={text}
          />

          <p className="pt-1 text-sm text-destructive empty:hidden" role="alert">
            {isRefused && 'The browser refused the copy. Select the text and copy it.'}
          </p>
        </div>

        <AlertDialogFooter>
          <Button
            className={capsuleVariants()}
            onClick={() => {
              setIsOpen(false);
            }}
            variant="outline"
          >
            Discard
          </Button>

          <AlertDialogAction className={capsuleVariants({ variant: 'filled' })} onClick={copyText}>
            Copy text
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
