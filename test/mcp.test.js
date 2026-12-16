// End-to-end: a real MCP client talks to the server over HTTP and over stdio, mock provider.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { createHttpServer } from '../src/http.js';
import { makeService } from './helpers.js';

const SECRET = 'test-secret-0123456789abcdef';

async function withHttp(fn) {
  const { service } = makeService();
  const server = createHttpServer(service, SECRET);
  await new Promise((r) => server.listen(0, r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    await fn(base);
  } finally {
    server.close();
  }
}

test('HTTP: lists tools, previews, calls and schedules through MCP', async () => {
  await withHttp(async (base) => {
    const client = new Client({ name: 'test', version: '1' });
    await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp/${SECRET}`)));
    const { tools } = await client.listTools();
    assert.deepEqual(tools.map((t) => t.name).sort(), ['call_now', 'cancel_call', 'list_calls', 'preview_message', 'schedule_call']);

    const preview = await client.callTool({ name: 'preview_message', arguments: { message: 'कल GST की आखिरी तारीख है।', language: 'hi' } });
    assert.match(preview.content[0].text, /स्वचालित रिमाइंडर कॉल/);

    const now = await client.callTool({ name: 'call_now', arguments: { phone: '+919876543210', message: 'Test call from Yaad.', language: 'en' } });
    assert.ok(!now.isError, now.content[0].text);
    assert.match(now.content[0].text, /TEST MODE/);

    const blocked = await client.callTool({ name: 'call_now', arguments: { phone: '+919876543210', message: 'Big discount today', language: 'en' } });
    assert.equal(blocked.isError, true);
    assert.match(blocked.content[0].text, /promotional/);

    const sched = await client.callTool({ name: 'schedule_call', arguments: { phone: '9876543210', message: 'ફી સોમવારે ભરવાની છે.', language: 'gu', at: '2026-12-17 11:00' } });
    assert.match(sched.content[0].text, /Thu 17 Dec 2026, 11:00 AM IST/);

    const list = await client.callTool({ name: 'list_calls', arguments: {} });
    assert.match(list.content[0].text, /scheduled/);
    assert.match(list.content[0].text, /completed/);
    await client.close();
  });
});

test('HTTP: wrong secret gets 404, health is public', async () => {
  await withHttp(async (base) => {
    assert.equal((await fetch(`${base}/mcp/wrong`, { method: 'POST', body: '{}' })).status, 404);
    assert.equal((await fetch(`${base}/mcp`, { method: 'POST', body: '{}' })).status, 404);
    const health = await (await fetch(`${base}/health`)).json();
    assert.equal(health.name, 'yaad');
    assert.equal((await fetch(`${base}/tick/${SECRET}`)).status, 200);
  });
});

test('stdio: the plugin entry point starts and answers', async () => {
  const dataFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'yaad-')), 'calls.json');
  const entry = process.env.YAAD_TEST_ENTRY || path.resolve('src/stdio.js');
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [entry],
    env: { ...process.env, YAAD_PROVIDER: 'mock', YAAD_DATA_FILE: dataFile, YAAD_CALL_WINDOW: 'off' },
  });
  const client = new Client({ name: 'test', version: '1' });
  await client.connect(transport);
  const res = await client.callTool({ name: 'call_now', arguments: { phone: '9876543210', message: 'Hello from stdio.', language: 'en' } });
  assert.ok(!res.isError, res.content[0].text);
  await client.close();
  const saved = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
  assert.equal(saved.calls.length, 1);
});
