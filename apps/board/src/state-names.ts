// How the board names the pages and the states of a Storybook.
export class StateNames {
  readonly #properNames: ReadonlyMap<string, string>;

  public constructor(properNames: readonly string[]) {
    this.#properNames = new Map(properNames.map((name) => [name.toLowerCase(), name] as const));
  }

  // `ai-apps` and `Url Taken` read as `AI apps` and `URL taken`.
  public toSentenceCase(name: string): string {
    const words = name.replaceAll('-', ' ').toLowerCase();
    const sentence = `${words.charAt(0).toUpperCase()}${words.slice(1)}`;

    return sentence.replaceAll(
      /\w+/gu,
      (word) => this.#properNames.get(word.toLowerCase()) ?? word,
    );
  }

  // The title of a story is the place of its screen in the sidebar, as in Storybook.
  public toPath(title: string, titles: readonly string[]): readonly string[] {
    const path = title.split('/').map((name) => this.toSentenceCase(name));

    // Storybook shortens `apps/apps` to `apps`. A screen with the title of a folder goes back into it.
    return titles.some((other) => other.startsWith(`${title}/`))
      ? [...path, ...path.slice(-1)]
      : path;
  }
}
