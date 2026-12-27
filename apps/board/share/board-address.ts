// The page of a board on its server.
export function toBoardAddress(address: string, board: string): string {
  return `${address}/?board=${encodeURIComponent(board)}`;
}
