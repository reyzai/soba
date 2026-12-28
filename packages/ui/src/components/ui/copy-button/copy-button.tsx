import type { ComponentProps, JSX } from 'react';

import { BoardIcon } from '#components/ui/board-icon';
import { Button } from '#components/ui/button';
import { useCopyToClipboard } from '#hooks/use-copy-to-clipboard';

interface CopyButtonProps {
  readonly copiedLabel: string;
  readonly label: string;
  // The value reached the clipboard.
  readonly onCopy?: (() => void) | undefined;
  readonly size?: ComponentProps<typeof Button>['size'];
  readonly value: string;
}

export function CopyButton({
  copiedLabel,
  label,
  onCopy,
  size = 'icon-lg',
  value,
}: CopyButtonProps): JSX.Element {
  const { copyToClipboard, isCopied } = useCopyToClipboard({ onCopy });

  async function copyValue(): Promise<void> {
    await copyToClipboard(value);
  }

  // The caller shows the value beside the button, so a refused copy leaves the text to select.
  return (
    <>
      <Button aria-label={label} onClick={copyValue} size={size} variant="outline">
        <BoardIcon className="size-4" symbol={isCopied ? 'checkmark' : 'doc.on.doc'} />
      </Button>

      <output className="sr-only">{isCopied && copiedLabel}</output>
    </>
  );
}
