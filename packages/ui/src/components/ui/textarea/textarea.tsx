import type { VariantProps } from 'class-variance-authority';
import type { ComponentProps, ReactElement } from 'react';

import { cn } from '#lib/utils';

import { textareaVariants } from './textarea-variants';

type TextareaProps = ComponentProps<'textarea'> & VariantProps<typeof textareaVariants>;

export function Textarea({ className, size = 'default', ...props }: TextareaProps): ReactElement {
  return (
    <textarea
      data-slot="textarea"
      {...props}
      className={cn(textareaVariants({ className, size }))}
    />
  );
}
