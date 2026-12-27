import type { Plugin } from 'vite';

import { compile } from '@tailwindcss/node';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

// Vite sees the first style sheet alone, because Tailwind puts the others into it.
async function listImportedStyles(file: string): Promise<readonly string[]> {
  const files: string[] = [];

  await compile(await readFile(file, 'utf-8'), {
    base: path.dirname(file),
    onDependency: (dependency) => {
      files.push(dependency);
    },
  });

  return files;
}

// Vite writes no metafile. This one holds the inputs alone, for the notices of a release.
export function writeMetafile(outputFile: string): Plugin {
  return {
    apply: 'build',
    async generateBundle(_options, bundle): Promise<void> {
      const modules = Object.values(bundle)
        .flatMap((output) => (output.type === 'chunk' ? output.moduleIds : []))
        // A plugin puts these marks around the path of a file.
        .join('\n')
        .replaceAll(/^\0|\?.*$/gmu, '')
        .split('\n');

      const styles = modules.filter((file) => file.endsWith('.css'));
      const imported = await Promise.all(styles.map(async (file) => listImportedStyles(file)));
      const files = [...modules, ...imported.flat()];
      const inputs = Object.fromEntries(files.map((file) => [file, {}]));

      await mkdir(path.dirname(outputFile), { recursive: true });
      await writeFile(outputFile, JSON.stringify({ inputs }));
    },
    name: 'soba:write-metafile',
  };
}
