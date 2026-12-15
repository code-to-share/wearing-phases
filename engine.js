// ═══════════════════════════════════════════════════════════════════════════════
// ENGINE — the live-code layer: Strudel on every device, routed by orbit.
// (From Orbit Ensemble, extended for It’s a code phase.)
//
// The host sends each performer's code once, with the cycle it starts on.
// Every device (the host laptop and each phone) evaluates the same code with
// Strudel, works out "which cycle is it now" from the shared clock, asks the
// patterns for the notes just ahead, keeps the ones that belong to it, and
// plays them through Strudel's own audio engine (superdough) at an exact
// AudioContext time.
//
//   no .orbit   → the room speakers (the host laptop)
//   .orbit(n)   → the phones of group n (1 → A, 2 → B…)
//
// Every performer has a slot: their code plays alongside everyone else's.
//
// Phasing, in the cycle domain. Phone k of group j (j counted from 0) is at
//   cycle + (k − 1)·drift_j(cycle) + j·spread(cycle)
// so phones in a group drift apart (ratio) and groups drift apart (spread).
// With tape mode on for a group, a phone running faster also plays higher,
// like a tape machine (samples sped up, synths raised in pitch).
// ═══════════════════════════════════════════════════════════════════════════════

import * as SD from './vendor/strudel-web-1.3.0/index.mjs';

// groupForOrbit, LETTERS… come from net.js, a classic script loaded first. Its
// top-level names are global bindings, which modules can use directly.

export const DEFAULT_SAMPLES = 'github:tidalcycles/dirt-samples';
const LOOKAHEAD_MS = 300; // how far ahead notes are handed to the audio engine
const TICK_MS      = 50;

// ── Strudel setup ─────────────────────────────────────────────────────────────
let repl = null, evalError = null, booting = null;

// Load Strudel and its default sounds. `ctx`: an AudioContext of our own (the
// host's, on a chosen output device); otherwise Strudel makes one. It starts
// suspended until resumeAudio() is called from a tap or click.
export function initEngine({ samples = DEFAULT_SAMPLES, ctx = null } = {}) {
  if (!booting) booting = (async () => {
    if (ctx) SD.setAudioContext(ctx);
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

// The master gain every sound goes through (both layers)
export const masterNode = () => SD.getSuperdoughAudioController().output.destinationGain;

export function setVolume(v) {
  const ctx = SD.getAudioContext();
  masterNode().gain.setTargetAtTime(v, ctx.currentTime, 0.02);
}

// Output channels of this device (2 on a phone or laptop; more on an interface)
export const outputChannels = () => SD.getAudioContext().destination.channelCount;

// Send `node` to output channels (counted from 1), through the master gain.
// [1, 2] is ordinary stereo; [3] puts it on channel 3 alone.
export function connectOut(node, channels = [1, 2]) {
  const n = outputChannels();
  const ch = channels.map(c => (c - 1) % n);
  if (ch.length === 1) {
    // One channel: fold to mono first, so neither side is lost
    const mono = new GainNode(SD.getAudioContext(), { channelCount: 1, channelCountMode: 'explicit', channelInterpretation: 'speakers' });
    node.connect(mono);
    SD.getSuperdoughAudioController().output.connectToDestination(mono, [ch[0], ch[0]]);
    return mono;
  }
  SD.getSuperdoughAudioController().output.connectToDestination(node, ch);
  return node;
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

// A drift curve, in the cycle domain: from cycle c0 to c1 the ratio glides
// from r0 to r1, and p0 is the extra cycles one step has gained by c0.
// d.prev is the segment before, still in force until c0 (so a change sent
// ahead of time happens exactly on its cycle, not when the message arrives).
// Used for drift inside a group (one step = one rank) and spread across
// groups (one step = one group).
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

// A phone's own cycle: phone `rank` of group `g`, at base cycle c
export function phoneCycle(code, g, rank, c) {
  const d = code.drift && code.drift[g], j = Math.max(0, LETTERS.indexOf(g));
  return c + (rank - 1) * driftExtra(d, c) + j * driftExtra(code.spread, c);
}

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
const isSample = v => { const n = soundName(v), snd = n && SD.getSound(n); return !!(snd && snd.data && snd.data.type === 'sample'); };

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

// Tape mode: the same note, `rate` times faster, so higher. Samples are sped
// up; synths are raised in pitch (Strudel uses freq over note when both are set).
function onTape(v, rate) {
  if (Math.abs(rate - 1) < 1e-6) return v;
  if (isSample(v)) return { ...v, speed: (v.speed ?? 1) * rate };
  let freq = typeof v.freq === 'number' ? v.freq : null;
  if (freq === null) {
    let midi = 36; // Strudel's default synth note
    try { if (v.note != null) midi = SD.valueToMidi(v); } catch (e) {}
    freq = 440 * Math.pow(2, (midi - 69) / 12);
  }
  return { ...v, freq: freq * rate };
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
// role: { room: true, monitor: bool }   (the host laptop: the room speakers)
//    or { group: 'A', rank: 1 }         (a phone)
//
// The room state S has S.code = {
//   playing, startAt, stopAt, ver,
//   tempo: [{ t, c, cps }],
//   slots: { id: { name, programs: [{ ver, from (cycle), code }] } },
//   drift: { A: curve, … }, spread: curve, tape: { A: true, … },
//   mode: 'all' | 'scatter',
// } and the room-wide S.groups, S.muted, S.ranks (awake ranks per group).
export class Player {
  constructor({ sharedNow, offset = () => 0, trim = () => 0, onNote, onCompiled, onError }) {
    Object.assign(this, { sharedNow, offset, trim, onNote, onCompiled, onError });
    this.S = null;
    this.role = null;
    this.programs = new Map(); // `${slot}:${ver}` → { slot, ver, from, pattern, error }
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

  get code() { return this.S && this.S.code; }

  // A new state: compile any program we haven't yet
  setState(S) {
    const prev = this.S && this.S.code;
    this.S = S;
    const C = S.code;
    if (!prev || prev.startAt !== C.startAt || prev.playing !== C.playing) this.lastT = null;
    const keep = new Set();
    for (const [slot, sl] of Object.entries(C.slots || {})) {
      for (const p of sl.programs || []) {
        const key = `${slot}:${p.ver}`;
        keep.add(key);
        if (this.programs.has(key)) continue;
        this.programs.set(key, { slot, ver: p.ver, from: p.from, pattern: null, error: null, pending: true });
        compile(p.code, cpsAt(C.tempo, timeAtCycle(C.tempo, p.from))).then(r => {
          const e = this.programs.get(key);
          if (!e) return;
          Object.assign(e, { pattern: r.pattern, error: r.error, pending: false });
          if (r.pattern) preload(r.pattern, Math.max(0, p.from), 2, v => this.wants(v));
          this.onCompiled && this.onCompiled(slot, p.ver, r.error);
        });
      }
    }
    // Forget programs that have been replaced
    for (const k of this.programs.keys()) if (!keep.has(k)) this.programs.delete(k);
  }

  // The host already evaluated this one: no need to do it twice
  addCompiled(slot, ver, from, pattern) {
    this.programs.set(`${slot}:${ver}`, { slot, ver, from, pattern, error: null, pending: false });
  }

  // The newest program of `slot` that's ready and in force at base cycle c
  programAt(slot, c) {
    let best = null;
    for (const p of this.programs.values())
      if (p.slot === slot && p.pattern && p.from <= c + 1e-9 && (!best || p.from > best.from || (p.from === best.from && p.ver > best.ver))) best = p;
    return best;
  }

  // This device's cycle at shared time t
  cycleFn() {
    const C = this.code, r = this.role;
    if (!r || r.room) return t => cycleAt(C.tempo, t);
    return t => phoneCycle(C, r.group, r.rank, cycleAt(C.tempo, t));
  }

  // Is a note (its value) for this device? (scatter is decided in accepts())
  wants(v) {
    const S = this.S, r = this.role;
    if (!S || !r) return false;
    const g = v.orbit == null ? null : groupForOrbit(v.orbit, S.groups);
    if (r.room) return v.orbit == null || (r.monitor && !!g);
    return g === r.group && !(S.muted || []).includes(g);
  }

  accepts(hap) {
    const v = hap.value, S = this.S, r = this.role;
    if (!this.wants(v)) return false;
    if (r.room || this.code.mode !== 'scatter') return true;
    // Each note to one phone of the group: the same calculation on every
    // phone, among the ranks that are awake (so no note goes to a locked phone)
    const ranks = (S.ranks && S.ranks[r.group]) || [r.rank];
    const key = `${hap.whole.begin.valueOf()}|${v.s}|${v.note ?? v.n ?? ''}`;
    return ranks[hash32(key) % ranks.length] === r.rank;
  }

  tick() {
    const C = this.code;
    if (!C || !C.playing || !this.role || !C.tempo) { this.lastT = null; return; }
    const ctx = SD.getAudioContext();
    if (ctx.state !== 'running') { this.lastT = null; return; }
    const now = this.sharedNow();
    const tB = Math.min(now + LOOKAHEAD_MS, C.stopAt || Infinity);
    // Whatever is already too late to schedule is skipped, not played late
    const tA = Math.max(this.lastT == null ? now + 60 : this.lastT, now + 15, C.startAt);
    this.lastT = Math.max(tB, this.lastT || 0);
    if (!(tB > tA)) return;

    // Split the window where the tempo, a program, a drift or the spread changes
    const cuts = [tA, tB];
    for (const s of C.tempo) if (s.t > tA && s.t < tB) cuts.push(s.t);
    for (const p of this.programs.values()) cuts.push(timeAtCycle(C.tempo, p.from));
    const curves = [C.spread, this.role.group && C.drift ? C.drift[this.role.group] : null];
    for (const d of curves) if (d) cuts.push(timeAtCycle(C.tempo, d.c0), timeAtCycle(C.tempo, d.c1));
    for (let i = cuts.length - 1; i >= 2; i--) if (!(cuts[i] > tA && cuts[i] < tB)) cuts.splice(i, 1);
    cuts.sort((a, b) => a - b);
    for (let i = 0; i + 1 < cuts.length; i++) if (cuts[i + 1] > cuts[i]) this.window(cuts[i], cuts[i + 1]);

    // Fetch the samples of the next few cycles
    if (now - this.lastPreload > 2000) {
      this.lastPreload = now;
      const c = cycleAt(C.tempo, now);
      for (const slot of Object.keys(C.slots || {})) {
        const p = this.programAt(slot, c);
        if (p) preload(p.pattern, c, 4, v => this.wants(v));
      }
    }
  }

  window(a, b) {
    const C = this.code, S = this.S, r = this.role;
    const cMid = cycleAt(C.tempo, (a + b) / 2);
    const f = this.cycleFn();
    const ca = f(a), cb = f(b);
    if (!(cb > ca)) return;
    const cps = (cb - ca) / ((b - a) / 1000); // this device's tempo, drift included
    const tape = !r.room && C.tape && C.tape[r.group];
    const rate = tape ? cps / cpsAt(C.tempo, (a + b) / 2) : 1;
    for (const slot of Object.keys(C.slots || {})) {
      const prog = this.programAt(slot, cMid);
      if (!prog) continue;
      let haps;
      try { haps = prog.pattern.queryArc(ca, cb, { _cps: cps }); }
      catch (e) { this.error(e); continue; }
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
        const value = tape ? onTape(hap.value, rate) : { ...hap.value };
        SD.superdough(value, at, dur, cps, begin).catch(e => this.error(e));
        this.onNote && this.onNote({ t, slot, ver: prog.ver, loc: hap.context && hap.context.locations, value: hap.value, group: hap.value.orbit == null ? null : groupForOrbit(hap.value.orbit, S.groups) });
      }
    }
  }

  error(e) {
    const msg = String(e && e.message || e);
    if (this.errors.has(msg)) return;
    this.errors.add(msg);
    this.onError && this.onError(msg);
  }
}
