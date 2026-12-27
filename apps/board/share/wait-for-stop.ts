import { once } from 'node:events';

const STOP_SIGNALS = ['SIGHUP', 'SIGINT', 'SIGTERM'] as const;

export type StopSignal = (typeof STOP_SIGNALS)[number];

async function waitForSignal(signal: StopSignal): Promise<StopSignal> {
  await once(process, signal);

  return signal;
}

// Waits until somebody closes the terminal, presses Ctrl+C or stops the process. The caller cleans up,
// and then sends the signal to its process again, which ends it.
export async function waitForStop(): Promise<StopSignal> {
  return Promise.race(STOP_SIGNALS.map(async (signal) => waitForSignal(signal)));
}
