import { isApplePlatform } from '@soba/bridge';

export function readSearchShortcut(): string {
  return isApplePlatform() ? '⌘K' : 'Ctrl K';
}
