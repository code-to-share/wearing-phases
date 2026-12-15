# It's a code phase · simulator

Ported from Phase Study's simulator (Gabriel Vigliensoni and contributors, MIT). A desktop app for rehearsing and listening without a room full of phones. It shows the conductor and a grid of simulated phones in one window. Each simulated phone joins the room like a real one, and you can send each one to its own speaker or audio channel.

## Running it

You need [Node.js](https://nodejs.org) 20 or later.

```bash
cd desktop
npm install
npm start
```

## Using it

1. Serve the site and open a Cloudflare tunnel to it (see the main [README](../README.md)).
2. Paste the site's address into **Server link** (the tunnel link, or `http://localhost:8001`) and press **Load**. The conductor appears on the right and makes a new room; the simulated phones join it once the conductor has made it, with the phones' link (room and public key) taken from the conductor.
   - A conductor link is loaded as it is: a host link (`conductor.html?room=…&host=1#sk=…`) reopens that room, a performer link joins it as a performer.
   - Real phones can join the same room from the conductor's QR code.
   - The phones play both layers, the score and the live code, and show their own screen (**⧉** opens it). The conductor plays the room on the default output.
3. Set the number of phones with **− / +**.
4. Use the menu on each card to choose where that phone plays: stereo on an output, or a single channel.
5. Start the score from the conductor, or press **Space**; play live code from the conductor's editor.

On each card:

| | |
|---|---|
| **S** | Solo this phone. Ctrl-click (⌘-click on Mac) to solo several |
| **M** | Mute this phone |
| **♪** | Play a test tone on its output |
| **⧉** / **↻** / **×** | Show its page / reload it / remove it |

Solo and mute only change what you hear. Every phone keeps playing in time.

## Testing

```bash
npm run smoke -- --link=http://localhost:8001 --count=6
```

Runs the app end to end against the site and the public broker (the phones are muted; their meters are checked): joining, outputs, solo and mute, a phone joining mid-piece, *for pocket cellos* from 4:25 (phones 2 and up drift away from phone 1 of their group), and live code on orbits 1–3 with drift. `--shots=<folder>` saves screenshots.

## Building the app

```bash
npm run dist
```

This builds a portable `.exe` on Windows or a `.dmg` on macOS, in `dist/`. Each platform has to build its own.
