#Requires -Version 7.2
# Execute the workflow's real download/verification body with a synthetic gh boundary.
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$workflow = (Get-Content -LiteralPath (Join-Path $PSScriptRoot '../.github/workflows/desktop-smoke.yml') -Raw).Replace("`r`n", "`n")
$step = [regex]::Match($workflow, '(?ms)^      - name: Download and verify previous Windows installer\n(?<step>.*?)(?=^      - name:)').Groups['step'].Value
$body = [regex]::Match($step, '(?ms)^        run: \|\n(?<body>.*)\z').Groups['body'].Value
if ([string]::IsNullOrWhiteSpace($body)) { throw 'Missing previous-release workflow body' }
$download = [scriptblock]::Create([regex]::Replace($body, '(?m)^          ', ''))
$fixtureRoot = Join-Path ([IO.Path]::GetTempPath()) ('multica previous release ' + [guid]::NewGuid().ToString('N'))
$originalEnvironment = @{}
foreach ($key in @('RUNNER_TEMP', 'GITHUB_ENV', 'GITHUB_REPOSITORY', 'PREVIOUS_TAG')) {
    $originalEnvironment[$key] = [Environment]::GetEnvironmentVariable($key)
}
New-Item -ItemType Directory -Path $fixtureRoot | Out-Null

function gh {
    param([Parameter(ValueFromRemainingArguments)][string[]]$Arguments)
    $script:downloadCount++
    if (($Arguments[0..2] -join ' ') -cne 'release download v0.9.0') { throw 'Unexpected release download' }
    $repoIndex = [array]::IndexOf($Arguments, '--repo')
    if ($repoIndex -lt 0 -or $Arguments[$repoIndex + 1] -cne 'fixture/owned-repository') { throw 'Download lost explicit repository' }
    $directoryIndex = [array]::IndexOf($Arguments, '--dir')
    if ($directoryIndex -lt 0) { throw 'Download lost explicit directory' }
    $directory = $Arguments[$directoryIndex + 1]
    $name = 'multica-desktop-0.9.0-windows-x64.exe'
    $path = Join-Path $directory $name
    [IO.File]::WriteAllText($path, 'synthetic installer bytes')
    $hash = (Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash.ToLowerInvariant()
    $checksum = "$hash  $name`n"
    switch ($script:fixtureCase) {
        'mismatch' { $checksum = ('0' * 64) + "  $name`n" }
        'wrong-name' { $checksum = "$hash  another-installer.exe`n" }
        'extra-line' { $checksum += "$hash  second-installer.exe`n" }
        'invalid-hash' { $checksum = "invalid  $name`n" }
        'binary-marker' { $checksum = "$($hash.ToUpperInvariant()) *$name`r`n" }
    }
    [IO.File]::WriteAllText((Join-Path $directory "$name.sha256"), $checksum)
    $global:LASTEXITCODE = if ($script:fixtureCase -eq 'download-failed') { 1 } else { 0 }
}

try {
    $env:RUNNER_TEMP = $fixtureRoot
    $env:GITHUB_ENV = Join-Path $fixtureRoot 'github-env.txt'
    $env:GITHUB_REPOSITORY = 'fixture/owned-repository'
    foreach ($case in @('valid', 'binary-marker', 'mismatch', 'wrong-name', 'extra-line', 'invalid-hash', 'download-failed', 'prerelease', 'leading-zero', 'newline', 'shell-text')) {
        $script:fixtureCase = $case
        $script:downloadCount = 0
        [IO.File]::WriteAllText($env:GITHUB_ENV, '')
        $env:PREVIOUS_TAG = switch ($case) {
            'prerelease' { 'v0.9.0-rc.1' }
            'leading-zero' { 'v0.09.0' }
            'newline' { "v0.9.0`n" }
            'shell-text' { 'v0.9.0;Write-Output unexpected' }
            default { 'v0.9.0' }
        }
        $failure = $null
        try { & $download } catch { $failure = $_ }
        $published = Get-Content -LiteralPath $env:GITHUB_ENV -Raw
        if ($case -in @('valid', 'binary-marker')) {
            if ($failure) { throw $failure }
            $expectedPath = Join-Path $fixtureRoot 'multica-previous-installer/multica-desktop-0.9.0-windows-x64.exe'
            $lines = @($published -split '\r?\n' | Where-Object { $_ })
            if ($lines.Count -ne 2 -or $lines[0] -cne 'PREVIOUS_VERSION=0.9.0' -or $lines[1] -cne "PREVIOUS_INSTALLER_PATH=$expectedPath") { throw "Incorrect verified baseline publication: $case" }
            if ($script:downloadCount -ne 1) { throw 'Expected one synthetic download' }
        } else {
            if (-not $failure) { throw "Invalid previous release accepted: $case" }
            if (-not [string]::IsNullOrEmpty($published)) { throw "Invalid baseline published environment values: $case" }
            $expectedMessage = switch ($case) {
                'mismatch' { 'Previous installer checksum mismatch' }
                'download-failed' { 'Previous installer download failed' }
                { $_ -in @('wrong-name', 'extra-line', 'invalid-hash') } { 'Invalid previous installer checksum' }
                default { 'previous_tag must be a stable version tag' }
            }
            if ($failure.Exception.Message -cne $expectedMessage) { throw $failure }
            if ($expectedMessage -eq 'previous_tag must be a stable version tag' -and $script:downloadCount -ne 0) { throw 'Invalid tag reached download' }
        }
    }
    Write-Host 'PASS: 11 real workflow previous-release cases; verified bytes only publish baseline identity, invalid tags never download'
} finally {
    foreach ($key in $originalEnvironment.Keys) { [Environment]::SetEnvironmentVariable($key, $originalEnvironment[$key]) }
    Remove-Item -LiteralPath $fixtureRoot -Recurse -Force
}
