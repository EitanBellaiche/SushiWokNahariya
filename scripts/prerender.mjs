import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { prerender } from '../dist-server/prerender.js';

const output = 'dist';
const [template, manifestJson] = await Promise.all([
  readFile(join(output, 'index.html'), 'utf8'),
  readFile(join(output, '.vite/manifest.json'), 'utf8'),
]);
const { pages, sitemap, admin } = prerender(template);

// Vite leaves dynamic new URL() calls in SSR, so use the client build's
// content-hashed paths when emitting the same menu images in static HTML.
const manifest = JSON.parse(manifestJson);
const imageRoot = pathToFileURL(resolve('photos-optimized')).href + '/';

function resolveImageUrls(html) {
  return html.replace(/src="(file:[^"]+)"/g, (_, url) => {
    if (!url.startsWith(imageRoot)) throw new Error(`Unexpected static image URL: ${url}`);
    const source = 'photos-optimized/' + decodeURIComponent(url.slice(imageRoot.length));
    const image = manifest[source];
    if (!image?.file) throw new Error(`Missing client image for ${source}`);
    return `src="/${encodeURI(image.file)}"`;
  });
}

await Promise.all([
  ...pages.map(async ({ filename, html }) => {
    const target = join(output, filename);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, resolveImageUrls(html));
  }),
  writeFile(join(output, 'sitemap.xml'), sitemap),
  writeFile(join(output, 'admin.html'), admin),
]);
