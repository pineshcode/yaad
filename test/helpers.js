import { CallService } from '../src/service.js';
import { CallStore } from '../src/store.js';
import { MockProvider } from '../src/providers/mock.js';

// Wed 16 Dec 2026, 3:30 PM IST
export const WED_AFTERNOON = new Date('2026-12-16T10:00:00Z');

export function makeService(opts = {}) {
  let now = opts.now ?? WED_AFTERNOON;
  const provider = opts.provider ?? new MockProvider();
  const service = new CallService({
    provider,
    store: new CallStore(null),
    allowedNumbers: opts.allowedNumbers ?? '',
    callWindow: opts.callWindow ?? 'Mon-Sat 09:00-21:00',
    senderName: opts.senderName ?? '',
    now: () => now,
  });
  return { service, provider, setNow: (d) => (now = d) };
}
