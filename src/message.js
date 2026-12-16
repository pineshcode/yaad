// Builds the exact words a call speaks, and blocks promotional wording so a
// reminder stays a "service" call under India's TCCCPR rules.

export const LANGUAGES = {
  en: { code: 'en-IN', voice: 'Google.en-IN-Wavenet-A', name: 'English' },
  hi: { code: 'hi-IN', voice: 'Google.hi-IN-Wavenet-A', name: 'Hindi' },
  gu: { code: 'gu-IN', voice: 'Google.gu-IN-Wavenet-A', name: 'Gujarati' },
};

const OPENING = {
  en: (from) => (from ? `This is an automated reminder call from ${from}.` : 'This is an automated reminder call.'),
  hi: (from) => (from ? `${from} की ओर से यह एक स्वचालित रिमाइंडर कॉल है।` : 'यह एक स्वचालित रिमाइंडर कॉल है।'),
  gu: (from) => (from ? `${from} તરફથી આ એક સ્વચાલિત રિમાઇન્ડર કૉલ છે.` : 'આ એક સ્વચાલિત રિમાઇન્ડર કૉલ છે.'),
};

const AGAIN = { en: 'Once again.', hi: 'फिर से सुनिए।', gu: 'ફરીથી સાંભળો.' };

// Words that turn a service reminder into a promotional call. Matched case-insensitively.
const PROMO_WORDS = [
  'offer', 'discount', 'sale', '% off', 'cashback', 'cash back', 'coupon', 'promo',
  'free gift', 'limited time', 'hurry', 'deal', 'buy now', 'new batch', 'admission open',
  'ऑफर', 'ऑफ़र', 'छूट', 'डिस्काउंट', 'सेल', 'कैशबैक', 'मुफ्त', 'मुफ़्त',
  'ઓફર', 'ઑફર', 'છૂટ', 'ડિસ્કાઉન્ટ', 'સેલ', 'કેશબેક', 'મફત',
];

export const MAX_MESSAGE_CHARS = 500;

export class GuardError extends Error {
  constructor(message) {
    super(message);
    this.name = 'GuardError';
  }
}

export function checkLanguage(language) {
  if (!LANGUAGES[language]) {
    throw new GuardError(`Language must be one of: ${Object.keys(LANGUAGES).join(', ')} (got "${language}").`);
  }
}

export function findPromoWords(message) {
  const lower = message.toLowerCase();
  return PROMO_WORDS.filter((w) => {
    const word = w.toLowerCase();
    // English words match whole words only, so "deal" doesn't hit "dealer".
    if (/^[a-z% ]+$/.test(word)) {
      const re = new RegExp(`(^|[^a-z])${word.replace(/[%]/g, '\\%')}([^a-z]|$)`, 'i');
      return re.test(lower);
    }
    return lower.includes(word);
  });
}

export function checkMessage(message) {
  if (typeof message !== 'string' || !message.trim()) throw new GuardError('Message is empty.');
  if (message.length > MAX_MESSAGE_CHARS) {
    throw new GuardError(`Message is ${message.length} characters; keep it under ${MAX_MESSAGE_CHARS} (about 30 seconds of speech).`);
  }
  const promo = findPromoWords(message);
  if (promo.length) {
    throw new GuardError(
      `Blocked: the message has promotional wording (${promo.join(', ')}). Reminder calls must stay service-only, so remove offers, discounts or sales talk.`,
    );
  }
}

/** The exact text the call speaks: opening line, message, then the message once more. */
export function buildSpokenText({ message, language, senderName, repeat = true }) {
  checkLanguage(language);
  checkMessage(message);
  const parts = [OPENING[language](senderName?.trim() || ''), message.trim()];
  if (repeat) parts.push(AGAIN[language], message.trim());
  return parts.join(' ');
}

export function escapeXml(text) {
  return text.replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c]);
}

/** TwiML for a one-way spoken call. */
export function buildTwiml({ spokenText, language }) {
  const { code, voice } = LANGUAGES[language];
  return `<?xml version="1.0" encoding="UTF-8"?><Response><Pause length="1"/><Say language="${code}" voice="${voice}">${escapeXml(spokenText)}</Say></Response>`;
}
