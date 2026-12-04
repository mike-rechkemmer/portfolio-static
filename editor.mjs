import { createServer } from 'node:http';
import { readFile, writeFile, mkdir, rename } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';

const root = fileURLToPath(new URL('./site/', import.meta.url));
const pages = JSON.parse(await readFile(new URL('./editor-pages.json', import.meta.url), 'utf8'));
const address = 'http://127.0.0.1:4173';
const types = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.woff': 'font/woff', '.woff2': 'font/woff2'
};

const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url, address);
    if (request.headers.host !== '127.0.0.1:4173') {
      response.writeHead(403).end();
      return;
    }
    if (request.method === 'POST') {
      if (request.headers.origin !== address || request.headers['content-type'] !== 'application/json') {
        response.writeHead(403).end();
        return;
      }
      const chunks = [];
      let size = 0;
      for await (const chunk of request) {
        size += chunk.length;
        if (size > 28_000_000) throw new Error('Choose an image smaller than 20 MB.');
        chunks.push(chunk);
      }
      const body = JSON.parse(Buffer.concat(chunks));
      if (url.pathname === '/save' && Object.hasOwn(pages, body.page) && typeof body.html === 'string') {
        const file = resolve(root, body.page);
        const temporary = file + '.tmp';
        await writeFile(temporary, body.html);
        await rename(temporary, file);
        response.writeHead(204).end();
        return;
      }
      const imageTypes = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };
      if (url.pathname === '/image' && Object.hasOwn(imageTypes, body.type) && typeof body.data === 'string') {
        const path = `assets/editor/${randomUUID()}.${imageTypes[body.type]}`;
        await mkdir(resolve(root, 'assets/editor'), { recursive: true });
        await writeFile(resolve(root, path), Buffer.from(body.data, 'base64'));
        response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ path }));
        return;
      }
      response.writeHead(400).end('Invalid editor request.');
      return;
    }
    if (request.method !== 'GET') { response.writeHead(405).end(); return; }
    let file;
    if (url.pathname === '/pages') {
      response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(pages));
      return;
    } else if (url.pathname === '/') {
      file = fileURLToPath(new URL('./editor.html', import.meta.url));
    } else if (url.pathname.startsWith('/site/')) {
      let name = decodeURIComponent(url.pathname.slice(6));
      if (!name || name.endsWith('/')) name += 'index.html';
      file = resolve(root, name);
      if (!file.startsWith(resolve(root) + sep)) { response.writeHead(403).end(); return; }
    } else { response.writeHead(404).end(); return; }
    const content = await readFile(file);
    const headers = {
      'Content-Type': types[extname(file)] ?? 'application/octet-stream',
      'Cache-Control': 'no-store',
      'Accept-Ranges': 'bytes'
    };
    const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.range ?? '');
    if (range && (range[1] || range[2])) {
      const start = range[1] ? Number(range[1]) : Math.max(0, content.length - Number(range[2]));
      const end = range[1] && range[2] ? Math.min(Number(range[2]), content.length - 1) : content.length - 1;
      if (start > end || start >= content.length) {
        response.writeHead(416, { 'Content-Range': `bytes */${content.length}` }).end();
        return;
      }
      response.writeHead(206, {
        ...headers, 'Content-Range': `bytes ${start}-${end}/${content.length}`, 'Content-Length': end - start + 1
      }).end(content.subarray(start, end + 1));
      return;
    }
    response.writeHead(200, { ...headers, 'Content-Length': content.length }).end(content);
  } catch (error) {
    response.writeHead(error.code === 'ENOENT' ? 404 : 400).end(error.code === 'ENOENT' ? 'Not found' : 'Unable to complete the editor request.');
  }
});

server.listen(4173, '127.0.0.1', () => console.log(`Portfolio editor: ${address}`));
