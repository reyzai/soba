// The API token may not do this. Another token can.
export class MissingRightError extends Error {
  public override readonly name = 'MissingRightError';
}
