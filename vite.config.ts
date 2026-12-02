import { cp, readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

const SNAPSHOT_DIR = resolve(import.meta.dirname, 'data/snapshot');
const SNAPSHOT_URL = '/data/';

const CONTENT_TYPES: Record<string, string> = {
  '.csv': 'text/csv; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

/**
 * Ships the pipeline's output with the site, unchanged.
 *
 * `data/snapshot/<file>` is served as `data/<file>` by the development server
 * and copied to `dist/data/<file>` by the build. The files are never bundled
 * or transformed, so the bytes a visitor receives are the bytes the pipeline
 * wrote and their SHA-256 values can be compared.
 */
function snapshotFiles(): Plugin {
  return {
    name: 'constellation-snapshot-files',
    configureServer(server) {
      server.middlewares.use(SNAPSHOT_URL, (request, response, next) => {
        const name = decodeURIComponent((request.url ?? '').split('?')[0] ?? '');
        const file = normalize(join(SNAPSHOT_DIR, name));
        if (!file.startsWith(SNAPSHOT_DIR + sep)) {
          next();
          return;
        }
        stat(file)
          .then((info) =>
            info.isFile() ? readFile(file) : Promise.reject(new Error('not a file')),
          )
          .then((bytes) => {
            response.setHeader(
              'Content-Type',
              CONTENT_TYPES[extname(file)] ?? 'application/octet-stream',
            );
            response.end(bytes);
          })
          .catch(() => {
            next();
          });
      });
    },
    async closeBundle() {
      const present = await stat(SNAPSHOT_DIR).then(
        (info) => info.isDirectory(),
        () => false,
      );
      if (!present) {
        this.warn('data/snapshot does not exist: the site was built without its data.');
        return;
      }
      await cp(SNAPSHOT_DIR, resolve(import.meta.dirname, 'dist/data'), {
        recursive: true,
        filter: (source) => !source.endsWith('.gitkeep'),
      });
    },
  };
}

export default defineConfig({
  // Relative addresses, so the built site works under any path of any host.
  base: './',
  plugins: [snapshotFiles()],
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
  preview: { host: '127.0.0.1', port: 4173, strictPort: true },
  build: { target: 'es2022', sourcemap: true },
});
