# Batalla Naval · Stellar

Una batalla naval de 10×10 donde la flota, las reglas y el resultado viven en un contrato Soroban. Disparas desde el navegador, Freighter firma cada torpedo y el contrato decide si es agua, impacto o hundimiento. No hay servidor que pueda mover la flota por ti.

- **Jugar:** https://totopo27.github.io/batalla-naval/
- **Contrato (Testnet):** `CAAW5PAQTRVRL6F4NSXW4MQE4JH7PD5EELLPZ2OL4DGPVEZQNP7RLM5L`
- **Explorador:** https://stellar.expert/explorer/testnet/contract/CAAW5PAQTRVRL6F4NSXW4MQE4JH7PD5EELLPZ2OL4DGPVEZQNP7RLM5L

## Cómo se juega

1. **Conecta Freighter.** La wallet apunta a Testnet y firma cada transacción. Sin wallet puedes mirar el tablero, el TTL, las reglas y el ranking: nada de eso necesita cuenta.
2. **Inicia la partida.** El contrato coloca una flota oculta de 5 naves (17 celdas) y te entrega 60 torpedos.
3. **Dispara coordenadas.** Del `A1` al `J10`. Cada celda es una transacción: el contrato responde agua, impacto o hundido, y lo deja escrito en la cadena.
4. **Hunde la flota antes del torpedo 60.** Si la hundes, ganas; si gastas los 60 disparos sin hundirla, pierdes. Ganas rango según cuántos torpedos gastaste.

| Rango | Disparos usados |
| --- | --- |
| Almirante | ≤ 25 |
| Capitán | ≤ 35 |
| Teniente | ≤ 45 |
| Grumete | ≤ 55 |
| Superviviente | 56 o más |

El rango se calcula en el frontend a partir del resultado; lo que el contrato guarda es la marca objetiva: partidas, victorias, mejor cantidad de disparos y el top-10 de victorias más rápidas.

**Reglas que aplica el contrato:** tablero de 100 celdas, flota `5/4/3/3/2` sin solaparse, un disparo por celda, 60 disparos como máximo, y una partida terminada ya no acepta disparos. Cada violación es un error tipado (`NoActiveGame`, `OutOfBounds`, `RepeatedShot`, `GameFinished`), no una transacción opaca.

**Sobre la flota oculta:** la flota se genera con el PRNG del ledger (`env.prng()`) mezclado con el contador de partidas. Es impredecible para el jugador durante la partida, pero el contrato es público: alguien que lea el código y el ledger podría simular la posición inicial. No se revela por la API (`get_game` devuelve `reveal` vacío mientras la partida está en curso), así que el juego es honesto por diseño de interfaz, no por criptografía.

## Cómo se usa el TTL

En Soroban cada entrada de almacenamiento paga alquiler y caduca si nadie la renueva. Si el contrato no gestiona el TTL, los datos del jugador desaparecen sin avisar. Este contrato separa los datos en tres clases según cuánto deben durar:

| Almacenamiento | Qué guarda | Ventana | Umbral de renovación | Cuándo se renueva |
| --- | --- | --- | --- | --- |
| `temporary` | La sesión: flota, disparos, impactos, estado | **7 días** (120.960 ledgers) | 1 día | Al crearla y al disparar |
| `persistent` | Estadísticas por jugador y top-10 | **180 días** (3.110.400 ledgers) | 30 días | Al leerlas o escribirlas |
| `instance` | Configuración (flota, límite, versión) y contador de partidas | **180 días** | 30 días | En cada partida |

Detrás de cada decisión hay una razón:

- **La sesión es `temporary` y corta** porque es lo único que puede quedar abandonado. Si alguien empieza una partida y cierra el navegador, esa entrada desaparece sola en una semana en lugar de ocupar espacio para siempre. Se extiende al crear la partida y en cada disparo, nunca en las lecturas: mirar el tablero no mantiene viva una partida que nadie está jugando.
- **El umbral es 1 día y la extensión 7 días** para una sesión: mientras alguien dispara cada pocas horas, la ventana se rellena sin llegar a expirar, y el coste de extensión se paga una vez cada varios disparos, no en cada uno.
- **Las estadísticas y el ranking son `persistent` con 180 días** porque son la memoria del juego: una victoria no puede evaporarse porque el jugador se ausentó un mes. 180 días es el máximo que permite la red, así que se renueva hasta ahí.
- **El umbral de 30 días** evita renovar en cada lectura del ranking. Un jugador que vuelve después de un mes encuentra su historial intacto y, de paso, lo renueva.
- **La configuración es `instance`** porque la comparte todo el contrato: se renueva al consultarla y al abrir cada partida, no en cada llamada. El contador de partidas también vive ahí porque alimenta la semilla de la flota.
- **`expires_at` se devuelve en `get_game`** para que la interfaz muestre la ventana real que queda (ledger actual contra `expires_at`), en lugar de un texto fijo que se desactualiza.

Los números están en `contracts/batalla-naval/src/storage.rs` y el frontend los refleja en `frontend/src/lib/ttl.ts` para que la explicación visible no se separe del contrato.

## Estructura

```text
contracts/batalla-naval/    Contrato Soroban: reglas, TTL, estadísticas y ranking
frontend/                   Vite + React + TypeScript
  packages/batalla-naval-client/  Bindings TypeScript generados del contrato
scripts/deploy-testnet.ps1  Compila, despliega y escribe deployments/testnet.json
deployments/testnet.json    Contrato desplegado y red
odd/tasks/                  Especificación y bitácora del proyecto
```

## Desarrollo local

Requisitos: Rust 1.84+ con el target `wasm32v1-none`, Stellar CLI y Node 20+.

```sh
# Contrato
cargo test -p batalla-naval
stellar contract build

# Frontend
cd frontend
npm install
npm run dev        # http://localhost:5173
npm run test       # vitest
npm run build      # typecheck + bundle
```

Para regenerar los bindings después de cambiar la interfaz del contrato:

```sh
stellar contract bindings typescript \
  --network testnet \
  --contract-id CAAW5PAQTRVRL6F4NSXW4MQE4JH7PD5EELLPZ2OL4DGPVEZQNP7RLM5L \
  --output-dir frontend/packages/batalla-naval-client --overwrite
```

### Desplegar otra instancia en Testnet

```sh
stellar keys generate --global alice --network testnet --fund
pwsh scripts/deploy-testnet.ps1 -Identity alice
```

El script compila el WASM, despliega, escribe `deployments/testnet.json` y regenera los bindings del frontend con el id nuevo.

## Contrato

| Función | Qué hace |
| --- | --- |
| `new_game(player)` | Crea o reinicia la sesión y devuelve el tablero con la flota oculta |
| `fire(player, cell)` | Resuelve un disparo y devuelve el resultado tipado |
| `get_game(player)` | Sesión actual (o `None` si nunca jugó o la entrada expiró) |
| `get_stats(player)` | Historial persistente del jugador |
| `get_leaderboard()` | Top-10 de victorias más rápidas |
| `get_config()` | Flota, límite de disparos y TTL de sesión |

Eventos: `GameStarted`, `ShotFired`, `GameFinished`.
