# Orbit Ensemble

Live coding for a room full of phones. You write [Strudel](https://strudel.cc) code on a laptop. Each line goes wherever its `.orbit` says:

| In the code | Plays on |
|---|---|
| no `.orbit` | the laptop |
| `.orbit(1)` | the phones of group A |
| `.orbit(2)` | the phones of group B |
| `.orbit("<1 2 3>")` | moves around the room, one group per cycle |

It's a companion to [Phase Study](https://github.com/vigliensoni/phase-study). Phones join from a QR code and are dealt into groups. Inside a group they can **drift** apart: phone *k* runs (*k* − 1) × (ratio − 1) faster than phone 1, so the group slowly phases, after Steve Reich's *It's Gonna Rain*.

```js
setcps(0.5)
$: s("bd*2 [~ bd] bd sd")                                   // laptop
$: note("<c3 eb3 g3 bb2>*4").s("sawtooth").lpf(900).orbit(1) // group A
$: s("hh*8").gain(0.5).orbit(2)                             // group B
$: note("c5 [eb5 g5] bb5 g5").s("triangle").orbit("<1 2>")  // A, then B
```

## Pages

- `conductor.html`: on the laptop. Holds the code editor, the room's QR code, the groups and drift controls, and the list of performers.
- `index.html`: the *Performer* page, opened on each phone from the QR code.

## Running a session

1. Open `conductor.html` through a tunnel (see below). It shows a room code and a QR code; click the QR code to fill the screen with it.
2. Performers scan it and tap **Join**.
3. Set **Groups** to the number of orbits your code uses. The line under the editor lists them, and warns about an orbit with no group.
4. Press **Calibrate levels** and match the phones' volumes.
5. Write code and press **Ctrl/⌘ + Enter** (or **Play / update**). The first time, it starts 1.5 s later on every device at once. After that, each change takes effect **on the next cycle**, or **right away** if you pick that option. **Ctrl/⌘ + .** stops.

Conductor controls:

- **Groups and drift:** one row per group.
  - The slider sets the group's drift ratio, and **Glide** sets how many seconds a change takes.
  - **Align** snaps the group back together on the next cycle.
  - Click a group's letter to mute it.
- **In a group:** *every phone plays every note* (a chorus), or *each note goes to one phone* (scatter), which spreads a line across the group.
- **This laptop:** volume, and **Monitor** to also hear the phones' orbits on the laptop (for rehearsing without phones, or in headphones).
- **Performers:** each phone's group, clock sync, and the code version it's running, or ✗ with its error. Errors from phones also appear under the editor. **Re-deal**, **Calibrate** and **Standby** work as in Phase Study.

## How it works

The conductor never streams notes. It sends one signed message holding the code, the cycle it takes effect on, the tempo, the groups and their drift. Every device:

1. evaluates the same code with Strudel;
2. works out the current cycle from the shared clock, which phones estimate NTP-style over the broker, as in Phase Study;
3. asks the pattern for the notes in the next 300 ms;
4. keeps the ones for its own orbit;
5. plays them through Strudel's audio engine, at the exact audio-clock time when that moment is heard.

A network hiccup doesn't interrupt the music. Phones that join late or reload start exactly in place. Because Strudel's randomness (`rand`, `degrade`, `sometimes`…) is seeded by the cycle, every phone in a group plays the same notes. Plain `Math.random()` in your code would make them disagree.

The files:

- `engine.js`: the shared clock, the drift and the scheduler.
- `net.js`: the broker, signing and groups.
- `conductor.js`, `performer.js`: the two pages.
- `vendor/strudel-web-1.3.0/`: a pinned copy of `@strudel/web` (AGPL-3.0).

### Security

Phones run the code they receive, and the default broker is public. So every message is signed with a room key that's only in the link's `#k=…` part. Browsers never send that part to a server, so only someone with the QR code can make the phones play. Keep the conductor's URL private, since it holds the key. Signing needs https (or `localhost`), which the tunnel provides.

## Running it from your own computer

Install once (macOS):

```bash
brew install node cloudflared
npm install
```

Then, in two terminals from this folder:

```bash
npx http-server -p 8001 -c-1                     # serve the site, no caching (8000 is Phase Study's)
cloudflared tunnel --url http://localhost:8001   # prints https://<random>.trycloudflare.com
```

Open `https://<random>.trycloudflare.com/conductor.html`. Use the tunnel's address, not `localhost`, because the QR code points at the page's own address.

Sounds: the [Dirt-Samples](https://github.com/tidalcycles/Dirt-Samples) set (`bd`, `sd`, `hh`, `cp`…) and Strudel's synths (`sine`, `sawtooth`, `square`, `triangle`) are ready to use. `samples('github:user/repo')` in the code loads more, on every device. Each phone downloads the samples it plays; on a crowded network, prefer a few small ones.

## Before a performance

Phone setup is the same as for Phase Study:

- Screens must never lock: Auto-Lock *Never* or the longest screen timeout, Low Power Mode and battery saver off.
- Turn on Do Not Disturb, turn the volume up, and switch the silent switch off. No Bluetooth speakers.
- For shows, use Guided Access (iPhone) or app pinning (Android).

The page holds a wake lock, with a muted looping video as a fallback.

## Licence

AGPL-3.0-or-later (see `LICENSE`), because Orbit Ensemble includes Strudel, which is AGPL.
