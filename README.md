# It’s a code phase

A room full of phones, two ways of making music at once:

- **Live code.** [Strudel](https://strudel.cc) code written on one or more laptops. Each line goes wherever its `.orbit` says: no orbit goes to the room speakers, `.orbit(1)` to the phones of group A, `.orbit(2)` to group B…
- **A score.** A `score.json` of sound files on a timeline, played by the phones and the room speakers. The phones phase against each other like tape loops, after Steve Reich's *It's Gonna Rain*.

The audience's phones are the instruments. They join from a QR code, are dealt into groups, and show a turning circle and, unless the conductor switches it off, the lines of live code reaching them.

It brings together two pieces by Gabriel Vigliensoni, [Orbit Ensemble](https://github.com/vigliensoni/orbit-ensemble) (live code by orbit, drift inside a group, scatter) and [Phase Study](https://github.com/vigliensoni/phase-study) (scores, tape phasing, the editor). It's a code phase adds:

- the score and the live code in the same room, on one clock and one set of groups;
- spread and tape for the live code, so both layers phase the same way;
- several performer laptops, each with its own code;
- room outputs: the score's `room` part and audio-interface channels;
- Hydra visuals on the phones, drifting with the sound;
- signing with a key pair, so the audience's link can check messages but not make them.

## Pages

| Page | Who opens it | What it does |
|---|---|---|
| `conductor.html` | the **host** laptop | Opens a new room. Plays the room speakers, keeps the shared clock, deals the phones into groups. |
| `conductor.html` + performer link | other **performer** laptops | The same page, with its own live-code slot. Every change is sent to the host, signed. |
| `index.html` (from the QR code) | the **audience's phones** | Tap *Join*. Plays its group's part; shows the circle. |
| `editor.html` | anyone | Phase Study's score editor: write a piece without touching JSON. |

One person can do everything from the host laptop. Several people can each live-code: every performer's code plays at the same time, in its own slot. Or one person runs the score while others code. Share the **performer link** (under the QR code) with the other laptops.

## Running a session

1. Serve the folder and open `conductor.html` through a tunnel (see below). It makes a new room and shows its QR code. Click the QR code to fill the screen, or press **Projector** for a view of the room: one dot per phone, a ring per group.
2. The audience scans it and taps **Join**.
3. **Live code:** write code, **Ctrl/⌘ + Enter** to play. The first time, everything starts together 1.5 s later; after that changes land on the next cycle (or 2, 4 cycles, or right away). **Ctrl/⌘ + .** stops your slot.
4. **Score:** pick a piece, or paste a GitHub link to one, then **Start score**. Click the timeline to choose where to start. *Score drift, live* overrides the score's ratio while it plays; **Follow score** gives it back.
5. **Groups and phasing:** how many groups. Phones are dealt in the order they join, as in Phase Study: A1, B1, C1, A2, B2… Each group row has a drift slider, a **tape** switch and **Align**. **Spread** drifts the groups against each other. Click a letter to mute a group.
6. **Room:** **Calibrate levels**, **Standby** (blacks out the screens), **Re-deal** (deals every phone present again, in join order).

### Drift, spread, tape

- **Drift** (per group): phone *k* of a group runs (*k* − 1) × (ratio − 1) faster than phone 1. At 1.01, phone 2 gains a hundredth of a cycle per cycle; with 20 phones the group fans out across the beat.
- **Spread** (whole room): group B runs (spread − 1) faster than A, C twice that…
- **Tape**: off, drift changes only *when* notes play. On, a faster phone also plays higher, like a tape machine. Scores always play like tape.

### Visuals (Hydra)

The laptop's **Visuals** box sends Hydra code to the phones (all, or groups like `AB`). **Ctrl+Enter** sends and **Ctrl+.** stops. The code runs first in the laptop's preview, and code that fails there is not sent. Each phone draws it full screen under the ring; tick *visuals only* to hide the ring. Like the Strudel code, it is signed by the performers.

Hydra's `time` is the shared clock since the visuals began, plus this phone's drift: the score's (ratio and spread) and the live code's (group drift and spread). A phone that runs ahead in the sound runs ahead in the picture.

Each phone also gives the code its own numbers: `phase` and `ref` (its hand and phone 1's, 0–1), `gap` (how far ahead of phone 1, 0–1), `ratio` and `spread` (the score's now), `ahead` (seconds ahead of phone 1 of group A), `level` (how loud its part of the score is), `stime` (seconds into the score), `hit` (1 on each live-coded note it plays, fading), `cycle` (its Strudel cycle), `group` (0 for A, 1 for B…) and `rank` (its number in the group). `phase`, `ref`, `gap` and `ahead` follow the score while it plays, and the live code otherwise. `ratio` and `spread` are the same on every phone, so they show over time rather than between phones. Use them as functions: `osc(10, 0.1, () => gap * 6).out()`. Hydra uses the phone's graphics chip: phones get warmer and use more battery.

The **load** menu above the box has four patterns, *Parangolé 1–4* (in `visuals-presets.js`), each with its own colours for every group. A phone in phase with phone 1 shows the pattern at rest; as it drifts away, parts of the pattern turn, slide or open, and close again when the hands meet. One element of each travels with the phone's hand, so two phones show the same movement, one ahead of the other.

## Stereo or more channels

The host laptop plays the room. Choose its output under **Room speakers**: the built-in speakers, or an audio interface (press **Find devices** for the names). With more than two outputs:

- in a score, give an event `"out": "3"` (channel 3), `"3-4"` (a pair), `"left"` or `"right"`;
- in code, `.channels(3)` or `.channels("3 4")`.

A performer laptop can tick *play the room here* to rehearse in headphones; *also hear the phones' parts* brings in every orbit too.

## The pieces

Two pieces are built in, first in the score menu, followed by a short phasing test. Each has a score and its own live code: pick it in the **load** menu above the code editor (which also has a short example) to put it in the editor; **Play** sends it. Set *In a group* to *each note goes to one phone* for the grain sections.

- **for pocket cellos** — 3 groups, 9 min. Cello samples from GAMMA (`assets/cello/`). Every phone of a group plays the same bow stroke, each a little faster and so a little higher, like tape: a unison blooms into a microtonal cluster (*repouso*), tremolo swarms in (*enxame*), rough bowing in wide clusters (*fricção*), and everything glides back into one note (*volta*). The live code cuts the same cellos into grains and throws them across the phones.
- **for seismographs** — 4 groups, 9 min. A real day of earthquakes (USGS), 24 hours in 7 minutes. Each group of phones is a real seismic station (Montréal, Riachuelo, Borgarfjörður, Davao). Each quake rings in the room when it breaks; seconds later its P wave knocks on the stations it reaches and its S wave rumbles, at the real travel times; stations in the shadow zone hear nothing. The sounds are the scstd synth (`assets/scstd/`); the live code is its vocabulary (*núcleo, placas, magma, falha, manto*) remade in Strudel. Another day: `node tools/make_tempos.mjs day.geojson`.

## Writing a score

Open `editor.html` from the score panel, or write `score.json` by hand. A score sends sounds to groups `"A"`, `"B"`… and to `"room"`:

```json
{
  "title": "Mixed demo",
  "groups": 2,
  "events": [
    { "at": "0:00", "groups": "room", "play": "demo/sine-110", "level": 0.35, "fade": 8 },
    { "at": "0:00", "groups": "A",    "play": "demo/1", "ratio": 1.01, "fade": 5 },
    { "at": "0:40", "spread": 1.01, "glide": 20 },
    { "at": "1:40", "stop": "all", "fade": 15 }
  ],
  "end": "2:00"
}
```

One thing only It’s a code phase reads:

- `"code": [{ "name": "I", "code": "…" }]` on the score: live-code sections, offered in the **load** menu above the conductor's editor.

Built-in scores are in `score/scores.js` and `score/mixed-pieces.js`, with their sounds in `assets/`. A piece of your own is a public GitHub folder with `score.json` and its sounds; paste its link into the score panel.

## How it works

Laptops never stream notes. The host publishes one signed **state**: the code of every slot and the cycle it starts on, the tempo, the score and its start time, the groups, drift and spread. Every phone:

1. keeps a **shared clock** with the host, NTP-style over the broker (median of the fastest round trips);
2. evaluates the same code with Strudel and asks it for the next 300 ms of notes, keeping its own orbit;
3. schedules the score's sounds for its group, with its own playback rate;
4. plays everything at the exact audio-clock time it should be heard.

So a network hiccup doesn't interrupt the music, and a phone that joins late starts in place. Strudel's randomness is seeded by the cycle, so the phones of a group agree.

### Security

Phones run what they receive, and the default broker is public. So:

- The host laptop makes a key pair for each room. The **private** key is only in the host's and performers' links (`#sk=…`); the phones' QR link holds only the **public** key (`#pk=…`). A phone can check a message but can't make one, so someone with the QR code can't take over the room. (Orbit Ensemble signs with one shared key; here the QR code holds only the public half.)
- Every message carries a sequence number and a time: phones refuse old or replayed ones.
- The part after `#` is never sent to a server. Keep the performer link private.

Signing needs https (or `localhost`), which the tunnel provides.

## Running it from your own computer

Install once (macOS):

```bash
brew install node cloudflared
npm install
```

Then, in two terminals from this folder:

```bash
npm start                                         # serves the site on http://localhost:8001
cloudflared tunnel --url http://localhost:8001    # prints https://<random>.trycloudflare.com
```

Open `https://<random>.trycloudflare.com/conductor.html`. Use the tunnel address, not `localhost`: the QR code points at the page's own address.

Sounds for code: the [Dirt-Samples](https://github.com/tidalcycles/Dirt-Samples) set (`bd`, `sd`, `hh`, `cp`…) and Strudel's synths (`sine`, `sawtooth`, `square`, `triangle`). `samples('github:user/repo')` loads more, on every device.

## Rehearsing without phones: the simulator

`desktop/` is a desktop app (from Phase Study's simulator) with the conductor and a grid of simulated phones in one window. Each joins the room like a real phone, plays its group's part with its own drift, and can go to its own speaker or channel of an audio interface, with solo and mute. Real phones can join the same room. See [desktop/README.md](desktop/README.md):

```bash
cd desktop && npm install && npm start     # then paste http://localhost:8001 (or the tunnel link) and press Load
```

## Before a performance

- Screens must never lock: Auto-Lock *Never*, Low Power Mode and battery saver off.
- Do Not Disturb on, volume up, silent switch off. No Bluetooth speakers.
- For shows, use Guided Access (iPhone) or app pinning (Android).

The page holds a wake lock, with a muted looping video as a fallback.

## Files

- `net.js`: the broker, keys and signing, the clock, the groups.
- `engine.js`: Strudel, drift and spread, the live-code scheduler.
- `scoreplay.js`: plays a score on a phone or in the room.
- `score/`: Phase Study's score engine, playback, effects, timeline, pieces, editor and built-in scores; `score/mixed-pieces.js`: the pieces.
- `tools/`: makes the pieces' material (`make_tempos.mjs`).
- `conductor.*`: the laptop page. `index.html`, `performer.js`, `phone.css`: the phone.
- `visuals.js`: Hydra on a canvas, on the shared clock. `visuals-presets.js`: the Parangolé patterns.
- `desktop/`: the simulator (Electron), from Phase Study's.
- `vendor/strudel-web-1.3.0/`: a pinned copy of `@strudel/web`. `vendor/hydra-synth-1.4.0/`: a pinned copy of `hydra-synth`.

## Credits and licence

- It's a code phase: Uandha Fernandes Barbosa, built on Gabriel Vigliensoni's Orbit Ensemble and Phase Study.
- Pieces and their sounds: the cello samples are from GAMMA; the synth sounds are rendered from the scstd synth; the earthquakes are USGS data (public domain); travel-time tables from IASP91.
- Orbit Ensemble and Phase Study: Gabriel Vigliensoni. Phase Study's code is MIT (`score/LICENSE-phase-study.md`), including the simulator in `desktop/`; the demo sounds in `assets/demo/` are from Phase Study.
- Hydra (hydra-synth) by Olivia Jack, AGPL-3.0.
- Strudel is AGPL-3.0, so this project is **AGPL-3.0-or-later** (see `LICENSE`).
