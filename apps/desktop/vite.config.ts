import { writeMetafile } from '@soba/notices/metafile';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [tailwindcss(), react(), writeMetafile('src-tauri/gen/window-metafile.json')],
  // Tauri prints the Rust errors in the same terminal.
  clearScreen: false,
  // `devUrl` in `tauri.conf.json` names this port.
  server: { port: 1430, strictPort: true, watch: { ignored: ['**/src-tauri/**'] } },
});
