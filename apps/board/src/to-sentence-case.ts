import { config } from './config.ts';

const PROPER_NAMES = new Map(config.properNames.map((name) => [name.toLowerCase(), name] as const));

// `ai-apps` and `Url Taken` read as `AI apps` and `URL taken`.
export function toSentenceCase(name: string): string {
  const words = name.replaceAll('-', ' ').toLowerCase();
  const sentence = `${words.charAt(0).toUpperCase()}${words.slice(1)}`;

  return sentence.replaceAll(/\w+/gu, (word) => PROPER_NAMES.get(word.toLowerCase()) ?? word);
}
