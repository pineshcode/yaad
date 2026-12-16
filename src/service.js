// The calling logic every tool goes through: checks, placing, scheduling, retries.
import { randomUUID } from 'node:crypto';
import { buildSpokenText, buildTwiml, checkLanguage, GuardError } from './message.js';
import { checkAllowed, formatIst, inWindow, nextWindowStart, normalizePhone, parseAllowList, parseTime, parseWindow } from './rules.js';

const DONE = new Set(['completed', 'canceled', 'cancelled']);
const UNANSWERED = new Set(['no-answer', 'busy', 'failed']);
export const RETRY_AFTER_MIN = 10;
export const MAX_SCHEDULE_DAYS = 60;

export class CallService {
  constructor({ provider, store, allowedNumbers = '', callWindow, senderName = '', now = () => new Date() }) {
    this.provider = provider;
    this.store = store;
    this.allowList = parseAllowList(allowedNumbers);
    this.window = parseWindow(callWindow);
    this.senderName = senderName;
    this.now = now;
  }

  prepare({ phone, message, language, senderName }) {
    checkLanguage(language);
    const to = normalizePhone(phone);
    checkAllowed(to, this.allowList, this.provider.name);
    const spokenText = buildSpokenText({ message, language, senderName: senderName ?? this.senderName });
    return { to, spokenText };
  }

  preview({ message, language, senderName }) {
    checkLanguage(language);
    return buildSpokenText({ message, language, senderName: senderName ?? this.senderName });
  }

  async callNow({ phone, message, language, senderName }) {
    const { to, spokenText } = this.prepare({ phone, message, language, senderName });
    const now = this.now();
    if (!inWindow(now, this.window)) {
      throw new GuardError(
        `It's outside calling hours (${this.window.text} IST). Schedule it instead; the next allowed time is ${formatIst(nextWindowStart(now, this.window))}.`,
      );
    }
    const call = this.store.add(this.newCall({ to, message, language, spokenText, dueAt: now }));
    return this.place(call);
  }

  schedule({ phone, message, language, at, senderName }) {
    const { to, spokenText } = this.prepare({ phone, message, language, senderName });
    const when = parseTime(at);
    const now = this.now();
    if (when.getTime() < now.getTime() - 60000) throw new GuardError(`${formatIst(when)} is in the past.`);
    if (when.getTime() > now.getTime() + MAX_SCHEDULE_DAYS * 86400000) {
      throw new GuardError(`Calls can be scheduled up to ${MAX_SCHEDULE_DAYS} days ahead.`);
    }
    if (!inWindow(when, this.window)) {
      throw new GuardError(
        `${formatIst(when)} is outside calling hours (${this.window.text} IST). The next allowed time is ${formatIst(nextWindowStart(when, this.window))}.`,
      );
    }
    return this.store.add(this.newCall({ to, message, language, spokenText, dueAt: when }));
  }

  cancel(id) {
    const call = this.store.get(id);
    if (!call) throw new GuardError(`No call with id ${id}.`);
    if (call.status !== 'scheduled') throw new GuardError(`Call ${id} is already ${call.status}, so it can't be cancelled.`);
    return this.store.update(id, { status: 'cancelled' });
  }

  newCall({ to, message, language, spokenText, dueAt }) {
    const ts = this.now().toISOString();
    return {
      id: randomUUID().slice(0, 8),
      to,
      language,
      message,
      spokenText,
      dueAt: dueAt.toISOString(),
      status: 'scheduled',
      attempts: 0,
      provider: this.provider.name,
      createdAt: ts,
      updatedAt: ts,
    };
  }

  async place(call) {
    try {
      const twiml = buildTwiml({ spokenText: call.spokenText, language: call.language });
      const res = await this.provider.placeCall({ to: call.to, twiml });
      return this.store.update(call.id, {
        status: 'placed',
        attempts: call.attempts + 1,
        providerCallId: res.providerCallId,
        providerStatus: res.status,
        placedAt: this.now().toISOString(),
        ...(res.note ? { note: res.note } : {}),
      });
    } catch (err) {
      return this.store.update(call.id, { status: 'failed', attempts: call.attempts + 1, error: err.message });
    }
  }

  /** Asks the provider how placed calls went; schedules one retry for unanswered ones. */
  async refresh() {
    for (const call of this.store.list()) {
      if (call.status !== 'placed' || !call.providerCallId) continue;
      let st;
      try {
        st = await this.provider.getStatus(call.providerCallId);
      } catch (err) {
        this.store.update(call.id, { error: err.message });
        continue;
      }
      if (DONE.has(st.status)) {
        this.store.update(call.id, { status: 'completed', providerStatus: st.status, durationSec: st.durationSec });
      } else if (UNANSWERED.has(st.status)) {
        if (call.attempts < 2) {
          const retryAt = nextWindowStart(new Date(this.now().getTime() + RETRY_AFTER_MIN * 60000), this.window);
          this.store.update(call.id, { status: 'scheduled', providerStatus: st.status, dueAt: retryAt.toISOString() });
        } else {
          this.store.update(call.id, { status: 'unanswered', providerStatus: st.status });
        }
      } else {
        this.store.update(call.id, { providerStatus: st.status });
      }
    }
  }

  /** Places every scheduled call that is due and inside calling hours. Run it every minute. */
  async tick() {
    await this.refresh();
    const now = this.now();
    const placed = [];
    for (const call of this.store.list()) {
      if (call.status !== 'scheduled' || new Date(call.dueAt) > now) continue;
      if (!inWindow(now, this.window)) {
        this.store.update(call.id, { dueAt: nextWindowStart(now, this.window).toISOString() });
        continue;
      }
      placed.push(await this.place(call));
    }
    return placed;
  }

  async list({ status = 'all', limit = 20 } = {}) {
    await this.refresh();
    let calls = this.store.list().sort((a, b) => b.dueAt.localeCompare(a.dueAt));
    if (status !== 'all') calls = calls.filter((c) => c.status === status);
    return calls.slice(0, limit);
  }
}

export function describe(call) {
  const when = formatIst(new Date(call.dueAt));
  const bits = [`[${call.id}] ${call.to} · ${call.language} · ${call.status}`];
  if (call.status === 'scheduled') bits.push(`due ${when}`);
  else bits.push(`for ${when}`);
  if (call.attempts) bits.push(`attempts ${call.attempts}`);
  if (call.providerStatus) bits.push(`provider says ${call.providerStatus}`);
  if (call.durationSec) bits.push(`${call.durationSec}s`);
  if (call.note) bits.push(`note: ${call.note}`);
  if (call.error) bits.push(`error: ${call.error}`);
  bits.push(`message: "${call.message}"`);
  return bits.join(' · ');
}
