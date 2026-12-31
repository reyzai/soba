import { stat } from 'node:fs/promises';
import path from 'node:path';

// The hook of the plugin gives this file a new time with each question to the agent.
const QUESTION_FILE = 'question';

// Takes the cache folder of Soba in the project. Null when nobody asked an agent there.
export async function findQuestionTime(folder: string): Promise<number | null> {
  try {
    const { mtimeMs } = await stat(path.join(folder, QUESTION_FILE));

    return mtimeMs;
  } catch {
    return null;
  }
}
