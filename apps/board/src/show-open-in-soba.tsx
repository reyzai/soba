import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { config } from './config.ts';
import { OpenInSoba } from './open-in-soba.tsx';

const root = document.querySelector('#root');
const { appDownloadUrl } = config;

if (root !== null && appDownloadUrl !== undefined) {
  createRoot(root).render(
    <StrictMode>
      <OpenInSoba downloadUrl={appDownloadUrl} view={location} />
    </StrictMode>,
  );
}
