<#
.SYNOPSIS
  Build, deploy and record the Batalla Naval contract on Stellar Testnet.

.DESCRIPTION
  1. Builds the contract wasm with `stellar contract build`.
  2. Creates and funds the deployer identity if it does not exist yet.
  3. Deploys the wasm, stores the id in deployments/<network>.json and refreshes
     the generated TypeScript client used by the frontend.

  The deploy commands run with --quiet so stdout only carries the contract id,
  which makes the script safe to run from other tooling.

.EXAMPLE
  ./scripts/deploy-testnet.ps1

.EXAMPLE
  ./scripts/deploy-testnet.ps1 -Identity my-key -Alias batalla-naval
#>
[CmdletBinding()]
param(
  [string]$Network = "testnet",
  [string]$Identity = "deployer",
  [string]$Alias = "batalla-naval",
  [switch]$SkipBindings
)

$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$wasm = Join-Path $root "target/wasm32v1-none/release/batalla_naval.wasm"
$record = Join-Path $root "deployments/$Network.json"
$bindings = Join-Path $root "frontend/packages/batalla-naval-client"

Push-Location $root
try {
  Write-Host "==> Building wasm" -ForegroundColor Cyan
  & stellar contract build
  if (-not (Test-Path $wasm)) { throw "Build did not produce $wasm" }

  Write-Host "==> Checking identity '$Identity'" -ForegroundColor Cyan
  $address = $null
  try { $address = (& stellar keys address $Identity 2>$null | Out-String).Trim() } catch { $address = $null }
  if ([string]::IsNullOrWhiteSpace($address)) {
    & stellar keys generate $Identity --network $Network --fund
    $address = (& stellar keys address $Identity | Out-String).Trim()
  }
  Write-Host "    deployer: $address"

  Write-Host "==> Deploying to $Network" -ForegroundColor Cyan
  # --quiet keeps stdout limited to the contract id.
  $contractId = (& stellar contract deploy --quiet --wasm $wasm `
      --source-account $Identity --network $Network --alias $Alias 2>$null |
    Out-String).Trim()

  if ($contractId -notmatch '^C[A-Z2-7]{55}$') {
    throw "Unexpected deploy output: '$contractId'"
  }
  Write-Host "    contract: $contractId" -ForegroundColor Green

  $wasmHash = (Get-FileHash -Algorithm SHA256 $wasm).Hash.ToLowerInvariant()
  $wasmBytes = (Get-Item $wasm).Length

  $latest = Invoke-RestMethod -Method Post -Uri "https://soroban-testnet.stellar.org" `
    -ContentType "application/json" `
    -Body '{"jsonrpc":"2.0","id":1,"method":"getLatestLedger"}'

  $payload = [ordered]@{
    network           = $Network
    networkPassphrase = "Test SDF Network ; September 2015"
    rpcUrl            = "https://soroban-testnet.stellar.org"
    contractId        = $contractId
    alias             = $Alias
    wasm              = "target/wasm32v1-none/release/batalla_naval.wasm"
    wasmHash          = $wasmHash
    wasmBytes         = $wasmBytes
    deployer          = $address
    deployedAt        = (Get-Date).ToUniversalTime().ToString("yyyy-MM-dd")
    deployLedger      = [int]$latest.result.sequence
  }

  New-Item -ItemType Directory -Force -Path (Split-Path -Parent $record) | Out-Null
  $payload | ConvertTo-Json | Set-Content -Path $record -Encoding utf8
  Write-Host "==> Wrote $record" -ForegroundColor Cyan

  if (-not $SkipBindings) {
    Write-Host "==> Regenerating TypeScript bindings" -ForegroundColor Cyan
    & stellar contract bindings typescript --contract-id $contractId --network $Network `
      --output-dir $bindings --overwrite
  }

  Write-Host ""
  Write-Host "Contract ID: $contractId" -ForegroundColor Green
  Write-Host "Explorer:    https://stellar.expert/explorer/$Network/contract/$contractId"
}
finally {
  Pop-Location
}
