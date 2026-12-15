import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DAY = process.argv[2] || path.join(ROOT, 'tools/data/usgs-day.json');
const OUT = path.join(ROOT, 'score/tempos-de-chegada.js');

const DAY_START = 40;
const DAY_SECONDS = 420;
const SECONDS_PER_MINUTE = 0.4;

const STATIONS = {
  A: ['Montréal', 'Canada', 45.50, -73.62],
  B: ['Riachuelo', 'Brazil', -5.83, -35.90],
  C: ['Borgarfjörður', 'Iceland', 64.75, -21.33],
  D: ['Davao', 'Philippines', 7.07, 125.58],
};

const RAD = Math.PI / 180;
function distanceDeg(a, b) {
  const s = Math.sin(a.lat * RAD) * Math.sin(b.lat * RAD) + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.cos((b.lon - a.lon) * RAD);
  return Math.acos(Math.min(1, Math.max(-1, s))) / RAD;
}
const P_TABLE = [[0, 0], [10, 2.4], [20, 4.6], [30, 6.2], [40, 7.6], [50, 8.9], [60, 10.1], [70, 11.2], [80, 12.2], [90, 13.0], [104, 13.9]];
const S_TABLE = [[0, 0], [10, 4.3], [20, 8.2], [30, 11.1], [40, 13.7], [50, 16.1], [60, 18.4], [70, 20.4], [80, 22.2], [90, 23.9], [104, 25.7]];
const PKP_TABLE = [[140, 19.5], [160, 20.0], [180, 20.2]];
const SHADOW_FROM = 104, SHADOW_TO = 140;
function lookup(table, x) {
  for (let i = 1; i < table.length; i++) if (x <= table[i][0]) {
    const [x0, y0] = table[i - 1], [x1, y1] = table[i];
    return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
  }
  return table[table.length - 1][1];
}
function arrivals(deg) {
  if (deg <= SHADOW_FROM) return { p: lookup(P_TABLE, deg), s: lookup(S_TABLE, deg), strength: 1 - 0.6 * (deg / SHADOW_FROM), zone: 'direct' };
  if (deg < SHADOW_TO) return { p: null, s: null, strength: 0, zone: 'shadow' };
  return { p: lookup(PKP_TABLE, deg), s: null, strength: 0.25, zone: 'core' };
}

const day = JSON.parse(fs.readFileSync(DAY, 'utf8'));
const quakes = day.features.map(f => ({
  mag: f.properties.mag, place: f.properties.place, time: f.properties.time,
  lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], depth: f.geometry.coordinates[2],
})).sort((a, b) => a.time - b.time);
const t0 = quakes[0].time, span = Math.max(1, quakes[quakes.length - 1].time - t0);

const r2 = x => Math.round(x * 100) / 100;
const mmss = t => { const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s < 10 ? '0' : ''}${s.toFixed(2)}`; };
const clamp01 = x => Math.max(0, Math.min(1, x));

const events = [];
const ev = (t, e) => events.push({ at: mmss(t), ...e });

ev(0, { groups: 'room', play: 'scstd/nucleo.m4a', level: 0.55, fade: 20 });
ev(8, { groups: 'ABCD', play: 'scstd/chao.m4a', level: 0.12, ratio: 1.002, fade: 25 });

let last = 0;
for (const q of quakes) {
  const t = DAY_START + (q.time - t0) / span * DAY_SECONDS;
  const m01 = clamp01((q.mag - 2) / 5), deep = q.depth > 70;
  const loud = 0.3 + 0.7 * m01;
  ev(t, { groups: 'room', play: 'scstd/bell.m4a', loop: false, level: r2(0.12 + 0.35 * m01) });
  if (q.mag >= 5) ev(t, { groups: 'room', play: 'scstd/sub.m4a', loop: false, level: r2(0.5 + 0.5 * m01) });
  for (const [g, [, , lat, lon]] of Object.entries(STATIONS)) {
    const deg = distanceDeg(q, { lat, lon }), a = arrivals(deg);
    if (a.zone === 'shadow') continue;
    const tp = t + a.p * SECONDS_PER_MINUTE;
    ev(tp, { groups: g, play: 'scstd/rupture-m3.m4a', loop: false, level: r2(a.strength * (0.35 + 0.5 * m01)), ratio: 1.004 });
    if (a.s !== null) {
      const s = q.mag >= 5 ? 'rupture-m7' : q.mag >= 4 ? (deep ? 'rupture-deep-m6' : 'rupture-m6') : 'rupture-m45';
      ev(t + a.s * SECONDS_PER_MINUTE, { groups: g, play: `scstd/${s}.m4a`, loop: false, level: r2(a.strength * loud), ratio: r2(1 + 0.01 * m01) });
    }
  }
  last = Math.max(last, t);
}

ev(150, { groups: 'room', play: 'scstd/manto.m4a', level: 0.3, fade: 30 });
ev(300, { groups: 'room', stop: 'scstd/manto.m4a', fade: 40 });
ev(200, { groups: 'ABCD', ratio: 1.006, glide: 60, sound: 'scstd/chao.m4a' });
ev(330, { spread: 1.003, glide: 40 });

const end = Math.max(last + 12, DAY_START + DAY_SECONDS + 10);
ev(end, { groups: 'ABCD', ratio: 1.0, glide: 30, sound: 'scstd/chao.m4a' });
ev(end, { spread: 1.0, glide: 30 });
ev(end + 20, { stop: 'all', fade: 25 });

events.sort((a, b) => parseFloat(a.at.split(':')[0]) * 60 + parseFloat(a.at.split(':')[1]) - (parseFloat(b.at.split(':')[0]) * 60 + parseFloat(b.at.split(':')[1])));

const score = {
  title: 'for seismographs',
  credit: `Earthquakes: USGS, ${quakes.length} real quakes of one day · sounds: the scstd synth`,
  groups: 4,
  effects: {
    room: [{ type: 'reverb', decay: 6, mix: 0.25 }],
    ABCD: [{ type: 'highpass', frequency: 120 }],
  },
  events,
  end: mmss(end + 50),
};

fs.writeFileSync(OUT, `const TEMPOS_DE_CHEGADA = ${JSON.stringify(score, null, 1)};\n`);
console.log(`${quakes.length} quakes → ${events.length} events, ends ${score.end} → ${path.relative(ROOT, OUT)}`);
const zones = {};
for (const q of quakes) for (const [g, [, , lat, lon]] of Object.entries(STATIONS)) { const z = arrivals(distanceDeg(q, { lat, lon })).zone; zones[`${g} ${z}`] = (zones[`${g} ${z}`] || 0) + 1; }
console.log(zones);
