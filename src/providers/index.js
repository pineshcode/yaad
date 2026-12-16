import { MockProvider } from './mock.js';
import { TwilioProvider } from './twilio.js';
import { ExotelProvider } from './exotel.js';

export function createProvider(env = process.env) {
  const name = (env.YAAD_PROVIDER || 'mock').toLowerCase();
  if (name === 'mock') return new MockProvider();
  if (name === 'twilio') {
    return new TwilioProvider({
      accountSid: env.TWILIO_ACCOUNT_SID,
      authToken: env.TWILIO_AUTH_TOKEN,
      fromNumber: env.TWILIO_FROM_NUMBER,
      trial: /^(1|true|yes|on)$/i.test(env.YAAD_TWILIO_TRIAL || ''),
    });
  }
  if (name === 'exotel') return new ExotelProvider();
  throw new Error(`Unknown YAAD_PROVIDER "${name}". Use mock, twilio or exotel.`);
}

export { MockProvider, TwilioProvider, ExotelProvider };
