// The person has no session at the server. A login gives one.
export class MissingSignInError extends Error {
  public override readonly name = 'MissingSignInError';
}
