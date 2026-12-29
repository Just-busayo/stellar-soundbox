/** Speech rates for SpeechSynthesisUtterance.rate (1 is the browser default). */
export const RATES = {
  slow: { label: 'Slow', rate: 0.75 },
  normal: { label: 'Normal', rate: 1 },
  fast: { label: 'Fast', rate: 1.3 },
};

/** The utterance rate for a choice, falling back to normal. */
export function speechRate(choice) {
  return (Object.hasOwn(RATES, choice) ? RATES[choice] : RATES.normal).rate;
}
