// ═══════════════════════════════════════════════════════════════════════════════
// VISUALS — Hydra (hydra-synth 1.4) on a canvas, with its `time` set from outside
// every frame, so every phone runs the same visuals on the shared clock, and a
// phone that drifts in the music drifts in the picture too.
// The code runs inside the synth's own scope (osc, noise, o0, s0, time, speed…),
// nothing is made global, so it does not clash with Strudel on the same page.
// ═══════════════════════════════════════════════════════════════════════════════

let loading = null;
function loadHydra() {
  if (window.Hydra) return Promise.resolve();
  if (!loading) loading = new Promise((ok, fail) => {
    const s = document.createElement('script');
    s.src = new URL('./vendor/hydra-synth-1.4.0/hydra-synth.js', import.meta.url).href;
    s.onload = () => ok(); s.onerror = () => { loading = null; fail(new Error('could not load Hydra')); };
    document.head.appendChild(s);
  });
  return loading;
}

export class Visuals {
  // timeFn() → seconds, the time this canvas should show now
  // varsFn() → { name: number }, extra variables the code can read (see VARS)
  constructor(canvas, { timeFn, varsFn, scale = 1 } = {}) {
    this.canvas = canvas; this.timeFn = timeFn; this.varsFn = varsFn; this.scale = scale;
    this.h = null; this.code = null; this.running = false; this.last = 0;
    this.frame = this.frame.bind(this);
  }

  size() {
    const r = this.canvas.getBoundingClientRect();
    return [Math.max(64, Math.round(r.width * this.scale)), Math.max(64, Math.round(r.height * this.scale))];
  }

  async ready() {
    if (this.h) return this.h;
    await loadHydra();
    const [width, height] = this.size();
    this.canvas.width = width; this.canvas.height = height;
    this.h = new window.Hydra({ canvas: this.canvas, width, height, makeGlobal: false, autoLoop: false, detectAudio: false, enableStreamCapture: false });
    Object.assign(this.h.synth, VARS);
    return this.h;
  }

  // Run a piece of Hydra code. Throws on a syntax or run error.
  async run(code) {
    const h = await this.ready();
    if (code !== this.code) {
      const fn = new Function('synth', 'with (synth) {\n' + code + '\n}');
      fn(h.synth);
      this.code = code;
    }
    if (!this.running) { this.running = true; this.last = performance.now(); requestAnimationFrame(this.frame); }
  }

  stop() {
    this.running = false; this.code = null;
    if (this.h) { try { this.h.synth.hush(); this.h.tick(16); } catch (e) {} }
  }

  frame(now) {
    if (!this.running) return;
    const dt = Math.min(250, Math.max(0, now - this.last)); this.last = now;
    const h = this.h, [w, hgt] = this.size();
    if (w !== h.width || hgt !== h.height) { try { h.setResolution(w, hgt); } catch (e) {} }
    if (this.varsFn) Object.assign(h.synth, this.varsFn());
    const t = this.timeFn ? this.timeFn() : now / 1000;
    // tick() adds dt·speed to time: set it so that it lands on t
    h.synth.time = t - dt * 0.001 * (h.synth.speed || 0);
    try { h.tick(dt); } catch (e) { console.warn('hydra', e); }
    requestAnimationFrame(this.frame);
  }
}

// What the score and the live code give the visuals (every phone its own):
//   phase   this phone's place in its sound, 0–1 (its hand on the ring)
//   ref     phone 1's place, 0–1 (the grey hand)
//   gap     how far this phone is ahead of phone 1, 0–1 around the ring
//   ratio   the score's drift ratio now (1 = no drift); spread the same, across groups
//   ahead   seconds this phone is ahead of phone 1 of group A (drift and spread)
//   level   how loud this phone's part of the score is, 0–1
//   stime   seconds into the score (0 when it is not playing)
//   hit     1 on every live-coded note that reaches this phone, fading to 0
//   cycle   this phone's Strudel cycle (with its drift)
//   group   this phone's group: 0 = A, 1 = B…;  rank  its number in the group (1, 2…)
// phase, ref, gap and ahead follow the score while it plays, else the live code.
export const VARS = { phase: 0, ref: 0, gap: 0, ratio: 1, spread: 1, ahead: 0, level: 0, stime: 0, hit: 0, cycle: 0, group: 0, rank: 1 };

export const DEFAULT_VISUALS = `osc(8, 0.05, 1.2)
  .kaleid(4)
  .rotate(() => time * 0.05)
  .modulate(noise(2, 0.1), 0.2)
  .color(0.9, 0.5, 0.3)
  .out()`;
