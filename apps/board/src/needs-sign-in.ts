const UNAUTHORIZED = 401;

// Cloudflare Access answers with a redirect to its login page once the sign-in ended. The request must
// not follow it.
export function needsSignIn({ status, type }: Response): boolean {
  return type === 'opaqueredirect' || status === UNAUTHORIZED;
}
