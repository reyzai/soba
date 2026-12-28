import path from 'node:path';

// The folder with `dist/`: of this app, or of the installed package. The commands of a release stand one level below
// it too.
export const PACKAGE_FOLDER = path.join(import.meta.dirname, '..');
