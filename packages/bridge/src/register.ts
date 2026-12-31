/*
 * Node loads this file before a Storybook that Soba builds. It gives Storybook the settings of the project with the
 * addon in them, so the project installs nothing and names nothing. No file of the project changes.
 */
import { registerHooks } from 'node:module';
import path from 'node:path';

// Storybook loads the settings by the whole path of the file.
const MAIN_FILE = /^(?:file:\/\/)?\/.+\/main\.[cm]?[jt]sx?$/u;
const STORYBOOK_FILE = /\/node_modules\/storybook\/dist\//u;
const STORYBOOK_PACKAGE = /^storybook(?:\/|$)/u;

const ADDON_FOLDER = new URL('./', import.meta.url).href;
const WRAPPER = `./main.config${path.extname(import.meta.filename)}`;

let mainFile = '';

registerHooks({
  resolve: (specifier, context, nextResolve) => {
    const { parentURL = '' } = context;

    // The addon stands outside the project, and works with the Storybook of the project.
    if (
      mainFile !== '' &&
      STORYBOOK_PACKAGE.test(specifier) &&
      parentURL.startsWith(ADDON_FOLDER)
    ) {
      return nextResolve(specifier, { ...context, parentURL: mainFile });
    }

    if (!STORYBOOK_FILE.test(parentURL) || !MAIN_FILE.test(specifier)) {
      return nextResolve(specifier, context);
    }

    const wrapper = new URL(WRAPPER, import.meta.url);

    mainFile = nextResolve(specifier, context).url;
    wrapper.searchParams.set('main', mainFile);

    return nextResolve(wrapper.href, context);
  },
});
