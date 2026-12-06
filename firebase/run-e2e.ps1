# Roda testes do backend e os E2E de conta nos emuladores Firebase (precisa de Java 21+).
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
Set-Content -Path functions\.env.local -Value 'DAILY_VERIFY_LIMIT=3'
try {
  npx --yes firebase-tools emulators:exec --only auth,firestore,functions --project zero-ao-topo-app 'node test/backend.mjs'
  npx --yes firebase-tools emulators:exec --only auth,firestore,functions --project zero-ao-topo-app 'node ../app/scripts/run-firebase-e2e.mjs'
} finally {
  Remove-Item functions\.env.local -ErrorAction SilentlyContinue
}
