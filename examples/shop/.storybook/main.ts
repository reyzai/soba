import type { StorybookConfig } from '@storybook/react-vite';

const config: StorybookConfig = {
  addons: ['@soba/bridge'],
  // The file holds the time of the build, so two builds of the same code would differ.
  core: { disableProjectJson: true },
  framework: {
    name: '@storybook/react-vite',
    options: { builder: { viteConfigPath: '.storybook/vite.config.ts' } },
  },
  staticDirs: [{ from: './flows.json', to: '/flows.json' }],
  stories: ['../src/pages/*.stories.tsx'],
};

export default config;
