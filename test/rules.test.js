import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatIst, inWindow, nextWindowStart, normalizePhone, parseTime, parseWindow } from '../src/rules.js';
import { GuardError } from '../src/message.js';

test('normalises Indian numbers to +91', () => {
  for (const raw of ['9876543210', '09876543210', '919876543210', '+91 98765 43210', '+91-98765-43210']) {
    assert.equal(normalizePhone(raw), '+919876543210', raw);
  }
  assert.equal(normalizePhone('+14155550100'), '+14155550100');
  assert.throws(() => normalizePhone('12345'), GuardError);
});

test('calling window is Mon-Sat 9 AM to 9 PM IST', () => {
  const w = parseWindow('Mon-Sat 09:00-21:00');
  assert.equal(inWindow(new Date('2026-12-16T03:30:00Z'), w), true); // Wed 9:00 AM IST
  assert.equal(inWindow(new Date('2026-12-16T03:29:00Z'), w), false); // Wed 8:59 AM IST
  assert.equal(inWindow(new Date('2026-12-16T15:30:00Z'), w), false); // Wed 9:00 PM IST
  assert.equal(inWindow(new Date('2026-12-20T06:00:00Z'), w), false); // Sunday
  assert.equal(parseWindow('off'), null);
});

test('next window start skips the night and Sunday', () => {
  const w = parseWindow('Mon-Sat 09:00-21:00');
  const satNight = new Date('2026-12-19T16:00:00Z'); // Sat 9:30 PM IST
  assert.equal(formatIst(nextWindowStart(satNight, w)), 'Mon 21 Dec 2026, 9:00 AM IST');
});

test('times without a zone are read as IST', () => {
  assert.equal(parseTime('2026-12-17 10:30').toISOString(), '2026-12-17T05:00:00.000Z');
  assert.equal(parseTime('2026-12-17T10:30:00Z').toISOString(), '2026-12-17T10:30:00.000Z');
  assert.throws(() => parseTime('tomorrow morning'), GuardError);
});
