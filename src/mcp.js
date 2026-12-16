// The MCP tools Claude sees.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { GuardError } from './message.js';
import { describe } from './service.js';
import { formatIst } from './rules.js';

export const VERSION = '0.1.0';

const lang = z.enum(['en', 'hi', 'gu']).describe('en = English, hi = Hindi, gu = Gujarati. Write the message in this language.');
const phone = z.string().describe('Phone number in +91 format, like +919876543210. A 10-digit Indian mobile is also accepted.');
const message = z.string().describe('What the call should say, under 500 characters. Service reminders only: no offers, discounts or sales.');
const sender = z.string().optional().describe('Optional business or person name spoken in the opening line.');

const text = (t) => ({ content: [{ type: 'text', text: t }] });
const fail = (t) => ({ content: [{ type: 'text', text: t }], isError: true });

async function run(fn) {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof GuardError) return fail(err.message);
    return fail(`Something went wrong: ${err.message}`);
  }
}

export function buildMcpServer(service) {
  const server = new McpServer({ name: 'yaad', version: VERSION });
  const live = service.provider.name !== 'mock';
  const note = live ? '' : ' (TEST MODE: the mock provider places no real call)';

  server.registerTool(
    'preview_message',
    {
      title: 'Preview a reminder',
      description: 'Shows the exact words a reminder call would speak, and checks them, without calling anyone.',
      inputSchema: { message, language: lang, sender_name: sender },
      annotations: { readOnlyHint: true },
    },
    async ({ message: m, language, sender_name }) =>
      run(async () => text(`The call would say:\n\n${service.preview({ message: m, language, senderName: sender_name })}`)),
  );

  server.registerTool(
    'call_now',
    {
      title: 'Call now',
      description:
        'Places a one-way reminder call right away. This rings a real phone and costs money when a real provider is set up, so confirm the number and message with the user first.',
      inputSchema: { phone, message, language: lang, sender_name: sender },
      annotations: { destructiveHint: false, openWorldHint: true },
    },
    async ({ phone: p, message: m, language, sender_name }) =>
      run(async () => {
        const call = await service.callNow({ phone: p, message: m, language, senderName: sender_name });
        if (call.status === 'failed') return fail(`The call to ${call.to} didn't go through: ${call.error}`);
        return text(`Calling ${call.to} now${note}. Call id ${call.id}.\nIt will say: ${call.spokenText}`);
      }),
  );

  server.registerTool(
    'schedule_call',
    {
      title: 'Schedule a call',
      description:
        'Schedules a one-way reminder call. Times without a zone are read as India time (IST). Calls only go out inside calling hours (default Mon-Sat 9 AM to 9 PM IST). An unanswered call is retried once after 10 minutes.',
      inputSchema: {
        phone,
        message,
        language: lang,
        at: z.string().describe('When to call, like "2026-12-17 10:30" (IST) or a full ISO time.'),
        sender_name: sender,
      },
      annotations: { openWorldHint: true },
    },
    async ({ phone: p, message: m, language, at, sender_name }) =>
      run(async () => {
        const call = service.schedule({ phone: p, message: m, language, at, senderName: sender_name });
        return text(`Scheduled call ${call.id} to ${call.to} for ${formatIst(new Date(call.dueAt))}${note}.`);
      }),
  );

  server.registerTool(
    'list_calls',
    {
      title: 'List calls',
      description: 'Lists recent and scheduled calls, newest first, with how each went.',
      inputSchema: {
        status: z.enum(['all', 'scheduled', 'placed', 'completed', 'unanswered', 'failed', 'cancelled']).optional(),
        limit: z.number().int().min(1).max(100).optional(),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ status, limit }) =>
      run(async () => {
        const calls = await service.list({ status: status ?? 'all', limit: limit ?? 20 });
        if (!calls.length) return text('No calls yet.');
        return text(calls.map(describe).join('\n'));
      }),
  );

  server.registerTool(
    'cancel_call',
    {
      title: 'Cancel a scheduled call',
      description: 'Cancels a call that is still scheduled.',
      inputSchema: { id: z.string().describe('The call id from schedule_call or list_calls.') },
    },
    async ({ id }) =>
      run(async () => {
        const call = service.cancel(id);
        return text(`Cancelled call ${call.id} to ${call.to}.`);
      }),
  );

  return server;
}
