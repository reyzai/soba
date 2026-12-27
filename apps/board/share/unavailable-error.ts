// The server gave no answer, or none that says what is wrong. The same call can work later.
export class UnavailableError extends Error {
  public override readonly name = 'UnavailableError';
}
