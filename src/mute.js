/** Text and pressed state for the mute toggle, so the state is always visible. */
export function muteButton(muted) {
  return muted
    ? { text: 'Voice muted. Tap to unmute', pressed: 'true' }
    : { text: 'Voice on. Tap to mute', pressed: 'false' };
}
