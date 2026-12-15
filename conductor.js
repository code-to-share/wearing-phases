// ═══════════════════════════════════════════════════════════════════════════════
// CONDUCTOR — the laptop page, for the host and for every other performer.
//
//   host        owns the shared clock and the state of the room, plays the
//               room speakers, deals the phones into groups. One per room
//               (the newest host page takes over; the older one steps down).
//   performer   any other laptop with the performer link: its own live-code
//               slot, and every other control. Changes are sent to the host as
//               signed requests; the host applies them and publishes the state.
//
// So one person can do everything, several people can each live-code (every
// performer's code plays at once, in its own slot), and some can run the
// score while others code: the same page does all of it.
// ═══════════════════════════════════════════════════════════════════════════════

import {
  initEngine, resumeAudio, compile, scanPattern, preload, setVolume, Player, outputChannels,
  cycleAt, cpsAt, timeAtCycle, driftExtra, driftRatioAt, phoneCycle, audioContext,
} from './engine.js';
import { ScorePlayer } from './scoreplay.js';
import { Visuals, DEFAULT_VISUALS } from './visuals.js';
import { PRESETS } from './visuals-presets.js';

const $ = id => document.getElementById(id);
const store = {
  get(k)    { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
};

// ═══════════════════════════════════════════════════════════════════════════════
// ROOM, KEYS, ROLE
// ═══════════════════════════════════════════════════════════════════════════════
let room = params.get('room');
let sk = hashParams.get('sk');
let wantHost = params.get('host') === '1';
if (!room) {                       // a new room: this page is its host
  room = randomId(4, 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789');
  sk = null; wantHost = true;
}
let keyProblem = null;
if (!sk && wantHost) {
  try { sk = (await newRoomKeys()).sk; } catch (e) { keyProblem = e.message; }
}
if (!sk && !keyProblem) keyProblem = 'This link has no performer key (#sk=…). Ask the host for the performer link.';
let signer = null;
if (sk) { try { signer = await importSigner(sk); } catch (e) { keyProblem = 'The performer key in this link is broken: ' + e.message; } }
if (keyProblem) $('keyErr').textContent = keyProblem;

{
  const p = new URLSearchParams();
  p.set('room', room);
  if (wantHost) p.set('host', '1');
  if (params.get('broker')) p.set('broker', params.get('broker'));
  history.replaceState(null, '', `${location.pathname}?${p}${sk ? '#sk=' + sk : ''}`);
}
const T = topics(room);

const phoneURL = (() => {
  const u = new URL('./', location.href);
  u.search = ''; u.searchParams.set('room', room);
  if (params.get('broker')) u.searchParams.set('broker', params.get('broker'));
  u.hash = signer ? 'pk=' + signer.pk : '';
  return u.toString();
})();
const performerURL = (() => {
  const u = new URL(location.href);
  u.search = ''; u.searchParams.set('room', room);
  if (params.get('broker')) u.searchParams.set('broker', params.get('broker'));
  u.hash = sk ? 'sk=' + sk : '';
  return u.toString();
})();

// Who I am: one slot per tab
const me = (() => {
  try {
    const id = sessionStorage.getItem('mx-perf') || 'p' + randomId(6);
    sessionStorage.setItem('mx-perf', id);
    return id;
  } catch (e) { return 'p' + randomId(6); }
})();
let myName = store.get('mx-name') || (wantHost ? 'host' : 'performer');
let isHost = wantHost;          // may step down if a newer host page appears
const hostSince = localNow();

// ═══════════════════════════════════════════════════════════════════════════════
// STATE OF THE ROOM (owned by the host; everyone else follows it)
// ═══════════════════════════════════════════════════════════════════════════════
const firstScore = 0;
const firstGroups = Math.max(1, Math.min(MAX_GROUPS, compileScore(SCORES[firstScore]).groups.length));
let S = {
  v: 3, seq: 0, iat: 0, host: null,
  groups: firstGroups, weights: Array(firstGroups).fill(1), keep: true, assign: {}, ranks: {}, muted: [], standby: false, words: false, look: 'ring', codeInfo: true,
  message: null,
  hydra: null,            // { id, at, code, groups, bare }: Hydra visuals on the phones
  code: {
    playing: false, startAt: 0, stopAt: null, ver: 0,
    tempo: [{ t: 0, c: 0, cps: 0.5 }],
    slots: {},              // id → { name, programs: [{ ver, from, code }] }
    drift: {}, spread: null, tape: {}, mode: 'all',
  },
  score: {
    score: SCORES[firstScore], idx: firstScore, source: null, link: null,
    playing: false, epoch: null, T0: 0, stopAt: 0, overrides: [],
  },
};
let haveState = false;       // performers: a state from the host has arrived
let comp = compileScore(S.score.score);

// ── Clock: the host's own; performers estimate it like phones do ──────────────
const clock = new Clock({
  id: me,
  publishPing: m => { if (client.connected) client.publish(T.ping, JSON.stringify(m)); },
  onSynced: () => applyLocal(),
});
const sharedNow = () => (isHost ? localNow() : clock.now());

// ═══════════════════════════════════════════════════════════════════════════════
// SOUND HERE (the host plays the room; a performer can too, to monitor)
// ═══════════════════════════════════════════════════════════════════════════════
const sinkId = store.get('mx-sink') || '';
let ownCtx = null;
try { ownCtx = new AudioContext(sinkId ? { latencyHint: 'interactive', sinkId } : { latencyHint: 'interactive' }); }
catch (e) { try { ownCtx = new AudioContext({ latencyHint: 'interactive' }); } catch (e2) {} }

const runErrors = new Set();
const player = new Player({
  sharedNow, offset: () => (isHost ? 0 : clock.offset),
  onError: msg => { runErrors.add(msg); renderErrors(); },
});
const scorePlayer = new ScorePlayer({ sharedNow, offset: () => (isHost ? 0 : clock.offset), onChange: () => {} });

let audioOn = false;
async function startAudio() {
  await initEngine({ ctx: ownCtx });
  if (audioContext().state !== 'running') await resumeAudio();
  setVolume(+$('volCtrl').value);
  audioOn = audioContext().state === 'running';
  $('audioTxt').textContent = audioOn ? 'AUDIO ON' : 'AUDIO OFF — CLICK';
  $('audioTxt').classList.toggle('ok', audioOn);
  renderOutput();
}

const playsRoom = () => isHost || $('playRoomCtrl').checked;
function applyLocal() {
  if (!isHost && (!haveState || !clock.synced)) { player.setRole(null); scorePlayer.set(S, null); return; }
  player.setState(S);
  player.setRole(playsRoom() ? { room: true, monitor: $('monitorCtrl').checked } : null);
  scorePlayer.set(S, playsRoom() ? { room: true } : null);
}

// ═══════════════════════════════════════════════════════════════════════════════
// BROKER
// ═══════════════════════════════════════════════════════════════════════════════
const client = connectBroker('mx-' + me + '-' + randomId(3));
client.on('connect', () => {
  setNet('ONLINE', true);
  client.subscribe([T.state, T.req, T.host, T.ping, T.presence, T.perf, T.pong(me)]);
  if (isHost) claimHost(); else clock.burst();
  sendPerf();
});
client.on('reconnect', () => setNet('RECONNECTING…', false));
client.on('offline',   () => setNet('OFFLINE', false));
client.on('error', err => setNet('ERROR: ' + err.message, false));

const roster = new Map();     // phones: id → { assign, rtt, jitter, lat, ver, err, ready, first, last, gone }
const perfs = new Map();      // performer laptops: id → { name, host, last }
const ASLEEP_MS = 8000, FORGET_MS = 30 * 60 * 1000;
const awake = p => !p.gone && localNow() - p.last < ASLEEP_MS;
const awakeIds = () => [...roster.entries()].filter(([, p]) => awake(p)).sort((a, b) => a[1].first - b[1].first).map(e => e[0]);
const reqSeen = new Map();    // performer id → last request seq

let adopted = false;
client.on('message', async (topic, buf) => {
  // Clock requests: answer as fast as possible, before anything else
  if (topic === T.ping) {
    if (!isHost || !signer) return;
    const tc = localNow();
    const m = safeParse(buf);
    if (m && typeof m.id === 'string' && m.id.length < 40)
      client.publish(T.pong(m.id), await signMessage({ id: m.id, t0: m.t0, tc }, signer.signKey));
    return;
  }
  if (topic === T.pong(me)) {
    const t1 = localNow();
    return clock.onPong(await openMessage(buf, signer && signer.verifyKey), t1);
  }
  if (topic === T.presence) {
    if (!isHost) return onPresence(safeParse(buf));
    return onPresence(safeParse(buf), true);
  }
  if (topic === T.perf) {
    const m = safeParse(buf);
    if (m && m.id && typeof m.name === 'string') perfs.set(m.id, { name: m.name.slice(0, 24), host: !!m.host, last: localNow(), gone: !!m.gone });
    return;
  }
  const m = await openMessage(buf, signer && signer.verifyKey);
  if (!m) return; // unsigned, or signed by someone else: ignore
  if (topic === T.host) {
    // A newer host page took over: step down and follow it
    if (isHost && m.id !== me && m.since > hostSince) stepDown();
    return;
  }
  if (topic === T.state) {
    if (m.v !== 3 || !(m.seq > (S.seq || 0))) return;
    if (isHost) {
      // After a reload: pick up where the room was (once, and only our own room's state)
      if (adopted || m.host === me) return;
      adopted = true;
    }
    S = m; haveState = true;
    lastSeq = Math.max(lastSeq, m.seq);
    onStateChanged();
    return;
  }
  if (topic === T.req && isHost) {
    const { from, seq, iat, action } = m;
    if (!from || !action || !(seq > (reqSeen.get(from) || 0))) return;   // a replay
    if (Math.abs(iat - localNow()) > STALE_MS) return;                    // too old (or too new)
    reqSeen.set(from, seq);
    apply(action, from);
  }
});

function claimHost() {
  if (!signer) return;
  signMessage({ id: me, since: hostSince, seq: nextSeq() }, signer.signKey)
    .then(p => client.publish(T.host, p, { retain: true, qos: 1 }));
}

function stepDown() {
  isHost = false;
  clock.burst();
  $('keyErr').textContent = 'Another laptop opened as host and took over this room. This page is now a performer.';
  applyLocal();
  renderRole();
}

// ── Publishing (host) ─────────────────────────────────────────────────────────
let publishing = Promise.resolve();
function publishState() {
  if (!isHost || !signer) return;
  adopted = true;
  S.seq = nextSeq(); S.iat = localNow(); S.host = me;
  const snapshot = JSON.parse(JSON.stringify(S));
  publishing = publishing.then(async () =>
    client.publish(T.state, await signMessage(snapshot, signer.signKey), { retain: true, qos: 1 }));
  onStateChanged();
}
let publishTimer = null;
function publishSoon() { clearTimeout(publishTimer); publishTimer = setTimeout(publishState, 120); }

// Every change, from whichever laptop, goes through here
async function request(action) {
  if (!signer) return;
  if (isHost) return apply(action, me);
  client.publish(T.req, await signMessage({ from: me, seq: nextSeq(), iat: sharedNow(), action }, signer.signKey));
}

function onStateChanged() {
  comp = compileScore(S.score.score);
  loadDurations(comp.sounds.map(scoreURL));
  applyLocal();
  renderAll();
}

// ═══════════════════════════════════════════════════════════════════════════════
// APPLYING CHANGES (host)
// ═══════════════════════════════════════════════════════════════════════════════
const C = () => S.code;
const changeCycle = () => C().playing ? cycleAt(C().tempo, localNow() + LEAD_CHANGE) : 0;
const stripPrev = d => d ? { c0: d.c0, c1: d.c1, r0: d.r0, r1: d.r1, p0: d.p0 } : null;
const letters = () => groupLetters(S.groups);

function curveTo(old, r1, glide) {
  if (!C().playing) return { c0: 0, c1: 0, r0: r1, r1, p0: 0 };
  const c0 = changeCycle();
  const c1 = c0 + Math.max(0, glide || 0) * cpsAt(C().tempo, localNow());
  return { c0, c1, r0: driftRatioAt(old, c0), r1, p0: driftExtra(old, c0), prev: stripPrev(old) };
}
const alignedAt = (old, c) => ({ c0: c, c1: c, r0: 1, r1: 1, p0: 0, prev: stripPrev(old) });

async function apply(a, from) {
  const code = C(), sc = S.score;
  switch (a.type) {
    case 'code': {
      const slot = String(a.slot || from).slice(0, 40);
      const r = await compile(a.code, code.playing ? cpsAt(code.tempo, localNow()) : code.tempo[code.tempo.length - 1].cps);
      if (r.error) { if (slot === me) { codeError = r.error; renderErrors(); } return; }
      const ver = (code.ver || 0) + 1;
      let fromC;
      if (!code.playing) {
        const t0 = localNow() + LEAD_START;
        fromC = 0;
        code.tempo = [{ t: t0, c: 0, cps: r.cps }];
        Object.assign(code, { playing: true, startAt: t0, stopAt: null });
        code.slots = {};
        // Every group starts together, keeping its drift ratio and the spread
        for (const g of Object.keys(code.drift)) { const k = code.drift[g].r1; code.drift[g] = { c0: 0, c1: 0, r0: k, r1: k, p0: 0 }; }
        if (code.spread) { const k = code.spread.r1; code.spread = { c0: 0, c1: 0, r0: k, r1: k, p0: 0 }; }
      } else {
        const c = cycleAt(code.tempo, localNow() + LEAD_CHANGE);
        const q = a.quant === 'now' ? 0 : a.quant === '2' ? 2 : a.quant === '4' ? 4 : 1;
        fromC = q ? Math.ceil((c - 1e-6) / q) * q : c;
        const tFrom = timeAtCycle(code.tempo, fromC);
        if (Math.abs(r.cps - cpsAt(code.tempo, tFrom)) > 1e-9)
          code.tempo = [...code.tempo.filter(s => s.t < tFrom), { t: tFrom, c: fromC, cps: r.cps }].slice(-3);
      }
      const cNow = cycleAt(code.tempo, localNow());
      const prev = code.slots[slot] || { programs: [] };
      code.slots[slot] = { name: String(a.name || prev.name || slot).slice(0, 24), programs: [...prev.programs.filter(p => p.from <= cNow).slice(-1), { ver, from: fromC, code: a.code }] };
      code.ver = ver;
      player.addCompiled(slot, ver, fromC, r.pattern);
      preload(r.pattern, Math.max(0, fromC), 2, v => player.wants(v));
      if (slot === me) { codeError = ''; scanInfo = scanPattern(r.pattern, Math.max(0, fromC)); setTimeout(() => { scanInfo = scanPattern(r.pattern, Math.max(0, fromC)); renderErrors(); }, 2000); }
      break;
    }
    case 'codeStop': {
      if (!code.playing) return;
      if (a.slot === 'all') { code.playing = false; code.stopAt = localNow(); break; }
      const slot = String(a.slot || from);
      if (!code.slots[slot]) return;
      // Silence on the next cycle; a room with no code left stops
      const c = Math.ceil(changeCycle() - 1e-6), ver = (code.ver || 0) + 1;
      const cNow = cycleAt(code.tempo, localNow());
      code.slots[slot].programs = [...code.slots[slot].programs.filter(p => p.from <= cNow).slice(-1), { ver, from: c, code: 'silence' }];
      code.slots[slot].stopped = true;
      code.ver = ver;
      if (Object.values(code.slots).every(s => s.stopped)) { code.playing = false; code.stopAt = timeAtCycle(code.tempo, c); }
      break;
    }
    case 'groups': {
      const n = Math.max(1, Math.min(MAX_GROUPS, Math.round(+a.n) || 1));
      S.groups = n;
      S.weights = Array.from({ length: n }, (_, i) => S.weights[i] ?? 1);
      S.assign = redeal(S.assign, awakeIds(), n, S.weights);
      break;
    }
    case 'weights': {
      const w = parseWeights(a.text, S.groups);
      if (!w) return;
      S.weights = w;
      S.assign = redeal(S.assign, awakeIds(), S.groups, S.weights);
      break;
    }
    case 'keep': S.keep = !!a.on; if (S.keep) balance(S.assign, awakeIds(), S.groups, S.weights); break;
    case 'redeal': S.assign = redeal(S.assign, awakeIds(), S.groups, S.weights); break;
    case 'mode': code.mode = a.mode === 'scatter' ? 'scatter' : 'all'; break;
    case 'drift': code.drift[a.g] = curveTo(code.drift[a.g], +a.r1, +a.glide); break;
    case 'spread': code.spread = curveTo(code.spread, +a.r1, +a.glide); break;
    case 'align': {
      const c = code.playing ? Math.ceil(changeCycle() - 1e-6) : 0;
      const gs = a.g === 'all' ? letters() : [a.g];
      for (const g of gs) code.drift[g] = alignedAt(code.drift[g], c);
      if (a.g === 'all') code.spread = alignedAt(code.spread, c);
      break;
    }
    case 'tape': code.tape[a.g] = !!a.on; break;
    case 'mute': { const m = new Set(S.muted); m.has(a.g) ? m.delete(a.g) : m.add(a.g); S.muted = [...m]; break; }
    case 'standby': S.standby = !S.standby; break;
    case 'words': S.words = !!a.on; break;
    case 'codeInfo': S.codeInfo = !!a.on; break;
    case 'hydra': {
      const code = String(a.code || '').slice(0, 4000);
      if (a.stop || !code.trim()) { S.hydra = null; break; }
      const groups = /^[A-H]+$/.test(String(a.groups || '')) ? String(a.groups) : 'all';
      S.hydra = { id: randomId(), at: S.hydra ? S.hydra.at : localNow(), code, groups, bare: !!a.bare };
      break;
    }
    case 'message': S.message = a.text ? { id: randomId(), text: String(a.text).slice(0, 140), groups: String(a.groups || 'all') } : null; break;
    case 'calib': return calibrate();
    case 'scoreSelect': setScore(SCORES[+a.idx], +a.idx, null, null); break;
    case 'scoreLink': setScore(a.score, -1, a.base, a.link); break;
    case 'scoreStart': {
      sc.epoch = randomId(); sc.playing = true; sc.overrides = [];
      sc.T0 = localNow() + LEAD_START - (+a.from || 0) * 1000;
      break;
    }
    case 'scoreStop': if (!sc.playing) return; sc.playing = false; sc.stopAt = localNow() + LEAD_CHANGE; break;
    case 'override': {
      if (!sc.playing) return;
      const t = Math.max(0, (localNow() - sc.T0) / 1000 + LEAD_CHANGE / 1000);
      const list = sc.overrides.filter(o => o.t < t);
      const last = list[list.length - 1];
      if (a.d === null && (!last || last.d === null)) return;
      list.push({ t, d: a.d === null ? null : +a.d });
      sc.overrides = list;
      break;
    }
    default: return;
  }
  if (a.type === 'code' || a.type === 'codeStop') store.set('mx-code', $('code').value);
  publishState();
}

// A new piece: re-deal the phones into its groups (Phase Study's way), stopping it if it played
function setScore(score, idx, source, link) {
  if (!score) return;
  const sc = S.score;
  Object.assign(sc, { score, idx, source, link, overrides: [] });
  if (sc.playing) { sc.playing = false; sc.stopAt = localNow() + LEAD_CHANGE; }
  const n = compileScore(score).groups.length;
  if (n !== S.groups && n <= MAX_GROUPS) {
    S.groups = n;
    S.weights = Array.from({ length: n }, (_, i) => S.weights[i] ?? 1);
    S.assign = redeal(S.assign, awakeIds(), n, S.weights);
  }
  $('fromCtrl').value = '0:00';
}

// ═══════════════════════════════════════════════════════════════════════════════
// PHONES (host)
// ═══════════════════════════════════════════════════════════════════════════════
function onPresence(m, host) {
  if (!m || typeof m.id !== 'string' || m.id.length > 40) return;
  const prev = roster.get(m.id);
  if (m.gone) { if (prev) prev.gone = true; return; }   // the broker's last will: connection lost
  if (!prev && roster.size > 2000) return;              // someone flooding the room with fake phones
  roster.set(m.id, { ...m, gone: false, first: prev ? prev.first : localNow(), last: localNow() });
  if (host && !S.assign[m.id]) { dealNew(S.assign, m.id, awakeIds(), S.groups, S.weights); S.ranks = awakeRanks(S.assign, awakeIds()); publishSoon(); }
}

let calib = null;
async function calibrate() {
  const order = rosterRows().filter(r => awake(r.p)).map(r => r.id);
  if (!order.length || !signer) return;
  calib = { t0: localNow() + LEAD_START, gap: CALIB_GAP, order, seq: nextSeq() };
  client.publish(T.calib, await signMessage(calib, signer.signKey));
}

function rosterRows() {
  const label = id => {
    const a = S.assign[id];
    if (!a) return { txt: '…', color: themeColor('--mid'), sort: 1e9 };
    return { txt: a[0] + a[1], color: groupColor(a[0]), sort: LETTERS.indexOf(a[0]) * 1000 + a[1] };
  };
  return [...roster.entries()].map(([id, p]) => ({ id, p, l: label(id) }))
    .sort((a, b) => a.l.sort - b.l.sort || a.p.first - b.p.first);
}

// Every second (host): forget long-gone phones, keep proportions, keep the
// list of awake ranks (scatter) current
function tendRoom() {
  if (!isHost) return;
  const now = localNow();
  for (const [id, p] of roster) if (now - p.last > FORGET_MS) { roster.delete(id); delete S.assign[id]; }
  const ids = awakeIds();
  let changed = false;
  if (S.keep && balance(S.assign, ids, S.groups, S.weights)) changed = true;
  const ranks = awakeRanks(S.assign, ids);
  if (JSON.stringify(ranks) !== JSON.stringify(S.ranks || {})) { S.ranks = ranks; changed = true; }
  if (changed) publishSoon();
}

// ═══════════════════════════════════════════════════════════════════════════════
// UI ACTIONS (every laptop)
// ═══════════════════════════════════════════════════════════════════════════════
let codeError = '', scanInfo = null;

async function playCode() {
  await startAudio();
  const code = $('code').value;
  // Check it here first: a typo never reaches the room
  const r = await compile(code, C().playing ? cpsAt(C().tempo, sharedNow()) : 0.5);
  flashEditor(!r.error);
  codeError = r.error || '';
  runErrors.clear(); player.errors.clear();
  if (!r.error) { scanInfo = scanPattern(r.pattern, 0); setTimeout(() => { scanInfo = scanPattern(r.pattern, 0); renderErrors(); }, 2000); }
  renderErrors();
  if (r.error) return;
  store.set('mx-code', code);
  request({ type: 'code', slot: me, name: myName, code, quant: $('quantSel').value });
}

function flashEditor(ok) {
  const el = $('code');
  el.style.borderColor = ok ? themeColor('--accent') : themeColor('--c2');
  setTimeout(() => { el.style.borderColor = ''; }, 300);
}

function loadLinkHere() {
  const link = $('linkCtrl').value.trim();
  $('linkStatus').textContent = 'Loading…';
  loadPiece(link).then(({ base, score }) => {
    request({ type: 'scoreLink', score, base, link });
    $('linkStatus').textContent = `Loaded “${score.title || 'Untitled'}” from ${base}`;
  }).catch(e => { $('linkStatus').textContent = e.message; });
}

let ratioTimer = null, ratioPending = null;
function updateRatio() {
  const v = +$('ratioCtrl').value;
  $('ratioVal').textContent = v.toFixed(4);
  ratioPending = v;
  if (ratioTimer) return; // at most one message every 150 ms
  const flush = () => {
    if (ratioPending === null) { ratioTimer = null; return; }
    request({ type: 'override', d: ratioPending - 1 });
    ratioPending = null;
    ratioTimer = setTimeout(flush, 150);
  };
  flush();
}
const overriding = () => { const o = S.score.overrides; const last = o[o.length - 1]; return !!(last && last.d !== null); };

// Throttled sliders (drift per group, spread)
const throttled = new Map();
function sendThrottled(key, action) {
  const t = throttled.get(key) || { timer: null, pending: null };
  t.pending = action;
  throttled.set(key, t);
  if (t.timer) return;
  const flush = () => {
    if (!t.pending) { t.timer = null; return; }
    request(t.pending); t.pending = null;
    t.timer = setTimeout(flush, 150);
  };
  flush();
}

// ═══════════════════════════════════════════════════════════════════════════════
// RENDERING
// ═══════════════════════════════════════════════════════════════════════════════
function setNet(txt, ok) { $('netTxt').textContent = txt; $('netTxt').classList.toggle('ok', ok); }

function renderRole() {
  $('roleTxt').textContent = !signer ? 'NO KEY' : isHost ? 'HOST' : 'PERFORMER';
  $('roleTxt').classList.toggle('ok', !!signer);
  $('playRoomLbl').style.display = isHost ? 'none' : '';
  $('outHint').textContent = isHost ? 'this laptop plays everything without .orbit, and the score\'s "room" part'
    : 'the host laptop plays the room; tick below to hear it here too';
}

function renderAll() {
  renderRole();
  renderErrors();
  renderSlots();
  renderGroups();
  renderScoreControls();
  renderMessage();
  renderVisuals();
  renderOutput();
  renderPieceCode();
}

function renderErrors() {
  const out = [];
  if (codeError) out.push('Code: ' + codeError);
  for (const e of runErrors) out.push('Here: ' + e);
  for (const [id, p] of roster) if (awake(p) && p.err) {
    const a = S.assign[id];
    out.push(`Phone ${a ? a[0] + a[1] : id.slice(0, 4)}: ${p.err}`);
  }
  $('errTxt').textContent = [...new Set(out)].join('\n');
  if (!scanInfo) { $('orbitTxt').textContent = ''; return; }
  const parts = [...scanInfo.orbits].sort((a, b) => (a ?? 0) - (b ?? 0)).map(o => {
    if (o == null) return 'no orbit → room speakers';
    const g = groupForOrbit(o, S.groups);
    return g ? `orbit ${o} → ${g}` : `<span style="color:var(--c2)">orbit ${o} → no group (set Groups to ${o})</span>`;
  });
  if (scanInfo.unknown.size) parts.push(`<span style="color:var(--c2)">not loaded: ${[...scanInfo.unknown].map(escapeHTML).join(', ')}</span>`);
  $('orbitTxt').innerHTML = parts.join(' · ');
}

function renderSlots() {
  const code = C();
  const rows = Object.entries(code.slots || {}).map(([id, sl]) => {
    const last = sl.programs[sl.programs.length - 1];
    const mine = id === me;
    return `<div class="slot"><span class="swatch" style="background:${mine ? 'var(--accent)' : 'var(--mid)'}"></span>
      <b>${escapeHTML(sl.name || id)}</b>${mine ? ' (you)' : ''} · v${last ? last.ver : '–'} · ${sl.stopped ? 'stopped' : 'playing'}
      ${sl.stopped ? '' : `<button class="btn btn-reset btn-small" data-stop="${escapeHTML(id)}">stop</button>`}</div>`;
  });
  if (Object.keys(code.slots || {}).length && code.playing) rows.push(`<div class="slot"><button class="btn btn-reset btn-small" data-stop="all">◼ stop all code</button></div>`);
  const html = rows.join('');
  if ($('slotsList').dataset.html !== html) {
    $('slotsList').innerHTML = $('slotsList').dataset.html = html;
    $('slotsList').querySelectorAll('[data-stop]').forEach(b => { b.onclick = () => request({ type: 'codeStop', slot: b.dataset.stop }); });
  }
}

function renderGroups() {
  if (document.activeElement !== $('groupsCtrl')) $('groupsCtrl').value = S.groups;
  if (document.activeElement !== $('weightsCtrl')) $('weightsCtrl').value = formatWeights(S.weights);
  $('keepCtrl').checked = S.keep;
  $('modeSel').value = C().mode;
  const box = $('groupRows'), want = letters().join('');
  if (box.dataset.letters !== want) {
    box.dataset.letters = want;
    box.innerHTML = letters().map((g, i) => `
      <div class="grow" data-g="${g}">
        <button class="letter" style="color:${groupColor(g)}" title="Mute / unmute group ${g}">${g}</button>
        <div class="ctrl-row">
          <div class="ctrl-hd"><span class="cn">orbit ${i + 1} · drift</span><span class="cv" data-k="val">1.0000</span></div>
          <input type="range" class="r2" data-k="ratio" min="1" max="1.03" step="0.0001" value="1">
          <span class="gcount" data-k="count"></span>
        </div>
        <div class="gbtns">
          <label class="tape" title="Faster phones also play higher, like tape"><input type="checkbox" data-k="tape"> tape</label>
          <button class="btn btn-reset btn-small" data-k="align">⇤ Align</button>
        </div>
      </div>`).join('');
    box.querySelectorAll('.grow').forEach(row => {
      const g = row.dataset.g;
      row.querySelector('.letter').onclick = () => request({ type: 'mute', g });
      row.querySelector('[data-k=ratio]').oninput = ev => sendThrottled('d' + g, { type: 'drift', g, r1: +ev.target.value, glide: +$('glideCtrl').value });
      row.querySelector('[data-k=tape]').onchange = ev => request({ type: 'tape', g, on: ev.target.checked });
      row.querySelector('[data-k=align]').onclick = () => request({ type: 'align', g });
    });
  }
  box.querySelectorAll('.grow').forEach(row => {
    const g = row.dataset.g, d = C().drift[g];
    row.classList.toggle('muted', (S.muted || []).includes(g));
    const slider = row.querySelector('[data-k=ratio]');
    if (document.activeElement !== slider) slider.value = d ? d.r1 : 1;
    row.querySelector('[data-k=tape]').checked = !!(C().tape || {})[g];
  });
  if (document.activeElement !== $('spreadCtrl')) $('spreadCtrl').value = C().spread ? C().spread.r1 : 1;
}

// Live: each group's drift, how far its last phone has phased, the spread
function renderDrift() {
  const code = C(), now = sharedNow(), c = code.playing ? cycleAt(code.tempo, now) : 0;
  const ids = isHost ? awakeIds() : Object.keys(S.assign);
  document.querySelectorAll('#groupRows .grow').forEach(row => {
    const g = row.dataset.g, d = code.drift[g];
    const members = ids.filter(id => S.assign[id] && S.assign[id][0] === g);
    const top = Math.max(0, ...members.map(id => S.assign[id][1]));
    row.querySelector('[data-k=val]').textContent = (code.playing ? driftRatioAt(d, c) : d ? d.r1 : 1).toFixed(4);
    let txt = `${members.length} ${members.length === 1 ? 'phone' : 'phones'}`;
    if (top > 1 && code.playing) {
      const ahead = (top - 1) * driftExtra(d, c);
      txt += ` · phone ${top} is ${ahead >= 0 ? '+' : ''}${ahead.toFixed(2)} cycles from phone 1`;
    }
    row.querySelector('[data-k=count]').textContent = txt;
  });
  $('spreadVal').textContent = (code.playing ? driftRatioAt(code.spread, c) : code.spread ? code.spread.r1 : 1).toFixed(4);
}

function renderScoreControls() {
  const sel = $('scoreSel'), sc = S.score;
  const opts = SCORES.map((s, i) => [String(i), s.title || 'Score ' + (i + 1)]);
  if (sc.source) opts.push(['link', `Linked: ${comp.title}`]);
  const html = opts.map(([v, t]) => `<option value="${v}">${escapeHTML(t)}</option>`).join('');
  if (sel.dataset.html !== html) sel.innerHTML = sel.dataset.html = html;
  if (document.activeElement !== sel) sel.value = sc.source ? 'link' : String(sc.idx);
  $('editLink').href = 'editor.html?' + (sc.source ? 'link=' + encodeURIComponent(sc.link || sc.source) : 'score=' + sc.idx);
  $('scoreBtn').textContent = sc.playing ? '■   Stop score' : '▶   Start score';
  $('scoreBtn').classList.toggle('on', sc.playing);
  $('scoreCredit').textContent = (sc.score && sc.score.credit) || '';
  $('scoreErr').textContent = [...comp.errors, ...comp.sounds.filter(n => missing.has(scoreURL(n))).map(n => `sound "${n}" not found (${scoreURL(n)})`),
    ...(comp.groups.length > S.groups ? [`this score has ${comp.groups.length} groups; the room has ${S.groups}`] : [])].join(' · ');
  $('followBtn').disabled = !overriding();
  if (document.activeElement !== $('ratioCtrl') && ratioPending === null) {
    const o = sc.overrides, r = overriding() ? 1 + o[o.length - 1].d : 1;
    $('ratioCtrl').value = r;
    $('ratioVal').textContent = overriding() ? r.toFixed(4) : 'score';
  }
  $('standbyBtn').textContent = S.standby ? '◼   Standby: on' : '◻   Standby: off';
  $('standbyBtn').classList.toggle('on', !!S.standby);
}

// The pieces' own code, in sections (score.code: [{ name, code }]): picking
// one in the menu puts it in the editor (undoable with Ctrl/⌘+Z); Play sends it as usual
function pieceCodeList() {
  const scores = SCORES.slice(), cur = S.score.score;
  if (cur && !scores.includes(cur)) scores.push(cur);
  return scores.flatMap(sc => (Array.isArray(sc.code) ? sc.code : []).map((c, i, all) =>
    ({ label: (sc.title || 'Score') + (all.length > 1 ? ' · ' + (c.name || 'part ' + (i + 1)) : ''), code: c.code })));
}
function renderPieceCode() {
  const list = pieceCodeList(), box = $('pieceCode');
  const html = '<label>load <select id="pieceCodeSel"><option value="">…</option><option value="ex">Example</option>' +
    list.map((c, i) => `<option value="${i}">${escapeHTML(c.label)}</option>`).join('') + '</select></label>';
  if (box.dataset.html === html) return;
  box.innerHTML = box.dataset.html = html;
  $('pieceCodeSel').onchange = () => {
    const v = $('pieceCodeSel').value;
    $('pieceCodeSel').value = '';
    if (!v) return;
    const code = v === 'ex' ? DEFAULT_CODE : list[+v].code;
    codeEl.focus(); codeEl.select();
    if (!document.execCommand('insertText', false, code)) codeEl.value = code;
    codeEl.setSelectionRange(0, 0); codeEl.scrollTop = 0;
    store.set('mx-code', codeEl.value);
  };
}

// ── Visuals: the Hydra box. The preview runs the code first: if it fails,
// nothing is sent. It shows what phone 1 of group A shows.
const preview = new Visuals($('hydraPreview'), {
  timeFn: () => (S.hydra ? (sharedNow() - S.hydra.at) / 1000 : performance.now() / 1000),
  // The laptop has no hands of its own: the score's time and the code's cycle, the rest at rest
  varsFn: () => {
    const st = S.score.playing ? (sharedNow() - S.score.T0) / 1000 : 0;
    return { stime: Math.max(0, st), cycle: C().playing ? Math.max(0, cycleAt(C().tempo, sharedNow())) : 0 };
  },
});
if (!$('hydraCode').value) $('hydraCode').value = DEFAULT_VISUALS;
$('hydraPreset').onchange = () => {
  const k = $('hydraPreset').value;
  if (k) $('hydraCode').value = k === 'Default' ? DEFAULT_VISUALS : PRESETS[k];
  $('hydraPreset').value = '';
  $('hydraCode').focus();
};
async function sendVisuals() {
  const code = $('hydraCode').value;
  try { await preview.run(code); $('hydraErr').textContent = ''; }
  catch (e) { $('hydraErr').textContent = 'Not sent: ' + e.message; return; }
  const g = $('hydraGroups').value.trim().toUpperCase();
  request({ type: 'hydra', code, groups: g === 'ALL' || !g ? 'all' : g, bare: $('hydraBare').checked });
}
$('hydraSendBtn').onclick = sendVisuals;
$('hydraStopBtn').onclick = () => request({ type: 'hydra', stop: true });
$('hydraCode').addEventListener('keydown', ev => {
  if ((ev.ctrlKey || ev.metaKey) && ev.key === 'Enter') { ev.preventDefault(); sendVisuals(); }
  if ((ev.ctrlKey || ev.metaKey) && ev.key === '.') { ev.preventDefault(); request({ type: 'hydra', stop: true }); }
});
function renderVisuals() {
  const v = S.hydra;
  if (v && v.code !== preview.code) preview.run(v.code).catch(e => { $('hydraErr').textContent = e.message; });
  if (!v && preview.running) preview.stop();
  $('hydraNow').textContent = v ? `Showing on ${v.groups === 'all' ? 'every phone' : 'group ' + v.groups}${v.bare ? ', visuals only' : ', under the ring'}.` : 'No visuals on the phones.';
}

function renderMessage() {
  $('codeInfoCtrl').checked = S.codeInfo !== false;
}

let sinkListed = false;
function renderOutput() {
  const ch = audioOn ? outputChannels() : null;
  $('chanTxt').textContent = ch ? `${ch} output channel${ch === 1 ? '' : 's'}${ch > 2 ? ' · send a score sound to one with "out": "3", a code line with .channels(3)' : ''}` : '';
  if (!sinkListed) $('sinkSel').value = sinkId;
}

async function findDevices() {
  try {
    // Device names are only given out after microphone permission (Chrome)
    try { const s = await navigator.mediaDevices.getUserMedia({ audio: true }); s.getTracks().forEach(t => t.stop()); } catch (e) {}
    const devs = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audiooutput');
    $('sinkSel').innerHTML = '<option value="">this computer\'s default</option>' +
      devs.filter(d => d.deviceId && d.deviceId !== 'default').map((d, i) => `<option value="${escapeHTML(d.deviceId)}">${escapeHTML(d.label || 'Output ' + (i + 1))}</option>`).join('');
    $('sinkSel').value = sinkId;
    sinkListed = true;
  } catch (e) { $('chanTxt').textContent = 'Could not list devices: ' + e.message; }
}

function renderStatus() {
  const code = C(), now = sharedNow();
  let txt;
  if (!code.playing) txt = 'STOPPED';
  else if (now < code.startAt) txt = `STARTS IN ${((code.startAt - now) / 1000).toFixed(1)} s`;
  else {
    const c = cycleAt(code.tempo, now);
    txt = `cycle <b>${c.toFixed(2)}</b> · ${cpsAt(code.tempo, now).toFixed(3)} cps · v${code.ver}`;
  }
  if ($('codeStatus').innerHTML !== txt) $('codeStatus').innerHTML = txt;

  const sc = S.score;
  let st;
  if (!sc.playing) st = 'STOPPED';
  else {
    const t = (now - sc.T0) / 1000;
    st = t < 0 ? `COUNT-IN ${Math.ceil(-t)}` : t > comp.end ? 'END' : `${fmtTime(t)} / ${fmtTime(comp.end)}${overriding() ? ' · OVERRIDE' : ''}`;
  }
  $('scoreStatus').textContent = st;
  const sl = code.slots && code.slots[me];
  $('slotTxt').textContent = sl ? `your slot: v${sl.programs[sl.programs.length - 1].ver}${sl.stopped ? ' (stopped)' : ''}` : 'your slot: empty';
}

// ── Roster and performers ─────────────────────────────────────────────────────
const fmtAgo = ms => ms < 60000 ? `${Math.round(ms / 1000)} s` : `${Math.floor(ms / 60000)} min`;
function renderRoster() {
  const now = localNow();
  const rows = rosterRows();
  const up = rows.filter(r => awake(r.p)), asleep = rows.length - up.length;
  $('countTxt').textContent = up.length + (asleep ? ` · ${asleep} asleep` : '');
  $('qrBigCount').textContent = `${up.length} ${up.length === 1 ? 'phone' : 'phones'} joined`;
  $('groupCounts').textContent = letters().map(g => `${g} ${up.filter(r => S.assign[r.id] && S.assign[r.id][0] === g).length}`).join(' · ');
  $('rosterBody').innerHTML = rows.length ? rows.slice(0, 300).map(({ id, p, l }) => `
    <tr class="${awake(p) ? '' : 'asleep'}" data-id="${escapeHTML(id)}">
      <td><span class="swatch" style="background:${l.color}"></span>${l.txt}</td>
      <td>${escapeHTML(id.slice(0, 4))}</td>
      <td>${p.rtt == null ? '—' : Math.round(p.rtt)}</td>
      <td>${p.jitter == null ? '—' : '±' + (+p.jitter).toFixed(1)}</td>
      <td class="${p.err ? 'bad' : ''}" title="${escapeHTML(p.err || '')}">${p.err ? '✗' : p.ver ? 'v' + p.ver : '—'}</td>
      <td>${!awake(p) ? `asleep ${fmtAgo(now - p.last)}` : !p.ready ? 'loading' : p.ver === C().ver || !C().ver ? 'ready' : 'loading'}</td>
    </tr>`).join('')
    : `<tr><td colspan="6" class="empty">${isHost ? 'Waiting for phones… scan the code to join.' : 'The host sees the phones.'}</td></tr>`;

  for (const [id, p] of perfs) if (now - p.last > 60000 || p.gone) perfs.delete(id);
  const list = [[me, { name: myName, host: isHost }], ...[...perfs.entries()].filter(([id]) => id !== me)];
  $('perfCount').textContent = list.length;
  $('perfList').innerHTML = list.map(([id, p]) =>
    `<div class="${id === me ? 'me' : ''}">${p.host ? '◉' : '○'} ${escapeHTML(p.name)}${id === me ? ' (you)' : ''}${p.host ? ' · host' : ''}</div>`).join('');
  renderErrors();
}

function sendPerf() { if (client.connected) client.publish(T.perf, JSON.stringify({ id: me, name: myName, host: isHost })); }

function renderCalib() {
  const btn = $('calibBtn');
  const i = calib ? Math.floor((localNow() - calib.t0) / calib.gap) : -1;
  const active = calib && i < calib.order.length && localNow() < calib.t0 + calib.order.length * calib.gap;
  const id = active && i >= 0 ? calib.order[i] : null;
  document.querySelectorAll('#rosterBody tr[data-id]').forEach(tr => tr.classList.toggle('pinged', tr.dataset.id === id));
  const txt = !active ? '♪   Calibrate levels' : i < 0 ? '♪   Calibrating…' : `♪   Calibrating ${i + 1} / ${calib.order.length}`;
  if (btn.textContent !== txt) btn.textContent = txt;
  if (!active) calib = null;
}

// ── Timeline (Phase Study's) ──────────────────────────────────────────────────
const durations = {};
const missing = new Set();
const scoreURL = n => soundURL(n, S.score.score, S.score.source);
let durCtx = null;
async function loadDurations(urls) {
  durCtx = durCtx || new OfflineAudioContext(1, 1, 44100);
  urls = urls.filter(u => !(u in durations) && !missing.has(u));
  await Promise.all(urls.map(async u => {
    durations[u] = null;
    try {
      const r = await fetch(u);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      durations[u] = (await durCtx.decodeAudioData(await r.arrayBuffer())).duration;
    } catch (e) { delete durations[u]; missing.add(u); }
  }));
  if (urls.length) renderScoreControls();
}
const scoreNow = () => (sharedNow() - S.score.T0) / 1000;
function drawTimeline() {
  const from = parseTime($('fromCtrl').value || '0') || 0, playing = S.score.playing;
  drawScoreTimeline($('timeline'), comp, {
    overrides: S.score.overrides, now: playing ? scoreNow() : null, head: playing ? scoreNow() : from,
    muted: S.muted || [], duration: n => durations[scoreURL(n)] || null,
  });
}
function laneAt(ev) {
  const r = $('timeline').getBoundingClientRect(), lanes = comp.lanes || comp.groups;
  const x = ev.clientX - r.left, y = ev.clientY - r.top - 16;
  if (x > 28 || y < 0) return null;
  return lanes[Math.floor(y / ((r.height - 16) / lanes.length))] || null;
}
function timelineClick(ev) {
  const g = laneAt(ev);
  if (g && g !== 'room') return request({ type: 'mute', g });
  if (S.score.playing) return;
  const r = $('timeline').getBoundingClientRect();
  const t = Math.max(0, Math.min(comp.end, Math.round($('timeline')._x2t(ev.clientX - r.left))));
  $('fromCtrl').value = fmtTime(t);
}

// ── Projector: the room as a constellation ────────────────────────────────────
// One dot per phone, at its own place in the cycle (worked out here from the
// same drift model the phones use). In unison, a tight cluster; under drift,
// the dots spread into arms. Each group is a ring.
function drawProjector() {
  const cv = $('projCanvas'), dpr = Math.min(devicePixelRatio || 1, 2);
  const W = Math.round(cv.clientWidth * dpr), H = Math.round(cv.clientHeight * dpr);
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  const g2 = cv.getContext('2d'), now = sharedNow(), code = C(), sc = S.score;
  g2.fillStyle = 'rgb(0 0 0 / 0.25)'; g2.fillRect(0, 0, W, H); // trails
  const cx = W / 2, cy = H / 2, Rmax = Math.min(W, H) * 0.42;
  const ls = letters();
  const ids = isHost ? awakeIds() : Object.keys(S.assign);
  const codeOn = code.playing && now >= code.startAt;
  const c = codeOn ? cycleAt(code.tempo, now) : null;
  const st = sc.playing ? (now - sc.T0) / 1000 : null;
  ls.forEach((g, gi) => {
    const R = Rmax * (0.45 + 0.55 * (gi + 1) / ls.length);
    g2.strokeStyle = groupColor(g).replace(/\)$/, ' / 0.18)'); g2.lineWidth = 1 * dpr;
    g2.beginPath(); g2.arc(cx, cy, R, 0, 6.283); g2.stroke();
    for (const id of ids) {
      const a = S.assign[id];
      if (!a || a[0] !== g) continue;
      let p = null;
      if (codeOn) p = phoneCycle(code, g, a[1], c);
      else if (st !== null) {
        // The score: the loudest sound of the group, as on the phones
        let best = null, bg = 0.001;
        for (const L of comp.layers) if (L.group === g && st >= L.start && st <= L.stop) { const v = valueAt(L.gain, st); if (v > bg) { bg = v; best = L; } }
        const dur = best && durations[scoreURL(best.sound)];
        if (dur) p = layerPos(best, effectiveDrift(best, sc.overrides), a[1], st, dur, comp.spread) / dur;
      }
      const an = -Math.PI / 2 + ((p ?? (now / 20000 + a[1] * 0.07)) % 1) * 6.283;
      g2.fillStyle = groupColor(g).replace(/\)$/, p === null ? ' / 0.35)' : ')');
      g2.beginPath(); g2.arc(cx + Math.cos(an) * R, cy + Math.sin(an) * R, 4 * dpr, 0, 6.283); g2.fill();
    }
  });
  $('projInfo').textContent = `${ids.length} ${ids.length === 1 ? 'PHONE' : 'PHONES'} · ROOM ${room}`;
}

function renderLoop() {
  renderStatus();
  renderDrift();
  renderCalib();
  drawTimeline();
  if ($('proj').open) drawProjector();
  requestAnimationFrame(renderLoop);
}

// ═══════════════════════════════════════════════════════════════════════════════
// BOOT
// ═══════════════════════════════════════════════════════════════════════════════
const DEFAULT_CODE = `setcps(0.5)

$: s("bd*2 [~ bd] bd sd")

$: note("<c3 eb3 g3 bb2>*4").s("sawtooth").lpf(900)
  .decay(0.15).sustain(0).orbit(1)

$: s("hh*8").gain(0.5).orbit(2)

$: note("c5 [eb5 g5] bb5 g5").s("triangle").room(0.4).orbit("<1 2>")
`;

$('roomTxt').textContent = room;
$('joinLink').href = $('joinLink').textContent = phoneURL;
$('perfLink').value = performerURL;
if (/^(localhost|127\.|\[::1\])/.test(location.hostname)) {
  $('joinLink').insertAdjacentHTML('afterend',
    '<p class="hint" style="color:var(--c2);margin-top:0.5rem">Phones can’t open “localhost”. Open this page through a tunnel address instead (see the README).</p>');
}
try {
  const qr = qrcode(0, 'L');
  qr.addData(phoneURL);
  qr.make();
  const svg = qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
  $('qr').innerHTML = $('qrBig').innerHTML = $('projQr').innerHTML = svg;
} catch (e) { /* QR library unavailable: the link is still there */ }
$('qr').addEventListener('click', ev => { if (ev.currentTarget.firstChild) $('qrOverlay').showModal(); });
$('qrOverlay').addEventListener('click', () => $('qrOverlay').close());
$('projBtn').onclick = () => $('proj').showModal();
$('proj').addEventListener('click', () => $('proj').close());
$('copyPerfBtn').onclick = () => { navigator.clipboard && navigator.clipboard.writeText(performerURL); $('copyPerfBtn').textContent = 'Copied'; setTimeout(() => { $('copyPerfBtn').textContent = 'Copy'; }, 1500); };

const codeEl = $('code');
codeEl.value = store.get('mx-code') || DEFAULT_CODE;
codeEl.addEventListener('keydown', ev => {
  const mod = ev.ctrlKey || ev.metaKey;
  if (mod && ev.key === 'Enter') { ev.preventDefault(); playCode(); }
  else if (mod && ev.key === '.') { ev.preventDefault(); request({ type: 'codeStop', slot: me }); }
  else if (ev.key === 'Tab' && !ev.shiftKey) { ev.preventDefault(); document.execCommand('insertText', false, '  '); }
});
document.addEventListener('keydown', ev => {
  if ((ev.ctrlKey || ev.metaKey) && ev.key === '.' && document.activeElement !== codeEl) { ev.preventDefault(); request({ type: 'codeStop', slot: me }); }
});
codeEl.addEventListener('input', () => store.set('mx-code', codeEl.value));
$('nameCtrl').value = myName;
$('nameCtrl').onchange = () => { myName = $('nameCtrl').value.trim() || myName; store.set('mx-name', myName); sendPerf(); };
$('evalBtn').onclick = playCode;
$('stopBtn').onclick = () => request({ type: 'codeStop', slot: me });

$('scoreSel').onchange = ev => { if (ev.target.value !== 'link') request({ type: 'scoreSelect', idx: +ev.target.value }); };
$('linkBtn').onclick = loadLinkHere;
$('linkCtrl').addEventListener('keydown', ev => { if (ev.key === 'Enter') loadLinkHere(); });
$('scoreBtn').onclick = async () => {
  await startAudio();
  request(S.score.playing ? { type: 'scoreStop' } : { type: 'scoreStart', from: parseTime($('fromCtrl').value || '0') || 0 });
};
$('ratioCtrl').oninput = updateRatio;
$('followBtn').onclick = () => request({ type: 'override', d: null });
$('timeline').addEventListener('click', timelineClick);
$('timeline').addEventListener('mousemove', ev => { ev.currentTarget.style.cursor = laneAt(ev) && laneAt(ev) !== 'room' ? 'pointer' : ''; });

$('groupsCtrl').onchange = ev => request({ type: 'groups', n: +ev.target.value });
$('weightsCtrl').onchange = ev => {
  if (!parseWeights(ev.target.value, S.groups)) { ev.target.style.borderColor = themeColor('--c2'); return; }
  ev.target.style.borderColor = '';
  request({ type: 'weights', text: ev.target.value });
};
$('keepCtrl').onchange = ev => request({ type: 'keep', on: ev.target.checked });
$('modeSel').onchange = ev => request({ type: 'mode', mode: ev.target.value });
$('spreadCtrl').oninput = ev => sendThrottled('spread', { type: 'spread', r1: +ev.target.value, glide: +$('glideCtrl').value });
$('alignAllBtn').onclick = () => request({ type: 'align', g: 'all' });

$('sinkFindBtn').onclick = findDevices;
$('sinkSel').onchange = ev => {
  store.set('mx-sink', ev.target.value);
  // The output device is chosen when the page starts: reload onto it
  $('chanTxt').textContent = 'Switching output…';
  setTimeout(() => location.reload(), 300);
};
$('playRoomCtrl').onchange = applyLocal;
$('monitorCtrl').onchange = applyLocal;
$('volCtrl').oninput = () => { const v = +$('volCtrl').value; $('volVal').textContent = v.toFixed(2); if (audioOn) setVolume(v); };

$('codeInfoCtrl').onchange = ev => request({ type: 'codeInfo', on: ev.target.checked });
$('dealBtn').onclick = () => request({ type: 'redeal' });
$('calibBtn').onclick = () => request({ type: 'calib' });
$('standbyBtn').onclick = () => request({ type: 'standby' });
$('themeBtn').onclick = toggleTheme;
document.addEventListener('pointerdown', () => { if (!audioOn) startAudio(); });

renderAll();
renderRoster();
setInterval(renderRoster, 1000);
setInterval(tendRoom, 1000);
setInterval(sendPerf, 3000);
setInterval(() => { if (!isHost) clock.ping(); }, 2500);
setInterval(() => scorePlayer.checkDrift(), 4000);
setInterval(() => { if (isHost) { publishState(); claimHost(); } }, HEARTBEAT_MS); // heartbeat: fresh signature, fresh time
setTimeout(() => { if (isHost && !adopted) publishState(); }, 1500); // a new room: publish the first state
loadDurations(comp.sounds.map(scoreURL));
requestAnimationFrame(renderLoop);
initEngine({ ctx: ownCtx }).then(() => { $('audioTxt').textContent = 'AUDIO OFF — CLICK'; renderOutput(); });

// For tests from the console
window.mx = { get S() { return S; }, player, scorePlayer, request, get isHost() { return isHost; }, clock, me, phoneURL, performerURL, playCode, roster };

// For the desktop simulator (desktop/): what it needs from the conductor page
window.__conductor = {
  room, phoneURL, broker: BROKER_URL,
  get isHost() { return isHost; },
  connected: () => !!client.connected,
  net: () => $('netTxt').textContent,
  roster: () => awakeIds().length,
  playing: () => !!S.score.playing,
  epoch: () => S.score.epoch,
  title: () => comp.title,
  toggleScore: () => $('scoreBtn').click(),
  selectScore: title => {
    const i = SCORES.findIndex(s => s.title === title);
    if (i >= 0) request({ type: 'scoreSelect', idx: i });
    return i;
  },
};
