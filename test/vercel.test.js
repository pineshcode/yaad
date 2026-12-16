// Runs the Vercel entry point behind a tiny server that acts like Vercel:
// it rewrites every path to /api/index?path=... and parses the JSON body first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const SECRET = 'vercel-test-secret-0123456789';

async function withVercelLike(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'yaad-vercel-'));
  process.env.YAAD_SECRET = SECRET;
  process.env.YAAD_DATA_FILE = path.join(dir, 'calls.json');
  delete process.env.YAAD_PROVIDER;
  const { default: yaad } = await import('../api/index.js');
  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const raw = Buffer.concat(chunks).toString('utf8');
    const u = new URL(req.url, 'http://x');
    req.url = `/api/index?path=${encodeURIComponent(u.pathname.replace(/^\//, ''))}`;
    req.body = raw && (req.headers['content-type'] || '').includes('json') ? JSON.parse(raw) : raw || undefined;
    await yaad(req, res);
  });
  await new Promise((r) => server.listen(0, r));
  try {
    await fn(`http://127.0.0.1:${server.address().port}`);
  } finally {
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('Vercel entry: health is public, wrong secret 404, MCP works in test mode', async () => {
  await withVercelLike(async (base) => {
    const health = await (await fetch(`${base}/health`)).json();
    assert.equal(health.provider, 'mock');
    assert.equal(health.secretSet, true);
    assert.equal((await fetch(`${base}/mcp/wrong`, { method: 'POST', body: '{}' })).status, 404);

    const client = new Client({ name: 'test', version: '1' });
    await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp/${SECRET}`)));
    const { tools } = await client.listTools();
    assert.equal(tools.length, 5);
    const r = await client.callTool({ name: 'call_now', arguments: { phone: '+919876543210', message: 'Test from Vercel.', language: 'en' } });
    assert.ok(!r.isError, r.content[0].text);
    assert.match(r.content[0].text, /TEST MODE/);
    await client.close();
  });
});
