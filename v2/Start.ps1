$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
function New-LedgerSecret {
    $bytes = New-Object byte[] 32
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
    return [BitConverter]::ToString($bytes).Replace('-','').ToLowerInvariant()
}
docker info --format '{{.OSType}}'
if ($LASTEXITCODE -ne 0) { throw 'Start Docker Desktop in Linux container mode and retry.' }
if (!(Test-Path .env)) {
    @("DB_PASS=$(New-LedgerSecret)", "FILE_KEY=$(New-LedgerSecret)", 'WEB_PORT=8042', 'SEPOLIA_ADDRESS=', 'FROM_BLOCK=', 'RPC_URL=') | Set-Content -Encoding ASCII .env
}
$line = Get-Content .env | Where-Object { $_ -match '^WEB_PORT=' }
$port = ($line -split '=')[1]
docker compose config --quiet
if ($LASTEXITCODE -ne 0) { throw 'Check the .env file and Docker Compose version.' }
docker compose up -d --build --wait --wait-timeout 240
if ($LASTEXITCODE -ne 0) {
    docker compose ps -a
    docker compose logs --tail 25 web ai ipfs
    throw 'Startup failed. Check the first error above. Keep .env private.'
}
$url = "http://127.0.0.1:$port"
Invoke-RestMethod "$url/api/health" | Format-List
Write-Host "Dashboard ready at $url"
Start-Process $url
