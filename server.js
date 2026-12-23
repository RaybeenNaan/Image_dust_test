import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';

const host = process.env.HOST || '127.0.0.1';
const port = Number(process.env.PORT || 8766);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be an integer from 1 to 65535.');
}

const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.woff2': 'font/woff2',
};

// Serve only the editor and its assets. Keep local configuration outside the routes.
const assets = /^\/(?:index\.html|style\.css|[a-z-]+\.js|fonts\/[a-z0-9-]+\.woff2)$/;
const server = createServer(async (request, response) => {
  const path = request.url.split('?')[0];
  const file = path === '/' ? '/index.html' : path;
  if (!assets.test(file) || file === '/server.js') {
    response.writeHead(404).end();
    return;
  }
  try {
    const content = await readFile(new URL('.' + file, import.meta.url));
    response.writeHead(200, { 'Content-Type': types[extname(file)], 'Cache-Control': 'no-store' });
    response.end(content);
  } catch (error) {
    response.writeHead(error.code === 'ENOENT' ? 404 : 500).end();
  }
});

server.listen(port, host, () => {
  const address = host.includes(':') ? '[' + host + ']' : host;
  console.log('Point Cloud Studio → http://' + address + ':' + port);
});
