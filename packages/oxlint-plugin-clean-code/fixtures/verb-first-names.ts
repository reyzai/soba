export function emailSchema(): string {
  return '';
}

export const viewerRow = (): string => '';

export const ready = function (): boolean {
  return true;
};

export function valueOf(): number {
  return 0;
}

export function withArgs(args: readonly unknown[]): string[] {
  return args.map(String);
}

export function issuedTokens(): number {
  return 0;
}

export function findCandidate(): string {
  return '';
}

export function matchesRoute(): boolean {
  return true;
}

export function classifiesRow(): boolean {
  return true;
}

export function sendsMail(): boolean {
  return true;
}

export function requestCount(): number {
  return 0;
}

export function SignInPage(): null {
  return null;
}

export const onSubmit = (): void => {};
export const toFieldError = (code: string): string => code;
export const fromRow = (row: string): string => row;
export const asText = (value: number): string => String(value);
export const isReady = (): boolean => true;
export const hasRows = (): boolean => true;
export const canRetry = (): boolean => true;
export const shouldRetry = (): boolean => true;
export const useChallenge = (): string => '';

export async function setup(): Promise<void> {
  await Promise.resolve();
}

export function withScope(handler: () => string): () => string {
  return () => `scoped ${handler()}`;
}

export const withLogging =
  (handler: () => string): (() => string) =>
  () =>
    handler();

export async function withClient(work: (client: string) => Promise<void>): Promise<void> {
  await work('client');
}

export const indexOf = ['a', 'b'].indexOf('b');

export function smoothstep(edge: number, value: number): number {
  return Math.min(Math.max(value / edge, 0), 1);
}

interface Plugin {
  readonly name: string;
}

type PluginOption = Plugin | null;

export function markdown(): PluginOption {
  return null;
}

export const tailwind = (): Plugin => ({ name: 'tailwind' });

export function inline() {
  return { name: 'inline' };
}

export function theme(): string {
  return 'light';
}

export function frameShot(zoom: number): number {
  return zoom;
}

export function records(): string[] {
  return [];
}

export function classifiesRows(): string[] {
  return [];
}

export function needsReview(): boolean {
  return true;
}

export function matchesText(value: unknown): value is string {
  return typeof value === 'string';
}

export const Range = {
  from: (value: number): number => value,
};

export function replacePhoto(photo: string): string {
  return photo;
}

export function cancelQuery(query: string): string {
  return query;
}
