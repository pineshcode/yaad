import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeService } from './helpers.js';
import { GuardError } from '../src/message.js';
import { TwilioProvider } from '../src/providers/twilio.js';
import { ExotelProvider } from '../src/providers/exotel.js';

test('call_now places a call through the mock provider', async () => {
  const { service, provider } = makeService();
  const call = await service.callNow({ phone: '9876543210', message: 'Your appointment is tomorrow at 10 AM.', language: 'en' });
  assert.equal(call.status, 'placed');
  assert.equal(call.to, '+919876543210');
  assert.equal(provider.placed.length, 1);
  assert.match(provider.placed[0].twiml, /automated reminder call/);
  const [listed] = await service.list();
  assert.equal(listed.status, 'completed');
});

test('real providers refuse every number until an allow list is set', async () => {
  const provider = new TwilioProvider({ accountSid: 'ACtest', authToken: 'x', fromNumber: '+15005550006', fetchImpl: async () => assert.fail('must not call Twilio') });
  const { service } = makeService({ provider });
  await assert.rejects(service.callNow({ phone: '+919876543210', message: 'Hi', language: 'en' }), /No numbers are allowed yet/);
});

test('allow list blocks other numbers', async () => {
  const { service } = makeService({ allowedNumbers: '+919876543210' });
  await assert.rejects(service.callNow({ phone: '+919999999999', message: 'Hi', language: 'en' }), /isn't on the allowed list/);
  const ok = await service.callNow({ phone: '9876543210', message: 'Hi', language: 'en' });
  assert.equal(ok.status, 'placed');
});

test('call_now refuses outside calling hours', async () => {
  const { service } = makeService({ now: new Date('2026-12-16T17:00:00Z') }); // 10:30 PM IST
  await assert.rejects(service.callNow({ phone: '9876543210', message: 'Hi', language: 'en' }), /outside calling hours.*Thu 17 Dec 2026, 9:00 AM IST/);
});

test('scheduled calls go out when due, and not before', async () => {
  const { service, provider, setNow } = makeService();
  const call = service.schedule({ phone: '9876543210', message: 'GST due Friday.', language: 'hi', at: '2026-12-16 16:00' });
  assert.equal(call.status, 'scheduled');
  await service.tick();
  assert.equal(provider.placed.length, 0);
  setNow(new Date('2026-12-16T10:31:00Z')); // 4:01 PM IST
  await service.tick();
  assert.equal(provider.placed.length, 1);
  assert.match(provider.placed[0].twiml, /hi-IN/);
});

test('scheduling outside hours or in the past is refused', () => {
  const { service } = makeService();
  assert.throws(() => service.schedule({ phone: '9876543210', message: 'Hi', language: 'en', at: '2026-12-20 11:00' }), /outside calling hours/); // Sunday
  assert.throws(() => service.schedule({ phone: '9876543210', message: 'Hi', language: 'en', at: '2026-12-15 11:00' }), /in the past/);
});

test('an unanswered call is retried once, then marked unanswered', async () => {
  const { service, provider, setNow } = makeService();
  await service.callNow({ phone: '+919876500000', message: 'Hi', language: 'en' }); // mock never answers *0000
  await service.tick(); // sees no-answer, schedules retry in 10 minutes
  let [c] = await service.list();
  assert.equal(c.status, 'scheduled');
  setNow(new Date('2026-12-16T10:11:00Z'));
  await service.tick();
  assert.equal(provider.placed.length, 2);
  await service.tick();
  [c] = await service.list();
  assert.equal(c.status, 'unanswered');
  assert.equal(c.attempts, 2);
});

test('cancel works only on scheduled calls', async () => {
  const { service } = makeService();
  const s = service.schedule({ phone: '9876543210', message: 'Hi', language: 'en', at: '2026-12-17 10:00' });
  assert.equal(service.cancel(s.id).status, 'cancelled');
  assert.throws(() => service.cancel(s.id), GuardError);
});

test('a provider error marks the call failed without throwing', async () => {
  const { service } = makeService({ provider: new ExotelProvider(), allowedNumbers: '9876543210' });
  const call = await service.callNow({ phone: '9876543210', message: 'Hi', language: 'en' });
  assert.equal(call.status, 'failed');
  assert.match(call.error, /Exotel calling is not built yet/);
});

test('Twilio provider sends the right request', async () => {
  const seen = [];
  const fetchImpl = async (url, init) => {
    seen.push({ url, init });
    if (init.method === 'POST') return new Response(JSON.stringify({ sid: 'CA123', status: 'queued' }), { status: 201 });
    return new Response(JSON.stringify({ sid: 'CA123', status: 'completed', duration: '27' }), { status: 200 });
  };
  const provider = new TwilioProvider({ accountSid: 'ACabc', authToken: 'tok', fromNumber: '+15005550006', fetchImpl });
  const { service } = makeService({ provider, allowedNumbers: '+919876543210' });
  const call = await service.callNow({ phone: '9876543210', message: 'Fees due Monday.', language: 'gu' });
  assert.equal(call.providerCallId, 'CA123');
  assert.equal(seen[0].url, 'https://api.twilio.com/2010-04-01/Accounts/ACabc/Calls.json');
  assert.equal(seen[0].init.headers.Authorization, 'Basic ' + Buffer.from('ACabc:tok').toString('base64'));
  const form = new URLSearchParams(seen[0].init.body);
  assert.equal(form.get('To'), '+919876543210');
  assert.equal(form.get('From'), '+15005550006');
  assert.match(form.get('Twiml'), /gu-IN-Wavenet-A/);
  const [c] = await service.list();
  assert.equal(c.status, 'completed');
  assert.equal(c.durationSec, 27);
});

test('Twilio errors come back as a readable failure', async () => {
  const fetchImpl = async () => new Response(JSON.stringify({ code: 21219, message: 'The number is unverified.' }), { status: 400 });
  const provider = new TwilioProvider({ accountSid: 'ACabc', authToken: 'tok', fromNumber: '+15005550006', fetchImpl });
  const { service } = makeService({ provider, allowedNumbers: '+919876543210' });
  const call = await service.callNow({ phone: '9876543210', message: 'Hi', language: 'en' });
  assert.equal(call.status, 'failed');
  assert.match(call.error, /unverified.*21219/);
});

test('Twilio trial refusal falls back to a smaller request, ringing once', async () => {
  const forms = [];
  const fetchImpl = async (url, init) => {
    if (init.method !== 'POST') return new Response(JSON.stringify({ status: 'ringing' }), { status: 200 });
    const form = new URLSearchParams(init.body);
    forms.push(form);
    if (form.has('Timeout') || form.has('From')) {
      return new Response(JSON.stringify({ code: 21212, message: 'Invalid or disallowed parameters provided - trial accounts have limited parameter access, upgrade your account to unlock full functionality' }), { status: 400 });
    }
    return new Response(JSON.stringify({ sid: 'CAtrial', status: 'queued' }), { status: 201 });
  };
  const provider = new TwilioProvider({ accountSid: 'ACabc', authToken: 'tok', fromNumber: '+15005550006', fetchImpl });
  const { service } = makeService({ provider, allowedNumbers: '+919876543210' });
  const call = await service.callNow({ phone: '9876543210', message: 'Fees due Monday.', language: 'hi' });
  assert.equal(call.status, 'placed');
  assert.equal(call.providerCallId, 'CAtrial');
  assert.equal(call.note, 'trial: trial number');
  const ok = forms.at(-1);
  assert.equal(ok.get('To'), '+919876543210');
  assert.match(ok.get('Twiml'), /language="hi-IN"/);
  assert.doesNotMatch(ok.get('Twiml'), /voice=/);
  assert.equal(forms.length, 4);
});

test('Twilio trial mode skips the timeout and other errors do not retry', async () => {
  const forms = [];
  const fetchImpl = async (url, init) => {
    forms.push(new URLSearchParams(init.body));
    return new Response(JSON.stringify({ code: 21219, message: 'The number is unverified.' }), { status: 400 });
  };
  const provider = new TwilioProvider({ accountSid: 'ACabc', authToken: 'tok', fromNumber: '+15005550006', trial: true, fetchImpl });
  await assert.rejects(provider.placeCall({ to: '+919876543210', twiml: '<Response/>' }), /unverified/);
  assert.equal(forms.length, 1);
  assert.equal(forms[0].has('Timeout'), false);
});

test('YAAD_TWILIO_TRIAL turns on trial mode', async () => {
  const { createProvider } = await import('../src/providers/index.js');
  const p = createProvider({ YAAD_PROVIDER: 'twilio', TWILIO_ACCOUNT_SID: 'ACx', TWILIO_AUTH_TOKEN: 't', TWILIO_FROM_NUMBER: '+1', YAAD_TWILIO_TRIAL: 'true' });
  assert.equal(p.trial, true);
});
