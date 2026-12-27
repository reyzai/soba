import type { VariantProps } from 'class-variance-authority';
import type { ComponentProps, MouseEvent, ReactElement } from 'react';

import { Button } from '#components/ui/button';
import { Input } from '#components/ui/input';
import { Textarea } from '#components/ui/textarea';
import { cn } from '#lib/utils';

import {
  inputGroupAddonVariants,
  inputGroupButtonVariants,
  inputGroupVariants,
} from './input-group-variants';

type AddonProps = ComponentProps<'div'> & VariantProps<typeof inputGroupAddonVariants>;
type ButtonProps = Omit<ComponentProps<typeof Button>, 'size'> &
  VariantProps<typeof inputGroupButtonVariants>;
type GroupProps = ComponentProps<'div'> & VariantProps<typeof inputGroupVariants>;

// The addon is chrome around the control, so a press anywhere on it lands the caret in the control.
function focusControl(event: MouseEvent<HTMLDivElement>): void {
  if (event.target instanceof Element && event.target.closest('button') !== null) {
    return;
  }

  event.currentTarget.parentElement?.querySelector('input')?.focus();
}

export function InputGroup({ className, size = 'default', ...props }: GroupProps): ReactElement {
  return (
    <div
      data-slot="input-group"
      {...props}
      className={cn(inputGroupVariants({ className, size }))}
      data-size={size}
      role="group"
    />
  );
}

export function InputGroupAddon({
  align = 'inline-start',
  className,
  ...props
}: AddonProps): ReactElement {
  return (
    <div
      data-slot="input-group-addon"
      {...props}
      className={cn(inputGroupAddonVariants({ align }), className)}
      data-align={align}
      onClick={focusControl}
      role="group"
    />
  );
}

export function InputGroupButton({
  className,
  size = 'default',
  type = 'button',
  variant = 'ghost',
  ...props
}: ButtonProps): ReactElement {
  return (
    <Button
      {...props}
      className={cn(inputGroupButtonVariants({ size }), className)}
      data-size={size}
      type={type}
      variant={variant}
    />
  );
}

export function InputGroupText({ className, ...props }: ComponentProps<'span'>): ReactElement {
  return (
    <span
      {...props}
      className={cn(
        'flex items-center gap-2 text-muted-foreground',
        "[&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4",
        className,
      )}
    />
  );
}

export function InputGroupInput({
  className,
  size = 'default',
  ...props
}: ComponentProps<typeof Input>): ReactElement {
  return (
    <Input
      data-slot="input-group-control"
      {...props}
      className={cn(
        'flex-1 rounded-none border-0 bg-transparent shadow-none ring-0 focus-visible:ring-0 disabled:bg-transparent disabled:opacity-100 aria-invalid:ring-0 dark:bg-transparent dark:disabled:bg-transparent',
        className,
      )}
      size={size}
    />
  );
}

export function InputGroupTextarea({
  className,
  size = 'default',
  ...props
}: ComponentProps<typeof Textarea>): ReactElement {
  return (
    <Textarea
      data-slot="input-group-control"
      {...props}
      className={cn(
        'flex-1 resize-none rounded-none border-0 bg-transparent shadow-none ring-0 focus-visible:ring-0 disabled:bg-transparent disabled:opacity-100 aria-invalid:ring-0 dark:bg-transparent dark:disabled:bg-transparent',
        className,
      )}
      size={size}
    />
  );
}
