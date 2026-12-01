import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const assets = new Map([
  ['/', ['index.html', 'text/html']],
  ['/index.html', ['index.html', 'text/html']],
  ['/app.js', ['app.js', 'text/javascript']],
  ['/statistics.js', ['statistics.js', 'text/javascript']],
  ['/motion-build.js', ['motion-build.js', 'text/javascript']],
  ['/category-layout.js', ['category-layout.js', 'text/javascript']],
  ['/datasets-worker.js', ['datasets-worker.js', 'text/javascript']],
  ['/styles.css', ['styles.css', 'text/css']],
]);

const port = Number(process.env.PORT ?? 4173);
const server = createServer(async (request, response) => {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }

  const path = request.url?.split('?')[0];
  const asset = assets.get(path);
  if (!asset) {
    response.writeHead(404).end('Not found');
    return;
  }

  const [filename, type] = asset;
  try {
    const content = await readFile(new URL('../' + filename, import.meta.url));
    response.writeHead(200, {
      'Content-Type': type + '; charset=utf-8',
      'Cache-Control': 'no-store',
    }).end(request.method === 'HEAD' ? undefined : content);
  } catch (error) {
    console.error(error);
    response.writeHead(500).end('Could not read the Chartform asset.');
  }
});

server.listen(port, '127.0.0.1', () => {
  console.log('Chartform Studio is running at http://127.0.0.1:' + server.address().port);
});
