// Twilio Programmable Voice, using the REST API directly (no SDK needed).
// Docs: https://www.twilio.com/docs/voice/api/call-resource
export class TwilioProvider {
  constructor({ accountSid, authToken, fromNumber, fetchImpl = globalThis.fetch }) {
    if (!accountSid || !authToken || !fromNumber) {
      throw new Error('Twilio needs TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_FROM_NUMBER.');
    }
    this.name = 'twilio';
    this.accountSid = accountSid;
    this.fromNumber = fromNumber;
    this.auth = 'Basic ' + Buffer.from(`${accountSid}:${authToken}`).toString('base64');
    this.base = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(accountSid)}`;
    this.fetch = fetchImpl;
  }

  async request(method, path, form) {
    const res = await this.fetch(this.base + path, {
      method,
      headers: {
        Authorization: this.auth,
        ...(form ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
      },
      body: form ? new URLSearchParams(form).toString() : undefined,
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = body.message || `HTTP ${res.status}`;
      throw new Error(`Twilio refused the request: ${msg}${body.code ? ` (code ${body.code})` : ''}`);
    }
    return body;
  }

  async placeCall({ to, twiml }) {
    const body = await this.request('POST', '/Calls.json', {
      To: to,
      From: this.fromNumber,
      Twiml: twiml,
      Timeout: '30',
    });
    return { providerCallId: body.sid, status: body.status };
  }

  async getStatus(providerCallId) {
    const body = await this.request('GET', `/Calls/${encodeURIComponent(providerCallId)}.json`);
    return { status: body.status, durationSec: body.duration ? Number(body.duration) : undefined };
  }
}
