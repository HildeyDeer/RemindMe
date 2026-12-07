param(
    [string]$Configuration = "release"
)

$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$version = (Get-Content (Join-Path $root "package.json") -Raw | ConvertFrom-Json).version
$payload = Join-Path $PSScriptRoot "payload"
$release = Join-Path $root "release"

Write-Host "Building RemindMe $version..."
Push-Location $root
try {
    npm run build
    if ($LASTEXITCODE -ne 0) { throw "Frontend build failed" }

    # Force Tauri to re-embed the freshly built frontend assets.
    (Get-Item (Join-Path $root "src-tauri/build.rs")).LastWriteTime = Get-Date
    cargo build --manifest-path (Join-Path $root "src-tauri/Cargo.toml") --release --bin remindme --features tauri/custom-protocol
    if ($LASTEXITCODE -ne 0) { throw "RemindMe build failed" }

    New-Item -ItemType Directory -Path $payload -Force | Out-Null
    Copy-Item (Join-Path $root "src-tauri/target/release/remindme.exe") (Join-Path $payload "remindme.exe") -Force
    Copy-Item (Join-Path $root "src-tauri/icons/128x128.png") (Join-Path $payload "128x128.png") -Force

    (Get-Item (Join-Path $PSScriptRoot "build.rs")).LastWriteTime = Get-Date
    cargo build --manifest-path (Join-Path $PSScriptRoot "Cargo.toml") --release --features tauri/custom-protocol
    if ($LASTEXITCODE -ne 0) { throw "Installer build failed" }

    New-Item -ItemType Directory -Path $release -Force | Out-Null
    $output = Join-Path $release ("RemindMe_{0}_x64-setup.exe" -f $version)
    Copy-Item (Join-Path $PSScriptRoot "target/release/remindme-installer.exe") $output -Force
    Write-Host "Installer written to $output"
}
finally {
    Pop-Location
}
