// All objects of a prefix. R2 answers 1,000 in one request.
export async function listObjects(
  stories: R2Bucket,
  options: Pick<R2ListOptions, 'cursor' | 'include' | 'prefix'>,
): Promise<readonly R2Object[]> {
  const page = await stories.list(options);

  return page.truncated
    ? [...page.objects, ...(await listObjects(stories, { ...options, cursor: page.cursor }))]
    : page.objects;
}
