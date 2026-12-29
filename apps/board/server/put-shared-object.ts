// R2 takes one write of a key in a second. It ends the message of an error with its code, and this one is
// TooManyRequests.
const TOO_MANY_REQUESTS = '(10058)';

// An empty object that several boards write. One that wrote it in the same second wrote the same.
export async function putSharedObject(
  stories: R2Bucket,
  key: string,
  options: R2PutOptions = {},
): Promise<void> {
  try {
    await stories.put(key, null, options);
  } catch (error) {
    if (!(error instanceof Error && error.message.endsWith(TOO_MANY_REQUESTS))) {
      throw error;
    }
  }
}
