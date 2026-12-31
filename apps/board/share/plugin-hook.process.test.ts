import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { z } from 'zod';

import { Workspace } from '#test/share/share-command.fixture.ts';

import { hasFile } from './has-file.ts';
import { runProgram } from './run-program.ts';

const PLUGIN_FILE = path.resolve(import.meta.dirname, '../../../.claude-plugin/plugin.json');
const CACHE = 'node_modules/.cache/soba';

const HOOK = z.object({ command: z.string() });
const HOOK_GROUP = z.object({ hooks: z.tuple([HOOK]) });
const HOOKS = z.object({ UserPromptSubmit: z.tuple([HOOK_GROUP]) });
const PLUGIN = z.object({ hooks: HOOKS });

let workspace: Workspace;

// Runs the hook as Claude Code does, and answers what it prints. That text would go to the agent.
async function sendQuestion(folder: string): Promise<string> {
  const { hooks } = PLUGIN.parse(JSON.parse(await readFile(PLUGIN_FILE, 'utf-8')));
  const [group] = hooks.UserPromptSubmit;
  const [{ command }] = group.hooks;

  return runProgram('/bin/sh', ['-c', command], { cwd: folder });
}

beforeEach(async () => {
  workspace = await Workspace.create('main');
  await workspace.writeFiles({ 'apps/web/page.js': 'web', 'soba.config.json': '{}' });
});

afterEach(async () => {
  await workspace.remove();
});

it('saves the time of a question in the project around the folder', async () => {
  await mkdir(workspace.toPath(CACHE), { recursive: true });

  expect(await sendQuestion(workspace.toAppFolder('web'))).toBe('');
  expect(await hasFile(workspace.toPath(`${CACHE}/question`))).toBe(true);
});

it('writes nothing where no board ran', async () => {
  await sendQuestion(workspace.toAppFolder('web'));

  expect(await hasFile(workspace.toPath('node_modules'))).toBe(false);
});
