import { once } from 'node:events';
import { createServer, get } from 'node:http';
import { test } from './helpers.js';

// page.route cannot consistently see imports inside a module Worker. Give each
// fault-injection case its own loopback origin so retries fetch the real file.
export const moduleTest = test.extend({
  // WebKit also reports the deliberate HTTP error on the page console.
  allowConsoleErrors: [[/Failed to load resource: .*status of 503\b/], { option: true }],
  blockedImports: async ({}, use) => use(new Set()),
  baseURL: async ({ baseURL, blockedImports }, use) => {
    const server = createServer((request, response) => {
      const url = URL.parse(request.url, baseURL);
      if (request.method !== 'GET' || url?.origin !== new URL(baseURL).origin) {
        response.writeHead(400).end();
        return;
      }
      const { pathname, search } = url;
      if (blockedImports.has(pathname)) {
        response.writeHead(503, { 'Cache-Control': 'no-store' }).end();
        return;
      }
      get(baseURL, { path: pathname + search }, upstream => {
        response.writeHead(upstream.statusCode, upstream.headers);
        upstream.pipe(response);
      }).on('error', () => response.writeHead(502).end());
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    try {
      await use(`http://127.0.0.1:${server.address().port}`);
    } finally {
      server.close();
      server.closeAllConnections();
    }
  },
});
