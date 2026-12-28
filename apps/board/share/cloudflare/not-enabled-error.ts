// The account does not have this product yet. Only a person can turn it on.
export class NotEnabledError extends Error {
  public override readonly name = 'NotEnabledError';
}
