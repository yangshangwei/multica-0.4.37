#Requires -Version 7.2
# Native extractor/pixel regressions; no installer, database or application launch.
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$script = Join-Path $PSScriptRoot 'windows-icon-acceptance.ps1'
$tokens = $null; $errors = $null
$null = [Management.Automation.Language.Parser]::ParseFile($script, [ref]$tokens, [ref]$errors)
if ($errors.Count -gt 0) { throw ($errors | Out-String) }
. $script
Initialize-NativeIconEvidence

function Assert-Throws {
    param([scriptblock]$Action, [string]$Expected)
    try { & $Action } catch { if ($_.Exception.Message -notmatch $Expected) { throw }; return }
    throw "Expected failure: $Expected"
}

$source = Join-Path $PSScriptRoot '../build/icon.ico'
foreach ($size in @(16, 32, 48, 256)) {
    $first = Get-NativeIconBitmap $source $size
    $second = Get-NativeIconBitmap $source $size
    try {
        if ((Assert-IconPixels $first $second) -cnotmatch '^[0-9a-f]{64}$') { throw 'Missing pixel digest' }
        $old = $second.GetPixel(0, 0)
        $second.SetPixel(0, 0, [Drawing.Color]::FromArgb(255, ($old.R -bxor 255), $old.G, $old.B))
        Assert-Throws { Assert-IconPixels $first $second } 'pixels differ'
    } finally { $first.Dispose(); $second.Dispose() }
}
$small = [Drawing.Bitmap]::new(16, 16)
$large = [Drawing.Bitmap]::new(32, 32)
try {
    Assert-Throws { Assert-IconPixels $small $large } 'dimensions mismatch'
    Assert-Throws { Get-IconPixelDigest $small } 'completely transparent'
} finally { $small.Dispose(); $large.Dispose() }
# Exercise native executable resources separately from reading an ICO file.
$native = Get-NativeIconBitmap (Join-Path $PSHOME 'pwsh.exe') 32
$candidate = Get-NativeIconBitmap $source 32
try {
    if ((Get-IconPixelDigest $native) -cnotmatch '^[0-9a-f]{64}$') { throw 'Executable resource extraction failed' }
    Assert-Throws { Assert-IconPixels $candidate $native } 'pixels differ'
} finally { $native.Dispose(); $candidate.Dispose() }
Assert-Throws { [MulticaIconEvidence]::Extract((Join-Path $PSHOME 'missing-multica-icon-fixture.exe'), 32) } 'resource extraction failed'
Write-Host 'PASS: native default EXE/ICO resource extraction, four sizes, pixel drift, size mismatch, transparent and missing icon refusals'
