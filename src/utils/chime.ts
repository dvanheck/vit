/**
 * Synthesizes a warm, pleasant harmonic chime using the Web Audio API
 * (no external audio assets required; works offline inside the PWA).
 */
export function playTimerChime(variant: 'focus-done' | 'break-done' = 'focus-done'): void {
  if (typeof window === 'undefined') return;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;

  try {
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    // Warm ascending C-major triad when focus completes; gentle two-tone nudge when break ends
    const notes =
      variant === 'focus-done'
        ? [
            { freq: 523.25, delay: 0.0, duration: 0.9, gain: 0.14 }, // C5
            { freq: 659.25, delay: 0.16, duration: 1.0, gain: 0.13 }, // E5
            { freq: 783.99, delay: 0.32, duration: 1.35, gain: 0.14 }, // G5
          ]
        : [
            { freq: 587.33, delay: 0.0, duration: 0.85, gain: 0.13 }, // D5
            { freq: 880.0, delay: 0.18, duration: 1.15, gain: 0.12 }, // A5
          ];

    for (const note of notes) {
      const osc = ctx.createOscillator();
      const overtone = ctx.createOscillator();
      const env = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(note.freq, now + note.delay);

      overtone.type = 'triangle';
      overtone.frequency.setValueAtTime(note.freq * 2, now + note.delay);

      const overtoneGain = ctx.createGain();
      overtoneGain.gain.setValueAtTime(0.08, now + note.delay);

      env.gain.setValueAtTime(0.0001, now + note.delay);
      env.gain.linearRampToValueAtTime(note.gain, now + note.delay + 0.025);
      env.gain.exponentialRampToValueAtTime(0.0001, now + note.delay + note.duration);

      osc.connect(env);
      overtone.connect(overtoneGain);
      overtoneGain.connect(env);
      env.connect(ctx.destination);

      osc.start(now + note.delay);
      overtone.start(now + note.delay);
      osc.stop(now + note.delay + note.duration + 0.05);
      overtone.stop(now + note.delay + note.duration + 0.05);
    }

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 2200);
  } catch {
    // Ignore autoplay/audio-device errors silently
  }
}
