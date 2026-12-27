import type { VariantProps } from 'class-variance-authority';
import type { ComponentProps, ReactElement } from 'react';

import { Label } from '#components/ui/label';
import { cn } from '#lib/utils';

import { fieldLegendVariants, fieldVariants } from './field-variants';

type FieldProps = ComponentProps<'div'> & VariantProps<typeof fieldVariants>;

type FieldLegendProps = ComponentProps<'legend'> & VariantProps<typeof fieldLegendVariants>;

export function FieldSet({ className, ...props }: ComponentProps<'fieldset'>): ReactElement {
  return (
    <fieldset
      data-slot="field-set"
      {...props}
      className={cn(
        'flex flex-col gap-4 has-[>[data-slot=checkbox-group]]:gap-3 has-[>[data-slot=radio-group]]:gap-3',
        className,
      )}
    />
  );
}

export function FieldLegend({
  className,
  variant = 'legend',
  ...props
}: FieldLegendProps): ReactElement {
  return (
    <legend
      data-slot="field-legend"
      {...props}
      className={cn(fieldLegendVariants({ variant }), className)}
      data-variant={variant}
    />
  );
}

export function Field({ className, orientation = 'vertical', ...props }: FieldProps): ReactElement {
  return (
    <div
      data-slot="field"
      {...props}
      className={cn(fieldVariants({ orientation }), className)}
      data-orientation={orientation}
      role="group"
    />
  );
}

export function FieldGroup({ className, ...props }: ComponentProps<'div'>): ReactElement {
  return (
    <div
      data-slot="field-group"
      {...props}
      className={cn(
        'group/field-group @container/field-group flex w-full flex-col gap-4 data-[slot=checkbox-group]:gap-1',
        className,
      )}
    />
  );
}

export function FieldContent({ className, ...props }: ComponentProps<'div'>): ReactElement {
  return (
    <div
      data-slot="field-content"
      {...props}
      className={cn('group/field-content flex flex-1 flex-col gap-0 leading-snug', className)}
    />
  );
}

export function FieldLabel({ className, ...props }: ComponentProps<'label'>): ReactElement {
  return (
    <Label
      data-slot="field-label"
      {...props}
      className={cn(
        'group/field-label peer/field-label flex w-fit gap-2 group-data-[disabled=true]/field:opacity-50',
        'has-data-checked:border-primary/30 has-data-checked:bg-primary/5 dark:has-data-checked:border-primary/20 dark:has-data-checked:bg-primary/10',
        'has-[>[data-slot=field]]:w-full has-[>[data-slot=field]]:flex-col has-[>[data-slot=field]]:rounded-lg has-[>[data-slot=field]]:border *:data-[slot=field]:p-2.5',
        'has-[>[data-slot=field]]:not-has-[:disabled,[data-disabled]]:hover:bg-muted/50 has-[>[data-slot=field]]:has-[:focus-visible]:border-ring',
        'has-[>[data-slot=field]]:has-[:focus-visible]:ring-3 has-[>[data-slot=field]]:has-[:focus-visible]:ring-ring/50',
        className,
      )}
    />
  );
}

// The registry gives the title the label's slot, so the field styles both alike.
export function FieldTitle({ className, ...props }: ComponentProps<'div'>): ReactElement {
  return (
    <div
      data-slot="field-label"
      {...props}
      className={cn(
        'flex w-fit items-center gap-2 text-sm font-medium group-data-[disabled=true]/field:opacity-50',
        className,
      )}
    />
  );
}

export function FieldDescription({ className, ...props }: ComponentProps<'p'>): ReactElement {
  return (
    <p
      data-slot="field-description"
      {...props}
      className={cn(
        'text-left text-sm font-normal text-muted-foreground group-has-data-horizontal/field:text-balance [[data-variant=legend]+&]:-mt-1.5',
        '[&>a]:underline [&>a]:underline-offset-4 [&>a:hover]:text-primary',
        className,
      )}
    />
  );
}

export function FieldError({ className, ...props }: ComponentProps<'div'>): ReactElement {
  return (
    <div
      data-slot="field-error"
      {...props}
      className={cn('text-sm font-normal text-destructive', className)}
      role="alert"
    />
  );
}
