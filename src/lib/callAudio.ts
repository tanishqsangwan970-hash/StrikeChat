// Web Audio API synthesizer for StrikeChat voice/video call ringtones, ringback, and SFX.
// Works offline with zero external audio files or CDN failures.

let sharedCtx: AudioContext | null = null;
let ringTimer: number | null = null;
let activeMode: 'none' | 'incoming' | 'outgoing' = 'none';

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedCtx) {
    try {
      sharedCtx = new AudioCtx();
    } catch {
      return null;
    }
  }
  if (sharedCtx.state === 'suspended') {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

export function unlockCallAudio() {
  getCtx();
}

export function playSynthTone(
  freq: number,
  startOffset: number,
  duration: number,
  gainPeak = 0.12,
  type: OscillatorType = 'sine'
) {
  playTone(freq, startOffset, duration, gainPeak, type);
}

function playTone(
  freq: number,
  startOffset: number,
  duration: number,
  gainPeak = 0.12,
  type: OscillatorType = 'sine'
) {
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.03);
  } catch {
    // ignore autoplay/audio errors
  }
}

function playIncomingBurst() {
  // Catchy Discord-inspired warm ascending ring burst
  playTone(587.33, 0.0, 0.14, 0.11, 'triangle'); // D5
  playTone(783.99, 0.13, 0.14, 0.11, 'triangle'); // G5
  playTone(987.77, 0.26, 0.18, 0.12, 'triangle'); // B5
  playTone(783.99, 0.44, 0.16, 0.1, 'triangle'); // G5
  playTone(1174.66, 0.6, 0.34, 0.12, 'triangle'); // D6
}

function playOutgoingBurst() {
  // Classic gentle double ringback chime
  playTone(440, 0.0, 0.45, 0.06, 'sine');
  playTone(554.37, 0.0, 0.45, 0.05, 'sine');
}

export function startIncomingRingtone() {
  if (activeMode === 'incoming') return;
  stopCallRinging();
  activeMode = 'incoming';
  playIncomingBurst();
  ringTimer = window.setInterval(() => {
    if (activeMode !== 'incoming') return;
    playIncomingBurst();
  }, 1900);
}

export function startOutgoingRingback() {
  if (activeMode === 'outgoing') return;
  stopCallRinging();
  activeMode = 'outgoing';
  playOutgoingBurst();
  ringTimer = window.setInterval(() => {
    if (activeMode !== 'outgoing') return;
    playOutgoingBurst();
  }, 2400);
}

export function stopCallRinging() {
  activeMode = 'none';
  if (ringTimer !== null) {
    window.clearInterval(ringTimer);
    ringTimer = null;
  }
}

export function playCallConnectedSound() {
  stopCallRinging();
  playTone(523.25, 0.0, 0.12, 0.1, 'sine');
  playTone(659.25, 0.09, 0.12, 0.1, 'sine');
  playTone(783.99, 0.18, 0.22, 0.1, 'sine');
}

export function playCallEndedSound() {
  stopCallRinging();
  playTone(493.88, 0.0, 0.13, 0.09, 'sine');
  playTone(349.23, 0.11, 0.24, 0.09, 'sine');
}

export function playScreenshotSound() {
  playTone(1200, 0.0, 0.04, 0.08, 'square');
  playTone(800, 0.05, 0.06, 0.06, 'triangle');
}
