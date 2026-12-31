/** Warning shown when this browser has no speech synthesis. Payments are
 * still listed either way, so the warning says so instead of implying the
 * whole soundbox is broken. Returns an empty string when speech works. */
export function speechWarning(supported) {
  return supported
    ? ''
    : 'This browser cannot speak, so payments will not be read aloud. ' +
        'They will still be listed below. Try a browser with speech synthesis for voice alerts.';
}
