// Vercel serverless entry point. vercel.json sends every path here as ?path=...
// Addresses: /health, /mcp/<YAAD_SECRET>, /tick/<YAAD_SECRET>.
// Note: Vercel keeps no files between calls, so calls scheduled for later can be lost.
import { createService } from '../src/app.js';
import { createHandler } from '../src/http.js';

let handler;

export default async function yaad(req, res) {
  if (!handler) {
    const secret = process.env.YAAD_SECRET || '';
    const service = createService({
      ...process.env,
      YAAD_DATA_FILE: process.env.YAAD_DATA_FILE || '/tmp/yaad/calls.json',
    });
    // A secret shorter than 24 characters is treated as missing, so /mcp stays closed.
    handler = createHandler(service, secret.length >= 24 ? secret : '', { pathFromQuery: true, tickOnRequest: true });
  }
  return handler(req, res);
}
