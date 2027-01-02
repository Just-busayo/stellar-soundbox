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
  yo: {
    label: 'Yorùbá',
    paid: (amount, asset) => `Owó ti wọlé. ${amount} ${asset}.`,
    warn: () => 'Ìkìlọ̀. A gba owó àjèjì. Má ṣe fi ọjà sílẹ̀.',
    lost: () => 'Ìsopọ̀ ti já. A kò ní lè sọ ìfitọ́nilétí owó tuntun.',
    restored: () => 'Ìsopọ̀ ti padà bọ̀. A ń tẹ́tí sí owó tó bá wọlé.',
    sample: () => 'Àyẹ̀wò ni èyí. Owó ti wọlé. 25 lumens.',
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
