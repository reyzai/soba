import type { ComponentProps, ReactElement } from 'react';

import { Dialog as DialogPrimitive } from '@base-ui/react/dialog';

import { BoardIcon } from '#components/ui/board-icon';
import { Button } from '#components/ui/button';
import { cn } from '#lib/utils';

export type CornerCloseButtonProps =
  | { readonly closeLabel: string; readonly showCloseButton?: true }
  | { readonly closeLabel?: never; readonly showCloseButton: false };

type DialogContentProps = DialogPrimitive.Popup.Props & CornerCloseButtonProps;

interface DialogCornerCloseProps {
  readonly className: string;
  readonly closeLabel: string;
  readonly dataSlot: string;
}

type DialogFooterProps = ComponentProps<'div'> &
  (
    | { readonly closeLabel: string; readonly showCloseButton: true }
    | { readonly closeLabel?: never; readonly showCloseButton?: false }
  );

export function DialogCornerClose({
  className,
  closeLabel,
  dataSlot,
}: DialogCornerCloseProps): ReactElement {
  return (
    <DialogPrimitive.Close
      className={className}
      data-slot={dataSlot}
      render={(closeProps) => <Button {...closeProps} size="icon-sm" variant="ghost" />}
    >
      <BoardIcon className="size-4" symbol="xmark" />
      <span className="sr-only">{closeLabel}</span>
    </DialogPrimitive.Close>
  );
}

export function Dialog(props: DialogPrimitive.Root.Props): ReactElement {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />;
}

export function DialogTrigger(props: DialogPrimitive.Trigger.Props): ReactElement {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />;
}

export function DialogPortal(props: DialogPrimitive.Portal.Props): ReactElement {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />;
}

export function DialogClose(props: DialogPrimitive.Close.Props): ReactElement {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />;
}

export function DialogOverlay({
  className,
  ...props
}: DialogPrimitive.Backdrop.Props): ReactElement {
  return (
    <DialogPrimitive.Backdrop
      data-slot="dialog-overlay"
      {...props}
      className={cn(
        'fixed inset-0 isolate z-50 bg-black/10 duration-100 supports-backdrop-filter:backdrop-blur-xs',
        'data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0',
        className,
      )}
    />
  );
}

export function DialogContent({
  children,
  className,
  closeLabel,
  showCloseButton,
  ...props
}: DialogContentProps): ReactElement {
  return (
    <DialogPortal>
      <DialogOverlay />

      <DialogPrimitive.Popup
        data-slot="dialog-content"
        {...props}
        className={cn(
          'fixed top-1/2 left-1/2 z-50 grid w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 gap-4 outline-none sm:max-w-sm',
          'rounded-xl bg-popover p-4 text-sm text-popover-foreground ring-1 ring-foreground/10 duration-100 motion-reduce:duration-0',
          'data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95',
          // The end padding keeps a long title clear of the close button in the corner.
          { '**:data-[slot=dialog-title]:pr-8': showCloseButton !== false },
          className,
        )}
      >
        {children}

        {showCloseButton !== false && (
          <DialogCornerClose
            className="absolute top-2 right-2"
            closeLabel={closeLabel}
            dataSlot="dialog-close"
          />
        )}
      </DialogPrimitive.Popup>
    </DialogPortal>
  );
}

export function DialogHeader({ className, ...props }: ComponentProps<'div'>): ReactElement {
  return <div data-slot="dialog-header" {...props} className={cn('flex flex-col', className)} />;
}

export function DialogFooter({
  children,
  className,
  closeLabel,
  showCloseButton,
  ...props
}: DialogFooterProps): ReactElement {
  return (
    <div
      data-slot="dialog-footer"
      {...props}
      className={cn(
        '-mx-4 -mb-4 flex flex-col-reverse gap-2 rounded-b-xl border-t bg-muted/50 p-4 sm:flex-row sm:justify-end',
        className,
      )}
    >
      {children}

      {showCloseButton === true && (
        <DialogPrimitive.Close
          render={(closeProps) => <Button {...closeProps} variant="outline" />}
        >
          {closeLabel}
        </DialogPrimitive.Close>
      )}
    </div>
  );
}

export function DialogTitle({ className, ...props }: DialogPrimitive.Title.Props): ReactElement {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      {...props}
      className={cn('font-heading text-base font-medium', className)}
    />
  );
}

export function DialogDescription({
  className,
  ...props
}: DialogPrimitive.Description.Props): ReactElement {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      {...props}
      className={cn(
        'text-sm text-muted-foreground *:[a]:underline *:[a]:underline-offset-3 *:[a]:hover:text-foreground',
        className,
      )}
    />
  );
}
