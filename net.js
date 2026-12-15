// ═══════════════════════════════════════════════════════════════════════════════
// NET — shared networking, clock, signing and groups (a classic script: its
// names are globals, used by conductor.js, performer.js and engine.js).
//
// One host laptop, any number of performer laptops, many phones in the room.
// Transport: MQTT over secure WebSocket, through a broker. The site itself
// stays static; only the broker is "live".
//
// Security, for phones that belong to the audience:
//   · the host and the performers hold a PRIVATE key (in their link, after #sk=)
//     and sign every command with it;
//   · phones get only the PUBLIC key (in the QR code's link, after #pk=), which
//     can check a signature but not make one. Scanning the QR code lets you
//     listen, never control.
//   · every state carries a sequence number that only goes up, and the time it
//     was issued, so an old command recorded off the public broker and sent
//     again (a replay) is ignored.
// The part of a link after # is never sent to any server.
//
// It’s a code phase builds on Gabriel Vigliensoni's Orbit Ensemble (AGPL-3.0) and
// Phase Study (MIT); see README.md.
// ═══════════════════════════════════════════════════════════════════════════════

// ── Config (overridable from the URL: ?room=ABCD&broker=wss://…) ─────────────
const params     = new URLSearchParams(location.search);
const hashParams = new URLSearchParams(location.hash.slice(1));
const BROKER_URL = params.get('broker') || 'wss://broker.hivemq.com:8884/mqtt';
const TOPIC_BASE = 'its-a-code-phase/v1';

const LEAD_START   = 1500;  // ms between pressing Play / Start and the first downbeat
const LEAD_CHANGE  = 400;   // ms between a change and it taking effect
const CALIB_GAP    = 500;   // ms between phones during level calibration
const HEARTBEAT_MS = 10000; // the host re-signs and re-publishes the state this often
const STALE_MS     = 45000; // a state older than this is a replay: ignore it

function topics(room) {
  const b = `${TOPIC_BASE}/${room}`;
  return {
    state:    `${b}/state`,    // retained, signed by the host: everything about the room
    req:      `${b}/req`,      // signed: a performer laptop asks the host to change something
    host:     `${b}/host`,     // retained, signed: which page is the host (answers the clock)
    ping:     `${b}/ping`,     // phone / performer → host clock request
    pong: id => `${b}/pong/${id}`, // signed answer
    presence: `${b}/presence`, // phone heartbeat (roster)
    perf:     `${b}/perf`,     // performer laptop heartbeat (roster of performers)
    calib:    `${b}/calib`,    // signed: test-sound round, one phone at a time
  };
}

function randomId(n = 6, alphabet = 'abcdefghjkmnpqrstuvwxyz23456789') {
  let s = '';
  const r = crypto.getRandomValues(new Uint8Array(n));
  for (const x of r) s += alphabet[x % alphabet.length];
  return s;
}

function connectBroker(clientId, will) {
  // `mqtt` is the global from mqtt.min.js (loaded in the HTML)
  return mqtt.connect(BROKER_URL, {
    clientId, clean: true, keepalive: 20, reconnectPeriod: 1500, connectTimeout: 8000, will,
  });
}

// Local high-resolution wall clock, in ms. The host's is the shared clock.
const localNow = () => performance.timeOrigin + performance.now();
const safeParse = buf => { try { return JSON.parse(buf.toString()); } catch (e) { return null; } };

// ── Keys and signatures (ECDSA P-256) ─────────────────────────────────────────
const ECDSA = { name: 'ECDSA', namedCurve: 'P-256' };
const SIG = { name: 'ECDSA', hash: 'SHA-256' };
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));

function needSecure() {
  if (!crypto.subtle) throw new Error('This page needs https (or localhost) to check signatures.');
}

// A new room: { sk, pk } as text for links
async function newRoomKeys() {
  needSecure();
  const kp = await crypto.subtle.generateKey(ECDSA, true, ['sign', 'verify']);
  return {
    sk: b64u(await crypto.subtle.exportKey('pkcs8', kp.privateKey)),
    pk: b64u(await crypto.subtle.exportKey('raw', kp.publicKey)),
  };
}

// From the private key text: { signKey, verifyKey, pk }
async function importSigner(sk) {
  needSecure();
  const signKey = await crypto.subtle.importKey('pkcs8', unb64u(sk), ECDSA, true, ['sign']);
  const { kty, crv, x, y } = await crypto.subtle.exportKey('jwk', signKey);
  const verifyKey = await crypto.subtle.importKey('jwk', { kty, crv, x, y, ext: true }, ECDSA, true, ['verify']);
  return { signKey, verifyKey, pk: b64u(await crypto.subtle.exportKey('raw', verifyKey)) };
}

async function importVerifier(pk) {
  needSecure();
  if (!pk || !/^[A-Za-z0-9_-]{80,}$/.test(pk)) return null;
  return crypto.subtle.importKey('raw', unb64u(pk), ECDSA, false, ['verify']);
}

// { p: "<json>", s: "<signature>" }
async function signMessage(obj, signKey) {
  const p = JSON.stringify(obj);
  const s = await crypto.subtle.sign(SIG, signKey, new TextEncoder().encode(p));
  return JSON.stringify({ p, s: b64u(s) });
}

// The payload, or null when the signature doesn't check out
async function openMessage(buf, verifyKey) {
  const m = safeParse(buf);
  if (!m || typeof m.p !== 'string' || typeof m.s !== 'string' || !verifyKey) return null;
  try {
    const ok = await crypto.subtle.verify(SIG, verifyKey, unb64u(m.s), new TextEncoder().encode(m.p));
    return ok ? safeParse(m.p) : null;
  } catch (e) { return null; }
}

// A sequence number that only goes up, even across a host reload
let lastSeq = 0;
const nextSeq = () => (lastSeq = Math.max(lastSeq + 1, Date.now() * 1000));

// ── Clock (phones and performer laptops estimate the host's clock) ────────────
// NTP-style: send our time t0, the host answers with its time tc, we receive
// at t1. offset ≈ tc − (t0 + rtt/2). The fastest round trips are the most
// symmetric, so the median of the 5 fastest recent ones is kept.
class Clock {
  constructor({ id, publishPing, onSynced }) {
    Object.assign(this, { id, publishPing, onSynced });
    this.samples = []; this.offset = 0; this.jitter = null; this.minRtt = null;
    this.synced = false; this.lastPong = 0; this.sent = new Map(); // t0 → sent at
  }
  ping() {
    const t0 = localNow();
    this.sent.set(t0, t0);
    for (const k of this.sent.keys()) if (t0 - k > 10000) this.sent.delete(k);
    this.publishPing({ id: this.id, t0 });
  }
  burst(n = 15, gap = 120) { for (let i = 0; i < n; i++) setTimeout(() => this.ping(), i * gap); }
  // m: the host's signed answer { id, t0, tc }, t1: when it arrived
  onPong(m, t1) {
    if (!m || m.id !== this.id || !this.sent.has(m.t0)) return; // not an answer to one of our pings
    this.sent.delete(m.t0);
    const rtt = t1 - m.t0;
    if (!(rtt >= 0 && rtt < 5000)) return;
    this.lastPong = t1;
    this.samples.push({ rtt, off: m.tc - (m.t0 + rtt / 2), at: t1 });
    while (this.samples.length > 40) this.samples.shift();
    const best = this.samples.filter(s => t1 - s.at < 90000).sort((a, b) => a.rtt - b.rtt).slice(0, 5);
    const offs = best.map(s => s.off).sort((a, b) => a - b);
    this.offset = offs[Math.floor(offs.length / 2)];
    this.jitter = (offs[offs.length - 1] - offs[0]) / 2;
    this.minRtt = best[0].rtt;
    if (!this.synced && this.samples.length >= 6) { this.synced = true; this.onSynced && this.onSynced(); }
  }
  reset() { this.samples = []; this.synced = false; }
  now() { return localNow() + this.offset; }
}

// ── Groups ────────────────────────────────────────────────────────────────────
// Phones are in groups A, B, C… (up to 8). A group can have a weight: "A:75
// B:25" keeps three quarters of the phones in A however many join. Every
// phone also has a rank inside its group (1, 2, 3…): drift makes rank k run
// (k − 1) × (ratio − 1) faster than rank 1.
const LETTERS = 'ABCDEFGH';
const MAX_GROUPS = 8;
const groupLetters = n => LETTERS.slice(0, Math.max(1, Math.min(MAX_GROUPS, n))).split('');

// Orbit n plays on group n (orbit 1 → A). No orbit: the room speakers.
function groupForOrbit(orbit, nGroups) {
  const o = Number(orbit);
  return Number.isInteger(o) && o >= 1 && o <= nGroups ? LETTERS[o - 1] : null;
}

function groupColor(g) {
  if (g === 'room') return 'hsl(45 15% 70%)';
  const i = Math.max(0, LETTERS.indexOf(g));
  const hues = [95, 20, 200, 285, 335, 45, 170, 245];
  return `hsl(${hues[i % hues.length]} 70% 55%)`;
}

// "A:75 B:25", "3 1", "75/25" → [75, 25]; null when it can't be read
function parseWeights(text, n) {
  const parts = String(text || '').trim().split(/[\s,/]+/).filter(Boolean);
  if (!parts.length) return Array(n).fill(1);
  const out = Array(n).fill(0);
  let next = 0;
  for (const p of parts) {
    const m = p.match(/^(?:([A-Ha-h]):)?(\d+(?:\.\d+)?)$/);
    if (!m) return null;
    const k = m[1] ? LETTERS.indexOf(m[1].toUpperCase()) : next++;
    if (k < 0 || k >= n) return null;
    out[k] = +m[2];
  }
  return out.some(v => v > 0) ? out : null; // a group left out gets no phones
}
const formatWeights = w => w.map((v, i) => `${LETTERS[i]}:${+v.toFixed(2)}`).join(' ');

// How many phones each group should have, out of n (largest remainder)
function groupTargets(n, weights) {
  const total = weights.reduce((s, w) => s + w, 0) || 1;
  const exact = weights.map(w => (n * w) / total);
  const counts = exact.map(Math.floor);
  let left = n - counts.reduce((s, c) => s + c, 0);
  const order = exact.map((x, i) => [x - Math.floor(x), i]).sort((p, q) => q[0] - p[0] || p[1] - q[1]);
  for (let k = 0; left > 0; k++, left--) counts[order[k % order.length][1]]++;
  return counts;
}

// assign: id → [group, rank]. `ids` are the phones to consider, oldest first.
const lowestFreeRank = (assign, g, except) => {
  const used = new Set(Object.entries(assign).filter(([id, a]) => a && a[0] === g && id !== except).map(([, a]) => a[1]));
  let r = 1; while (used.has(r)) r++;
  return r;
};

// A phone that just arrived: into the group furthest below its share, at the
// lowest free rank (so gaps left by phones that went away are filled first).
// Ranks of phones still in the roster but asleep are kept for them.
function dealNew(assign, id, awakeIds, groups, weights) {
  const letters = groupLetters(groups);
  const others = awakeIds.filter(x => x !== id && assign[x]);
  const have = letters.map(g => others.filter(x => assign[x][0] === g).length);
  const want = groupTargets(others.length + 1, weights);
  let best = 0;
  letters.forEach((g, i) => { if (want[i] - have[i] > want[best] - have[best]) best = i; });
  const g = letters[best];
  assign[id] = [g, lowestFreeRank(assign, g, id)];
}

// Re-deal: reach the target split moving as few phones as possible (the
// earliest-joined stay where they are), then number each group 1, 2, 3…
// keeping the order phones already had.
function redeal(assign, awakeIds, groups, weights) {
  const letters = groupLetters(groups);
  const want = groupTargets(awakeIds.length, weights);
  const members = Object.fromEntries(letters.map(g => [g, []]));
  const pool = [];
  for (const id of awakeIds) {
    const a = assign[id];
    if (a && members[a[0]]) members[a[0]].push(id); else pool.push(id);
  }
  letters.forEach((g, i) => { while (members[g].length > want[i]) pool.push(members[g].pop()); });
  letters.forEach((g, i) => { while (members[g].length < want[i] && pool.length) members[g].push(pool.shift()); });
  const out = {};
  for (const g of letters) {
    members[g].sort((x, y) => ((assign[x] && assign[x][0] === g ? assign[x][1] : 1e9) - (assign[y] && assign[y][0] === g ? assign[y][1] : 1e9)));
    members[g].forEach((id, k) => { out[id] = [g, k + 1]; });
  }
  return out;
}

// Keep proportions as phones come and go, without renumbering anyone: move the
// newest phones out of groups that have too many into groups that have too few.
function balance(assign, awakeIds, groups, weights) {
  const letters = groupLetters(groups);
  const want = groupTargets(awakeIds.length, weights);
  const of = g => awakeIds.filter(id => assign[id] && assign[id][0] === g);
  let moved = false;
  for (let guard = 0; guard < 64; guard++) {
    const have = letters.map(g => of(g).length);
    const over = letters.findIndex((g, i) => have[i] > want[i]);
    const under = letters.findIndex((g, i) => have[i] < want[i]);
    if (over < 0 || under < 0) break;
    const id = of(letters[over]).pop(); // the most recent arrival in that group
    assign[id] = [letters[under], lowestFreeRank(assign, letters[under], id)];
    moved = true;
  }
  return moved;
}

// Each group's ranks that are awake, sorted: scatter deals notes among these,
// so a phone that locks never takes notes with it.
function awakeRanks(assign, awakeIds) {
  const out = {};
  for (const id of awakeIds) {
    const a = assign[id];
    if (a) (out[a[0]] = out[a[0]] || []).push(a[1]);
  }
  for (const g in out) out[g] = [...new Set(out[g])].sort((x, y) => x - y);
  return out;
}

// ── Drawing helpers ───────────────────────────────────────────────────────────
function themeColor(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

function toggleTheme() {
  const dark = document.documentElement.dataset.theme !== 'dark';
  if (dark) document.documentElement.dataset.theme = 'dark';
  else      delete document.documentElement.dataset.theme;
  try { localStorage.setItem('theme', dark ? 'dark' : 'light'); } catch (e) {}
}

const escapeHTML = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
