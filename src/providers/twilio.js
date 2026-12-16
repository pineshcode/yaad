// Twilio Programmable Voice, using the REST API directly (no SDK needed).
// Docs: https://www.twilio.com/docs/voice/api/call-resource
const TRIAL_LIMIT = /trial accounts have limited parameter access|disallowed parameters/i;
const TRIAL_TEMPLATE_URL = 'https://webhooks.twilio.com/v1/Voice/Template/voice_text_to_speech';

export class TwilioProvider {
  constructor({ accountSid, authToken, fromNumber, trial = false, fetchImpl = globalThis.fetch }) {
    if (!accountSid || !authToken || !fromNumber) {
      throw new Error('Twilio needs TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_FROM_NUMBER.');
    }
    this.name = 'twilio';
    this.accountSid = accountSid;
    this.fromNumber = fromNumber;
    this.auth = 'Basic ' + Buffer.from(`${accountSid}:${authToken}`).toString('base64');
    this.base = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(accountSid)}`;
    this.trial = Boolean(trial);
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

  // Twilio trial accounts accept only a few call parameters. We try the full
  // request first (unless YAAD_TWILIO_TRIAL is on), and only when Twilio says a
  // parameter is not allowed on a trial do we try a smaller request. A refused
  // request places no call, so at most one call ever rings.
  callAttempts({ to, twiml }) {
    const plain = twiml.replace(/ voice="[^"]*"/g, '');
    const attempts = [
      { label: 'full', form: { To: to, From: this.fromNumber, Twiml: twiml, Timeout: '30' } },
      { label: 'trial: no timeout', form: { To: to, From: this.fromNumber, Twiml: twiml } },
      { label: 'trial: standard voice', form: { To: to, From: this.fromNumber, Twiml: plain } },
      { label: 'trial: trial number', form: { To: to, Twiml: plain } },
      {
        label: "trial: Twilio's sample message (your text needs an upgraded account)",
        form: { To: to, Url: TRIAL_TEMPLATE_URL },
      },
    ];
    return this.trial ? attempts.slice(1) : attempts;
  }

  async placeCall({ to, twiml }) {
    let lastError;
    for (const { label, form } of this.callAttempts({ to, twiml })) {
      try {
        const body = await this.request('POST', '/Calls.json', form);
        return { providerCallId: body.sid, status: body.status, ...(label === 'full' ? {} : { note: label }) };
      } catch (err) {
        lastError = err;
        if (!TRIAL_LIMIT.test(err.message)) throw err;
      }
    }
    throw lastError;
  }

  async getStatus(providerCallId) {
    const body = await this.request('GET', `/Calls/${encodeURIComponent(providerCallId)}.json`);
    return { status: body.status, durationSec: body.duration ? Number(body.duration) : undefined };
  }
}
