// A fake phone service for testing with no account. Nothing leaves this machine.
// A number ending in 0000 never answers, so retries can be tested.
export class MockProvider {
  constructor() {
    this.name = 'mock';
    this.placed = [];
    this.counter = 0;
  }

  async placeCall({ to, twiml }) {
    const sid = `MOCK${String(++this.counter).padStart(6, '0')}`;
    this.placed.push({ sid, to, twiml, at: new Date().toISOString() });
    return { providerCallId: sid, status: 'queued' };
  }

  async getStatus(providerCallId) {
    const call = this.placed.find((c) => c.sid === providerCallId);
    if (!call) return { status: 'failed', detail: 'unknown call' };
    if (call.to.endsWith('0000')) return { status: 'no-answer' };
    return { status: 'completed', durationSec: 28 };
  }
}
