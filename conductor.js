// ═══════════════════════════════════════════════════════════════════════════════
// CONDUCTOR — the laptop. Owns the shared clock and the state of the room:
// the code, the tempo, the groups and their drift. It plays the notes with no
// .orbit itself; the phones play the rest (see engine.js).
// ═══════════════════════════════════════════════════════════════════════════════

import {
  initEngine, resumeAudio, compile, scanPattern, preload, setVolume, Player,
  cycleAt, cpsAt, timeAtCycle, driftExtra, driftRatioAt, audioContext,
} from './engine.js';

const $ = id => document.getElementById(id);
const store = {
  get(k)    { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
};

// ── Room and signing key ──────────────────────────────────────────────────────
let room = params.get('room');
if (!room) {
  room = randomId(4, 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789');
  params.set('room', room);
}
let keyHex = roomKeyHex;
if (!keyHex) keyHex = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
history.replaceState(null, '', `${location.pathname}?${params}#k=${keyHex}`);
hmacKey = await importRoomKey(keyHex);

const T = topics(room);
const performerURL = (() => {
  const u = new URL('./', location.href);
  u.searchParams.set('room', room);
  if (params.get('broker')) u.searchParams.set('broker', params.get('broker'));
  u.hash = 'k=' + keyHex;
  return u.toString();
})();

const DEFAULT_CODE = `// No .orbit: this laptop.  .orbit(1): group A's phones.  .orbit(2): group B's…
setcps(0.5)

$: s("bd*2 [~ bd] bd sd")

$: note("<c3 eb3 g3 bb2>*4").s("sawtooth").lpf(900)
  .decay(0.15).sustain(0).orbit(1)

$: s("hh*8").gain(0.5).orbit(2)

// a pattern of orbits moves a line around the room
$: note("c5 [eb5 g5] bb5 g5").s("triangle").room(0.4).orbit("<1 2>")
`;

// ── State of the room (published retained and signed, so late joiners get it) ─
let S = {
  v: 1, playing: false, startAt: 0, stopAt: null, standby: false,
  tempo: [{ t: 0, c: 0, cps: 0.5 }], // [{ t, c, cps }]: see engine.js
  programs: [], ver: 0,              // [{ ver, from (cycle), code }]: the one in force and the next
  groups: 2, assign: {}, nextSlot: 0, muted: [],
  mode: 'all', sizes: {},            // scatter: phones per group
  drift: {},                         // group → { c0, c1, r0, r1, p0, prev }
};
let adoptedRetained = false;

const roster = new Map(); // id → { assign, rtt, jitter, lat, ver, err, first, last, gone }
const ASLEEP_MS = 8000, FORGET_MS = 30 * 60 * 1000;
const awake = p => !p.gone && localNow() - p.last < ASLEEP_MS;
const awakeIds = () => [...roster.entries()].filter(([, p]) => awake(p))
  .sort((a, b) => a[1].first - b[1].first).map(e => e[0]);
const letters = () => groupLetters(S.groups);

// ── The laptop's own player ──────────────────────────────────────────────────
const player = new Player({
  sharedNow: localNow,
  onError: msg => { runErrors.add(msg); renderErrors(); },
});
let codeError = '';
const runErrors = new Set();
let scanInfo = null;

let audioOn = false;
async function startAudio() {
  await initEngine();
  if (audioContext().state !== 'running') await resumeAudio();
  setVolume(+$('volCtrl').value);
  audioOn = audioContext().state === 'running';
  $('audioTxt').textContent = audioOn ? 'AUDIO ON' : 'AUDIO OFF — CLICK';
  $('audioTxt').classList.toggle('ok', audioOn);
}
const setRole = () => player.setRole({ laptop: true, monitor: $('monitorCtrl').checked });

// ── Broker ────────────────────────────────────────────────────────────────────
const client = connectBroker('cond-' + randomId());
client.on('connect', () => { setNet('ONLINE', true); client.subscribe([T.state, T.ping, T.presence]); });
client.on('reconnect', () => setNet('RECONNECTING…', false));
client.on('offline',   () => setNet('OFFLINE', false));
client.on('error', err => setNet('ERROR: ' + err.message, false));

client.on('message', async (topic, buf) => {
  // Clock requests: answer as fast as possible, before anything else
  if (topic === T.ping) {
    const m = safeParse(buf);
    if (m && m.id) client.publish(T.pong(m.id), JSON.stringify({ t0: m.t0, tc: localNow() }));
    return;
  }
  if (topic === T.presence) {
    const m = safeParse(buf);
    if (!m || !m.id) return;
    const prev = roster.get(m.id);
    if (m.gone) { if (prev) prev.gone = true; return; } // broker's last will: connection lost
    roster.set(m.id, { ...m, gone: false, first: prev ? prev.first : localNow(), last: localNow() });
    if (!prev) ensureAssigned();
    return;
  }
  // After a reload, pick up where the room was
  if (topic === T.state && !adoptedRetained) {
    const m = await openMessage(buf);
    if (adoptedRetained || !m || m.v !== 1) return;
    adoptedRetained = true;
    S = { ...S, ...m };
    const last = S.programs[S.programs.length - 1];
    if (last) $('code').value = last.code;
    $('groupsCtrl').value = S.groups;
    $('modeSel').value = S.mode;
    player.setState(S);
    renderGroups();
  }
});

let publishing = Promise.resolve();
function publishState() {
  adoptedRetained = true; // our own actions win from now on
  player.setState(S);
  const snapshot = JSON.parse(JSON.stringify(S));
  publishing = publishing.then(async () =>
    client.publish(T.state, await signMessage(snapshot), { retain: true, qos: 1 }));
  renderGroups();
}
let publishTimer = null;
function publishSoon() { clearTimeout(publishTimer); publishTimer = setTimeout(publishState, 120); }

// ═══════════════════════════════════════════════════════════════════════════════
// CODE
// ═══════════════════════════════════════════════════════════════════════════════
async function play() {
  await startAudio();
  const code = $('code').value;
  const now = localNow();
  const r = await compile(code, S.playing ? cpsAt(S.tempo, now) : S.tempo[S.tempo.length - 1].cps);
  flashEditor(!r.error);
  codeError = r.error || '';
  if (r.error) return renderErrors();
  runErrors.clear(); player.errors.clear();

  const ver = (S.ver || 0) + 1;
  let from;
  if (!S.playing) {
    const t0 = localNow() + LEAD_START;
    from = 0;
    S.tempo = [{ t: t0, c: 0, cps: r.cps }];
    Object.assign(S, { playing: true, startAt: t0, stopAt: null, programs: [{ ver, from, code }] });
    // Every group starts together, keeping its drift ratio
    for (const g of Object.keys(S.drift)) { const k = S.drift[g].r1; S.drift[g] = { c0: 0, c1: 0, r0: k, r1: k, p0: 0 }; }
  } else {
    const c = cycleAt(S.tempo, localNow() + LEAD_CHANGE);
    from = $('quantSel').value === 'cycle' ? Math.ceil(c - 1e-6) : c;
    const tFrom = timeAtCycle(S.tempo, from);
    if (Math.abs(r.cps - cpsAt(S.tempo, tFrom)) > 1e-9)
      S.tempo = [...S.tempo.filter(s => s.t < tFrom), { t: tFrom, c: from, cps: r.cps }].slice(-3);
    const cNow = cycleAt(S.tempo, localNow());
    S.programs = [...S.programs.filter(p => p.from <= cNow).slice(-1), { ver, from, code }];
  }
  S.ver = ver;
  player.addCompiled(ver, from, r.pattern);
  preload(r.pattern, Math.max(0, from), 2, v => player.wants(v));
  publishState();
  store.set('oe-code', code);

  // Which orbits does it use? (again a moment later: samples() loads in the background)
  const scan = () => { scanInfo = scanPattern(r.pattern, Math.max(0, from)); renderErrors(); };
  scan(); setTimeout(scan, 2000);
}

function stop() {
  if (!S.playing) return;
  S.playing = false; S.stopAt = localNow();
  publishState();
}

function flashEditor(ok) {
  const el = $('code');
  el.style.borderColor = ok ? themeColor('--accent') : themeColor('--c2');
  setTimeout(() => { el.style.borderColor = ''; }, 300);
}

function renderErrors() {
  const out = [];
  if (codeError) out.push('Code: ' + codeError);
  for (const e of runErrors) out.push('Laptop: ' + e);
  for (const [id, p] of roster) if (awake(p) && p.err) {
    const a = S.assign[id];
    out.push(`Phone ${a ? a[0] + a[1] : id.slice(0, 4)}: ${p.err}`);
  }
  $('errTxt').textContent = [...new Set(out)].join('\n');

  // Where the code's lines go
  if (!scanInfo) return;
  const parts = [...scanInfo.orbits].sort((a, b) => (a ?? 0) - (b ?? 0)).map(o => {
    if (o == null) return 'no orbit → laptop';
    const g = groupForOrbit(o, S.groups);
    return g ? `orbit ${o} → ${g}` : `<span style="color:var(--c2)">orbit ${o} → no group (set Groups to ${o})</span>`;
  });
  if (scanInfo.unknown.size) parts.push(`<span style="color:var(--c2)">not loaded: ${[...scanInfo.unknown].map(escapeHTML).join(', ')}</span>`);
  $('orbitTxt').innerHTML = parts.join(' · ');
}

// ═══════════════════════════════════════════════════════════════════════════════
// GROUPS, DRIFT
// ═══════════════════════════════════════════════════════════════════════════════
function rebalance(publish) {
  const ids = awakeIds();
  S.assign = {};
  ids.forEach((id, i) => { S.assign[id] = slotToAssign(i, S.groups); });
  S.nextSlot = ids.length;
  S.sizes = groupSizes();
  if (publish) publishState();
}

// New phones get the next slot; phones that reload keep theirs
function ensureAssigned() {
  let changed = false;
  const ids = [...roster.entries()].sort((a, b) => a[1].first - b[1].first).map(e => e[0]);
  for (const id of ids) {
    if (S.assign[id] && LETTERS.indexOf(S.assign[id][0]) < S.groups) continue;
    S.assign[id] = slotToAssign(S.nextSlot++, S.groups);
    changed = true;
  }
  if (changed) { S.sizes = groupSizes(); publishSoon(); }
}

// Scatter needs to know how many phones share a group (the highest number awake)
function groupSizes() {
  const sizes = {};
  for (const id of awakeIds()) {
    const a = S.assign[id];
    if (a) sizes[a[0]] = Math.max(sizes[a[0]] || 0, a[1]);
  }
  return sizes;
}

const stripPrev = d => d ? { c0: d.c0, c1: d.c1, r0: d.r0, r1: d.r1, p0: d.p0 } : undefined;
const changeCycle = () => S.playing ? cycleAt(S.tempo, localNow() + LEAD_CHANGE) : 0;

function setDrift(g, r1) {
  const old = S.drift[g];
  if (!S.playing) { S.drift[g] = { c0: 0, c1: 0, r0: r1, r1, p0: 0 }; return publishSoon(); }
  const c0 = changeCycle();
  const c1 = c0 + Math.max(0, +$('glideCtrl').value || 0) * cpsAt(S.tempo, localNow());
  S.drift[g] = { c0, c1, r0: driftRatioAt(old, c0), r1, p0: driftExtra(old, c0), prev: stripPrev(old) };
  publishSoon();
}

// Snap a group back together on the next cycle, and stop its drift
function align(g) {
  const c = S.playing ? Math.ceil(changeCycle()) : 0;
  S.drift[g] = { c0: c, c1: c, r0: 1, r1: 1, p0: 0, prev: stripPrev(S.drift[g]) };
}

function toggleMute(g) {
  const m = new Set(S.muted || []);
  m.has(g) ? m.delete(g) : m.add(g);
  S.muted = [...m];
  publishState();
}

function renderGroups() {
  const box = $('groupRows');
  const want = letters().join('');
  if (box.dataset.letters !== want) {
    box.dataset.letters = want;
    box.innerHTML = letters().map((g, i) => `
      <div class="grow" data-g="${g}">
        <button class="letter" style="color:${groupColor(g)}" title="Mute / unmute group ${g}">${g}</button>
        <div class="ctrl-row">
          <div class="ctrl-hd"><span class="cn">orbit ${i + 1} · drift ratio</span><span class="cv" data-k="val">1.0000</span></div>
          <input type="range" class="r2" data-k="ratio" min="1" max="1.03" step="0.0001" value="1">
          <span class="gcount" data-k="count"></span>
        </div>
        <div class="gbtns"><button class="btn btn-reset btn-small" data-k="align">⇤ Align</button></div>
      </div>`).join('');
    box.querySelectorAll('.grow').forEach(row => {
      const g = row.dataset.g;
      row.querySelector('.letter').onclick = () => toggleMute(g);
      row.querySelector('[data-k=ratio]').oninput = ev => setDrift(g, +ev.target.value);
      row.querySelector('[data-k=align]').onclick = () => { align(g); publishState(); };
    });
  }
  box.querySelectorAll('.grow').forEach(row => {
    const g = row.dataset.g, d = S.drift[g];
    row.classList.toggle('muted', (S.muted || []).includes(g));
    const slider = row.querySelector('[data-k=ratio]');
    if (document.activeElement !== slider) slider.value = d ? d.r1 : 1;
  });
}

// Live: each group's drift and how far its last phone has phased
function renderDrift() {
  const now = localNow(), c = S.playing ? cycleAt(S.tempo, now) : 0;
  document.querySelectorAll('#groupRows .grow').forEach(row => {
    const g = row.dataset.g, d = S.drift[g];
    const n = awakeIds().filter(id => S.assign[id] && S.assign[id][0] === g).length;
    const top = (S.sizes && S.sizes[g]) || n;
    const r = driftRatioAt(d, c);
    row.querySelector('[data-k=val]').textContent = r.toFixed(4);
    let txt = `${n} ${n === 1 ? 'phone' : 'phones'}`;
    if (top > 1 && S.playing) {
      const ahead = (top - 1) * driftExtra(d, c);
      txt += ` · phone ${top} is ${ahead >= 0 ? '+' : ''}${ahead.toFixed(2)} cycles from phone 1`;
    }
    row.querySelector('[data-k=count]').textContent = txt;
  });
}

// ═══════════════════════════════════════════════════════════════════════════════
// PHONES: calibration, standby, roster
// ═══════════════════════════════════════════════════════════════════════════════
let calib = null; // { t0, gap, order: [id…] }
async function calibrate() {
  const order = rosterRows().filter(r => awake(r.p)).map(r => r.id);
  if (!order.length) return;
  calib = { t0: localNow() + LEAD_START, gap: CALIB_GAP, order };
  client.publish(T.calib, await signMessage(calib));
}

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

function toggleStandby() { S.standby = !S.standby; publishState(); }

function rosterRows() {
  const label = id => {
    const a = S.assign[id];
    if (!a) return { txt: '…', color: themeColor('--mid'), sort: 1e9 };
    return { txt: a[0] + a[1], color: groupColor(a[0]), sort: LETTERS.indexOf(a[0]) * 1000 + a[1] };
  };
  return [...roster.entries()].map(([id, p]) => ({ id, p, l: label(id) }))
    .sort((a, b) => a.l.sort - b.l.sort || a.p.first - b.p.first);
}

function renderRoster() {
  const now = localNow();
  for (const [id, p] of roster) if (now - p.last > FORGET_MS) roster.delete(id);
  const rows = rosterRows();
  const up = rows.filter(r => awake(r.p)), asleep = rows.length - up.length;
  $('countTxt').textContent = up.length + (asleep ? ` · ${asleep} asleep` : '');
  $('qrBigCount').textContent = `${up.length} ${up.length === 1 ? 'phone' : 'phones'} joined`;
  $('rosterBody').innerHTML = rows.length ? rows.map(({ id, p, l }) => `
    <tr class="${awake(p) ? '' : 'asleep'}" data-id="${id}">
      <td><span class="swatch" style="background:${l.color}"></span>${l.txt}</td>
      <td>${id.slice(0, 4)}</td>
      <td>${p.rtt == null ? '—' : Math.round(p.rtt)}</td>
      <td>${p.jitter == null ? '—' : '±' + p.jitter.toFixed(1)}</td>
      <td class="${p.err ? 'bad' : ''}" title="${escapeHTML(p.err || '')}">${p.err ? '✗' : p.ver ? 'v' + p.ver : '—'}</td>
      <td>${!awake(p) ? `asleep ${fmtAgo(now - p.last)}` : p.ver === S.ver || !S.ver ? 'ready' : 'loading'}</td>
    </tr>`).join('')
    : '<tr><td colspan="6" class="empty">Waiting for phones… scan the code to join.</td></tr>';

  // Phones come and go: keep the group sizes (for scatter) current
  const sizes = groupSizes();
  if (JSON.stringify(sizes) !== JSON.stringify(S.sizes || {})) { S.sizes = sizes; publishSoon(); }
  renderErrors();
}
const fmtAgo = ms => ms < 60000 ? `${Math.round(ms / 1000)} s` : `${Math.floor(ms / 60000)} min`;

// ═══════════════════════════════════════════════════════════════════════════════
// UI
// ═══════════════════════════════════════════════════════════════════════════════
function setNet(txt, ok) { $('netTxt').textContent = txt; $('netTxt').classList.toggle('ok', ok); }

function renderStatus() {
  const now = localNow();
  let txt;
  if (!S.playing) txt = 'STOPPED';
  else if (now < S.startAt) txt = `STARTS IN ${((S.startAt - now) / 1000).toFixed(1)} s`;
  else {
    const c = cycleAt(S.tempo, now);
    const next = S.programs.find(p => p.from > c);
    txt = `cycle <b>${c.toFixed(2)}</b> · ${cpsAt(S.tempo, now).toFixed(3)} cps · v${S.ver}`
      + (next ? ` · v${next.ver} in ${(next.from - c).toFixed(2)}` : '');
  }
  const el = $('statusTxt');
  if (el.innerHTML !== txt) el.innerHTML = txt;
  $('stopBtn').disabled = !S.playing;
  const sb = $('standbyBtn');
  sb.textContent = S.standby ? '◼   Standby: on' : '◻   Standby: off';
  sb.classList.toggle('on', !!S.standby);
}

function renderLoop() {
  renderStatus();
  renderDrift();
  renderCalib();
  requestAnimationFrame(renderLoop);
}

function themeChanged() {
  toggleTheme();
  $('themeBtn').textContent = document.documentElement.dataset.theme === 'dark' ? '◐   Light' : '◐   Dark';
}

// ── Boot ──────────────────────────────────────────────────────────────────────
$('roomTxt').textContent = room;
const link = $('joinLink');
link.href = link.textContent = performerURL;
if (/^(localhost|127\.|\[::1\])/.test(location.hostname)) {
  link.insertAdjacentHTML('afterend',
    '<p class="hint" style="color:var(--c2);margin-top:0.5rem">Phones can’t open “localhost”. ' +
    'Open this page through a tunnel address instead (see the README).</p>');
}
try {
  const qr = qrcode(0, 'M');
  qr.addData(performerURL);
  qr.make();
  const svg = qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
  $('qr').innerHTML = $('qrBig').innerHTML = svg;
} catch (e) { /* QR library unavailable: the link is still there */ }
$('qr').addEventListener('click', ev => { if (ev.currentTarget.firstChild) $('qrOverlay').showModal(); });
$('qrOverlay').addEventListener('click', () => $('qrOverlay').close());

const codeEl = $('code');
codeEl.value = store.get('oe-code') || DEFAULT_CODE;
codeEl.addEventListener('keydown', ev => {
  const mod = ev.ctrlKey || ev.metaKey;
  if (mod && ev.key === 'Enter') { ev.preventDefault(); play(); }
  else if (mod && ev.key === '.') { ev.preventDefault(); stop(); }
  else if (ev.key === 'Tab' && !ev.shiftKey) { ev.preventDefault(); document.execCommand('insertText', false, '  '); }
});
document.addEventListener('keydown', ev => {
  if ((ev.ctrlKey || ev.metaKey) && ev.key === '.') { ev.preventDefault(); stop(); }
});
codeEl.addEventListener('input', () => store.set('oe-code', codeEl.value));
$('evalBtn').onclick = play;
$('stopBtn').onclick = stop;
$('groupsCtrl').onchange = ev => {
  S.groups = Math.max(1, Math.min(8, Math.round(+ev.target.value) || 1));
  ev.target.value = S.groups;
  rebalance(true);
  renderErrors();
};
$('modeSel').onchange = ev => { S.mode = ev.target.value; publishState(); };
$('alignAllBtn').onclick = () => { letters().forEach(align); publishState(); };
$('monitorCtrl').onchange = setRole;
$('volCtrl').oninput = () => {
  const v = +$('volCtrl').value;
  $('volVal').textContent = v.toFixed(2);
  if (audioOn) setVolume(v);
};
$('dealBtn').onclick = () => rebalance(true);
$('calibBtn').onclick = calibrate;
$('standbyBtn').onclick = toggleStandby;
$('themeBtn').onclick = themeChanged;
$('themeBtn').textContent = document.documentElement.dataset.theme === 'dark' ? '◐   Light' : '◐   Dark';
document.addEventListener('pointerdown', () => { if (!audioOn) startAudio(); });

setRole();
renderGroups();
renderRoster();
setInterval(renderRoster, 1000);
requestAnimationFrame(renderLoop);
initEngine().then(() => { $('audioTxt').textContent = 'AUDIO OFF — CLICK'; });

// For testing from the console
window.oe = { get S() { return S; }, player, play, stop };
