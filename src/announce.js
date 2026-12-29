import { formatAmount } from './stellar.js';

const NAMES = { XLM: 'lumens', USDC: 'U S D C', EURC: 'E U R C' };

export const PHRASES = {
  en: {
    label: 'English',
    paid: (amount, asset) => `Payment received. ${amount} ${asset}.`,
    warn: () => 'Warning. Unknown token received. Do not release goods.',
    lost: () => 'Connection lost. New payments will not be announced.',
    restored: () => 'Connection restored. Listening for payments again.',
    sample: () => 'This is a test. Payment received. 25 lumens.',
  },
  pcm: {
    label: 'Naija Pidgin',
    paid: (amount, asset) => `Money don enter. ${amount} ${asset}.`,
    warn: () => 'Abeg hold on. Dis token no be correct one. No give am goods.',
    lost: () => 'Network don cut. I no go fit tell you if money enter.',
    restored: () => 'Network don come back. I dey listen for payment again.',
    sample: () => 'Na test be dis. Money don enter. 25 lumens.',
  },
};

export function announcement(payment, lang = 'en') {
  const phrases = PHRASES[lang] ?? PHRASES.en;
  if (!payment.trusted) return phrases.warn();
  return phrases.paid(formatAmount(payment.amount), NAMES[payment.code]);
}

/** What to say when the connection is 'lost' or 'restored'. */
export function connectionAnnouncement(event, lang = 'en') {
  return (PHRASES[lang]?.[event] ?? PHRASES.en[event])();
}

/** A sample announcement for checking the volume. It adds no payment. */
export function sampleAnnouncement(lang = 'en') {
  return (PHRASES[lang] ?? PHRASES.en).sample();
}
