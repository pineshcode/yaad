import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSpokenText, buildTwiml, findPromoWords, GuardError } from '../src/message.js';

test('adds the automated-call opening and repeats the message', () => {
  const t = buildSpokenText({ message: 'Your GST return is due on 20 December.', language: 'en' });
  assert.equal(t, 'This is an automated reminder call. Your GST return is due on 20 December. Once again. Your GST return is due on 20 December.');
});

test('names the sender in Hindi and Gujarati openings', () => {
  assert.match(buildSpokenText({ message: 'कल सुबह 10 बजे अपॉइंटमेंट है।', language: 'hi', senderName: 'Shah Clinic' }), /^Shah Clinic की ओर से यह एक स्वचालित रिमाइंडर कॉल है।/);
  assert.match(buildSpokenText({ message: 'કાલે સવારે 10 વાગ્યે ફી ભરવાની છે.', language: 'gu', senderName: 'Patel Classes' }), /^Patel Classes તરફથી/);
});

test('blocks promotional wording in all three languages', () => {
  for (const [message, language] of [
    ['Get 20% discount on your next visit', 'en'],
    ['Special offer for you today', 'en'],
    ['आज ऑफर है', 'hi'],
    ['નવી ઓફર આવી છે', 'gu'],
  ]) {
    assert.throws(() => buildSpokenText({ message, language }), GuardError, message);
  }
});

test('does not flag words that only contain a promo word', () => {
  assert.deepEqual(findPromoWords('Please bring the dealer invoice and the wholesale bill'), []);
});

test('rejects empty, too long and unknown-language messages', () => {
  assert.throws(() => buildSpokenText({ message: '  ', language: 'en' }), GuardError);
  assert.throws(() => buildSpokenText({ message: 'x'.repeat(501), language: 'en' }), GuardError);
  assert.throws(() => buildSpokenText({ message: 'hello', language: 'ta' }), GuardError);
});

test('TwiML uses the Indian voice and escapes XML', () => {
  const x = buildTwiml({ spokenText: 'Fees < 500 & "due"', language: 'gu' });
  assert.match(x, /<Say language="gu-IN" voice="Google.gu-IN-Wavenet-A">Fees &lt; 500 &amp; &quot;due&quot;<\/Say>/);
});
