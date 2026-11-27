// ═══════════════════════════════════════════════════════════════════════════════
// NET — shared networking, timing and signing (a classic script: its names are
// globals, used by conductor.js and performer.js).
//
// One conductor laptop, many performer phones, dealt into groups A, B, C…
// Transport: MQTT over secure WebSocket, through a public broker. The site
// itself stays static; only the broker is "live".
//
// Phones run the code the conductor sends, so every state message is signed
// with a key that only travels in the URL fragment (#k=…), which browsers
// never send to any server. Without the key, a message is ignored.
// ═══════════════════════════════════════════════════════════════════════════════

// ── Config (overridable from the URL: ?room=ABCD&broker=wss://…) ─────────────
const params     = new URLSearchParams(location.search);
const BROKER_URL = params.get('broker') || 'wss://broker.hivemq.com:8884/mqtt';
const TOPIC_BASE = 'orbit-ensemble/v1';

const LEAD_START  = 1500; // ms between pressing Start and the first cycle
const LEAD_CHANGE = 400;  // ms between a change and it taking effect
const CALIB_GAP   = 500;  // ms between phones during level calibration

function topics(room) {
  const b = `${TOPIC_BASE}/${room}`;
  return {
    state:    `${b}/state`,    // retained, signed: code, tempo, groups, drift
    ping:     `${b}/ping`,     // performer → conductor clock request
    pong: id => `${b}/pong/${id}`,
    presence: `${b}/presence`, // performer heartbeat (roster)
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
    clientId,
    clean: true,
    keepalive: 20,
    reconnectPeriod: 1500,
    connectTimeout: 8000,
    will,
  });
}

// ── Clocks ────────────────────────────────────────────────────────────────────
// Local high-resolution wall clock, in ms. The conductor's version of this is
// the shared clock; performers estimate their offset to it.
const localNow = () => performance.timeOrigin + performance.now();

const safeParse = buf => { try { return JSON.parse(buf.toString()); } catch (e) { return null; } };

// ── Signing (HMAC-SHA256, key from the URL fragment) ──────────────────────────
const roomKeyHex = new URLSearchParams(location.hash.slice(1)).get('k');
let hmacKey = null;

async function importRoomKey(hex) {
  if (!hex || !/^[0-9a-f]{32,}$/.test(hex)) return null;
  if (!crypto.subtle) throw new Error('This page needs https (or localhost) to check the conductor’s signature.');
  const raw = new Uint8Array(hex.match(/../g).map(h => parseInt(h, 16)));
  return crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

// { p: "<json>", s: "<base64 signature>" }
async function signMessage(obj) {
  const p = JSON.stringify(obj);
  const s = await crypto.subtle.sign('HMAC', hmacKey, new TextEncoder().encode(p));
  return JSON.stringify({ p, s: b64(s) });
}

// The payload, or null when the signature doesn't check out
async function openMessage(buf) {
  const m = safeParse(buf);
  if (!m || typeof m.p !== 'string' || typeof m.s !== 'string' || !hmacKey) return null;
  try {
    const ok = await crypto.subtle.verify('HMAC', hmacKey, unb64(m.s), new TextEncoder().encode(m.p));
    return ok ? safeParse(m.p) : null;
  } catch (e) { return null; }
}

// ── Groups ────────────────────────────────────────────────────────────────────
const LETTERS = 'ABCDEFGH';
const groupLetters = n => LETTERS.slice(0, Math.max(1, Math.min(8, n))).split('');

// Orbit n plays on group n (orbit 1 → A). No orbit: the laptop.
function groupForOrbit(orbit, nGroups) {
  const o = Number(orbit);
  return Number.isInteger(o) && o >= 1 && o <= nGroups ? LETTERS[o - 1] : null;
}

function groupColor(g) {
  const i = Math.max(0, LETTERS.indexOf(g));
  const hues = [95, 20, 200, 285, 335, 45, 170, 245];
  return `hsl(${hues[i % hues.length]} 70% 50%)`;
}

// Slot i of the join order → [group, phone number in the group]
const slotToAssign = (i, n) => [LETTERS[i % n], Math.floor(i / n) + 1];

// ── Ring display (each phone's position in the cycle) ────────────────────────
function themeColor(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

// hands: [{ pos: 0–1, color, width }]
function drawRing(canvas, hands) {
  const dpr = window.devicePixelRatio || 1;
  const r0  = canvas.getBoundingClientRect();
  if (!r0.width) return;
  const w = Math.round(r0.width * dpr), h = Math.round(r0.height * dpr);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  const c  = canvas.getContext('2d');
  const cx = w / 2, cy = h / 2, R = Math.min(w, h) / 2 - 10 * dpr;
  const ang = p => -Math.PI / 2 + p * Math.PI * 2;
  c.clearRect(0, 0, w, h);

  c.strokeStyle = themeColor('--dim');
  c.lineWidth = 1.5 * dpr;
  c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.stroke();

  [...hands].reverse().forEach(({ pos, color, width = 2 }) => {
    const a = ang(pos), x = cx + Math.cos(a) * R, y = cy + Math.sin(a) * R;
    c.strokeStyle = color; c.fillStyle = color;
    c.lineWidth = width * dpr;
    c.beginPath(); c.moveTo(cx, cy); c.lineTo(x, y); c.stroke();
    c.beginPath(); c.arc(x, y, (width + 3) * dpr, 0, Math.PI * 2); c.fill();
  });

  c.fillStyle = themeColor('--fg');
  c.beginPath(); c.arc(cx, cy, 3 * dpr, 0, Math.PI * 2); c.fill();
}

// ── Theme ─────────────────────────────────────────────────────────────────────
function toggleTheme() {
  const dark = document.documentElement.dataset.theme !== 'dark';
  if (dark) document.documentElement.dataset.theme = 'dark';
  else      delete document.documentElement.dataset.theme;
  try { localStorage.setItem('theme', dark ? 'dark' : 'light'); } catch (e) {}
}

const escapeHTML = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
