// ═══════════════════════════════════════════════════════════════════════════════
// SMOKE TEST — `npm run smoke -- --link=<server link>` (add `--count=8` for more
// clients, `--shots=<folder>` to save screenshots of the window).
//
// Runs the real app end to end against the site at that link (your tunnel, or
// a local server such as http://localhost:8080) and the site's broker, and
// drives it the way a person would (clicks on the card buttons, Space in the
// panel). The clients' pages are muted, so the test makes no sound in the
// room; their meters and read-backs are checked instead. Prints each check,
// then quits with 0 (all passed) or 1.
// ═══════════════════════════════════════════════════════════════════════════════

const { app, BrowserWindow } = require('electron');
const { SAFE_PREFS } = require('./guard');
const fs = require('fs');
const path = require('path');

const arg = name => (process.argv.find(a => a.startsWith(`--${name}=`)) || '').split('=').slice(1).join('=');
const COUNT = +(arg('count') || 4);
const SHOTS = arg('shots') || null;
const MOD = process.platform === 'darwin' ? 'meta' : 'control'; // ⌘-click / Ctrl-click

const sleep = ms => new Promise(r => setTimeout(r, ms));

// Waits until fn() is truthy (checking every 200 ms), or fails after `ms`
async function until(what, fn, ms = 30000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try { const v = await fn(); if (v) return v; } catch (e) {}
    await sleep(200);
  }
  throw new Error('timed out waiting for: ' + what);
}

async function run({ conductor, panel, phones, snapshot }) {
  const results = [];
  const check = (name, ok, detail = '') => {
    results.push(ok);
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
  };
  const conduct = js => conductor.webContents.executeJavaScript(js);
  const inPanel = js => panel.webContents.executeJavaScript(js);
  const snaps = () => phones().map(p => p.snapshot());
  const page = (p, js) => p.wc.executeJavaScript(js);
  const gains = async () => (await Promise.all(phones().map(p => page(p, 'window.__sim.info().gain')))).map(g => +g.toFixed(2));

  // The loudest each client plays over `ms`
  async function levels(ms = 1500) {
    const pre = phones().map(() => 0);
    for (let t = 0; t < ms; t += 150) {
      await sleep(150);
      snaps().forEach((p, k) => { if (p.levels) pre[k] = Math.max(pre[k], p.levels.pre); });
    }
    return pre;
  }

  // Clicks, the way the mouse sends them
  async function click(selector, modifiers = []) {
    const r = await inPanel(`(() => { const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
    panel.webContents.focus();
    for (const type of ['mouseDown', 'mouseUp']) panel.webContents.sendInputEvent({ type, x: Math.round(r.x), y: Math.round(r.y), button: 'left', clickCount: 1, modifiers });
    await sleep(250);
  }
  const soloS = (n, modifiers) => click(`.card[data-n="${n}"] .sm-btn.solo`, modifiers);
  const soloed = () => snapshot().solo.sort((a, b) => a - b).join(',');
  const space = async () => {
    await inPanel('document.activeElement && document.activeElement.blur()');
    panel.webContents.focus();
    panel.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Space' });
    panel.webContents.sendInputEvent({ type: 'char', keyCode: ' ' });
    panel.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Space' });
    await sleep(300);
  };

  async function shot(name) {
    if (!SHOTS) return;
    fs.mkdirSync(SHOTS, { recursive: true });
    for (const [what, view] of [['panel', panel], ['conductor', conductor]]) {
      view.webContents.invalidate();
      const img = await view.webContents.capturePage(undefined, { stayHidden: true, stayAwake: true });
      fs.writeFileSync(path.join(SHOTS, `${name}-${what}.png`), img.toPNG());
    }
  }

  // Errors in the panel would otherwise go unseen
  const logErrors = (wc, who) => wc.on('console-message', ({ level, message, lineNumber, sourceId }) => {
    if (level === 'error') console.log(`      ${who} error: ${message} (${String(sourceId).split('/').pop()}:${lineNumber})`);
  });
  logErrors(panel.webContents, 'panel');
  logErrors(conductor.webContents, 'conductor');
  const watched = new WeakSet();
  const watchPhones = setInterval(() => phones().forEach(p => {
    if (!watched.has(p)) { watched.add(p); logErrors(p.wc, `client ${p.n}`); }
  }), 200);

  try {
    const snap0 = snapshot();
    if (!snap0.site) throw new Error('give the server link: npm run smoke -- --link=https://…');
    await until('the panel', () => inPanel('!!window.sim && !!snap'), 15000);
    await inPanel(`sim.setCount(${COUNT})`);

    // ── Connecting through the link ───────────────────────────────────────────
    await until('the conductor to connect', () => conduct('!!(window.__conductor && window.__conductor.connected())'), 20000);
    const url = conductor.webContents.getURL();
    check('the conductor loads from the server link', url.startsWith(snap0.site + '/conductor.html'), url);
    await until('the phones’ link from the conductor', () => snapshot().room, 10000);
    check('the simulator uses the conductor’s room', (await conduct('window.__conductor.room')) === snapshot().room, snapshot().room);
    const broker = await conduct('window.__conductor.broker');
    check('the conductor uses the site’s broker (no server of its own)', /^wss:\/\//.test(broker) && !/127\.0\.0\.1|localhost/.test(broker), broker);

    await until(`${COUNT} clients to join and sync`, () => snaps().length === COUNT && snaps().every(p => p.joined && p.synced), 60000);
    check(`${COUNT} clients joined and synced without a tap`, true);
    const urls = phones().map(p => p.wc.getURL());
    check('every client loads the phone page from the same link, room and public key',
      urls.every(u => [snap0.site + '/', snap0.site + '/index.html'].includes(new URL(u).origin + new URL(u).pathname) && new URL(u).searchParams.get('room') === snapshot().room && /^#pk=/.test(new URL(u).hash)), urls[0].replace(/#pk=.*/, '#pk=…'));
    const ids = await Promise.all(phones().map(p => page(p, 'window.__phone.myId')));
    check('every client has its own identity', new Set(ids).size === COUNT, ids.join(' '));
    await until('the conductor to list every client', async () => (await conduct('window.__conductor.roster()')) >= COUNT, 20000);
    check('the conductor lists every client', true);

    // ── Outputs ───────────────────────────────────────────────────────────────
    await until('the output menus', () => inPanel(`document.querySelectorAll('.card .out option').length > 0`), 10000);
    const devices = await inPanel('devices.map(d => d.label)');
    check('audio outputs are listed', true, devices.join(' | ') || 'only the default output');
    // The opened list's colours: solid, and its text far from its background
    const menu = await inPanel(`(() => { const o = getComputedStyle(document.querySelector('.card .out option'));
      return { bg: o.backgroundColor, fg: o.color }; })()`);
    const rgb = c => c.match(/[\d.]+/g).map(Number);
    const lum = c => { const [r, g, b] = rgb(c).map(v => v / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const [l1, l2] = [lum(menu.bg), lum(menu.fg)].sort((a, b) => b - a);
    const contrast = (l1 + 0.05) / (l2 + 0.05);
    check('the output menu’s list is readable (solid background, high contrast)',
      (rgb(menu.bg)[3] ?? 1) === 1 && contrast >= 7, `${menu.fg} on ${menu.bg}, contrast ${contrast.toFixed(1)}:1`);
    if (devices.length) {
      const dev = devices[0];
      await inPanel(`sim.setOutputs({ 1: { device: ${JSON.stringify(dev)}, channels: null } })`);
      await until('client 1 to move', () => phones()[0].snapshot().playingTo === dev, 5000).catch(() => {});
      check('a client plays to the device it was given', phones()[0].snapshot().playingTo === dev, phones()[0].snapshot().playingTo);
      await inPanel(`sim.setOutputs({ 1: { device: '', channels: null } })`);
    }
    await shot('1-joined');

    // A performer laptop in the room (the conductor page with the performer
    // link), opened before Start: it must follow the piece
    const second = new BrowserWindow({ show: false, webPreferences: SAFE_PREFS });
    await second.loadURL(await conduct('window.mx.performerURL'));
    await until('the performer page to connect', () => second.webContents.executeJavaScript('!!(window.__conductor && window.__conductor.connected())'), 20000);
    await sleep(1000);

    // ── Playing ───────────────────────────────────────────────────────────────
    // A short piece where every phone plays from the start
    await conduct(`window.__conductor.selectScore('Phasing test (1 group, two hands)')`);
    await sleep(800);
    await space();
    await until('the piece to start', () => conduct('window.__conductor.playing()'), 5000);
    check('Space in the panel starts the conductor', true);
    await until('the clients to play', () => snaps().every(p => p.status === 'PLAYING'), 10000);
    check('every client is playing', true);
    await until('the performer page to follow', () => second.webContents.executeJavaScript('window.__conductor.playing()'), 5000).catch(() => {});
    check('a performer page in the room follows the piece', await second.webContents.executeJavaScript('window.__conductor.playing() && window.__conductor.epoch()') === await conduct('window.__conductor.epoch()'));
    // Some groups come in later in the piece: each client must be heard at some point
    const heard = phones().map(() => 0);
    for (let t = 0; t < 25000 && !heard.every(v => v > 0.01); t += 1500) (await levels()).forEach((v, k) => { heard[k] = Math.max(heard[k], v); });
    check('every client is making sound', heard.every(v => v > 0.01), heard.map(v => v.toFixed(2)).join(' '));

    // ── Solo and mute, with the card buttons ──────────────────────────────────
    const epoch = await conduct('window.__conductor.epoch()');
    await soloS(2);
    check('S on client 2 solos it alone', soloed() === '2' && (await gains()).every((g, i) => (i === 1 ? g > 0.9 : g < 0.1)), (await gains()).join(' '));
    await soloS(3, [MOD]);
    check(`${MOD === 'meta' ? '⌘' : 'Ctrl'}-click S on client 3 adds it`, soloed() === '2,3');
    await soloS(2);
    check('a lit S unsolos that client', soloed() === '3');
    await click(`.card[data-n="1"] .sm-btn.mute`);
    check('M mutes a client', snapshot().mute.includes(1));
    check('the clear button shows while anything is soloed or muted', await inPanel(`!document.getElementById('clearBtn').hidden`));
    await click('#clearBtn');
    await sleep(300);
    check('clear: everyone is heard again', !snapshot().solo.length && !snapshot().mute.length && (await gains()).every(g => g > 0.9), (await gains()).join(' '));
    check('solo and mute never restart the piece', (await conduct('window.__conductor.epoch()')) === epoch && (await conduct('window.__conductor.playing()')));
    await shot('2-playing');

    // ── A client joining mid-piece ────────────────────────────────────────────
    const playing = phones();
    await click('#more');
    await until('the new client to join and sync', () => phones().length === COUNT + 1 && snaps().every(p => p.joined && p.synced), 30000);
    await until('the conductor to list it', async () => (await conduct('window.__conductor.roster()')) >= COUNT + 1, 20000);
    await sleep(3000);
    const statuses = () => playing.map(p => p.snapshot().status).join(' · ');
    check('a client joining mid-piece leaves the piece playing',
      (await conduct('window.__conductor.playing()')) && (await conduct('window.__conductor.epoch()')) === epoch, `playing ${await conduct('window.__conductor.playing()')}`);
    check('the clients already playing keep playing', playing.every(p => p.snapshot().status === 'PLAYING'), statuses());
    await until('the new client to play', () => snaps().every(p => p.status === 'PLAYING'), 10000).catch(() => {});
    check('the new client plays too', snaps().every(p => p.status === 'PLAYING'), snaps().map(p => p.status).join(' · '));
    second.destroy();

    await space();
    await until('the piece to stop', async () => !(await conduct('window.__conductor.playing()')), 5000);
    check('Space again stops it', true);

    // ── Phasing: for pocket cellos from 4:20, every group at a wide ratio ─────
    await conduct(`window.__conductor.selectScore('for pocket cellos')`);
    await sleep(800);
    await conduct(`document.getElementById('fromCtrl').value = '4:25'`);
    await space();
    await until('the cello piece to start', () => conduct('window.__conductor.playing()'), 5000);
    await until('the clients to play the cellos', () => snaps().every(p => p.status === 'PLAYING'), 20000);
    await sleep(6000);
    const gapOf = p => { const h = p.hands || []; if (h.length < 2) return null; let d = Math.abs(h[0].pos - h[1].pos) % 1; return Math.min(d, 1 - d); };
    const later = snaps().filter(p => gapOf(p) !== null);
    check('cellos: every client is in a group of the piece', snaps().every(p => /^[ABC]\d+$/.test(p.label)), snaps().map(p => p.label).join(' '));
    check('cellos: phone 2 and up drift away from phone 1 of their group', later.length > 0 && later.every(p => gapOf(p) > 0.001),
      later.map(p => `${p.label} ${gapOf(p).toFixed(4)}`).join(' · ') || 'no phone 2 in any group (try --count=6)');
    check('cellos: the score’s ratio is above 1', snaps().every(p => +((p.now || '').match(/ratio ([\d.]+)/) || [0, 0])[1] > 1.001), snaps().map(p => p.now).join(' | '));
    const cheard = phones().map(() => 0);
    for (let t = 0; t < 9000 && !cheard.every(v => v > 0.01); t += 1500) (await levels()).forEach((v, k) => { cheard[k] = Math.max(cheard[k], v); });
    check('cellos: every client is making sound', cheard.every(v => v > 0.01), cheard.map(v => v.toFixed(2)).join(' '));
    await shot('3-cellos');
    await space();
    await until('the cello piece to stop', async () => !(await conduct('window.__conductor.playing()')), 5000);

    // ── Live code: Strudel lines on orbits 1–3, with drift ───────────────────
    await conduct(`document.getElementById('code').value = ${JSON.stringify('setcps(0.5)\n$: note("c4*8").s("sine").decay(0.1).sustain(0).orbit(1)\n$: note("e4*8").s("sine").decay(0.1).sustain(0).orbit(2)\n$: note("g4*8").s("sine").decay(0.1).sustain(0).orbit(3)')}; window.mx.playCode()`);
    for (const g of ['A', 'B', 'C']) await conduct(`window.mx.request({ type: 'drift', g: '${g}', r1: 1.02, glide: 0 })`);
    await until('the clients to play the live code', () => snaps().every(p => p.status === 'PLAYING' && /live code/.test(p.now || '')), 20000)
      .catch(() => {});
    check('live code: every client plays it', snaps().every(p => p.status === 'PLAYING' && /live code/.test(p.now || '')), snaps().map(p => `${p.label} ${p.now}`).join(' | '));
    await sleep(5000);
    const clater = snaps().filter(p => gapOf(p) !== null);
    check('live code: phone 2 and up drift away from phone 1 of their group', clater.length > 0 && clater.every(p => gapOf(p) > 0.01),
      clater.map(p => `${p.label} ${gapOf(p).toFixed(3)}`).join(' · '));
    const lheard = await levels(2000);
    check('live code: every client is making sound', lheard.every(v => v > 0.01), lheard.map(v => v.toFixed(2)).join(' '));
    // A phone's own screen, shown in a window (so it draws): the ring and the "now" line
    const p1 = phones()[0];
    p1.show();
    await sleep(2500);
    const screen = await page(p1, `({ now: document.getElementById('classicNow').textContent,
      big: document.getElementById('classicBig').textContent, look: document.body.className })`);
    check('a shown phone draws its own screen (ring view, "now" line)', /live code/.test(screen.now) && /^[ABC]$/.test(screen.big), JSON.stringify(screen));
    if (SHOTS) fs.writeFileSync(path.join(SHOTS, '4-phone-screen.png'), (await p1.wc.capturePage()).toPNG());
    if (p1.window) p1.window.close();
    await soloS(1);
    const lg = await gains();
    check('live code: solo silences the others’ Strudel too', lg.every((g, i) => (i === 0 ? g > 0.9 : g < 0.1)), lg.join(' '));
    await click('#clearBtn');
    await conduct(`window.mx.request({ type: 'codeStop', slot: window.mx.me })`);
    await sleep(1500);

    // ── Adding and removing ───────────────────────────────────────────────────
    const first = phones()[0];
    await click(`.card[data-n="2"] .sm-btn[title^="Remove"]`).catch(async () => inPanel('sim.remove([2])'));
    await until('client 2 to go', () => !phones().some(p => p.n === 2), 5000);
    if (phones().length > COUNT - 1) await inPanel(`sim.setCount(${COUNT - 1})`); // the one that joined mid-piece
    check('removing a client leaves the others as they are', phones()[0] === first);
    await click('#more');
    await until('a client to be added', () => phones().some(p => p.n === 2), 5000);
    check('adding a client gives it the free number', true);

    // ── A bad link ────────────────────────────────────────────────────────────
    const err = await inPanel(`sim.setLink('not a link').then(() => '', e => e.message)`);
    check('a bad link is refused with a message', /web address/.test(err), err.replace(/^.*Error: /, ''));
  } catch (e) {
    check('smoke test', false, e.message);
  }

  const failed = results.filter(ok => !ok).length;
  console.log(`\n${results.length - failed} passed, ${failed} failed`);
  clearInterval(watchPhones);
  app.exit(failed ? 1 : 0);
}

module.exports = { run };
