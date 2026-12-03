import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { pipeline } from 'node:stream/promises';

const host = '127.0.0.1';
const port = 8765;
const files = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/index.html', ['index.html', 'text/html; charset=utf-8']],
  ['/styles.css', ['styles.css', 'text/css; charset=utf-8']],
  ['/fonts/manrope.ttf', ['fonts/manrope.ttf', 'font/ttf']],
  ['/media/poster.jpg', ['media/poster.jpg', 'image/jpeg']],
  ['/media/offer-2026.mp4', ['media/offer-2026.mp4', 'video/mp4']],
]);

createServer(async (request, response) => {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }

  const asset = files.get(request.url.split('?', 1)[0]);
  if (!asset) {
    response.writeHead(404).end();
    return;
  }

  const [filename, type] = asset;
  const file = new URL(filename, import.meta.url);

  try {
    const { size } = await stat(file);
    const headers = { 'Content-Type': type, 'Content-Length': size, 'Accept-Ranges': 'bytes' };
    const range = request.method === 'GET' ? request.headers.range : undefined;
    let start = 0;
    let end = size - 1;

    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (match) {
        const [, first, last] = match;
        start = first ? Number(first) : Math.max(0, size - Number(last));
        if (first && last) end = Math.min(end, Number(last));
      }

      if (!match || start > end) {
        response.writeHead(416, { 'Content-Range': `bytes */${size}` }).end();
        return;
      }

      headers['Content-Range'] = `bytes ${start}-${end}/${size}`;
      headers['Content-Length'] = end - start + 1;
    }

    response.writeHead(range ? 206 : 200, headers);
    if (request.method === 'HEAD' || size === 0) {
      response.end();
    } else {
      await pipeline(createReadStream(file, { start, end }), response);
    }
  } catch (error) {
    if (!response.destroyed && !response.headersSent) {
      response.writeHead(error.code === 'ENOENT' ? 404 : 500).end();
    }
  }
}).listen(port, host, () => {
  console.log(`http://${host}:${port}/`);
});
