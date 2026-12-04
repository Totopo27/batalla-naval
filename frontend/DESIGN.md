---
name: Physical tile board trial
description: A light, tactile, board-first Battleship interaction study.
colors:
  ground: "#eff0ec"
  tile: "#fafbf7"
  ink: "#283228"
  secondary-ink: "#626c5d"
  water: "#23667e"
  impact: "#bd4e20"
  impact-material: "#dc642d"
  fleet: "#66745d"
typography:
  body:
    fontFamily: "Barlow, sans-serif"
    fontWeight: 400
  title:
    fontFamily: "Barlow, sans-serif"
    fontSize: "clamp(28px, 3vw, 40px)"
    lineHeight: 1.05
    letterSpacing: "-0.035em"
  label:
    fontFamily: "Barlow, sans-serif"
    fontSize: "12px"
rounded:
  control: "5px"
  coordinate: "3px"
spacing:
  compact: "16px"
  group: "20px"
  section: "30px"
components:
  attack-button:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.tile}"
    rounded: "{rounded.control}"
    padding: "17px 22px"
---

# Physical tile board trial

## Overview

**Scope: `src/prototype/` only.** This is a throwaway local study, not a new
design authority for the existing production application.

The approved direction is a physical tile board on a daylight tabletop.
The game occupies the viewport; explanations and technical details do not.
The material is restrained so target lift and confirmed-result flips carry
the experience. Simulated play must remain visibly distinct from Stellar.

## Colors

Pale mineral ground and white tiles support dark, legible controls.
Water is blue and uses a ring; impacts are orange and use a cross.
The Three.js impact material is distinct from the CSS impact ink because
the scene uses lighting and tone mapping. Never rely on color alone.

## Typography

Barlow Regular and SemiBold are self-hosted under SIL OFL 1.1, with provenance
under `src/prototype/fonts/`. No external font request is needed.
Canvas coordinate labels use a neutral Arial numeric/letter rendering.
Counters use tabular numerals. Avoid large marketing headlines.

## Layout

The desktop viewport has a compact top bar, fleet to the left, central
board, and bottom target/attack dock. A 760px breakpoint compacts the fleet
into a horizontal strip and puts the attack control above the live status.
Utilities are secondary. The 2D view preserves the same game controls.

## Elevation & Depth

Rounded tile geometry, real directional shadows and an orthographic camera
provide the depth. Hover lifts a tile; selection lifts it further.
The help panel uses `0 12px 38px #29352824`, not a glow.

## Shapes

Tile radius is world-space geometry, not a CSS approximation.
Control corners are restrained. The four-piece wordmark and segmented fleet
repeat the board's construction without introducing content cards.

## Components

- **Tile:** empty front; a ring or cross appears on the reverse only after resolution.
- **Attack:** disabled without a valid target and while pending or finished.
- **Status:** pending is explicit and does not imply an on-chain confirmation.
- **Sound:** opt-in, memory-only; no auto-playing audio.
- **Help:** a secondary native disclosure with instructions and simulation notice.
- **Motion:** demand-driven scene rendering with damping; reduced motion snaps to
  the confirmed state and disables the pending pulse.

## Do's and Don'ts

- Keep the 10×10 coordinate model and target confirmation separate.
- Keep simulation labeling visible and reset limited to memory.
- Preserve touch, keyboard and automatic 2D fallback.
- Do not reveal a ship before a confirmed result or terminal state.
- Do not copy the reference sites' source, images, models or sounds.
- Do not promote the prototype or change the contract without a later decision.
