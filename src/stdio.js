#!/usr/bin/env node
// Runs Yaad as a local MCP server for Claude Code (stdio).
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createService } from './app.js';
import { buildMcpServer } from './mcp.js';

const service = createService();
const server = buildMcpServer(service);
await server.connect(new StdioServerTransport());

const timer = setInterval(() => service.tick().catch((e) => console.error('[yaad] tick failed:', e.message)), 30000);
timer.unref();
