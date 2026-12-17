import {defineConfig} from 'vite';
import {viteSingleFile} from 'vite-plugin-singlefile';

// One self-contained index.html (game, 3D arcade, textures) so it can be opened or shared as a single file.
export default defineConfig({
  plugins: [viteSingleFile()],
  build: {target: 'es2022', assetsInlineLimit: Infinity, chunkSizeWarningLimit: 4000},
});
