// ═══════════════════════════════════════════════════════════════════════════════
// PHONE — one person in the room, one member of a group.
// Keeps its clock on the host's, checks that every command is signed by the
// performers, plays its part of the live code (engine.js) and of the score
// (scoreplay.js), and shows it as an orbit:
//
//   · the circle turns with the music; a faint hand shows where phone 1 of the
//     group is, so drift is something you can see: your hand pulls away from it
//   · the screen glows in the group's colour, as bright as this phone is loud
//   · live-coded notes are sparks; the score is a slow tide around the circle
//   · when everything aligns, the hands meet and the ring pulses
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
let calm = store.get('mx-calm') === '1';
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
const sparks = []; // notes to show: { t (shared ms when heard), shown }

const player = new Player({
  sharedNow, offset: () => clock.offset, trim: () => trimMs,
  onNote: n => { sparks.push({ t: n.t, born: null }); if (sparks.length > 200) sparks.splice(0, sparks.length - 200); noteIn(n); },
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

// Stars: the same sky every time on this phone
const stars = (() => {
  let s = [...myId].reduce((h, ch) => Math.imul(h ^ ch.charCodeAt(0), 16777619), 2166136261) >>> 0;
  const rnd = () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) ^ Math.imul(s ^ (s >>> 13), 3266489909)) >>> 0) / 4294967296;
  return Array.from({ length: 70 }, () => ({ x: rnd(), y: rnd(), r: 0.4 + rnd() * 1.1, a: 0.15 + rnd() * 0.45, p: rnd() * 6.28 }));
})();

let glow = 0, tide = 0, lastGap = 0, pulse = 0, beat = 0, lastCycle = null, idleSpin = 0, lastFrame = performance.now();
const particles = [];
const hsl = (g, a) => groupColor(g).replace(/\)$/, ` / ${a})`); // the group's colour, see-through

// Where the hands are. Two clocks can turn at once:
//   score: { mine, first } positions 0–1 in this phone's loudest sound (as in Phase Study)
//   code:  { mine, first } this phone's live-code cycle
// and `others`: every other phone of the room on each ring, [{ g, pos }]
function hands(a) {
  const S = state, now = sharedNow(), out = { score: null, code: null };
  const C = S && S.code;
  if (C && C.playing && now >= C.startAt && (!C.stopAt || now < C.stopAt)) {
    const c = cycleAt(C.tempo, now), others = [];
    for (const [g, ranks] of Object.entries(S.ranks || {}))
      for (const r of ranks) if (!(g === a[0] && r === a[1])) others.push({ g, pos: phoneCycle(C, g, r, c) });
    out.code = { mine: phoneCycle(C, a[0], a[1], c), first: phoneCycle(C, a[0], 1, c), others };
  }
  const n = score.now();
  if (n.mine !== null) {
    const others = score.roomPositions(S).filter(p => !(p.g === a[0] && p.r === a[1]));
    out.score = { mine: n.mine, first: n.first, others };
  }
  return out.score || out.code ? out : null;
}

function level() {
  if (!analyser) return 0;
  analyser.getFloatTimeDomainData(levelBuf);
  let sum = 0;
  for (let i = 0; i < levelBuf.length; i++) sum += levelBuf[i] * levelBuf[i];
  return Math.min(1, Math.sqrt(sum / levelBuf.length) * 3.2);
}

function renderLoop(tNow) {
  const dt = Math.min(0.1, (tNow - lastFrame) / 1000); lastFrame = tNow;
  fit();
  const S = state, a = myAssign(S), standby = renderStandby();
  const g = a ? a[0] : null;
  const cx = W / 2, cy = H * 0.47, R = Math.min(W, H) * 0.3;
  g2.fillStyle = '#000'; g2.fillRect(0, 0, W, H);

  // Stars (twinkling slowly)
  const tw = tNow / 1000;
  for (const s of stars) {
    g2.globalAlpha = s.a * (0.75 + 0.25 * Math.sin(tw * 0.6 + s.p));
    g2.fillStyle = '#e8e4d9';
    g2.beginPath(); g2.arc(s.x * W, s.y * H, s.r * dpr, 0, 6.283); g2.fill();
  }
  g2.globalAlpha = 1;
  syncVisuals(standby || !joined ? null : a);
  if (standby || !joined) { requestAnimationFrame(renderLoop); return; }
  // The conductor chooses the phones' screen: the ring (as Phase Study) or stars and sparks
  const ringLook = !S || S.look !== 'stars';
  document.body.classList.toggle('look-ring', ringLook);
  if (ringLook) { renderClassic(a); renderHud(a); requestAnimationFrame(renderLoop); return; }

  // The light: as bright as this phone is loud. Rises fast, falls slowly;
  // calm light is softer and slower. Never flickers.
  const target = level() * (calm ? 0.35 : 0.85);
  const k = target > glow ? (calm ? 2.5 : 7) : (calm ? 0.8 : 2);
  glow += (target - glow) * Math.min(1, k * dt);
  if (g && glow > 0.003) {
    const grad = g2.createRadialGradient(cx, cy, R * 0.2, cx, cy, Math.max(W, H) * 0.75);
    grad.addColorStop(0, hsl(g, Math.min(0.9, glow)));
    grad.addColorStop(1, hsl(g, 0));
    g2.fillStyle = grad; g2.fillRect(0, 0, W, H);
  }

  const col = g ? groupColor(g) : '#777';
  const h = a ? hands(a) : null;
  // The score's tide: the ring thickens as the score part swells
  const sn = score.now();
  tide += ((sn.level || 0) - tide) * Math.min(1, 1.5 * dt);
  // Downbeats: a soft brightening on every new cycle of the live code
  if (h && h.code) {
    const cyc = Math.floor(h.code.mine);
    if (lastCycle !== null && cyc !== lastCycle) beat = 1;
    lastCycle = cyc;
  } else lastCycle = null;
  beat = Math.max(0, beat - dt * 2.5);

  const ang = p => -Math.PI / 2 + (p - Math.floor(p)) * Math.PI * 2;
  const tip = (p, r) => [cx + Math.cos(ang(p)) * r, cy + Math.sin(ang(p)) * r];
  // One ring per clock: the score outside (like Phase Study), the code inside;
  // with only one of them playing, it takes the outer ring
  const rings = [];
  if (h && h.score) rings.push({ ...h.score, R, kind: 'score' });
  if (h && h.code) rings.push({ ...h.code, R: h.score ? R * 0.62 : R, kind: 'code' });
  if (!rings.length) {
    idleSpin += dt * 0.05;
    rings.push({ mine: idleSpin, first: idleSpin, others: [], R, kind: 'idle' });
  }
  let pos = rings[0].mine, handR = rings[0].R;
  for (const ring of rings) {
    const rr = ring.R;
    // The ring itself (the score's ring swells with the score part, the code's brightens on the beat)
    g2.lineWidth = (1.5 + (ring.kind === 'score' ? tide * 10 : 0)) * dpr;
    g2.strokeStyle = g ? hsl(g, 0.22 + (ring.kind === 'code' ? 0.3 * beat : 0.3 * tide)) : 'rgb(255 255 255 / 0.15)';
    g2.beginPath(); g2.arc(cx, cy, rr, 0, 6.283); g2.stroke();
    // Everyone else in the room: a dot each, in their group's colour
    for (const o of ring.others || []) {
      const [ox, oy] = tip(o.pos, rr);
      g2.fillStyle = hsl(o.g, o.g === g ? 0.75 : 0.45);
      g2.beginPath(); g2.arc(ox, oy, (o.g === g ? 4 : 3) * dpr, 0, 6.283); g2.fill();
    }
    // Ghost hand: phone 1 of the group
    if (a && a[1] > 1 && ring.kind !== 'idle') {
      const [gx, gy] = tip(ring.first, rr);
      g2.strokeStyle = 'rgb(255 255 255 / 0.22)'; g2.lineWidth = 1.5 * dpr;
      g2.beginPath(); g2.moveTo(cx, cy); g2.lineTo(gx, gy); g2.stroke();
      if (ring === rings[0]) {
        // Align: the hands meet again
        let gap = Math.abs((ring.mine - ring.first) % 1); gap = Math.min(gap, 1 - gap);
        if (lastGap > 0.03 && gap < 0.004) pulse = 1;
        lastGap = gap;
      }
    }
    // This phone's hand
    const [hx, hy] = tip(ring.mine, rr);
    g2.strokeStyle = col; g2.lineWidth = (ring === rings[0] ? 3 : 2) * dpr; g2.globalAlpha = ring.kind === 'idle' ? 0.35 : 1;
    g2.beginPath(); g2.moveTo(cx, cy); g2.lineTo(hx, hy); g2.stroke();
    g2.fillStyle = col;
    g2.beginPath(); g2.arc(hx, hy, ((ring === rings[0] ? 5 : 4) + 3 * (ring.kind === 'code' ? beat : 0)) * dpr, 0, 6.283); g2.fill();
    g2.globalAlpha = 1;
    if (ring.kind === 'code') { pos = ring.mine; handR = rr; } // sparks fly from the code's hand
  }
  g2.fillStyle = col;
  g2.beginPath(); g2.arc(cx, cy, 2.5 * dpr, 0, 6.283); g2.fill();
  const [hx, hy] = tip(pos, handR);

  // Sparks: one for every live-coded note this phone plays, when it's heard
  const now = sharedNow();
  for (const s of sparks) if (!s.born && s.t <= now) {
    s.born = true;
    if (h) {
      const an = ang(pos);
      particles.push({ x: hx, y: hy, vx: Math.cos(an) * 40 * dpr, vy: Math.sin(an) * 40 * dpr, life: 1 });
    }
  }
  for (let i = sparks.length - 1; i >= 0; i--) if (sparks[i].born || sparks[i].t < now - 2000) sparks.splice(i, 1);
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt * (calm ? 1.2 : 1.6); p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.life <= 0) { particles.splice(i, 1); continue; }
    g2.globalAlpha = p.life * (calm ? 0.5 : 0.9);
    g2.fillStyle = col;
    g2.beginPath(); g2.arc(p.x, p.y, (1.5 + 3 * p.life) * dpr, 0, 6.283); g2.fill();
  }
  g2.globalAlpha = 1;

  // Align pulse: a ring that opens out and fades
  if (pulse > 0) {
    g2.strokeStyle = g ? hsl(g, pulse * 0.8) : `rgb(255 255 255 / ${pulse})`;
    g2.lineWidth = 2 * dpr;
    g2.beginPath(); g2.arc(cx, cy, R * (1 + (1 - pulse) * 0.6), 0, 6.283); g2.stroke();
    pulse = Math.max(0, pulse - dt * 0.8);
  }

  renderHud(a);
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
  let cycle = 0;
  if (a && C && C.playing && C.tempo) { const t = sharedNow(); cycle = Math.max(0, phoneCycle(C, a[0], a[1], cycleAt(C.tempo, t))); }
  return {
    phase: has ? n.mine : 0, ref: has ? n.first : 0, gap: has ? ((n.mine - n.first) % 1 + 1) % 1 : 0,
    ratio: has ? n.ratio : 1, spread: has ? n.spread : 1, ahead,
    level: n ? n.level || 0 : 0, stime: n && n.st > 0 ? n.st : 0, hit, cycle,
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
$('calmCtrl').checked = calm;
updateTrim();
$('joinBtn').onclick = join;
$('testBtn').onclick = testSound;
$('volCtrl').oninput = updateVol;
$('trimCtrl').oninput = updateTrim;
$('calmCtrl').onchange = () => { calm = $('calmCtrl').checked; store.set('mx-calm', calm ? '1' : '0'); };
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
