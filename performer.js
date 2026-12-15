// ═══════════════════════════════════════════════════════════════════════════════
// PHONE — one person in the room, one member of a group.
// Keeps its clock on the host's, checks that every command is signed by the
// performers, plays its part of the live code (engine.js) and of the score
// (scoreplay.js), and shows it as an orbit:
//
//   · the circle turns with the music; a grey hand shows where phone 1 of the
//     group is, so drift is something you can see: your hand pulls away from it
// No code is ever shown. Everything technical is behind ⚙︎.
// ═══════════════════════════════════════════════════════════════════════════════

import {
  initEngine, resumeAudio, setVolume, masterNode, audioContext, Player,
  cycleAt, cpsAt, phoneCycle, ctxTimeFor, driftRatioAt,
} from './engine.js';
import { ScorePlayer } from './scoreplay.js';
import { Visuals } from './visuals.js';

const $ = id => document.getElementById(id);
const room = params.get('room');
const T = room ? topics(room) : null;

const store = {
  get(k)    { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
};

// One id per tab (survives a reload; two tabs on one device are two phones)
const myId = (() => {
  try {
    const id = sessionStorage.getItem('mx-id') || randomId(8);
    sessionStorage.setItem('mx-id', id);
    return id;
  } catch (e) { return randomId(8); }
})();

let trimMs = +(store.get('mx-trim') || 0); // manual latency trim, + = play earlier
let client = null, state = null, joined = false, seenSeq = 0, badSignature = false;
let verifyKey = null, keyError = null;
try { verifyKey = await importVerifier(hashParams.get('pk')); } catch (e) { keyError = e.message; }

// ═══════════════════════════════════════════════════════════════════════════════
// CLOCK
// ═══════════════════════════════════════════════════════════════════════════════
const clock = new Clock({
  id: myId,
  publishPing: m => { if (client && client.connected) client.publish(T.ping, JSON.stringify(m)); },
  onSynced: () => { dropIfStale(); applyState(); },
});
const sharedNow = () => clock.now();

// A state that was issued long ago is a replay (or the host is gone): wait
// for the host's next heartbeat instead
function dropIfStale() {
  if (state && clock.synced && state.iat < sharedNow() - STALE_MS) state = null;
}

// ═══════════════════════════════════════════════════════════════════════════════
// PLAYING
// ═══════════════════════════════════════════════════════════════════════════════
let compiledVer = 0, compileErr = null;

const player = new Player({
  sharedNow, offset: () => clock.offset, trim: () => trimMs,
  onNote: n => noteIn(n),
  onCompiled: (slot, ver, err) => {
    if (ver >= compiledVer) { compiledVer = ver; compileErr = err; player.errors.clear(); }
    sendPresence();
  },
  onError: msg => { compileErr = msg; sendPresence(); },
});

const score = new ScorePlayer({ sharedNow, offset: () => clock.offset, trim: () => trimMs, onChange: () => sendPresence() });

const myAssign = S => (S && S.assign && S.assign[myId]) || null;

function applyState() {
  if (!joined || !clock.synced || !state) { player.setRole(null); score.set(state, null); return renderStatus(); }
  const a = myAssign(state);
  player.setState(state);
  player.setRole(a ? { group: a[0], rank: a[1] } : null);
  score.set(state, a ? { group: a[0], rank: a[1] } : null);
  renderStatus();
}

// ═══════════════════════════════════════════════════════════════════════════════
// NETWORK
// ═══════════════════════════════════════════════════════════════════════════════
function sendPresence() {
  if (!client || !client.connected) return;
  const ctx = joined ? audioContext() : null;
  client.publish(T.presence, JSON.stringify({
    id: myId, rtt: clock.minRtt, jitter: clock.jitter,
    lat: ctx ? ((ctx.outputLatency || ctx.baseLatency || 0) * 1000) : null,
    assign: myAssign(state), ver: compiledVer, err: compileErr, late: player.late,
    ready: state && state.score && state.score.score ? score.ready(state.score) : true,
  }));
}

function connect() {
  client = connectBroker('ph-' + myId + '-' + randomId(3), {
    topic: T.presence, payload: JSON.stringify({ id: myId, gone: true }), qos: 0, retain: false,
  });
  client.on('connect', () => {
    client.subscribe([T.state, T.pong(myId), T.calib]);
    clock.burst();
    sendPresence();
    renderStatus();
  });
  client.on('reconnect', () => setStatus('RECONNECTING…'));
  client.on('offline',   () => setStatus('OFFLINE'));
  client.on('message', async (topic, buf) => {
    const t1 = localNow(); // before anything else: the clock needs the arrival time
    const m = await openMessage(buf, verifyKey);
    if (!m) { badSignature = true; return renderStatus(); } // not from our performers: ignore it
    badSignature = false;
    if (topic === T.pong(myId)) return clock.onPong(m, t1);
    if (topic === T.state) {
      if (m.v !== 3 || !(m.seq > seenSeq)) return;                       // old, or a replay
      if (clock.synced && m.iat < sharedNow() - STALE_MS) return;         // issued long ago: a replay
      seenSeq = m.seq;
      state = m;
      return applyState();
    }
    if (topic === T.calib && m.seq > seenCalib) { seenCalib = m.seq; onCalib(m); }
  });
}
let seenCalib = 0;

// ═══════════════════════════════════════════════════════════════════════════════
// JOIN (needs a tap: browsers only start audio after a user gesture)
// ═══════════════════════════════════════════════════════════════════════════════
// A locked phone drops off the broker, so the screen must never sleep. Ask
// again whenever the wake lock is released; without Wake Lock, play a tiny
// muted looping video, which keeps most phones awake.
let wakeLock = null, wakePending = false, keepVideo = null;
async function keepAwake() {
  if (!joined || document.visibilityState !== 'visible') return;
  if (wakeLock && !wakeLock.released) return;
  if ('wakeLock' in navigator && !wakePending) {
    wakePending = true;
    try {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; setTimeout(keepAwake, 1000); });
      wakePending = false;
      return;
    } catch (e) { wakePending = false; }
  }
  if (!keepVideo) {
    keepVideo = document.createElement('video');
    keepVideo.src = 'keepawake.mp4';
    keepVideo.muted = true; keepVideo.loop = true;
    keepVideo.setAttribute('playsinline', ''); keepVideo.setAttribute('muted', '');
    keepVideo.className = 'keep-video';
    document.body.appendChild(keepVideo);
  }
  if (keepVideo.paused) keepVideo.play().catch(() => {});
}

// 0.1 s of silence as a WAV (older iOS: playing it switches to the "playback" session)
function silentWav() {
  const n = 800, b = new DataView(new ArrayBuffer(44 + n));
  const w = (o, str) => [...str].forEach((ch, i) => b.setUint8(o + i, ch.charCodeAt(0)));
  w(0, 'RIFF'); b.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); b.setUint32(16, 16, true);
  b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, 8000, true); b.setUint32(28, 8000, true);
  b.setUint16(32, 1, true); b.setUint16(34, 8, true); w(36, 'data'); b.setUint32(40, n, true);
  for (let i = 0; i < n; i++) b.setUint8(44 + i, 128);
  return URL.createObjectURL(new Blob([b], { type: 'audio/wav' }));
}

let analyser = null, levelBuf = null;
async function join() {
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {} // iOS: through the silent switch
  try {
    const silent = new Audio(silentWav());
    silent.loop = true; silent.setAttribute('playsinline', '');
    silent.play().catch(() => {});
  } catch (e) {}
  const started = resumeAudio(); // synchronously inside the tap
  $('joinBtn').disabled = true;
  $('joinBtn').textContent = 'Loading…';
  await started;
  await initEngine();
  setVolume(+$('volCtrl').value);
  // What this phone is playing, for the light
  analyser = audioContext().createAnalyser();
  analyser.fftSize = 1024;
  levelBuf = new Float32Array(analyser.fftSize);
  masterNode().connect(analyser);

  joined = true;
  keepAwake();
  document.body.classList.add('joined');
  connect();

  setInterval(() => clock.ping(), 2500);
  setInterval(sendPresence, 3000);
  setInterval(() => score.checkDrift(), 4000);
  setInterval(renderStatus, 1000);
  setInterval(keepAwake, 10000);
  setInterval(dropIfStale, 5000);
  requestAnimationFrame(renderLoop);
}
window.mxJoin = join; // for tests

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || !joined) return;
  audioContext().resume();
  keepAwake();
  sendPresence(); // tell the host we're back (clears "asleep")
  clock.burst(6, 150);
  setTimeout(() => score.checkDrift(), 1200);
});

// ═══════════════════════════════════════════════════════════════════════════════
// CALIBRATION AND TEST SOUND
// ═══════════════════════════════════════════════════════════════════════════════
function beep(t) {
  const ctx = audioContext();
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.value = 880;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.5, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
  o.connect(g).connect(masterNode());
  o.start(t); o.stop(t + 0.45);
  return o;
}

function pinged(ms) {
  setTimeout(() => {
    document.body.classList.add('pinged');
    setTimeout(() => document.body.classList.remove('pinged'), 350);
  }, Math.max(0, ms));
}

function testSound() {
  if (!joined) return;
  audioContext().resume();
  beep(audioContext().currentTime + 0.02);
  pinged(0);
}

let calibBeep = null;
function onCalib(m) {
  if (calibBeep) { try { calibBeep.stop(); } catch (e) {} calibBeep = null; }
  const i = (m.order || []).indexOf(myId);
  if (i < 0 || !joined || !clock.synced) return;
  const tShared = m.t0 + i * m.gap;
  const at = ctxTimeFor(tShared, clock.offset, trimMs);
  if (at < audioContext().currentTime - 0.1) return; // arrived after our turn
  audioContext().resume();
  calibBeep = beep(Math.max(at, audioContext().currentTime + 0.01));
  pinged(tShared - sharedNow());
}

// ═══════════════════════════════════════════════════════════════════════════════
// STATUS AND SETTINGS
// ═══════════════════════════════════════════════════════════════════════════════
let statusOverride = null;
function setStatus(txt) { statusOverride = txt; renderStatus(); }

function renderStatus() {
  let txt, warn = false;
  if (!room) { txt = 'OPEN THE LINK FROM THE QR CODE'; warn = true; }
  else if (keyError) { txt = keyError.toUpperCase(); warn = true; }
  else if (!verifyKey) { txt = 'THIS LINK HAS NO KEY — SCAN THE QR CODE AGAIN'; warn = true; }
  else if (!client || !client.connected) txt = statusOverride || 'CONNECTING…';
  else if (!clock.synced) txt = localNow() - clock.lastPong > 5000 && !clock.samples.length ? 'WAITING FOR THE PERFORMERS' : 'FINDING THE BEAT…';
  else if (!state) { txt = badSignature ? 'WRONG KEY — SCAN THE QR CODE AGAIN' : 'WAITING FOR THE PERFORMERS'; warn = badSignature; }
  else if (!myAssign(state)) txt = 'JOINING A GROUP…';
  else {
    const a = myAssign(state), C = state.code, sc = state.score;
    const codeOn = C && C.playing, scoreOn = sc && sc.playing;
    if (audioContext().state !== 'running') { txt = 'SOUND IS BLOCKED — TAP ⚙︎ THEN TEST SOUND'; warn = true; }
    else if ((state.muted || []).includes(a[0])) txt = 'RESTING';
    else if (codeOn || scoreOn) txt = 'PLAYING';
    else txt = 'READY';
    if (score.missing.length) { txt += ' · A SOUND DID NOT LOAD'; warn = true; }
  }
  if (client && client.connected) statusOverride = null;
  $('statusTxt').textContent = txt;
  $('statusTxt').classList.toggle('warn', warn);
  $('statsTxt').textContent = clock.synced
    ? `sync ±${clock.jitter.toFixed(1)} ms · rtt ${Math.round(clock.minRtt)} ms · late notes ${player.late} · drift ${score.driftMs.toFixed(1)} ms`
      + (compileErr ? ` · code error: ${compileErr}` : '')
    : '';
}

function updateVol() {
  const v = +$('volCtrl').value;
  $('volVal').textContent = v.toFixed(2);
  if (joined) setVolume(v);
}
function updateTrim() {
  trimMs = +$('trimCtrl').value;
  store.set('mx-trim', trimMs);
  $('trimVal').textContent = (trimMs > 0 ? '+' : '') + trimMs + ' ms';
}

// ═══════════════════════════════════════════════════════════════════════════════
// THE ORBIT
// ═══════════════════════════════════════════════════════════════════════════════
const canvas = $('stage');
const g2 = canvas.getContext('2d');
let W = 0, H = 0, dpr = 1;
function fit() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  W = Math.round(innerWidth * dpr); H = Math.round(innerHeight * dpr);
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
}

function renderLoop() {
  fit();
  const a = myAssign(state), standby = renderStandby();
  g2.fillStyle = '#000'; g2.fillRect(0, 0, W, H);
  syncVisuals(standby || !joined ? null : a);
  if (standby || !joined) { requestAnimationFrame(renderLoop); return; }
  document.body.classList.add('look-ring');
  renderClassic(a); renderHud(a);
  requestAnimationFrame(renderLoop);
}

// ── Ring view, as in Phase Study ───────────────────────────────────────────────
// The big letter, "Group · phone k", the status, what is playing, and the ring:
// this phone's hand (thick, its group's colour) against phone 1's (thin, grey).
// The hands follow the score's loudest sound; with no score, the live code's cycle.
function renderClassic(a) {
  const S = state;
  const big = $('classicBig'), txt = a ? a[0] : '·';
  if (big.textContent !== txt) big.textContent = txt;
  big.style.color = a ? groupColor(a[0]) : themeColor('--mid');
  $('classicSub').textContent = a ? `Group · phone ${a[1]}` : 'Group';
  $('classicStatus').textContent = $('statusTxt').textContent;
  $('classicCredit').textContent = (S && S.score && S.score.playing && S.score.score && S.score.score.credit) || '';

  const col = a ? groupColor(a[0]) : themeColor('--mid');
  const { hands, now } = classicHands(a);
  if ($('classicNow').textContent !== now) $('classicNow').textContent = now;
  drawClassicRing($('classicRing'), hands);
  renderCodeIn(col);
}

// The ring's hands and the "now" line, for this phone's assignment `a`
function classicHands(a) {
  const S = state, hands = [], col = a ? groupColor(a[0]) : themeColor('--mid');
  let now = '';
  const n = score.now();
  const C = S && S.code, t = sharedNow();
  if (a && n.mine !== null) {
    now = `${fmtTime(n.st)} · sound ${n.sound} · ratio ${n.ratio.toFixed(4)} · spread ${n.spread.toFixed(4)}`;
    hands.push({ pos: n.first, color: themeColor('--mid'), width: 2 });
    if (a[1] !== 1) hands.unshift({ pos: n.mine, color: col, width: 4 }); else hands[0] = { ...hands[0], color: col, width: 4 };
  } else if (a && C && C.playing && t >= C.startAt) {
    const c = cycleAt(C.tempo, t), mine = phoneCycle(C, a[0], a[1], c), first = phoneCycle(C, a[0], 1, c);
    now = `live code · cycle ${mine.toFixed(2)} · drift ${driftRatioAt(C.drift && C.drift[a[0]], c).toFixed(4)}`;
    hands.push({ pos: first % 1, color: themeColor('--mid'), width: 2 });
    if (a[1] !== 1) hands.unshift({ pos: mine % 1, color: col, width: 4 }); else hands[0] = { ...hands[0], color: col, width: 4 };
  } else if (n.st !== null && n.st < 0) now = `starts in ${Math.ceil(-n.st)} s`;
  return { hands, now };
}

// ── The live code reaching this phone ─────────────────────────────────────────
// Every note this phone plays comes from one line of someone's code (Strudel
// says which characters made it). One row per line: who, which line, the line
// itself, what it plays now, how many notes; the dot flashes when a note sounds.
const codeRows = new Map();   // `${slot}:${line}` → { who, line, src, what, n, times: [t…], last }
function noteIn(n) {
  hits.push(n.t); hits.sort((x, y) => x - y); if (hits.length > 64) hits.shift();
  const S = state, sl = S && S.code && S.code.slots && S.code.slots[n.slot];
  const prog = sl && sl.programs.find(p => p.ver === n.ver);
  let line = null, src = '';
  if (prog && n.loc && n.loc.length) {
    const at = Math.min(...n.loc.map(l => l.start));
    const before = prog.code.slice(0, at);
    line = before.split('\n').length;
    src = (prog.code.split('\n')[line - 1] || '').trim();
  }
  const key = `${n.slot}:${line}`;
  const row = codeRows.get(key) || { who: (sl && sl.name) || n.slot, line, src, n: 0, times: [], last: 0 };
  const v = n.value || {};
  row.what = [v.note !== undefined ? `note ${v.note}` : v.n !== undefined ? `n ${v.n}` : null, v.s ? `${v.s}` : null].filter(Boolean).join(' · ');
  row.src = src || row.src; row.n++; row.times.push(n.t); row.last = Math.max(row.last, n.t);
  if (row.times.length > 32) row.times.splice(0, row.times.length - 32);
  codeRows.set(key, row);
}

let codeInHTML = '';
function renderCodeIn(col) {
  const box = $('codeIn'), now = sharedNow();
  if (!state || state.codeInfo === false) { if (codeInHTML) { box.innerHTML = codeInHTML = ''; } return; }
  // Lines heard in the last 8 s, in code order
  for (const [k, r] of codeRows) if (now - r.last > 8000) codeRows.delete(k);
  const rows = [...codeRows.entries()].sort((a, b) => a[1].who.localeCompare(b[1].who) || (a[1].line || 0) - (b[1].line || 0)).slice(0, 8);
  const html = rows.length ? '<div class="ci-head">live code reaching this phone</div>' + rows.map(([k, r]) =>
    `<div class="ci-row" data-k="${escapeHTML(k)}"><span class="ci-dot"></span><span><span class="ci-who">${escapeHTML(r.who)} · line ${r.line ?? '?'}</span> · <span data-w>${escapeHTML(r.what)}</span>` +
    `<span class="ci-src">${escapeHTML(r.src)}</span></span><span class="ci-n" data-n></span></div>`).join('') : '';
  if (html !== codeInHTML) { box.innerHTML = codeInHTML = html; }
  for (const el of box.querySelectorAll('.ci-row')) {
    const r = codeRows.get(el.dataset.k);
    if (!r) continue;
    // The newest note of this line that has already sounded
    let heard = 0, count = 0;
    for (const t of r.times) if (t <= now) { heard = Math.max(heard, t); count++; }
    const flash = heard ? Math.exp(-(now - heard) / 180) : 0;
    const dot = el.firstChild;
    dot.style.color = col; dot.style.opacity = (0.15 + 0.85 * flash).toFixed(2);
    dot.style.transform = `scale(${(1 + 0.6 * flash).toFixed(2)})`;
    const nEl = el.querySelector('[data-n]'), wEl = el.querySelector('[data-w]');
    const nTxt = `${r.n - r.times.filter(t => t > now).length}`;
    if (nEl.textContent !== nTxt) nEl.textContent = nTxt;
    if (wEl.textContent !== r.what) wEl.textContent = r.what;
  }
}

function drawClassicRing(canvas, hands) {
  const r0 = canvas.getBoundingClientRect();
  if (!r0.width) return;
  const w = Math.round(r0.width * dpr), h = Math.round(r0.height * dpr);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  const c = canvas.getContext('2d');
  const cx = w / 2, cy = h / 2, R = Math.min(w, h) / 2 - 10 * dpr;
  const ang = p => -Math.PI / 2 + p * Math.PI * 2;
  c.clearRect(0, 0, w, h);
  c.strokeStyle = themeColor('--dim'); c.lineWidth = 1.5 * dpr;
  c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.stroke();
  [...hands].reverse().forEach(({ pos, color, width = 2 }) => {
    const an = ang(pos), x = cx + Math.cos(an) * R, y = cy + Math.sin(an) * R;
    c.strokeStyle = color; c.fillStyle = color; c.lineWidth = width * dpr;
    c.beginPath(); c.moveTo(cx, cy); c.lineTo(x, y); c.stroke();
    c.beginPath(); c.arc(x, y, (width + 3) * dpr, 0, Math.PI * 2); c.fill();
  });
  c.fillStyle = themeColor('--fg');
  c.beginPath(); c.arc(cx, cy, 3 * dpr, 0, Math.PI * 2); c.fill();
}

// ═══════════════════════════════════════════════════════════════════════════════
// VISUALS — the performers' Hydra code, full screen under the ring. Its time is
// the shared clock since the visuals began, plus this phone's drift in the live
// code (group drift and spread), so the picture dephases with the sound.
// ═══════════════════════════════════════════════════════════════════════════════
// While a score plays, `time` also carries the score's drift: this phone is
// `ahead` seconds ahead of phone 1 of group A. When the loudest sound changes
// (a new layer, a new `ahead`), the jump is carried and eased out over a few s.
const visuals = new Visuals($('hydra'), { timeFn: visualTime, varsFn: visualVars, scale: 0.5 });
let visualsCode = null, hit = 0, lastVars = 0;
const hits = []; // shared ms at which live-coded notes are heard here
const sAhead = { layer: null, v: 0, carry: 0 };
function visualTime() {
  const v = state && state.hydra, C = state && state.code;
  if (!v) return 0;
  const t = sharedNow();
  let s = (t - v.at) / 1000;
  const a = myAssign(state);
  if (a && C && C.playing && C.tempo) {
    const c = cycleAt(C.tempo, t), cps = cpsAt(C.tempo, t) || 0.5;
    s += (phoneCycle(C, a[0], a[1], c) - c) / cps;
  }
  return s + sAhead.v + sAhead.carry;
}
function visualVars() {
  const now = performance.now(), dt = Math.min(0.25, (now - (lastVars || now)) / 1000); lastVars = now;
  hit *= Math.exp(-dt / 0.25);
  const tn = sharedNow();
  while (hits.length && hits[0] <= tn) { hits.shift(); hit = 1; }
  sAhead.carry *= Math.exp(-dt / 3);
  const sc = state && state.score, a = myAssign(state), C = state && state.code;
  const n = sc && sc.playing ? score.now() : null;
  let ahead = 0;
  if (n && n.mine !== null) {
    ahead = n.ahead || 0;
    if (n.layer !== sAhead.layer) { if (sAhead.layer) sAhead.carry += sAhead.v - ahead; sAhead.layer = n.layer; }
  } else if (sAhead.layer) { sAhead.carry += sAhead.v; sAhead.layer = null; }
  sAhead.v = ahead;
  const has = n && n.mine !== null;
  let cycle = 0, live = null;
  if (a && C && C.playing && C.tempo && tn >= C.startAt) {
    const c = cycleAt(C.tempo, tn), cps = cpsAt(C.tempo, tn) || 0.5;
    const mine = phoneCycle(C, a[0], a[1], c), first = phoneCycle(C, a[0], 1, c), a1 = phoneCycle(C, 'A', 1, c);
    cycle = Math.max(0, mine);
    live = { phase: ((mine % 1) + 1) % 1, ref: ((first % 1) + 1) % 1, gap: (((mine - first) % 1) + 1) % 1, ahead: (mine - a1) / cps };
  }
  // With the score playing, its sound sets phase, ref, gap and ahead; with only
  // live code, its cycle does (this phone's against phone 1 of its group and of A)
  return {
    phase: has ? n.mine : live ? live.phase : 0, ref: has ? n.first : live ? live.ref : 0,
    gap: has ? ((n.mine - n.first) % 1 + 1) % 1 : live ? live.gap : 0,
    ratio: has ? n.ratio : 1, spread: has ? n.spread : 1, ahead: has ? ahead : live ? live.ahead : 0,
    level: n ? n.level || 0 : 0, stime: n && n.st > 0 ? n.st : 0, hit, cycle,
    group: a ? Math.max(0, LETTERS.indexOf(a[0])) : 0, rank: a ? a[1] : 1,
  };
}
function syncVisuals(a) {
  const v = state && state.hydra;
  const mine = !!(v && v.code && a && (v.groups === 'all' || String(v.groups).includes(a[0])));
  document.body.classList.toggle('hydra-on', mine);
  document.body.classList.toggle('hydra-bare', mine && !!v.bare);
  const code = mine ? v.code : null;
  if (code === visualsCode) return;
  visualsCode = code;
  if (!code) { visuals.stop(); return; }
  visuals.run(code).catch(e => console.warn('visuals:', e.message));
}

// Group letter and phone number (no text messages on the phones)
function renderHud(a) {
  const txt = a ? a[0] : '·';
  if ($('groupTxt').textContent !== txt) $('groupTxt').textContent = txt;
  $('groupTxt').style.color = a ? groupColor(a[0]) : '#777';
  $('rankTxt').textContent = a ? `PHONE ${a[1]}` : '';
}

// Standby: the performers black out every screen (phones stay awake and synced)
let peekUntil = 0;
function renderStandby() {
  const on = !!(state && state.standby) && joined && localNow() > peekUntil;
  document.body.classList.toggle('standby', on);
  if (on) {
    const dot = $('standbyDot');
    const cls = !client || !client.connected ? 'off' : !clock.synced ? 'wait' : 'ok';
    if (dot.dataset.state !== cls) dot.dataset.state = cls;
  }
  return on;
}

// ── Boot ──────────────────────────────────────────────────────────────────────
$('roomTxt').textContent = room || '—';
$('trimCtrl').value = trimMs;
updateTrim();
$('joinBtn').onclick = join;
$('testBtn').onclick = testSound;
$('volCtrl').oninput = updateVol;
$('trimCtrl').oninput = updateTrim;
$('gearBtn').onclick = () => $('panel').showModal();
$('panelClose').onclick = () => $('panel').close();
$('standbyScreen').onclick = () => { peekUntil = localNow() + 5000; };
if (!room || !verifyKey) {
  $('joinBtn').disabled = true;
  $('joinHint').textContent = !room ? 'Open the link from the QR code.'
    : keyError || 'This link has no key: scan the QR code again.';
}
requestAnimationFrame(renderLoop);
initEngine(); // load Strudel and the default sounds while people read the screen

// For the desktop simulator (desktop/): what it needs from a phone page
window.__phone = {
  get joined() { return joined; },
  join,
  myId,
  ctx: () => audioContext(),
  master: () => masterNode(),
  flash: pinged,
  status() {
    const S = state, a = myAssign(S), { hands, now } = classicHands(a);
    return {
      status: $('statusTxt').textContent, now,
      label: a ? a[0] + a[1] : '·', group: a ? a[0] : null,
      color: a ? groupColor(a[0]) : '',
      groupMuted: !!(S && a && (S.muted || []).includes(a[0])),
      hands: hands.map(h => ({ pos: h.pos, color: h.color, width: h.width })),
      connected: !!(client && client.connected), synced: clock.synced,
      jitter: clock.jitter, rtt: clock.minRtt,
      flash: document.body.classList.contains('pinged'),
    };
  },
};

// For tests and debugging from the console
window.mx = {
  get state() { return state; }, player, score, clock, myId,
  get assign() { return myAssign(state); },
  visuals, visualTime, visualVars,
};
