import { cp, readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { METHOD_PAGE } from './src/core/foot-words.ts';
import type { MethodFigures } from './src/core/method-words.ts';
import { roundedThousands } from './src/core/phrases.ts';
import type { ProofFigures } from './src/core/proof-words.ts';
import { linkPreviewTags } from './src/core/published.ts';
import type { SnapshotMeta } from './src/core/snapshot.ts';
import { methodMain } from './src/method/method-html.ts';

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
 * and copied to `data/<file>` in the build's output folder. The files are never bundled
 * or transformed, so the bytes a visitor receives are the bytes the pipeline
 * wrote and their SHA-256 values can be compared.
 */
function snapshotFiles(): Plugin {
  let outDir = resolve(import.meta.dirname, 'dist');
  return {
    name: 'constellation-snapshot-files',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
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
      await cp(SNAPSHOT_DIR, resolve(outDir, 'data'), {
        recursive: true,
        filter: (source) => !source.endsWith('.gitkeep'),
      });
    },
  };
}

/**
 * Writes into each page what is computed and not typed: the rounded number of
 * objects in the public description, from the snapshot's manifest, the
 * drawing of the name, from `src/assets/wordmark.svg`, in the header and on
 * the opening curtain, and the tags of the
 * link-preview picture, which exist only once the site's address is set. The
 * method page gets its whole text, composed from the figures a script wrote
 * from the evidence (`src/generated/`) and the manifest's counts, so that it
 * is complete without a script.
 */
function pageWords(): Plugin {
  return {
    name: 'constellation-page-words',
    transformIndexHtml: {
      order: 'pre',
      async handler(html, context) {
        const json = async (path: string): Promise<unknown> =>
          JSON.parse(await readFile(resolve(import.meta.dirname, path), 'utf8')) as unknown;
        const meta = (await json('data/snapshot/meta.json')) as SnapshotMeta;
        const wordmark = await readFile(
          resolve(import.meta.dirname, 'src/assets/wordmark.svg'),
          'utf8',
        );
        const isMethod = context.path.endsWith(`/${METHOD_PAGE}`);
        const page = html
          .replaceAll('%OBJECTS_ROUNDED%', roundedThousands(meta.counts.drawn))
          .replaceAll('<!--WORDMARK-->', wordmark.trim())
          .replace('<!--LINK_PREVIEW-->', linkPreviewTags(undefined, isMethod ? METHOD_PAGE : ''));
        if (!isMethod) return page;
        return page.replace(
          '<!--METHOD-->',
          methodMain({
            proof: (await json('src/generated/proof.json')) as ProofFigures,
            method: (await json('src/generated/method.json')) as MethodFigures,
            counts: meta.counts,
          }),
        );
      },
    },
  };
}

export default defineConfig({
  // Relative addresses, so the built site works under any path of any host.
  base: './',
  plugins: [snapshotFiles(), pageWords()],
  // The orbit worker is a module, like the page's own script.
  worker: { format: 'es' },
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
  preview: { host: '127.0.0.1', port: 4173, strictPort: true },
  build: {
    target: 'es2022',
    sourcemap: true,
    // Two pages: the main one, and the method page, which shares no script with it.
    rolldownOptions: {
      input: {
        index: resolve(import.meta.dirname, 'index.html'),
        method: resolve(import.meta.dirname, METHOD_PAGE),
      },
    },
  },
});
