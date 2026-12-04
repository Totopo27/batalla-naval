# Physical tile trial

Primary target: `src/prototype/Prototype.tsx`
Mode: Experience. One approved direction, code-first, isolated simulated play.

## Direction contract

THESIS: The board is the game, not a widget inside a documentation page.
OWN-WORLD: A daylight tabletop, pale mineral ground, white physical tiles,
dark legible typography, blue water and warm orange impacts. Rounded tile
edges are geometry, not a grid of content cards.
STORY: Select a coordinate, confirm an attack, wait, then watch the confirmed
result turn over. Explicit simulation labeling prevents confusion with Stellar.
FIRST VIEWPORT: A compact wordmark and trial label at top left, utilities at
top right, a dominant central 10×10 board, fleet status at the left on desktop,
and one target/action dock below. On phones the board and attack control remain
primary; fleet status becomes a compact horizontal strip.
FORM: User-pinned physical tile board, stable inclined orthographic camera.
Seed `bcbbfd92` was consulted; the user's already-approved world and interaction
override alternate directions. No concept tournament or new variants are needed.
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Scope and constraints

Original geometry only; no raster assets or copied reference code. No network,
wallet, persistence or production changes. Pointer hover and target selection
lift a tile; confirmation flips it only after the simulated pending period.
Motion is reduced to instantaneous state changes when requested by the OS.
