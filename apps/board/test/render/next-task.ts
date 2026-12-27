// A timer callback runs only after every queued promise job.
export async function waitForNextTask(): Promise<void> {
  const { promise, resolve } = Promise.withResolvers<undefined>();

  setTimeout(resolve, 0);
  await promise;
}
