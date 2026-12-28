import type { JSX } from 'react';

import darkIcon from '@soba/theme/app-icon/dark.png';
import lightIcon from '@soba/theme/app-icon/light.png';
import { buttonVariants } from '@soba/ui/components/ui/button';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@soba/ui/components/ui/empty';
import { cn } from '@soba/ui/lib/utils';

import { capsuleVariants } from './capsule-variants.ts';
import { config } from './config.ts';

const ICON_PX = 96;

interface OpenInSobaProps {
  readonly downloadUrl: string;
  readonly view: Pick<URL, 'hash' | 'host' | 'search'>;
}

/** What a browser shows for a board of a server. It asks the server for nothing. */
export function OpenInSoba({ downloadUrl, view }: OpenInSobaProps): JSX.Element {
  const { hash, host, search } = view;

  return (
    <main className="flex min-h-svh">
      <Empty>
        <EmptyHeader>
          <EmptyMedia>
            <picture>
              <source media="(prefers-color-scheme: dark)" srcSet={darkIcon} />
              <img alt="" height={ICON_PX} src={lightIcon} width={ICON_PX} />
            </picture>
          </EmptyMedia>

          <EmptyTitle>
            <h1>{config.name}</h1>
          </EmptyTitle>

          <EmptyDescription>This board opens in Soba, an app for the Mac.</EmptyDescription>
        </EmptyHeader>

        <EmptyContent className="flex-row justify-center gap-2">
          <a
            className={cn(buttonVariants({ variant: 'outline' }), capsuleVariants())}
            href={downloadUrl}
          >
            Get Soba
          </a>

          <a
            className={cn(buttonVariants(), capsuleVariants({ variant: 'filled' }))}
            href={`soba://${host}/${search}${hash}`}
          >
            Open in Soba
          </a>
        </EmptyContent>
      </Empty>
    </main>
  );
}
