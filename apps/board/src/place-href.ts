export const FLOW_KEY = 'flow';
export const SCREEN_KEY = 'screen';
export const STATE_KEY = 'state';

export function toTitle(path: readonly string[]): string {
  return path.join(' / ');
}

export function toScreenHref(title: string): string {
  return `#${new URLSearchParams({ [SCREEN_KEY]: title }).toString()}`;
}

export function toStateHref(title: string, state: string): string {
  return `#${new URLSearchParams({ [SCREEN_KEY]: title, [STATE_KEY]: state }).toString()}`;
}

export function toFlowHref(name: string): string {
  return `#${new URLSearchParams({ [FLOW_KEY]: name }).toString()}`;
}
