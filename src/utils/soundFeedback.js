let sharedAudioCtx = null;

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  return sharedAudioCtx;
}

/**
 * Unlocks Web Audio on a user gesture (required by mobile Safari & Chrome).
 */
export async function unlockScanAudio() {
  try {
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      await ctx.resume();
    }
  } catch {
    // Ignore audio unlock failures on restricted devices
  }
}

function playTone(ctx, frequency, startOffset, duration, type = 'sine', gainValue = 0.22) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(frequency, ctx.currentTime + startOffset);

  gain.gain.setValueAtTime(0.001, ctx.currentTime + startOffset);
  gain.gain.exponentialRampToValueAtTime(gainValue, ctx.currentTime + startOffset + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + startOffset + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(ctx.currentTime + startOffset);
  osc.stop(ctx.currentTime + startOffset + duration + 0.02);
}

/**
 * Plays a crisp ascending chime + short vibration for APPROVED entries.
 */
export function playApprovedSound() {
  try {
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate(90);
    }
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume();
    }
    playTone(ctx, 880, 0, 0.11, 'sine', 0.24);
    playTone(ctx, 1318.5, 0.1, 0.18, 'sine', 0.24);
  } catch {
    // Ignore audio playback errors
  }
}

/**
 * Plays a distinct low double-buzz + double vibration for rejected/duplicate scans.
 */
export function playRejectedSound() {
  try {
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate([120, 60, 140]);
    }
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume();
    }
    playTone(ctx, 240, 0, 0.15, 'sawtooth', 0.18);
    playTone(ctx, 180, 0.16, 0.22, 'sawtooth', 0.2);
  } catch {
    // Ignore audio playback errors
  }
}
