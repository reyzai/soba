// The server has nothing at the path of a request.
export class MissingError extends Error {
  public override readonly name = 'MissingError';
}
