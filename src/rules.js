// Phone number and calling-hours rules.
import { GuardError } from './message.js';

const E164 = /^\+[1-9]\d{7,14}$/;
export const IST_OFFSET_MIN = 330; // Asia/Kolkata, UTC+05:30, no daylight saving

export function normalizePhone(raw) {
  if (typeof raw !== 'string') throw new GuardError('Phone number is missing.');
  let p = raw.replace(/[\s\-()]/g, '');
  if (/^0\d{10}$/.test(p)) p = '+91' + p.slice(1); // 09876543210
  if (/^[6-9]\d{9}$/.test(p)) p = '+91' + p; // 9876543210
  if (/^91[6-9]\d{9}$/.test(p)) p = '+' + p;
  if (!E164.test(p)) throw new GuardError(`"${raw}" isn't a valid phone number. Use the +91 format, like +919876543210.`);
  return p;
}

export function parseAllowList(text) {
  if (!text) return [];
  return text.split(',').map((s) => s.trim()).filter(Boolean).map(normalizePhone);
}

export function checkAllowed(phone, allowList, providerName) {
  if (allowList.length === 0) {
    if (providerName === 'mock') return; // fake calls may go anywhere
    throw new GuardError('No numbers are allowed yet. Set YAAD_ALLOWED_NUMBERS to your own verified number before real calls.');
  }
  if (!allowList.includes(phone)) {
    throw new GuardError(`${phone} isn't on the allowed list (YAAD_ALLOWED_NUMBERS). Only verified test numbers can be called in this version.`);
  }
}

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Parses "Mon-Sat 09:00-21:00" (IST). "off" disables the window. */
export function parseWindow(text = 'Mon-Sat 09:00-21:00') {
  if (!text || text.trim().toLowerCase() === 'off') return null;
  const m = text.trim().match(/^([A-Za-z]{3})-([A-Za-z]{3})\s+(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})$/);
  if (!m) throw new Error(`Bad YAAD_CALL_WINDOW "${text}". Use the form "Mon-Sat 09:00-21:00" or "off".`);
  const d1 = DAY_NAMES.indexOf(cap(m[1]));
  const d2 = DAY_NAMES.indexOf(cap(m[2]));
  if (d1 < 0 || d2 < 0) throw new Error(`Bad day name in YAAD_CALL_WINDOW "${text}".`);
  const days = new Set();
  for (let d = d1; ; d = (d + 1) % 7) {
    days.add(d);
    if (d === d2) break;
  }
  return { days, startMin: +m[3] * 60 + +m[4], endMin: +m[5] * 60 + +m[6], text };
}
const cap = (s) => s[0].toUpperCase() + s.slice(1).toLowerCase();

function istParts(date) {
  const ist = new Date(date.getTime() + IST_OFFSET_MIN * 60000);
  return { day: ist.getUTCDay(), minutes: ist.getUTCHours() * 60 + ist.getUTCMinutes() };
}

export function inWindow(date, window) {
  if (!window) return true;
  const { day, minutes } = istParts(date);
  return window.days.has(day) && minutes >= window.startMin && minutes < window.endMin;
}

/** Next moment at or after `date` that is inside the window. */
export function nextWindowStart(date, window) {
  if (!window || inWindow(date, window)) return date;
  let t = new Date(Math.ceil(date.getTime() / 60000) * 60000);
  for (let i = 0; i < 8 * 24 * 60; i++) {
    if (inWindow(t, window)) return t;
    t = new Date(t.getTime() + 60000);
  }
  throw new Error('Calling window never opens.');
}

/** Formats a Date as IST, e.g. "Wed 16 Dec 2026, 3:30 PM IST". */
export function formatIst(date) {
  const ist = new Date(date.getTime() + IST_OFFSET_MIN * 60000);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  let h = ist.getUTCHours();
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  const mm = String(ist.getUTCMinutes()).padStart(2, '0');
  return `${DAY_NAMES[ist.getUTCDay()]} ${ist.getUTCDate()} ${months[ist.getUTCMonth()]} ${ist.getUTCFullYear()}, ${h}:${mm} ${ampm} IST`;
}

/** Parses a time; a value with no zone is read as IST. */
export function parseTime(text) {
  if (typeof text !== 'string' || !text.trim()) throw new GuardError('Time is missing.');
  let s = text.trim().replace(' ', 'T');
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(s)) s += '+05:30';
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) {
    throw new GuardError(`Can't read the time "${text}". Use the form 2026-12-17 10:30 (IST) or a full ISO time.`);
  }
  return d;
}
