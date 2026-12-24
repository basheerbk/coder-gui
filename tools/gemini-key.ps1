# Saves a Google Gemini API key in .env.local, for Studio's wish box on this computer (wish-dev-server.js).
# The key does not show while you paste it. Git ignores .env.local, so it never gets to GitHub.
param(
    [securestring]$Key,
    [string]$File = (Join-Path (Split-Path $PSScriptRoot -Parent) '.env.local'),
    [string]$Api = 'https://generativelanguage.googleapis.com/v1beta/models'
)
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

if (-not $Key) { $Key = Read-Host 'Paste your Gemini key and press Enter (only stars show)' -AsSecureString }
$plain = (New-Object Net.NetworkCredential('', $Key)).Password.Trim()
if ($plain -notmatch '^[A-Za-z0-9._-]{20,}$') {
    Write-Host "That does not look like a key ($($plain.Length) characters). Nothing was saved. Copy it again in Google AI Studio."
    exit 1
}
try {
    $null = Invoke-WebRequest -UseBasicParsing -TimeoutSec 20 -Uri $Api -Headers @{ 'x-goog-api-key' = $plain }
} catch {
    $status = if ($_.Exception.Response) { [int]$_.Exception.Response.StatusCode } else { 0 }
    if ($status -eq 0) { Write-Host 'Google cannot be reached. Nothing was saved. Check the internet and try again.' }
    else { Write-Host "Google does not accept this key (answer $status). Nothing was saved. If the key is new, wait a minute and try again." }
    exit 1
}
$lines = @()
if (Test-Path $File) { $lines = @([IO.File]::ReadAllLines($File) | Where-Object { $_ -notmatch '^\s*GEMINI_API_KEY\s*=' }) }
[IO.File]::WriteAllLines($File, [string[]]($lines + "GEMINI_API_KEY=$plain"))
Write-Host 'Google accepts it. Saved. Refresh Studio.'
