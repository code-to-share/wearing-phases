// ═══════════════════════════════════════════════════════════════════════════════
// SCORE PLAYER — the score layer: a timed score of sound files, phasing like
// tape. (Phase Study's phone playback, by Gabriel Vigliensoni, made into one
// player that the phones and the room speakers share.)
//
// The whole score arrives in one message, with the shared time it started
// (T0). Each device keeps the layers of its own part (a group of phones, or
// the room) and schedules every fade and drift change ahead, as Web Audio
// automation, so a network hiccup mid-piece doesn't matter and a phone that
// joins late starts exactly where its group is.
//
// Uses the score engine's globals (score/score-engine.js, playback.js,
// effects.js) and the live-code layer's AudioContext, so both layers go
// through the same master volume.
// ═══════════════════════════════════════════════════════════════════════════════

import { audioContext, masterNode, connectOut, ctxTimeFor as ctxTime } from './engine.js';

const RETRIES = [2000, 5000, 10000];

export class ScorePlayer {
  // sharedNow(): shared clock (ms); offset(), trim(): this device's clock offset
  // and latency trim (ms); onChange(): something worth redrawing happened
  constructor({ sharedNow, offset = () => 0, trim = () => 0, onChange = () => {} }) {
    Object.assign(this, { sharedNow, offset, trim, onChange });
    this.part = null;          // { group, rank } or { room: true }
    this.S = null;             // the room state (score in S.score)
    this.buffers = new Map();  // url → Promise<AudioBuffer>
    this.decoded = new Map();  // url → AudioBuffer
    this.run = null;
    this.compiled = { json: null, comp: null };
    this.missing = [];
    this.lastOwn = '';
    this.bus = null;           // the score's sounds go through here (mute)
    this.driftMs = 0;
    this.applying = Promise.resolve();
  }

  get ctx() { return audioContext(); }
  ctxTimeFor(t) { return ctxTime(t, this.offset(), this.trim()); }

  ensureBus() {
    if (this.bus) return this.bus;
    this.bus = this.ctx.createGain();
    this.bus.connect(masterNode());
    return this.bus;
  }

  // ── What to play ────────────────────────────────────────────────────────────
  compiledFor(sc) {
    const json = JSON.stringify(sc.score);
    if (this.compiled.json !== json) this.compiled = { json, comp: compileScore(sc.score) };
    return this.compiled.comp;
  }
  get groupKey() { return this.part ? (this.part.room ? ROOM : this.part.group) : null; }
  get rank() { return this.part && !this.part.room ? this.part.rank : 1; }
  url(sc, n) { return soundURL(n, sc.score, sc.source); }
  urls(sc) { return this.compiledFor(sc).sounds.map(n => this.url(sc, n)); }

  // This device's own sounds, in the order its part first needs them
  myURLs(sc) {
    const g = this.groupKey;
    if (!g) return [];
    const first = new Map();
    for (const L of this.compiledFor(sc).layers) {
      if (L.group !== g) continue;
      const u = this.url(sc, L.sound);
      first.set(u, Math.min(first.has(u) ? first.get(u) : Infinity, L.start));
    }
    return [...first.keys()].sort((x, y) => first.get(x) - first.get(y));
  }
  ready(sc) { return this.urls(sc).every(u => this.decoded.has(u)); }

  // ── Sounds ──────────────────────────────────────────────────────────────────
  load(url) {
    if (!this.buffers.has(url)) {
      this.buffers.set(url, fetch(url)
        .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); })
        .then(d => this.ctx.decodeAudioData(d))
        .then(b => { this.decoded.set(url, b); this.arrived(url); this.onChange(); return b; })
        .catch(e => { this.buffers.delete(url); throw e; }));
    }
    return this.buffers.get(url);
  }

  // Own sounds first, one at a time, earliest first; then the rest of the
  // score in the background (in case of a re-deal into another group)
  async fetchSounds(sc) {
    const own = this.myURLs(sc);
    if (own.join() !== this.lastOwn) { this.lastOwn = own.join(); this.missing = []; }
    if (!own.length) return;
    for (const u of own) {
      for (let i = 0; ; i++) {
        try { await this.load(u); break; }
        catch (e) {
          if (/HTTP 4/.test(e.message) || i >= RETRIES.length) break;
          await new Promise(r => setTimeout(r, RETRIES[i]));
        }
      }
    }
    if (this.myURLs(this.S ? this.S.score : sc).join() === own.join()) {
      this.missing = own.filter(u => !this.decoded.has(u));
      this.onChange();
    }
    for (const u of this.urls(sc)) if (!own.includes(u)) this.load(u).catch(() => {});
  }

  // ── Playing ─────────────────────────────────────────────────────────────────
  // part: { group, rank } | { room: true } | null
  set(S, part) {
    this.S = S;
    this.part = part;
    this.applying = this.applying.then(() => this.apply(), () => this.apply());
  }

  apply() {
    const S = this.S, sc = S && S.score;
    if (!sc || !sc.score) return this.stop(0);
    this.ensureBus();
    const g = this.groupKey;
    const muted = g && g !== ROOM && (S.muted || []).includes(g);
    this.bus.gain.setTargetAtTime(muted ? 0 : 1, this.ctx.currentTime, 0.05);
    if (!sc.playing || !g) { this.fetchSounds(sc); return this.stop(sc.stopAt || 0); }
    this.fetchSounds(sc);
    const key = [sc.epoch, g, this.rank, JSON.stringify(sc.overrides || [])].join('|');
    if (this.run && this.run.key === key) { this.run.sc = sc; return; }
    this.schedule(sc, key, !!(this.run && this.run.epoch === sc.epoch));
  }

  // A moment just ahead to start sounds at: { ts: shared ms, at: context s }
  seatTime() {
    let ts = this.sharedNow() + 150;
    let at = this.ctxTimeFor(ts);
    const earliest = this.ctx.currentTime + 0.03;
    if (at < earliest) { ts += (earliest - at) * 1000; at = earliest; }
    return { ts, at };
  }

  // Where a layer's sound goes: its group's effect chain. In the room, layers
  // with an `out` get a chain of their own, routed to those channels.
  chainFor(comp, L) {
    const k = L.out ? L.out.join('-') : '';
    if (!this.run.chains.has(k)) {
      let dest = this.bus;
      if (L.out) {
        const g = this.ctx.createGain(); // straight to those channels (the room is never muted)
        connectOut(g, L.out);
        dest = g;
        this.run.routes.push(g);
      }
      const chain = buildChain(this.ctx, comp.effects[this.groupKey], dest);
      scheduleChain(chain, this.run.st, this.run.at, this.run.c);
      this.run.chains.set(k, chain);
    }
    return this.run.chains.get(k).input;
  }

  schedule(sc, key, smooth) {
    const comp = this.compiledFor(sc);
    const { ts, at } = this.seatTime();
    const st = (ts - sc.T0) / 1000;        // score time at `at`
    const c = t => at + (t - st);           // score time → context time
    const fade = smooth ? 0.03 : 0.005;
    const old = this.run;
    if (old) { fadeOutNodes(old.nodes, at, fade); for (const ch of old.chains.values()) retireChain(this.ctx, ch, at + fade); }
    this.run = { key, epoch: sc.epoch, sc, comp, st, at, c, nodes: [], chains: new Map(), routes: [], seatK: at - ts / 1000 };
    const bufferFor = L => this.decoded.get(this.url(sc, L.sound)) || null;
    this.run.nodes = scheduleLayers(this.ctx, comp, {
      group: this.groupKey, rank: this.rank, st, at, smooth, fade, overrides: sc.overrides,
      bufferFor, destination: L => this.chainFor(comp, L),
    });
    this.run.want = new Set(this.myURLs(sc));
    this.run.have = new Set([...this.run.want].filter(u => this.decoded.has(u)));
  }

  // A sound finished loading: add its layers from this point (fading in mid-sound)
  arrived(url) {
    const run = this.run, sc = this.S && this.S.score;
    if (!run || !run.want || !run.want.has(url) || run.have.has(url)) return;
    if (!sc || !sc.playing || sc.epoch !== run.epoch) return;
    run.have.add(url);
    const { ts, at } = this.seatTime();
    run.nodes.push(...scheduleLayers(this.ctx, run.comp, {
      group: this.groupKey, rank: this.rank, st: (ts - sc.T0) / 1000, at, smooth: true, fade: 0.03, overrides: sc.overrides,
      bufferFor: L => (this.url(sc, L.sound) === url ? this.decoded.get(url) : null), destination: L => this.chainFor(run.comp, L),
    }));
  }

  stop(tShared) {
    if (!this.run) return;
    const at = Math.max(this.ctxTimeFor(tShared || 0), this.ctx.currentTime + 0.005);
    fadeOutNodes(this.run.nodes, at, 0.02);
    for (const ch of this.run.chains.values()) retireChain(this.ctx, ch, at);
    this.run = null;
  }

  // Audio and system clocks drift apart; past 20 ms, re-seat the sounds
  checkDrift() {
    if (!this.run) return;
    const X = this.sharedNow() + 200;
    this.driftMs = ((this.ctxTimeFor(X) - X / 1000) - this.run.seatK) * 1000;
    if (Math.abs(this.driftMs) > 20) {
      this.schedule(this.run.sc, this.run.key, true);
      this.driftMs = 0;
    }
  }

  // ── For the screen ──────────────────────────────────────────────────────────
  // Score time now, or null when not playing
  scoreTime() {
    const sc = this.S && this.S.score;
    return sc && sc.playing ? (this.sharedNow() - sc.T0) / 1000 : null;
  }

  // Where every phone of the room is in its group's loudest sound right now,
  // worked out here from the score (the same model the phones play by):
  // [{ g, r, pos (0–1) }]. Needs the sound's length, so only sounds loaded here.
  roomPositions(S) {
    const sc = S && S.score, st = this.scoreTime();
    if (!sc || !sc.playing || st === null || st < 0) return [];
    const comp = this.compiledFor(sc), out = [];
    for (const g of comp.groups) {
      const ranks = (S.ranks && S.ranks[g]) || [];
      if (!ranks.length) continue;
      let best = null, bg = 0.001;
      for (const L of comp.layers) if (L.group === g && st >= L.start && st <= L.stop) {
        const v = valueAt(L.gain, st);
        if (v > bg) { bg = v; best = L; }
      }
      const buf = best && this.decoded.get(this.url(sc, best.sound));
      if (!buf) continue;
      const drift = effectiveDrift(best, sc.overrides);
      for (const r of ranks) out.push({ g, r, pos: layerPos(best, drift, r, st, buf.duration, comp.spread) / buf.duration });
    }
    return out;
  }

  // How loud this device's score part is right now (0–1, from the score's own
  // envelopes) and where in its loudest sound it is: { level, mine, first }
  // (positions 0–1 for this phone and for phone 1 of its group)
  now() {
    const run = this.run, st = this.scoreTime();
    if (!run || st === null) return { level: 0, mine: null, first: null, st };
    let best = null, bestG = 0.001, level = 0;
    for (const n of run.nodes) {
      const done = layerDone(n.L, n.drift, this.rank, st, n.buffer.duration, run.comp.spread);
      const g = st >= n.L.start && st <= n.L.stop && !done ? valueAt(n.L.gain, st) : 0;
      level += g;
      if (g > bestG) { best = n; bestG = g; }
    }
    if (!best) return { level: 0, mine: null, first: null, st };
    const dur = best.buffer.duration, sp = run.comp.spread;
    return {
      level: Math.min(1, level), st, sound: best.L.sound,
      ratio: 1 + valueAt(best.drift, st), spread: 1 + valueAt(run.comp.spread, st),
      mine: layerPos(best.L, best.drift, this.rank, st, dur, sp) / dur,
      first: layerPos(best.L, best.drift, 1, st, dur, sp) / dur,
      ahead: layerOffset(best.L, best.drift, this.rank, st, sp) - (st - best.L.start),
      layer: best.L,
    };
  }
}

function fadeOutNodes(nodes, at, fade) {
  for (const n of nodes) {
    try {
      const g = n.gain.gain;
      if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(at);
      else { g.cancelScheduledValues(at); g.setValueAtTime(g.value, at); }
      g.linearRampToValueAtTime(0, at + fade);
      n.src.stop(at + fade + 0.02);
    } catch (e) {}
  }
}
