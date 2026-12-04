# Batalla Naval · Stellar

Una batalla naval de 10×10 donde la flota, las reglas y el resultado viven en un contrato Soroban (`CONTRACT_VERSION = 2`). Disparas sobre un tablero físico en 3D (`Three.js` con respaldo accesible en 2D automático), conectas tu wallet web compatible mediante Stellar Wallets Kit (`Freighter`, `Albedo`, `xBull`, `LOBSTR` y más) para firmar cada disparo, y el contrato decide en Testnet si es agua, impacto o hundimiento.

- **Jugar:** https://totopo27.github.io/batalla-naval/
- **Contrato (Testnet, v2):** `CCKSD6AFOSWKYNVXNZYQLQFTW5S7KR2IXEVBPWISHDFYUFOB22SJKO6L`
- **Explorador:** https://stellar.expert/explorer/testnet/contract/CCKSD6AFOSWKYNVXNZYQLQFTW5S7KR2IXEVBPWISHDFYUFOB22SJKO6L

## Cómo se juega

1. **Conecta tu wallet web.** El selector multi-wallet (`@creit.tech/stellar-wallets-kit`) permite conectar wallets web compatibles en Stellar Testnet sin configuración QR ni credenciales externas. Desde el menú de cuenta conectada puedes abrir Friendbot para pedir XLM de prueba y actualizar la partida. Si quieres probar sin wallet ni firmas, puedes abrir la demo local (`prototype.html`).
2. **Inicia la partida.** El contrato coloca una flota oculta de 5 naves (`5/4/3/3/2`, 17 celdas en total) y te entrega 60 torpedos.
3. **Apunta y dispara (`A1`–`J10`).** Seleccionar una celda solo marca el objetivo localmente; al confirmar **Atacar**, tu wallet firma la transacción. Las animaciones, el hundimiento exacto del casco y el audio opcional solo se ejecutan cuando el ledger confirma el resultado.
4. **Hunde la flota antes del torpedo 60.** Si hundes las 5 naves, ganas; si agotas los 60 disparos sin completarla, pierdes. Al terminar la partida, el contrato revela toda la flota oculta y puedes alternar con **Ver tablero** para inspeccionar el resultado final.

La interfaz se enfoca en el tablero, el selector de wallet y el resultado de la partida; internamente el contrato conserva también `get_stats` y `get_leaderboard`.

## Reglas del contrato (v2)

**Reglas aplicadas on-chain:** tablero de 100 celdas, flota `5/4/3/3/2` sin solaparse, un disparo por celda, 60 disparos como máximo y cierre definitivo al terminar la partida. Cada infracción devuelve un error tipado (`NoActiveGame`, `OutOfBounds`, `RepeatedShot`, `GameFinished`).

**Sobre la flota oculta:** la flota se genera con el PRNG del ledger (`env.prng()`) mezclado con el contador de partidas. Durante el juego, `get_game` mantiene `reveal` vacío y `sunk_ships` devuelve únicamente las máscaras de cascos ya completados en el orden original de la flota; `fire` devuelve `sunk_ship` (`0` si no completó nave, y la máscara exacta incluso en el disparo ganador). Esto evita exponer naves parciales o a flote en la API, aunque el estado del contrato en blockchain es público para quien inspeccione el almacenamiento del ledger.

**Reinicio de partida (`CONTRACT_VERSION = 2`):** reiniciar una partida activa (`new_game`) cuando ya realizaste al menos un disparo registra esa partida como derrota en `PlayerStats` y emite `GameFinished`; si llevas `0` disparos, el reinicio no penaliza. El frontend verifica `version >= 2` antes de solicitar cualquier firma.

## Cómo se usa el TTL

En Soroban cada entrada de almacenamiento paga alquiler y caduca si nadie la renueva. Este contrato separa los datos en tres clases según cuánto deben durar:

| Almacenamiento | Qué guarda | Ventana | Umbral de renovación | Cuándo se renueva |
| --- | --- | --- | --- | --- |
| `temporary` | La sesión: flota, disparos, impactos, estado | **7 días** (120.960 ledgers) | 1 día | Al iniciar partida y al disparar |
| `persistent` | Estadísticas por jugador y top-10 | **180 días** (3.110.400 ledgers) | 30 días | Al leerlas o escribirlas |
| `instance` | Configuración (flota, límite, versión) y contador de partidas | **180 días** | 30 días | Al leerla o iniciar partida |

Detrás de cada decisión hay una razón:

- **La sesión es `temporary` con 7 días limpios al iniciar (`new_game`)** porque es lo único que puede quedar abandonado. Al disparar (`fire`), solo extiende el TTL y actualiza `expires_at` cuando queda 1 día o menos, y nunca en las lecturas (`get_game`): mirar el tablero no mantiene viva una partida inactiva.
- **Las estadísticas y el ranking son `persistent` con 180 días** y umbral de 30 días para conservar el historial de jugadores que regresan tras varias semanas sin renovar en cada consulta corta.
- **La configuración es `instance`** porque la comparte todo el contrato: se actualiza al consultar `get_config()` y en cada partida junto al contador que alimenta la semilla de la flota.
- **Los números viven sincronizados** entre `contracts/batalla-naval/src/storage.rs` y `frontend/src/lib/ttl.ts`.

## Estructura

```text
contracts/batalla-naval/              Contrato Soroban: reglas v2, TTL, estadísticas y ranking
frontend/                             Vite + React + TypeScript
  packages/batalla-naval-client/      Bindings TypeScript generados del contrato
  src/prototype/                      Tablero 3D, barco hundiéndose, audio y prototype.html offline
scripts/deploy-testnet.ps1            Compila, despliega, escribe deployments/testnet.json y regenera bindings
deployments/testnet.json              Contrato desplegado y red (Testnet)
odd/tasks/                            Especificación y bitácora del proyecto
```

## Desarrollo local

Requisitos: Rust 1.84+ con el target `wasm32v1-none`, Stellar CLI y Node 20+.

```sh
# Contrato
cargo test -p batalla-naval
cargo clippy --workspace --all-targets -- -D warnings
stellar contract build --package batalla-naval

# Frontend
cd frontend
npm install
npm run client:build
npm run dev              # http://localhost:5173/batalla-naval/
npm run test             # vitest (12 archivos, 82 tests)
npm run typecheck        # tsc -b
npm run build            # client:build + tsc -b + vite build
npm run build:prototype  # compila prototype.html independiente
```

El contrato publicado en `CCKSD6AFOSWKYNVXNZYQLQFTW5S7KR2IXEVBPWISHDFYUFOB22SJKO6L` ya corre `CONTRACT_VERSION = 2`. Si modificas el contrato localmente antes de redesplegar, puedes regenerar los bindings desde el WASM local (`stellar contract bindings typescript --wasm target/wasm32v1-none/release/batalla_naval.wasm --output-dir frontend/packages/batalla-naval-client --overwrite`) conservando `frontend/packages/batalla-naval-client/package.json` y los metadatos de `networks.testnet`.

### Desplegar otra instancia en Testnet

```sh
stellar keys generate --global alice --network testnet --fund
pwsh scripts/deploy-testnet.ps1 -Identity alice
```

El script compila el WASM, despliega en Testnet, actualiza `deployments/testnet.json` y regenera los bindings TypeScript del frontend apuntando al nuevo `contractId`.

## Contrato

| Función | Qué hace |
| --- | --- |
| `new_game(player)` | Crea o reinicia la sesión (si había partida activa con ≥ 1 disparo, registra derrota) y devuelve el tablero con la flota oculta |
| `fire(player, cell)` | Resuelve un disparo y devuelve `ShotResult` tipado (incluyendo `sunk_ship`) |
| `get_game(player)` | Sesión actual (o `None` si nunca jugó o expiró), con `sunk_ships` y `reveal` solo al terminar |
| `get_stats(player)` | Historial persistente del jugador |
| `get_leaderboard()` | Top-10 de victorias más rápidas |
| `get_config()` | Flota, límite de disparos, TTL de sesión y `version` (`2`) |

Eventos: `GameStarted`, `ShotFired`, `GameFinished`.
