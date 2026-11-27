// ═══════════════════════════════════════════════════════════════════════════════
// PERFORMER — one phone, one member of a group.
// Estimates its offset to the conductor's clock, runs the conductor's Strudel
// code, and plays the notes whose orbit is its group's (see engine.js).
// ═══════════════════════════════════════════════════════════════════════════════

import {
  initEngine, resumeAudio, setVolume, masterNode, audioContext, Player,
  cycleAt, driftExtra, driftRatioAt, ctxTimeFor,
} from './engine.js';

const $ = id => document.getElementById(id);
const room = params.get('room');
const T = room ? topics(room) : null;

const store = {
  get(k)    { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
};

// One id per tab (survives a reload, but two tabs on one device are two phones)
const myId = (() => {
  try {
    const id = sessionStorage.getItem('oe-id') || randomId(8);
    sessionStorage.setItem('oe-id', id);
    return id;
  } catch (e) { return randomId(8); }
})();

let trimMs = +(store.get('oe-trim') || 0); // manual latency trim, + = play earlier
let client = null, state = null, joined = false, lastPong = 0, badSignature = false;
let keyError = null;
try { hmacKey = await importRoomKey(roomKeyHex); } catch (e) { keyError = e.message; }

// ═══════════════════════════════════════════════════════════════════════════════
// CLOCK SYNC — NTP-style, over the broker
// ═══════════════════════════════════════════════════════════════════════════════
const samples = []; // { rtt, off, at }
let offset = 0, jitter = null, minRtt = null, synced = false;

function sendPing() {
  if (client && client.connected) client.publish(T.ping, JSON.stringify({ id: myId, t0: localNow() }));
}

function onPong(m) {
  const t1 = localNow(), rtt = t1 - m.t0;
  if (!(rtt >= 0 && rtt < 5000)) return;
  lastPong = t1;
  samples.push({ rtt, off: m.tc - (m.t0 + rtt / 2), at: t1 });
  while (samples.length > 40) samples.shift();
  // The fastest round trips are the most symmetric ones: trust those.
  const best = samples.filter(s => t1 - s.at < 90000).sort((a, b) => a.rtt - b.rtt).slice(0, 5);
  const offs = best.map(s => s.off).sort((a, b) => a - b);
  offset = offs[Math.floor(offs.length / 2)];
  jitter = (offs[offs.length - 1] - offs[0]) / 2;
  minRtt = best[0].rtt;
  if (!synced && samples.length >= 6) { synced = true; applyState(); }
}

const sharedNow = () => localNow() + offset;

// ═══════════════════════════════════════════════════════════════════════════════
// PLAYING
// ═══════════════════════════════════════════════════════════════════════════════
let compiledVer = 0, compileErr = null, lastNote = null;

const player = new Player({
  sharedNow, offset: () => offset, trim: () => trimMs,
  onNote: n => { lastNote = n; flash(n.t - sharedNow(), groupColor(n.group)); },
  onCompiled: (ver, err) => {
    if (ver >= compiledVer) { compiledVer = ver; compileErr = err; player.errors.clear(); }
    sendPresence();
  },
  onError: msg => { compileErr = msg; sendPresence(); },
});

const myAssign = S => (S && S.assign && S.assign[myId]) || null;

function applyState() {
  if (!joined || !synced || !state) { player.setRole(null); return renderStatus(); }
  player.setState(state);
  const a = myAssign(state);
  player.setRole(a ? { group: a[0], rank: a[1] } : null);
  renderStatus();
}

// ═══════════════════════════════════════════════════════════════════════════════
// NETWORK
// ═══════════════════════════════════════════════════════════════════════════════
function sendPresence() {
  if (!client || !client.connected) return;
  const ctx = joined ? audioContext() : null;
  client.publish(T.presence, JSON.stringify({
    id: myId, rtt: minRtt, jitter,
    lat: ctx ? ((ctx.outputLatency || ctx.baseLatency || 0) * 1000) : null,
    assign: myAssign(state), ver: compiledVer, err: compileErr,
  }));
}

function connect() {
  client = connectBroker('perf-' + myId + '-' + randomId(3), {
    topic: T.presence, payload: JSON.stringify({ id: myId, gone: true }), qos: 0, retain: false,
  });
  client.on('connect', () => {
    client.subscribe([T.state, T.pong(myId), T.calib]);
    for (let i = 0; i < 15; i++) setTimeout(sendPing, i * 120); // a quick first estimate
    sendPresence();
    renderStatus();
  });
  client.on('reconnect', () => setStatus('RECONNECTING…'));
  client.on('offline',   () => setStatus('OFFLINE'));
  client.on('message', async (topic, buf) => {
    if (topic === T.pong(myId)) { const m = safeParse(buf); return m && onPong(m); }
    const m = await openMessage(buf);
    if (!m) { badSignature = true; return renderStatus(); } // not from our conductor: ignore it
    badSignature = false;
    if (topic === T.state) {
      if (m.v !== 1) return;
      state = m;
      return applyState();
    }
    if (topic === T.calib) onCalib(m);
  });
}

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

// 0.1 s of silence as a WAV data URL
function silentWav() {
  const n = 800, b = new DataView(new ArrayBuffer(44 + n));
  const w = (o, str) => [...str].forEach((ch, i) => b.setUint8(o + i, ch.charCodeAt(0)));
  w(0, 'RIFF'); b.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); b.setUint32(16, 16, true);
  b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, 8000, true); b.setUint32(28, 8000, true);
  b.setUint16(32, 1, true); b.setUint16(34, 8, true); w(36, 'data'); b.setUint32(40, n, true);
  for (let i = 0; i < n; i++) b.setUint8(44 + i, 128);
  return URL.createObjectURL(new Blob([b], { type: 'audio/wav' }));
}

async function join() {
  // iOS: play through the silent switch
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
  // Older iOS: a looping silent <audio> element also switches to the "playback" session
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

  joined = true;
  keepAwake();
  document.body.classList.add('joined');
  connect();

  setInterval(sendPing, 2500);
  setInterval(sendPresence, 3000);
  setInterval(renderStatus, 1000);
  setInterval(keepAwake, 10000);
  requestAnimationFrame(renderLoop);
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || !joined) return;
  audioContext().resume();
  keepAwake();
  sendPresence(); // tell the conductor we're back (clears "asleep")
  for (let i = 0; i < 6; i++) setTimeout(sendPing, i * 150);
});

// ═══════════════════════════════════════════════════════════════════════════════
// UI
// ═══════════════════════════════════════════════════════════════════════════════
// The test sound, at AudioContext time t, through the master volume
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

function testSound() {
  if (!joined) return;
  audioContext().resume();
  beep(audioContext().currentTime + 0.02);
  flash(0);
  renderStatus();
}

// Flash the screen in `ms`, so the room can see which phone is sounding:
// the whole screen for the test sound and calibration, a glow in the
// group's colour for each note (it shows in Standby too)
function flash(ms, color) {
  setTimeout(() => {
    const el = color ? $('noteFlash') : document.body;
    const cls = color ? 'on' : 'pinged';
    if (color) el.style.background = color;
    el.classList.add(cls);
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove(cls)));
  }, Math.max(0, ms));
}

// Level calibration: the conductor sends the start time and the order of
// phones; this phone plays its test sound on its own turn.
let calibBeep = null;
function onCalib(m) {
  if (calibBeep) { try { calibBeep.stop(); } catch (e) {} calibBeep = null; }
  const i = (m.order || []).indexOf(myId);
  if (i < 0 || !joined || !synced) return;
  const tShared = m.t0 + i * m.gap;
  const at = ctxTimeFor(tShared, offset, trimMs);
  if (at < audioContext().currentTime - 0.1) return; // arrived after our turn: skip rather than play out of order
  audioContext().resume();
  calibBeep = beep(Math.max(at, audioContext().currentTime + 0.01));
  flash(tShared - sharedNow());
}

function updateVol() {
  const v = +$('volCtrl').value;
  $('volVal').textContent = v.toFixed(2);
  if (joined) setVolume(v);
}

function updateTrim() {
  trimMs = +$('trimCtrl').value;
  store.set('oe-trim', trimMs);
  $('trimVal').textContent = (trimMs > 0 ? '+' : '') + trimMs + ' ms';
}

let statusOverride = null;
function setStatus(txt) { statusOverride = txt; renderStatus(); }

function renderStatus() {
  const el = $('statusTxt');
  let txt;
  if (!room) txt = 'NO ROOM — OPEN THE LINK FROM THE CONDUCTOR';
  else if (keyError) txt = keyError.toUpperCase();
  else if (!hmacKey) txt = 'NO KEY IN THE LINK — SCAN THE CONDUCTOR’S QR CODE AGAIN';
  else if (!client || !client.connected) txt = statusOverride || 'CONNECTING…';
  else if (!synced) txt = localNow() - lastPong > 5000 && samples.length === 0 ? 'WAITING FOR CONDUCTOR' : 'SYNCING CLOCK…';
  else if (!state) txt = badSignature ? 'WRONG KEY — SCAN THE QR CODE AGAIN' : 'WAITING FOR CONDUCTOR';
  else if (!myAssign(state)) txt = 'WAITING FOR A GROUP…';
  else if (!state.playing) txt = 'READY — WAITING FOR CODE';
  else {
    const now = sharedNow(), g = myAssign(state)[0];
    txt = audioContext().state !== 'running' ? 'AUDIO BLOCKED — TAP “TEST SOUND”'
      : now < state.startAt ? 'COUNT-IN…'
      : (state.muted || []).includes(g) ? 'MUTED' : 'PLAYING';
    if (compileErr) txt += ' · ' + compileErr;
  }
  if (client && client.connected) statusOverride = null;
  el.textContent = txt;
  $('statsTxt').textContent = synced
    ? `sync ±${jitter.toFixed(1)} ms · rtt ${Math.round(minRtt)} ms · late ${player.late}` : '';
}

// The ring: this phone's place in the cycle, against phone 1 of the group
function renderLoop() {
  const a = myAssign(state);
  const S = state, now = sharedNow();
  let hands = [], info = '';
  if (a && S && S.playing && synced && now >= S.startAt) {
    const c = cycleAt(S.tempo, now), d = S.drift && S.drift[a[0]];
    const mine = c + (a[1] - 1) * driftExtra(d, c);
    const col = groupColor(a[0]);
    hands = a[1] > 1
      ? [{ pos: mine % 1, color: col, width: 4 }, { pos: c % 1, color: themeColor('--mid'), width: 2 }]
      : [{ pos: c % 1, color: col, width: 4 }];
    const r = 1 + (a[1] - 1) * (driftRatioAt(d, c) - 1);
    info = `cycle ${mine.toFixed(2)} · ratio ${r.toFixed(4)}`;
    if (lastNote && now - lastNote.t < 1500) info += ` · ${lastNote.value.s || lastNote.value.note || ''}`;
  }
  drawRing($('ring'), hands);
  $('nowTxt').textContent = info;

  const big = $('voiceBig');
  const txt = a ? a[0] : '·';
  if (big.textContent !== txt) big.textContent = txt;
  big.style.color = a ? groupColor(a[0]) : themeColor('--mid');
  $('subTxt').textContent = a ? `Group · phone ${a[1]}` : 'Group';
  renderStandby();
  requestAnimationFrame(renderLoop);
}

// Standby: the conductor blacks out every screen (phones stay awake and synced)
let peekUntil = 0;
function renderStandby() {
  const on = !!(state && state.standby) && joined && localNow() > peekUntil;
  document.body.classList.toggle('standby', on);
  if (!on) return;
  const dot = $('standbyDot');
  const cls = !client || !client.connected ? 'off' : !synced ? 'wait' : 'ok';
  if (dot.dataset.state !== cls) dot.dataset.state = cls;
}

function themeChanged() {
  toggleTheme();
  $('themeBtn').textContent = document.documentElement.dataset.theme === 'dark' ? '◐' : '◑';
}

// ── Boot ──────────────────────────────────────────────────────────────────────
$('roomTxt').textContent = room || '—';
$('trimCtrl').value = trimMs;
updateTrim();
$('joinBtn').onclick = join;
$('testBtn').onclick = testSound;
$('volCtrl').oninput = updateVol;
$('trimCtrl').oninput = updateTrim;
$('themeBtn').onclick = themeChanged;
$('standbyScreen').onclick = () => { peekUntil = localNow() + 5000; };
if (!room || !hmacKey) {
  $('joinBtn').disabled = true;
  $('joinHint').textContent = !room ? 'Open the link from the conductor’s QR code.'
    : keyError || 'This link has no room key: scan the conductor’s QR code again.';
}
initEngine(); // load Strudel and the default sounds while the performer reads the screen

// For testing from the console
window.oe = { get state() { return state; }, player, get offset() { return offset; }, get synced() { return synced; } };
