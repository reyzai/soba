import type { Size } from '@soba/bridge';

import type { CanvasCard } from './canvas.ts';

function toSizeName({ height, width }: Size): string {
  return `${String(width)}x${String(height)}`;
}

// What a right picture shows: the page in one version, at one size. The address of a page on a server names its
// version, and a version never changes. The pages of this computer change with each build.
export function toPictureKey(
  { url }: Pick<CanvasCard, 'url'>,
  size: Size,
  localBuild: number | null,
): string {
  const build = localBuild === null ? '' : ` build ${String(localBuild)}`;

  return `${url}${build} ${toSizeName(size)}`;
}

export function hasPictureSize(key: string, page: Size): boolean {
  return key.endsWith(` ${toSizeName(page)}`);
}

// The same for each version of the page. Side by side, the page of the version before stands beside the one of now.
// Nobody knows the full height of a page before its page or its picture is there, so the ID only says that it has
// one. The name of a board holds its project.
export function toPageId({ id, isBaseline, view }: CanvasCard, board: string | undefined): string {
  const { locale, theme, viewport } = view;
  const { isFullHeight } = viewport;

  return JSON.stringify([
    board,
    id,
    theme,
    locale,
    toSizeName(viewport),
    { isBaseline, isFullHeight },
  ]);
}
