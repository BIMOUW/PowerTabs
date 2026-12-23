# Build file setup bertanda tangan + latest.json yang dibaca fitur auto update.
#   .\rilis.ps1            build ke folder dist
#   .\rilis.ps1 -Publish   build, lalu terbitkan di GitHub (commit dan push dulu)
# Naikkan versi di Cargo.toml, tauri.conf.json, dan CHANGELOG.md sebelum menjalankan.
# Kunci tanda tangan: %USERPROFILE%\.tauri\powertabs.key. Jangan pernah dimasukkan ke repo.
param([switch]$Publish)
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$utf8 = New-Object Text.UTF8Encoding $false
$version = ([IO.File]::ReadAllText("$PSScriptRoot\tauri.conf.json") | ConvertFrom-Json).version
$cargo = [regex]::Match([IO.File]::ReadAllText("$PSScriptRoot\Cargo.toml"), '(?m)^version = "(.+?)"').Groups[1].Value
if ($cargo -ne $version) { throw "Versi beda: Cargo.toml $cargo, tauri.conf.json $version" }
$log = [IO.File]::ReadAllText("$PSScriptRoot\CHANGELOG.md")
$notes = [regex]::Match($log, "(?ms)^## $([regex]::Escape($version)) [^\n]*\n(.*?)(?=^## |\z)").Groups[1].Value.Trim()
if (-not $notes) { throw "CHANGELOG.md belum punya bagian $version" }

$env:TAURI_SIGNING_PRIVATE_KEY = [IO.File]::ReadAllText("$env:USERPROFILE\.tauri\powertabs.key").Trim()
if (-not $env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD) { $env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD = '' }
# Path komputer pembuat tidak ikut tertanam di file exe.
$env:RUSTFLAGS = "--remap-path-prefix=$env:USERPROFILE\.cargo=cargo --remap-path-prefix=$env:USERPROFILE\.rustup=rustup --remap-path-prefix=$PSScriptRoot=powertabs"
$ErrorActionPreference = 'Continue'
npx --yes '@tauri-apps/cli@2' build --bundles nsis '--' --target-dir target/rilis -j 6
if ($LASTEXITCODE) { throw 'Build gagal' }
$ErrorActionPreference = 'Stop'

$setup = "target\rilis\release\bundle\nsis\PowerTabs_${version}_x64-setup.exe"
New-Item -ItemType Directory -Force dist | Out-Null
Copy-Item $setup dist\PowerTabs-Setup.exe -Force
$latest = [ordered]@{
    version = $version; notes = $notes; pub_date = [DateTime]::UtcNow.ToString('yyyy-MM-ddTHH:mm:ssZ')
    platforms = @{ 'windows-x86_64' = @{
        signature = [IO.File]::ReadAllText("$PSScriptRoot\$setup.sig").Trim()
        url = "https://github.com/BIMOUW/PowerTabs/releases/download/v$version/PowerTabs-Setup.exe" } }
}
[IO.File]::WriteAllText("$PSScriptRoot\dist\latest.json", ($latest | ConvertTo-Json -Depth 5), $utf8)
$hash = (Get-FileHash dist\PowerTabs-Setup.exe).Hash.ToLower()
[IO.File]::WriteAllText("$PSScriptRoot\dist\notes.md", "$notes`n`nSHA-256 ``PowerTabs-Setup.exe``: ``$hash```n", $utf8)
"Siap di folder dist: PowerTabs $version"

if ($Publish) {
    if (git status --porcelain) { throw 'Masih ada perubahan yang belum di-commit' }
    git fetch -q
    if ((git rev-parse HEAD) -ne (git rev-parse origin/main)) { throw 'Commit terakhir belum di-push' }
    gh release create "v$version" dist/PowerTabs-Setup.exe dist/latest.json --target main --title "PowerTabs $version" --notes-file dist/notes.md
}
