# Physical tile board trial

Throwaway, offline interaction study of the approved Three.js direction.
This is **not** the deployed Stellar game. Fleet data is deliberately predictable,
results are simulated, and everything resets on reload. No wallet, remote API,
database or persistent storage is used by the prototype.

From `frontend`:

```sh
npm ci
npm run prototype
```

Open `http://127.0.0.1:5173/batalla-naval/prototype.html`.
Vite prints another port if 5173 is occupied.

- Point or tap a tile to select it; nothing fires yet.
- Press **Atacar** to start a short simulated confirmation.
- A confirmed result flips the tile: ring for water, cross for impact.
- Focus the 3D board and use arrow keys, then Tab to the attack button.
- The default board has no view selector. If WebGL is unavailable, labeled native
  coordinate buttons appear automatically. Sound is opt-in and honors mute.
- **Reiniciar** clears only the current in-memory trial. Reduced motion disables
  the flip and pending animation.

The fleet uses lengths 5/4/3/3/2. Win by finding all 17 positions before the
60-shot limit. After either result the complete trial fleet is revealed.
Hidden positions are not rendered during play.

`npm run build:prototype` outputs a separate `dist-prototype/` artifact.
The existing `npm run build`, production HTML, application, contract and
GitHub Pages workflow are unchanged; the prototype is not part of that entry.
Do not deploy or promote this study before the user evaluates it.

Validation:

```sh
npx vitest run src/prototype/model.test.ts
npm test
npm run typecheck
npm run build
npm run build:prototype
```

References informed the interaction, not the implementation: Junni (tile faces),
Maze Pong (minimal HUD), Cube Explorer (object-first hierarchy), and Arrq54's
Battleships (game phases). No code, models, images or sounds from those references were copied.
The referenced Battleships repository had no observed reuse license.

The Barlow typeface is self-hosted under the SIL Open Font License 1.1;
see `fonts/SOURCES.md` and `fonts/OFL.txt` for provenance and the full notice.

## Shot sounds

Enable **Sonido** to load the two user-provided local MP3 samples. Water uses
`large-underwater-explosion-190270.mp3`; hits and sinkings use
`massive-explosion-2-397983.mp3`. Playback starts only for a newly confirmed result,
not selection, pending or enabling sound after an old shot. A new effect replaces
the previous tail; mute/reset stops it. Only the first 1.5 seconds of the hit
sample play, before its second blast. Suspended audio drops shots rather than
queuing them for later. Playback uses a conservative 35% gain.
Files are unchanged copies; see `audio/SOURCES.md`. Redistribution permission
has not been verified, so these samples are for local evaluation only.
## Sinking a ship

In the local 3D trial, completing a hull raises a wooden sailing miniature on its
own cells. A silent cannonball strikes the finishing tile; the two halves split
and sink while the next turn remains playable. The regular shot effect is the
only audio. Reduced-motion and 2D views mark the completed hull without moving it.
For a quick test, confirm shots on **G9 and H9**; for a vertical hull, use **I4,
I5 and I6**. Reset to repeat.

## End of the match

Victory unfurls signal flags after the last ship has finished sinking. Defeat
lowers a torn flag after the shot limit is exhausted. Both display the confirmed
result, actual shot count and **Volver a jugar**, which clears the in-memory
match. The effects run once per match and add no sound. Reduced motion shows
the same result and replay action immediately, without spatial animation.
