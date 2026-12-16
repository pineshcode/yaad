#!/usr/bin/env node
// Runs Yaad as a remote MCP server (Streamable HTTP) for Claude Duet / claude.ai custom connectors.
// The MCP address is https://<host>/mcp/<YAAD_SECRET>. Keep that address private: anyone who has it can use the tools.
import http from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { createService } from './app.js';
import { buildMcpServer, VERSION } from './mcp.js';

export function createHttpServer(service, secret) {
  return http.createServer(createHandler(service, secret));
}

/**
 * The request handler on its own, so it also runs as a serverless function (Vercel).
 * opts.pathFromQuery: read the route from ?path=... (set by a rewrite) when it's there.
 */
export function createHandler(service, secret, opts = {}) {
  const ok = (given) => {
    if (!given || !secret) return false;
    const a = Buffer.from(given);
    const b = Buffer.from(secret);
    return a.length === b.length && timingSafeEqual(a, b);
  };

  return async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const routed = opts.pathFromQuery ? url.searchParams.get('path') : null;
    const pathname = routed != null ? '/' + routed.replace(/^\/+/, '') : url.pathname;
    const parts = pathname.split('/').filter(Boolean);
    try {
      if (pathname === '/' || pathname === '/health') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(
          JSON.stringify({ name: 'yaad', version: VERSION, provider: service.provider.name, secretSet: Boolean(secret) }),
        );
      }
      // Wake-up and run due calls. Point a free cron service at /tick/<secret> every few minutes.
      if (parts[0] === 'tick' && parts.length === 2 && ok(parts[1])) {
        const placed = await service.tick();
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ placed: placed.length }));
      }
      if (parts[0] === 'mcp' && parts.length === 2 && ok(parts[1])) {
        if (req.method !== 'POST') {
          res.writeHead(405, { Allow: 'POST' });
          return res.end();
        }
        const body = await readJson(req);
        if (opts.tickOnRequest) await service.tick().catch((e) => console.error('[yaad] tick failed:', e.message));
        const server = buildMcpServer(service);
        const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
        res.on('close', () => {
          transport.close();
          server.close();
        });
        await server.connect(transport);
        return await transport.handleRequest(req, res, body);
      }
      res.writeHead(404);
      res.end('Not found');
    } catch (err) {
      console.error('[yaad]', err);
      if (!res.headersSent) res.writeHead(500);
      res.end('Server error');
    }
  };
}

function readJson(req) {
  // Vercel has usually read and parsed the body already.
  if (req.body !== undefined && req.body !== null) {
    const b = req.body;
    if (Buffer.isBuffer(b)) return Promise.resolve(b.length ? JSON.parse(b.toString('utf8')) : undefined);
    if (typeof b === 'string') return Promise.resolve(b ? JSON.parse(b) : undefined);
    return Promise.resolve(b);
  }
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > 1_000_000) {
        reject(new Error('Body too large'));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => {
      try {
        resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : undefined);
      } catch (e) {
        reject(e);
      }
    });
    req.on('error', reject);
  });
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (isMain) {
  const secret = process.env.YAAD_SECRET || '';
  if (secret.length < 24) {
    console.error('Set YAAD_SECRET to a random string of at least 24 characters before starting the HTTP server.');
    process.exit(1);
  }
  const service = createService();
  const port = Number(process.env.PORT || 8787);
  createHttpServer(service, secret).listen(port, () => console.log(`[yaad] listening on port ${port}, provider ${service.provider.name}`));
  setInterval(() => service.tick().catch((e) => console.error('[yaad] tick failed:', e.message)), 30000);
}
