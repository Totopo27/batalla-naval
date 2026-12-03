# Batalla Naval — Hundir la Flota del Almirante

Objective: ship a complete Stellar mini-game: a Soroban contract that owns the Battleship rules (hidden fleet, shots, win/loss, leaderboard), a published frontend where a wallet connects and plays, and a README covering the game and the TTL design.
Branch: `main` (all work). Delivery: direct work-unit commits to `main`, 20+ commits. Test runners: `cargo test` (contract), `pnpm build` + `tsc` (frontend).

## Specs

- **S1 — Game concept.** Recreate Battleship ("Batalla Naval", "Hundir la flota"): a hidden fleet on a grid board and coordinate calls to sink every ship. Chosen mode: single player vs the contract's hidden fleet ("Tú vs la flota del contrato"), because it is instantly playable with one wallet. The player wins by sinking all ships within a limited number of shots; fewer shots = better rank.
- **S2 — Contract owns the rules.** The game logic lives in the Soroban contract: fleet placement, shot validation (ownership, bounds, no repeat), hit/miss/sunk detection, shot limit, win/loss, and final result. The frontend only renders state and sends shots.
- **S3 — Wallet play.** The frontend lets a person connect a Stellar wallet on Testnet, start a game, fire shots, and see the result (win/loss, shots used, fleet reveal).
- **S4 — TTL.** Use Soroban storage deliberately: `temporary` for the transient game session (extended on every shot, auto-expires if abandoned), `persistent` for per-player stats and the leaderboard (extended to survive), `instance` for config (extended on init). Document why in the README.
- **S5 — Deployment.** Contract deployed to Stellar Testnet; frontend published at a public URL that opens in a browser.
- **S6 — README.** Explain how to play, how TTL was used and why, and include the Testnet contract address.
- **S7 — Repo.** New repo (not the week-2 repo), first commit dated during the project, at least 20 commits by the author, all on `main`.
- **S8 — Judging.** Contract rules actually work (unit tests + live Testnet calls), frontend is clear and easy to use, the game is fun, and the TTL usage is exemplary.

Acceptance criteria:
- S1/S2: a full game can be won and lost; illegal shots rejected with typed errors; deterministic unit tests.
- S3: connect -> new game -> fire -> result works against the deployed contract.
- S4: tests prove the session TTL expires and stats persist; README section explains the design.
- S5: contract id on Testnet + a public frontend URL, both verified.
- S6/S7: README complete; `git log --oneline` has at least 20 commits on `main`.

## Tasks

| ID | Links | Route | Status | Evidence |
| --- | --- | --- | --- | --- |
| T1 | S7 | inline | pending | Repo scaffold + git + first commit |
| T2 | S2 | inline | pending | Contract scaffold, config, errors, types |
| T3 | S2 | inline | pending | Deterministic fleet placement + tests |
| T4 | S2, S4 | inline | pending | new_game + temporary session + TTL |
| T5 | S2 | inline | pending | fire: hit/miss/sunk + win/loss |
| T6 | S2, S4 | inline | pending | Persistent stats + leaderboard + TTL |
| T7 | S2 | inline | pending | Full contract test suite |
| T8 | S4 | inline | pending | TTL expiration test with ledger time travel |
| T9 | S5 | inline | pending | Build wasm + deploy to Testnet + record id |
| T10 | S3 | inline | pending | Frontend scaffold + config |
| T11 | S3 | inline | pending | Wallet connection + contract client |
| T12 | S3 | inline | pending | Board UI + game flow + result/reveal |
| T13 | S3 | inline | pending | Leaderboard, stats, TTL/session display, polish |
| T14 | S5 | inline | pending | GitHub repo + push + Pages deployment |
| T15 | S6, S8 | inline | pending | Full README + final end-to-end verification |

## Log

### L1 — User request (verbatim)

> Quiero trabajar en esta tarea, mi idea para juego sería recrear el juego de mesa llamado Battleship (Batalla Naval, Hundir la flota, ) En este juego, cada jugador coloca su flota de barcos en un tablero de cuadrículas oculto y ambos van diciendo coordenadas por turnos (por ejemplo, "B4") para intentar adivinar dónde están las naves del oponente hasta hundirlas todas. : https://climb.oppialabs.com/e/pura-vida/camp/3?tab=tareas  Construye un minijuego completo desde cero: un contrato inteligente en Stellar y un frontend para jugarlo. Puede ser algo muy simple, como adivina el número, piedra-papel-tijera, lanzar un dado o una ruleta. Si lo puedes explicar en una frase, está bien.
>
> Qué tiene que tener tu proyecto:
> - Contrato: la lógica del juego vive en el contrato, es decir, las reglas y el resultado de cada partida. Usa bien el TTL del almacenamiento: decide qué datos deben durar y cuáles no, y extiéndelo cuando haga falta.
> - Frontend: una página donde la persona conecta su wallet, juega y ve el resultado.
> - Despliegue: el contrato en Testnet y el frontend publicado con un enlace que se pueda abrir.
> - README: explica cómo se juega, cómo usaste el TTL y por qué, y trae la dirección del contrato en Testnet.
>
> Importante:
> - Crea un repo nuevo para esta tarea. No uses el de la semana 2. Se revisa la fecha del primer commit.
> - Haz al menos 20 commits tuyos a lo largo del proyecto, no uno solo al final.
> - Todo tiene que estar en la rama main.
>
> Cómo se elige al ganador: el equipo prueba cada juego y evalúa el contrato (las reglas funcionan bien), el frontend (es claro y fácil de usar) y qué tan divertido y original es. El mejor uso del TTL suma puntos extra. Quien ganó la tarea anterior puede participar, pero no puede ganar esta vez.
>
> Cómo saber que está listo:
> - El juego se puede jugar desde una wallet en Testnet.
> - El contrato aplica las reglas del juego y maneja el TTL de lo que guarda.
> - El repo tiene al menos 20 commits.
> - El README explica cómo se juega, cómo usaste el TTL y trae la dirección del contrato.    Para lo cual me gustaría que consultes la información disponible en la carpeta: D:\DocumentosDiscoD\extractorYT-Txt donde existen unos archivos .md que hablan un poco de cómo podría hacerse: D:\DocumentosDiscoD\extractorYT-Txt  por ejemplo: qag7_8QUvKQ.md  RpV23VpZWl8.md

### L2 — Decisions and evidence

- 2026-12-03: User chose mode "Tú vs la flota del contrato (Recomendado)".
- Reference material studied: `RpV23VpZWl8_resumen.md` gives the contract playbook (storage types, `Bytes`/`BytesN`, SHA-256, Ed25519, `#[contracterror]`, events, `extend_ttl`, 1 day = 17,280 ledgers, `env.ledger().with_mut()` time travel, modular `src/`, `stellar contract bindings typescript`). `qag7_8QUvKQ_resumen.md` reinforces the rent model: never postpone TTL design.
- Environment: Rust 1.99.1 + `wasm32v1-none`, Stellar CLI 30.0.1, Node 26, `gh` authenticated as `Totopo27` with `repo` scope. Testnet healthy (ledger ~6,057,797).
- Design: 10x10 board, fleet of 5 ships (5,4,3,3,2 = 17 cells), shot limit 60. Hidden fleet generated deterministically from ledger entropy. Session in `temporary`, stats/leaderboard in `persistent`, config in `instance`.
- TTL rationale: a game is transient and must not pay long-term rent; stats and leaderboard must survive; config is contract-wide. Session TTL = 7 days (120,960 ledgers), extended on every shot; stats/leaderboard TTL = 180 days (3,110,400 ledgers, the network maximum), extended on every write; instance config TTL = 180 days, extended on every read/write that touches it.
