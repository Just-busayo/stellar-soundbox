/** Time of a payment, with the date added when it was not made today (local time). */
export function formatWhen(at, now = new Date(), locale = undefined) {
  const date = new Date(at);
  if (date.toDateString() === now.toDateString()) return date.toLocaleTimeString(locale);
  return date.toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'medium' });
}
