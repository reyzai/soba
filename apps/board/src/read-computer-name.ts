import { isApplePlatform } from '@soba/bridge';

// The Mac app calls the board of its computer the same.
export function readComputerName(): string {
  return isApplePlatform() ? 'This Mac' : 'This computer';
}
