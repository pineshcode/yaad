// Wires the config from environment variables into a CallService.
import os from 'node:os';
import path from 'node:path';
import { createProvider } from './providers/index.js';
import { CallStore } from './store.js';
import { CallService } from './service.js';

export function createService(env = process.env) {
  const provider = createProvider(env);
  const dataFile = env.YAAD_DATA_FILE || path.join(os.homedir(), '.yaad', 'calls.json');
  return new CallService({
    provider,
    store: new CallStore(dataFile),
    allowedNumbers: env.YAAD_ALLOWED_NUMBERS || '',
    callWindow: env.YAAD_CALL_WINDOW ?? 'Mon-Sat 09:00-21:00',
    senderName: env.YAAD_SENDER_NAME || '',
  });
}
