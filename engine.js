// ═══════════════════════════════════════════════════════════════════════════════
// ENGINE — Strudel on every device, routed by orbit.
//
// The conductor sends the code once, with a cycle to switch on. Every device
// (the laptop and each phone) evaluates the same code with Strudel, works out
// "which cycle is it now" from the shared clock, asks the pattern for the
// notes just ahead, keeps the ones that belong to it, and plays them through
// Strudel's own audio engine (superdough) at an exact AudioContext time.
//
//   no .orbit   → the laptop
//   .orbit(n)   → the phones of group n (1 → A, 2 → B…)
//
// Strudel's randomness is seeded by the cycle, so the same code at the same
// cycle gives the same notes everywhere. Drift (as in Phase Study) gives phone
// k of a group its own cycle count, running (k − 1)·(ratio − 1) faster.
// ═══════════════════════════════════════════════════════════════════════════════

import * as SD from './vendor/strudel-web-1.3.0/index.mjs';

// groupForOrbit() comes from net.js, loaded before this module as a classic script
const { groupForOrbit } = globalThis;

export const DEFAULT_SAMPLES = 'github:tidalcycles/dirt-samples';
const LOOKAHEAD_MS = 300; // how far ahead notes are handed to the audio engine
const TICK_MS      = 50;

// ── Strudel setup ─────────────────────────────────────────────────────────────
let repl = null, evalError = null, booting = null;

// Load Strudel and its default sounds. Creates the AudioContext (suspended
// until resumeAudio() is called from a tap or click).
export function initEngine({ samples = DEFAULT_SAMPLES } = {}) {
  if (!booting) booting = (async () => {
    repl = await SD.initStrudel({
      prebake: () => samples ? SD.samples(samples).catch(e => console.warn('samples:', e)) : null,
      onEvalError: e => { evalError = e; },
    });
    try { await SD.initAudio(); } catch (e) { console.warn('initAudio:', e); }
    return repl;
  })();
  return booting;
}

export const audioContext = () => SD.getAudioContext();

// Inside a user gesture: browsers only start audio after one
export async function resumeAudio() {
  const ctx = SD.getAudioContext();
  await ctx.resume();
  const unlock = ctx.createBufferSource(); // primes the output on iOS
  unlock.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
  unlock.connect(ctx.destination); unlock.start();
  return ctx;
}

// The master gain every Strudel sound goes through
export const masterNode = () => SD.getSuperdoughAudioController().output.destinationGain;

export function setVolume(v) {
  const ctx = SD.getAudioContext();
  masterNode().gain.setTargetAtTime(v, ctx.currentTime, 0.02);
}

// Evaluate Strudel code into a pattern, without starting Strudel's own
// scheduler. One at a time: evaluation uses Strudel's global state.
let chain = Promise.resolve();
export function compile(code, cps) {
  const run = async () => {
    await initEngine();
    evalError = null;
    if (cps) repl.setCps(cps);                 // so .cpm() and friends see the right tempo
    const pattern = await repl.evaluate(code, false);
    const err = evalError || (pattern ? null : new Error('no pattern'));
    return { pattern: err ? null : pattern, error: err ? String(err.message || err) : null, cps: repl.scheduler.cps };
  };
  return (chain = chain.then(run, run));
}

// ── Time ──────────────────────────────────────────────────────────────────────
// tempo: [{ t, c, cps }]: from shared time t (ms), cycle c runs at cps.
const tempoSeg = (tempo, t) => { let s = tempo[0]; for (const x of tempo) if (x.t <= t) s = x; return s; };
export const cycleAt = (tempo, t) => { const s = tempoSeg(tempo, t); return s.c + (t - s.t) / 1000 * s.cps; };
export const cpsAt = (tempo, t) => tempoSeg(tempo, t).cps;
export function timeAtCycle(tempo, c) {
  let s = tempo[0];
  for (const x of tempo) if (x.c <= c) s = x;
  return s.t + (c - s.c) / s.cps * 1000;
}

// Drift of one group, in the cycle domain: from cycle c0 to c1 the ratio
// glides from r0 to r1, and p0 is the extra cycles a phone-step has gained by c0.
// Phone k of the group is at  cycle + (k − 1) · driftExtra(d, cycle).
// d.prev is the segment before, still in force until c0 (so a change sent
// ahead of time happens exactly on its cycle, not when the message arrives).
export function driftExtra(d, c) {
  if (!d) return 0;
  const { c0, c1, r0, r1, p0 } = d, span = c1 - c0;
  if (c < c0 && d.prev) return driftExtra(d.prev, c);
  if (c <= c0) return p0 + (r0 - 1) * (c - c0);
  if (c < c1 && span > 0) { const x = c - c0; return p0 + (r0 - 1) * x + (r1 - r0) * x * x / (2 * span); }
  const e1 = p0 + (r0 - 1) * span + (r1 - r0) * span / 2;
  return e1 + (r1 - 1) * (c - c1);
}
export const driftRatioAt = (d, c) => !d ? 1 : c < d.c0 && d.prev ? driftRatioAt(d.prev, c)
  : c <= d.c0 ? d.r0 : c >= d.c1 ? d.r1
  : d.r0 + (d.r1 - d.r0) * (c - d.c0) / (d.c1 - d.c0);

// Shared time (ms) → AudioContext time (s) at which that moment is *heard*.
export function ctxTimeFor(tShared, offsetMs = 0, trimMs = 0) {
  const ctx = SD.getAudioContext();
  const ts = ctx.getOutputTimestamp ? ctx.getOutputTimestamp() : null;
  let ctxT, perfT, outLat = 0;
  // Some browsers (older Safari especially) report bogus output timestamps;
  // only trust them when they agree with the live clocks to within 0.5 s.
  const sane = ts && ts.contextTime > 0 && ts.performanceTime > 0 &&
    Math.abs(ts.performanceTime - performance.now()) < 500 &&
    Math.abs(ts.contextTime - ctx.currentTime) < 0.5;
  if (sane) {
    ctxT = ts.contextTime; perfT = ts.performanceTime;       // already includes output latency
  } else {
    ctxT = ctx.currentTime; perfT = performance.now();
    outLat = ctx.outputLatency || ctx.baseLatency || 0;
  }
  const localPerf = tShared - offsetMs - performance.timeOrigin;
  return ctxT + (localPerf - perfT) / 1000 - outLat - trimMs / 1000;
}

// ── Looking into a pattern ────────────────────────────────────────────────────
const soundName = v => v && v.s ? (v.bank ? `${v.bank}_${v.s}` : String(v.s)) : null;

// What a pattern does over the next few cycles: which orbits it uses, and
// which sounds aren't loaded.
export function scanPattern(pattern, c0, cycles = 8) {
  const orbits = new Set(), unknown = new Set();
  let haps = [];
  try { haps = pattern.queryArc(c0, c0 + cycles); } catch (e) { return { orbits, unknown, error: String(e.message || e) }; }
  for (const h of haps) {
    const v = h.value;
    if (!v || typeof v !== 'object') continue;
    orbits.add(v.orbit == null ? null : Number(v.orbit));
    const n = soundName(v);
    if (n && !SD.getSound(n)) unknown.add(n);
  }
  return { orbits, unknown, error: null };
}

// Fetch the sample files a pattern will need soon
const preloaded = new Set();
export function preload(pattern, c0, cycles = 2, accept = () => true) {
  let haps = [];
  try { haps = pattern.queryArc(c0, c0 + cycles); } catch (e) { return Promise.resolve(); }
  const jobs = [];
  for (const h of haps) {
    const v = h.value;
    if (!v || typeof v !== 'object' || !accept(v)) continue;
    const n = soundName(v), snd = n && SD.getSound(n);
    if (!snd || !snd.data || snd.data.type !== 'sample') continue;
    const key = `${n}:${v.n || 0}`;
    if (preloaded.has(key)) continue;
    preloaded.add(key);
    jobs.push(SD.getSampleBuffer(v, snd.data.samples).catch(() => preloaded.delete(key)));
  }
  return Promise.all(jobs);
}

// Solve f(t) = y for t in [a, b], f increasing
function invert(f, a, b, y) {
  let lo = a, hi = b;
  for (let i = 0; i < 32; i++) { const m = (lo + hi) / 2; if (f(m) < y) lo = m; else hi = m; }
  return (lo + hi) / 2;
}

function hash32(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}

// ═══════════════════════════════════════════════════════════════════════════════
// PLAYER — one per device
// ═══════════════════════════════════════════════════════════════════════════════
// role: { laptop: true, monitor: bool }   or   { group: 'A', rank: 1 }
export class Player {
  constructor({ sharedNow, offset = () => 0, trim = () => 0, onNote, onCompiled, onError }) {
    Object.assign(this, { sharedNow, offset, trim, onNote, onCompiled, onError });
    this.S = null;
    this.role = null;
    this.programs = new Map(); // ver → { ver, from, pattern, error }
    this.lastT = null;
    this.lastPreload = 0;
    this.late = 0;
    this.errors = new Set();
    this.timer = setInterval(() => this.tick(), TICK_MS);
  }

  setRole(role) {
    if (JSON.stringify(role) !== JSON.stringify(this.role)) this.lastPreload = 0;
    this.role = role;
  }

  // A new state from the conductor: compile any program we haven't yet
  setState(S) {
    const prev = this.S;
    this.S = S;
    if (!prev || prev.startAt !== S.startAt || prev.playing !== S.playing) this.lastT = null;
    for (const p of S.programs || []) {
      if (this.programs.has(p.ver)) continue;
      this.programs.set(p.ver, { ver: p.ver, from: p.from, pattern: null, error: null, pending: true });
      compile(p.code, cpsAt(S.tempo, timeAtCycle(S.tempo, p.from))).then(r => {
        const e = this.programs.get(p.ver);
        if (!e) return;
        Object.assign(e, { pattern: r.pattern, error: r.error, pending: false });
        if (r.pattern) preload(r.pattern, Math.max(0, p.from), 2, v => this.wants(v));
        this.onCompiled && this.onCompiled(p.ver, r.error);
      });
    }
    // Forget programs that have been replaced
    const keep = new Set((S.programs || []).map(p => p.ver));
    for (const v of this.programs.keys()) if (!keep.has(v)) this.programs.delete(v);
  }

  // The conductor already evaluated this one: no need to do it twice
  addCompiled(ver, from, pattern) {
    this.programs.set(ver, { ver, from, pattern, error: null, pending: false });
  }

  // The newest program that's ready and in force at base cycle c
  programAt(c) {
    let best = null;
    for (const p of this.programs.values())
      if (p.pattern && p.from <= c + 1e-9 && (!best || p.from > best.from || (p.from === best.from && p.ver > best.ver))) best = p;
    return best;
  }

  // This device's cycle at shared time t
  cycleFn() {
    const S = this.S, r = this.role;
    if (!r || r.laptop || !S.drift || r.rank <= 1) return t => cycleAt(S.tempo, t);
    const d = S.drift[r.group], k = r.rank - 1;
    return t => { const c = cycleAt(S.tempo, t); return c + k * driftExtra(d, c); };
  }

  // Is a note (its value) for this device? (ignores scatter, which needs its onset)
  wants(v) {
    const S = this.S, r = this.role;
    if (!S || !r) return false;
    const g = v.orbit == null ? null : groupForOrbit(v.orbit, S.groups);
    if (r.laptop) return v.orbit == null || (r.monitor && !!g);
    return g === r.group && !(S.muted || []).includes(g);
  }

  accepts(hap) {
    const v = hap.value, S = this.S, r = this.role;
    if (!this.wants(v)) return false;
    if (r.laptop || S.mode !== 'scatter') return true;
    const n = (S.sizes && S.sizes[r.group]) || 1;
    const key = `${hap.whole.begin.valueOf()}|${v.s}|${v.note ?? v.n ?? ''}`;
    return hash32(key) % n + 1 === r.rank;
  }

  tick() {
    const S = this.S;
    if (!S || !S.playing || !this.role || !S.tempo) { this.lastT = null; return; }
    const ctx = SD.getAudioContext();
    if (ctx.state !== 'running') { this.lastT = null; return; }
    const now = this.sharedNow();
    const tB = Math.min(now + LOOKAHEAD_MS, S.stopAt || Infinity);
    // Whatever is already too late to schedule is skipped, not played late
    const tA = Math.max(this.lastT == null ? now + 60 : this.lastT, now + 15, S.startAt);
    this.lastT = Math.max(tB, this.lastT || 0);
    if (!(tB > tA)) return;

    // Split the window where the tempo or the program changes
    const cuts = [tA, tB];
    for (const s of S.tempo) if (s.t > tA && s.t < tB) cuts.push(s.t);
    for (const p of this.programs.values()) cuts.push(timeAtCycle(S.tempo, p.from));
    // …and where a drift glide starts or ends (an Align jumps there)
    if (this.role.group && S.drift && S.drift[this.role.group]) {
      const d = S.drift[this.role.group];
      cuts.push(timeAtCycle(S.tempo, d.c0), timeAtCycle(S.tempo, d.c1));
    }
    for (let i = cuts.length - 1; i >= 2; i--) if (!(cuts[i] > tA && cuts[i] < tB)) cuts.splice(i, 1);
    cuts.sort((a, b) => a - b);
    for (let i = 0; i + 1 < cuts.length; i++) if (cuts[i + 1] > cuts[i]) this.window(cuts[i], cuts[i + 1]);

    // Fetch the samples of the next few cycles
    if (now - this.lastPreload > 2000) {
      this.lastPreload = now;
      const c = cycleAt(S.tempo, now), p = this.programAt(c);
      if (p) preload(p.pattern, c, 4, v => this.wants(v));
    }
  }

  window(a, b) {
    const S = this.S;
    const prog = this.programAt(cycleAt(S.tempo, (a + b) / 2));
    if (!prog) return;
    const f = this.cycleFn();
    const ca = f(a), cb = f(b);
    if (!(cb > ca)) return;
    const cps = (cb - ca) / ((b - a) / 1000); // this device's tempo, drift included
    let haps;
    try { haps = prog.pattern.queryArc(ca, cb, { _cps: cps }); }
    catch (e) { return this.error(e); }
    for (const hap of haps) {
      if (!hap.whole || !hap.hasOnset()) continue;
      const begin = hap.whole.begin.valueOf();
      if (begin < ca || begin >= cb) continue;
      if (!hap.value || typeof hap.value !== 'object') {
        this.error(new Error(`a note is “${hap.value}”: add .s() or .note()`)); continue;
      }
      if (!this.accepts(hap)) continue;
      const t = invert(f, a, b, begin);
      const at = ctxTimeFor(t, this.offset(), this.trim());
      if (at < SD.getAudioContext().currentTime + 0.003) { this.late++; continue; }
      const dur = hap.duration.valueOf() / cps;
      SD.superdough({ ...hap.value }, at, dur, cps, begin).catch(e => this.error(e));
      this.onNote && this.onNote({ t, value: hap.value, group: hap.value.orbit == null ? null : groupForOrbit(hap.value.orbit, S.groups) });
    }
  }

  error(e) {
    const msg = String(e && e.message || e);
    if (this.errors.has(msg)) return;
    this.errors.add(msg);
    this.onError && this.onError(msg);
  }
}
