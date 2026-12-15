const CELLO_SAMPLES = `samples({ cello: [
  'cello-12.m4a', 'cello-20.m4a', 'cello-23.m4a', 'cello-22.m4a',
  'cello-01.m4a', 'cello-29.m4a', 'cello-06.m4a', 'cello-17.m4a',
] }, 'assets/cello/')`;

const ARCO = {
  title: 'for pocket cellos',
  credit: 'Cello samples from GAMMA',
  groups: 3,
  effects: {
    room: [{ type: 'reverb', decay: 5, mix: 0.3 }],
    ABC: [{ type: 'reverb', decay: 3, mix: 0.18 }],
  },
  events: [
    { at: '0:00', groups: 'room', play: 'cello/cello-12.m4a', level: 0.45, fade: 25 },
    { at: '0:20', groups: 'A', play: 'cello/cello-20.m4a', ratio: 1, level: 0.8, fade: 20 },
    { at: '0:45', groups: 'A', ratio: 1.002, glide: 75 },
    { at: '1:10', groups: 'B', play: 'cello/cello-23.m4a', ratio: 1, level: 0.7, fade: 25 },
    { at: '1:30', groups: 'room', play: 'cello/cello-31.m4a', level: 0.35, fade: 20 },
    { at: '1:40', groups: 'B', ratio: 1.0025, glide: 60 },
    { at: '2:30', groups: 'C', play: 'cello/cello-01.m4a', ratio: 1.003, level: 0.6, fade: 20 },
    { at: '2:50', groups: 'C', play: 'cello/cello-02.m4a', ratio: 1.003, level: 0.5, fade: 20 },
    { at: '3:00', spread: 1.004, glide: 45 },
    { at: '3:20', groups: 'room', play: 'cello/cello-29.m4a', level: 0.4, fade: 20 },
    { at: '3:20', groups: 'room', stop: 'cello/cello-31.m4a', fade: 20 },
    { at: '3:30', groups: 'A', ratio: 1.006, glide: 40 },
    { at: '3:30', groups: 'B', ratio: 1.007, glide: 40 },
    { at: '4:20', groups: 'A', play: 'cello/cello-06.m4a', ratio: 1.01, level: 0.7, fade: 15 },
    { at: '4:30', groups: 'A', stop: 'cello/cello-20.m4a', fade: 20 },
    { at: '4:30', groups: 'B', play: 'cello/cello-17.m4a', ratio: 1.012, level: 0.55, fade: 15 },
    { at: '4:30', groups: 'B', stop: 'cello/cello-23.m4a', fade: 20 },
    { at: '4:40', groups: 'C', ratio: 1.015, glide: 20 },
    { at: '5:00', groups: 'room', play: 'cello/cello-30.m4a', level: 0.45, fade: 10 },
    { at: '5:30', spread: 1.01, glide: 20 },
    { at: '6:15', ratio: 1, glide: 70 },
    { at: '6:15', spread: 1, glide: 70 },
    { at: '6:20', groups: 'room', stop: 'cello/cello-29.m4a', fade: 30 },
    { at: '6:20', groups: 'room', stop: 'cello/cello-30.m4a', fade: 40 },
    { at: '6:30', groups: 'A', play: 'cello/cello-18.m4a', ratio: 1, level: 0.7, fade: 30 },
    { at: '6:40', groups: 'A', stop: 'cello/cello-06.m4a', fade: 30 },
    { at: '6:40', groups: 'B', stop: 'cello/cello-17.m4a', fade: 30 },
    { at: '6:45', groups: 'B', play: 'cello/cello-22.m4a', ratio: 1, level: 0.6, fade: 30 },
    { at: '6:50', groups: 'C', stop: 'all', fade: 40 },
    { at: '7:00', groups: 'C', play: 'cello/cello-25.m4a', ratio: 1, level: 0.35, fade: 30 },
    { at: '7:30', groups: 'room', level: 0.6, fade: 20, sound: 'cello/cello-12.m4a' },
    { at: '8:15', stop: 'all', fade: 35 },
  ],
  end: '9:00',
};

function wholeCode(head, setup, parts) {
  const bare = t => t.split('\n').map(l => l.replace(/\s*\/\/.*$/, '')).filter(l => l.trim() !== '').join('\n');
  return [bare(setup), ...parts.map((p, i) => bare(i ? p.code.replace(/^\$:/gm, '_$:') : p.code))].join('\n\n') + '\n';
}

ARCO.code = [{ name: 'the whole piece', code: wholeCode('',
`${CELLO_SAMPLES}
setcps(0.25)`, [
  { name: 'I · grãos (grains)', code:
`$: s("cello:1").chop(32).gain(perlin.range(0.15, 0.7)).orbit(1)
$: s("cello:2").chop(24).degradeBy(0.4).gain(0.5).orbit(2)` },
  { name: 'II · enxame (swarm): tremolo grains, some backwards', code:
`$: s("cello:4*16").begin(rand.range(0, 0.8)).clip(1)
  .speed("<1 -1 1 0.5>").gain(rand.range(0.2, 0.6)).orbit("<1 2 3>")
$: s("cello:5").slow(4).gain(0.4).lpf(900)` },
  { name: 'III · fricção (friction): rough bowing, crushed', code:
`$: s("cello:6*8, cello:7*12").begin(perlin.range(0, 0.7)).clip(0.5)
  .crush("<16 6 4>").shape(0.4).gain(0.5).orbit("<1 2 3>/2")
$: s("cello:5").chop(8).speed("<1 0.5 2>").gain(0.6).orbit(3)` },
  { name: 'IV · volta (return): one bow stroke at a time, around the room', code:
`$: s("cello:3").slow(4).gain(0.45).orbit("<1 2 3>/4")` },
]) }];

if (typeof TEMPOS_DE_CHEGADA !== 'undefined') TEMPOS_DE_CHEGADA.code = [{ name: 'the whole piece', code: wholeCode('',
`samples({ nucleo: 'nucleo.m4a', magma: 'magma.m4a', placas: 'placas.m4a', falha: 'falha.m4a',
  bleeps: 'bleeps.m4a', fm: 'fm-drone.m4a', vento: 'wind.m4a' }, 'assets/scstd/')
setcps(0.495)`, [
  { name: 'NÚCLEO · what turns in the dark and never stops (the room)', code:
`$: note("38*4").s("sawtooth").lpf(sine.range(250, 450).slow(16)).lpq(8)
  .attack(0.05).release(0.5).gain(0.45).room(0.3)` },
  { name: 'PLACAS · continents pushing without seeing each other (to the stations)', code:
`$: note("46(5,8)").off(0.25, x => x.add(note(4))).s("triangle")
  .decay(0.15).sustain(0).lpf(800).gain(0.6).orbit("<1 2 3 4>")` },
  { name: 'MAGMA · the ground before it was ground (acid bass, the room)', code:
`$: note("38 [38 50] ~ 38 [~ 45] 38 <43 41> [50 48]").s("sawtooth")
  .lpf(250).lpq(12).lpenv(4).lpdecay(0.18).decay(0.2).sustain(0).gain(0.55)` },
  { name: 'FALHA · where the Earth keeps its haste (kick in the room, crackle on the stations)', code:
`$: note("34 ~ ~ 34 ~ ~ 34 ~").s("sine").decay(0.18).sustain(0).gain(0.9)
$: s("white*16").decay(0.02).sustain(0).hpf(4000)
  .gain(perlin.range(0, 0.35)).orbit("<1 2 3 4>*4")` },
  { name: 'O SYNTH · the real scstd loops, cut and thrown around', code:
`$: s("magma").loopAt(4).gain(0.6)
$: s("placas").loopAt(2).chop(16).degradeBy(0.3).orbit("<1 2 3 4>")
$: s("bleeps").loopAt(4).chop(32).sometimesBy(0.3, x => x.speed(-1))
  .gain(0.4).orbit("<1 2 3 4>*2")` },
  { name: 'MANTO · stone that flows slowly, for centuries (chords, station to station)', code:
`$: note("<[62,65,69] [60,64,67] [58,62,65] [57,60,64]>/2").s("square")
  .lpf(1800).attack(0.4).release(1.2).gain(0.22).orbit("<1 2 3 4>/2")` },
]) }];

const PHASING_TEST = {
  title: 'Phasing test (1 group, two hands)',
  groups: 1,
  events: [
    { at: '0:00', play: 'demo/1', ratio: 1, fade: 2 },
    { at: '0:05', ratio: 1.03, glide: 10 },
    { at: '1:30', ratio: 1, glide: 20 },
    { at: '2:00', stop: 'all', fade: 5 },
  ],
  end: '2:10',
};

SCORES.unshift(ARCO, ...(typeof TEMPOS_DE_CHEGADA !== 'undefined' ? [TEMPOS_DE_CHEGADA] : []), PHASING_TEST);
