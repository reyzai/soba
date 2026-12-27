import type { VariantProps } from 'class-variance-authority';
import type { ComponentProps, ReactElement } from 'react';

import { Avatar as AvatarPrimitive } from '@base-ui/react/avatar';
import { pickAvatarPalette } from '@soba/avatar-palette';
import BoringAvatar from 'boring-avatars';

import { cn } from '#lib/utils';

import { avatarVariants } from './avatar-variants';

type AvatarProps = AvatarPrimitive.Root.Props &
  VariantProps<typeof avatarVariants> & { size?: '2xl' | 'default' | 'lg' | 'sm' | 'xl' | 'xs' };

type AvatarFallbackProps = Omit<AvatarPrimitive.Fallback.Props, 'children'> & {
  /** The person's name. The fallback draws its initials above the `xs` size, and an empty name draws none. */
  readonly name?: string | undefined;
  /** A value that never changes for the person, such as the user id. It never reaches the page. */
  readonly seed: string;
};

// A grapheme keeps a letter and its combining marks together, as in a decomposed "é".
const GRAPHEMES = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

function pickFirstGrapheme(word: string): string {
  const [first] = GRAPHEMES.segment(word);

  return first?.segment ?? '';
}

// The first letter of the first word and of the last word. CSS sets their case in the page's language.
function pickInitials(name: string): string {
  const [first = '', ...others] = name.trim().split(/\s+/u);

  return `${pickFirstGrapheme(first)}${pickFirstGrapheme(others.at(-1) ?? '')}`;
}

export function Avatar({
  className,
  variant = 'circle',
  size = 'default',
  ...props
}: AvatarProps): ReactElement {
  return (
    <AvatarPrimitive.Root
      data-slot="avatar"
      {...props}
      className={cn(avatarVariants({ variant }), className)}
      data-variant={variant}
      data-size={size}
    />
  );
}

type AvatarImageProps = Omit<AvatarPrimitive.Image.Props, 'keepMounted'>;

/*
 * `keepMounted` puts the photo in the server render, so the browser fetches it with the page. The
 * fallback covers it until it loads, and a photo that fails to load stays hidden.
 */
export function AvatarImage({ className, ...props }: AvatarImageProps): ReactElement {
  return (
    <AvatarPrimitive.Image
      data-slot="avatar-image"
      {...props}
      className={cn(
        'absolute inset-0 aspect-square size-full rounded-full object-cover data-error:hidden',
        'group-data-[variant=square]/avatar:rounded-md',
        'group-data-[variant=square]/avatar:group-data-[size=xs]/avatar:rounded-2xs',
        'group-data-[variant=square]/avatar:group-data-[size=sm]/avatar:rounded-sm',
        'group-data-[variant=square]/avatar:group-data-[size=lg]/avatar:rounded-lg',
        'group-data-[variant=square]/avatar:group-data-[size=xl]/avatar:rounded-xl',
        'group-data-[variant=square]/avatar:group-data-[size=2xl]/avatar:rounded-3xl',
        className,
      )}
      keepMounted
    />
  );
}

// With an `aria-label`, the avatar is one image with `role="img"`, so a screen reader skips the initials.
export function AvatarFallback({
  'aria-label': label,
  className,
  name = '',
  seed,
  ...props
}: AvatarFallbackProps): ReactElement {
  const ariaAttributes =
    label === undefined ? { 'aria-hidden': true } : { 'aria-label': label, role: 'img' };

  return (
    <AvatarPrimitive.Fallback
      data-slot="avatar-fallback"
      {...props}
      {...ariaAttributes}
      className={cn(
        'relative isolate flex size-full items-center justify-center overflow-hidden rounded-full text-xs font-medium text-avatar-initials group-data-[size=2xl]/avatar:text-3xl group-data-[size=lg]/avatar:text-sm group-data-[size=sm]/avatar:text-2xs group-data-[size=xl]/avatar:text-base',
        'group-data-[variant=square]/avatar:rounded-md',
        'group-data-[variant=square]/avatar:group-data-[size=xs]/avatar:rounded-2xs',
        'group-data-[variant=square]/avatar:group-data-[size=sm]/avatar:rounded-sm',
        'group-data-[variant=square]/avatar:group-data-[size=lg]/avatar:rounded-lg',
        'group-data-[variant=square]/avatar:group-data-[size=xl]/avatar:rounded-xl',
        'group-data-[variant=square]/avatar:group-data-[size=2xl]/avatar:rounded-3xl',
        className,
      )}
    >
      {/*
       * `size-full` keeps the drawing out of a host's rule for icons with no size. The drawing stays
       * square, and the fallback's corners clip it to the avatar's shape.
       */}
      <BoringAvatar
        aria-hidden
        className="absolute inset-0 size-full"
        colors={pickAvatarPalette(seed)}
        name={seed}
        size="100%"
        square
        title={false}
        variant="marble"
      />

      <span className="absolute inset-0 bg-background opacity-avatar-wash" />
      <span className="absolute inset-0 bg-grain opacity-avatar-grain-overlay mix-blend-overlay" />
      <span className="absolute inset-0 bg-grain opacity-avatar-grain-soft-light mix-blend-soft-light" />

      <span className="relative uppercase group-data-[size=xs]/avatar:hidden">
        {pickInitials(name)}
      </span>
    </AvatarPrimitive.Fallback>
  );
}

export function AvatarBadge({ className, ...props }: ComponentProps<'span'>): ReactElement {
  return (
    <span
      {...props}
      className={cn(
        'absolute right-0 bottom-0 z-10 inline-flex items-center justify-center rounded-full bg-success text-white bg-blend-color ring-2 ring-background select-none',
        'group-data-[size=sm]/avatar:size-2 group-data-[size=sm]/avatar:[&>svg]:hidden',
        'group-data-[size=default]/avatar:size-2.5 group-data-[size=default]/avatar:[&>svg]:size-2',
        'group-data-[size=lg]/avatar:size-3 group-data-[size=lg]/avatar:[&>svg]:size-2',
        'group-data-[size=xl]/avatar:size-4 group-data-[size=xl]/avatar:[&>svg]:size-2.5',
        'group-data-[size=2xl]/avatar:size-6 group-data-[size=2xl]/avatar:[&>svg]:size-4',
        className,
      )}
      data-slot="avatar-badge"
    />
  );
}

/*
 * Each avatar runs 4 px over the one before it, 2 px at the small size and
 * 8 px from the large size up, so the initials stay clear of the next avatar.
 */
export function AvatarGroup({ className, ...props }: ComponentProps<'div'>): ReactElement {
  return (
    <div
      {...props}
      className={cn(
        'group/avatar-group flex -space-x-1 has-data-[size=lg]:-space-x-2 has-data-[size=sm]:-space-x-0.5 has-data-[size=xl]:-space-x-2 *:data-[slot=avatar]:ring-2 *:data-[slot=avatar]:ring-background',
        className,
      )}
      data-slot="avatar-group"
    />
  );
}

// The extra small count hugs its number, 16 px high and at least 16 px wide.
export function AvatarGroupCount({ className, ...props }: ComponentProps<'div'>): ReactElement {
  return (
    <div
      {...props}
      className={cn(
        'relative flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-sm text-muted-foreground ring-2 ring-background group-has-data-[size=lg]/avatar-group:size-10 group-has-data-[size=sm]/avatar-group:size-6 group-has-data-[size=xl]/avatar-group:size-14 [&>svg]:size-4 group-has-data-[size=lg]/avatar-group:[&>svg]:size-5 group-has-data-[size=sm]/avatar-group:[&>svg]:size-3 group-has-data-[size=xl]/avatar-group:[&>svg]:size-6',
        // A number wider than the circle grows it into a pill.
        'min-w-fit px-0.5',
        'group-has-data-[size=xs]/avatar-group:h-4 group-has-data-[size=xs]/avatar-group:w-auto group-has-data-[size=xs]/avatar-group:min-w-4 group-has-data-[size=xs]/avatar-group:px-px group-has-data-[size=xs]/avatar-group:text-2xs group-has-data-[size=xs]/avatar-group:font-medium',
        className,
      )}
      data-slot="avatar-group-count"
    />
  );
}
