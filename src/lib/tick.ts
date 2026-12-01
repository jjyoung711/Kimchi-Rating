/** A tiny "tick" sound and haptic tap, like a ruler or picker wheel clicking past a mark. */
let ctx: AudioContext | null = null;
let last = 0;

/** Call from a touch or pointer handler so the browser allows sound. */
export function primeTick() {
  try {
    if (!ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AC) ctx = new AC();
    }
    if (ctx && ctx.state === 'suspended') void ctx.resume();
  } catch {
    /* no sound available */
  }
}

export function tick() {
  const now = performance.now();
  if (now - last < 28) return;
  last = now;
  try {
    navigator.vibrate?.(4);
  } catch {
    /* no haptics */
  }
  if (!ctx || ctx.state !== 'running') return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'square';
  osc.frequency.setValueAtTime(2200, t);
  osc.frequency.exponentialRampToValueAtTime(900, t + 0.018);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.06, t + 0.002);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.025);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.03);
}
