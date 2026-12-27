import type { VariantProps } from 'class-variance-authority';
import type { ComponentProps, ReactElement } from 'react';

import { AlertDialog as AlertDialogPrimitive } from '@base-ui/react/alert-dialog';
import { cva } from 'class-variance-authority';

import { Button } from '#components/ui/button';
import { cn } from '#lib/utils';

/*
 * The buttons stand in a stack below `sm`, and at every width when the footer is vertical. In
 * the small size the buttons share the row, and stack when their labels do not fit side by side.
 */
const alertDialogFooterVariants = cva(
  '-mx-4 -mb-4 flex flex-col-reverse gap-2 rounded-b-xl border-t bg-muted/50 p-4',
  {
    defaultVariants: { orientation: 'horizontal' },

    variants: {
      orientation: {
        horizontal:
          'group-data-[size=sm]/alert-dialog-content:flex-row group-data-[size=sm]/alert-dialog-content:flex-wrap-reverse group-data-[size=sm]/alert-dialog-content:*:flex-1 sm:flex-row sm:justify-end',
        vertical: '',
      },
    },
  },
);

type AlertDialogContentProps = AlertDialogPrimitive.Popup.Props & {
  readonly size?: 'default' | 'sm';
};

type AlertDialogFooterProps = ComponentProps<'div'> &
  VariantProps<typeof alertDialogFooterVariants>;

type AlertDialogCancelProps = AlertDialogPrimitive.Close.Props &
  Pick<ComponentProps<typeof Button>, 'size' | 'variant'>;

export function AlertDialog(props: AlertDialogPrimitive.Root.Props): ReactElement {
  return <AlertDialogPrimitive.Root data-slot="alert-dialog" {...props} />;
}

export function AlertDialogTrigger(props: AlertDialogPrimitive.Trigger.Props): ReactElement {
  return <AlertDialogPrimitive.Trigger data-slot="alert-dialog-trigger" {...props} />;
}

export function AlertDialogPortal(props: AlertDialogPrimitive.Portal.Props): ReactElement {
  return <AlertDialogPrimitive.Portal data-slot="alert-dialog-portal" {...props} />;
}

export function AlertDialogOverlay({
  className,
  ...props
}: AlertDialogPrimitive.Backdrop.Props): ReactElement {
  return (
    <AlertDialogPrimitive.Backdrop
      data-slot="alert-dialog-overlay"
      {...props}
      className={cn(
        'fixed inset-0 isolate z-50 bg-black/10 duration-100 supports-backdrop-filter:backdrop-blur-xs',
        'data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0',
        className,
      )}
    />
  );
}

export function AlertDialogContent({
  className,
  size = 'default',
  ...props
}: AlertDialogContentProps): ReactElement {
  return (
    <AlertDialogPortal>
      {/* Base UI leaves out a nested dialog's backdrop. An alert over a dialog or drawer dims it. */}
      <AlertDialogOverlay forceRender />

      <AlertDialogPrimitive.Popup
        data-slot="alert-dialog-content"
        {...props}
        className={cn(
          'group/alert-dialog-content fixed top-1/2 left-1/2 z-50 grid w-full -translate-x-1/2 -translate-y-1/2 gap-4 outline-none',
          'rounded-xl bg-popover p-4 text-sm text-popover-foreground ring-1 ring-foreground/10 duration-100 motion-reduce:duration-0',
          'data-[size=default]:max-w-xs data-[size=sm]:max-w-85 sm:data-[size=default]:max-w-sm',
          'data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95',
          className,
        )}
        data-size={size}
      />
    </AlertDialogPortal>
  );
}

export function AlertDialogHeader({ className, ...props }: ComponentProps<'div'>): ReactElement {
  return (
    <div
      data-slot="alert-dialog-header"
      {...props}
      className={cn(
        'flex flex-col items-center text-center',
        'sm:group-data-[size=default]/alert-dialog-content:items-start sm:group-data-[size=default]/alert-dialog-content:text-left',
        className,
      )}
    />
  );
}

export function AlertDialogFooter({
  className,
  orientation,
  ...props
}: AlertDialogFooterProps): ReactElement {
  return (
    <div
      data-slot="alert-dialog-footer"
      {...props}
      className={cn(alertDialogFooterVariants({ className, orientation }))}
    />
  );
}

export function AlertDialogMedia({ className, ...props }: ComponentProps<'div'>): ReactElement {
  return (
    <div
      data-slot="alert-dialog-media"
      {...props}
      className={cn(
        "mb-2 inline-flex size-10 items-center justify-center rounded-full bg-muted *:[svg:not([class*='size-'])]:size-6",
        className,
      )}
    />
  );
}

export function AlertDialogTitle({
  className,
  ...props
}: AlertDialogPrimitive.Title.Props): ReactElement {
  return (
    <AlertDialogPrimitive.Title
      data-slot="alert-dialog-title"
      {...props}
      className={cn('font-heading text-base font-medium', className)}
    />
  );
}

export function AlertDialogDescription({
  className,
  ...props
}: AlertDialogPrimitive.Description.Props): ReactElement {
  return (
    <AlertDialogPrimitive.Description
      data-slot="alert-dialog-description"
      {...props}
      className={cn(
        'text-sm text-muted-foreground',
        '*:[a]:underline *:[a]:underline-offset-3 *:[a]:hover:text-foreground',
        className,
      )}
    />
  );
}

export function AlertDialogAction(props: ComponentProps<typeof Button>): ReactElement {
  return <Button data-slot="alert-dialog-action" {...props} />;
}

export function AlertDialogCancel({
  size = 'default',
  variant = 'outline',
  ...props
}: AlertDialogCancelProps): ReactElement {
  return (
    <AlertDialogPrimitive.Close
      data-slot="alert-dialog-cancel"
      {...props}
      render={(closeProps) => <Button {...closeProps} size={size} variant={variant} />}
    />
  );
}
