# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Product Purpose

Batalla Naval is a 10×10 single-player hidden-fleet game whose production rules,
outcomes and statistics are managed by a Stellar Soroban contract.

## Operating Context

The existing application uses React, TypeScript and Vite, with Freighter on Testnet.
The local physical-tile prototype evaluates presentation and interaction only.
The user approved an interactive, code-first trial of the proposed direction.

## Capabilities and Constraints

- Preserve the production application, deployed contract and existing wallet flow.
- The trial uses explicitly labeled simulated results and memory-only state.
- Select a coordinate before confirming an attack; pending is not a confirmed result.
- A 10×10 board, five ships of lengths 5/4/3/3/2 and 60 trial shots.
- One approved direction, not several competing UI variants.
- Reference-site code/assets require an observed reuse license. User-provided
  shot samples are authorized for the local trial only; redistribution rights
  have not been verified.
- No deployment, domain changes, backend service or additional database is authorized.

## Product Principles

- Put the playable board before explanations.
- Use motion to communicate selection and confirmed outcomes.
- Make the trial playable without wallet access.
- Keep utilities secondary without hiding immediate game status.
- Preserve touch, keyboard and reduced-motion access.

## Evidence on Hand

`../odd/tasks/tile-board-prototype.md` records the request and trial boundaries.
References are Junni, Maze Pong, Rubik’s Cube Explorer and the Arrq54 Battleships
repository. Reference analysis was source-based, not rendered visual inspection.
