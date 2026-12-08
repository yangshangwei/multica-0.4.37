#Requires -Version 7.2
# Native resource extraction and visible evidence only; never modifies an installer.
Set-StrictMode -Version Latest

function Initialize-NativeIconEvidence {
    if (-not $IsWindows) { throw 'Icon acceptance requires native Windows' }
    if ('MulticaIconEvidence' -as [type]) { return }
    Add-Type -AssemblyName System.Drawing, System.Windows.Forms
    Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;

public static class MulticaIconEvidence {
    [DllImport("user32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern uint PrivateExtractIconsW(string file, int index, int width, int height,
        IntPtr[] icons, uint[] ids, uint count, uint flags);
    [DllImport("user32.dll")]
    public static extern bool DestroyIcon(IntPtr icon);

    public static IntPtr Extract(string file, int size) {
        var icons = new IntPtr[1];
        var ids = new uint[1];
        // Index zero is the installed executable's default shell icon group.
        uint count = PrivateExtractIconsW(file, 0, size, size, icons, ids, 1, 0);
        if (count != 1 || icons[0] == IntPtr.Zero) {
            if (icons[0] != IntPtr.Zero) DestroyIcon(icons[0]);
            throw new InvalidOperationException("Default icon resource extraction failed");
        }
        return icons[0];
    }
}
'@
}

function Get-NativeIconBitmap {
    param([string]$Path, [int]$Size)
    $handle = [MulticaIconEvidence]::Extract($Path, $Size)
    $icon = $null
    try {
        $icon = [Drawing.Icon]::FromHandle($handle)
        $bitmap = $icon.ToBitmap()
        if ($bitmap.Width -ne $Size -or $bitmap.Height -ne $Size) {
            $bitmap.Dispose()
            throw 'Extracted icon dimensions differ'
        }
        return $bitmap
    } finally {
        if ($null -ne $icon) { $icon.Dispose() }
        $null = [MulticaIconEvidence]::DestroyIcon($handle)
    }
}

function Get-IconPixelDigest {
    param([Drawing.Bitmap]$Bitmap)
    $rectangle = [Drawing.Rectangle]::new(0, 0, $Bitmap.Width, $Bitmap.Height)
    $data = $Bitmap.LockBits($rectangle, [Drawing.Imaging.ImageLockMode]::ReadOnly, [Drawing.Imaging.PixelFormat]::Format32bppArgb)
    try {
        $rowBytes = $Bitmap.Width * 4
        $bytes = [byte[]]::new($rowBytes * $Bitmap.Height)
        for ($y = 0; $y -lt $Bitmap.Height; $y++) {
            [Runtime.InteropServices.Marshal]::Copy([IntPtr]::Add($data.Scan0, $y * $data.Stride), $bytes, $y * $rowBytes, $rowBytes)
        }
        $visible = $false
        for ($i = 3; $i -lt $bytes.Length; $i += 4) { if ($bytes[$i] -ne 0) { $visible = $true; break } }
        if (-not $visible) { throw 'Icon is completely transparent' }
        return [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($bytes)).ToLowerInvariant()
    } finally { $Bitmap.UnlockBits($data) }
}

function Assert-IconPixels {
    param([Drawing.Bitmap]$Expected, [Drawing.Bitmap]$Actual)
    if ($Expected.Width -ne $Actual.Width -or $Expected.Height -ne $Actual.Height) { throw 'Icon dimensions mismatch' }
    $expectedHash = Get-IconPixelDigest $Expected
    $actualHash = Get-IconPixelDigest $Actual
    if ($expectedHash -cne $actualHash) { throw 'Installed default icon pixels differ from the candidate ICO' }
    return $actualHash
}

function Get-InstalledIconEvidence {
    param(
        [Parameter(Mandatory)][string]$ExecutablePath,
        [Parameter(Mandatory)][string]$ExpectedIconPath,
        [Parameter(Mandatory)][string]$OutputDirectory,
        [Parameter(Mandatory)][ValidateSet('install_candidate', 'upgrade_candidate', 'reinstall_candidate')][string]$Label,
        [Parameter(Mandatory)][string]$Version
    )
    Initialize-NativeIconEvidence
    $executable = (Get-Item -LiteralPath $ExecutablePath -ErrorAction Stop).FullName
    $expectedIcon = (Get-Item -LiteralPath $ExpectedIconPath -ErrorAction Stop).FullName
    $executableHash = (Get-FileHash -LiteralPath $executable -Algorithm SHA256).Hash.ToLowerInvariant()
    # Each install phase owns a new directory; never overwrite earlier evidence.
    $output = Join-Path ([IO.Path]::GetFullPath($OutputDirectory)) $Label
    if (Test-Path -LiteralPath $output) { throw 'Icon evidence directory already exists' }
    [IO.Directory]::CreateDirectory($output) | Out-Null
    $report = [ordered]@{
        schema_version = 1; status = 'failed'; source_commit = $env:GITHUB_SHA; version = $Version
        installed_executable_sha256 = $executableHash
        source_ico_sha256 = (Get-FileHash -LiteralPath $expectedIcon -Algorithm SHA256).Hash.ToLowerInvariant()
        extraction = 'Windows PrivateExtractIconsW default group (index 0)'
        sizes = [Collections.Generic.List[object]]::new(); screenshot = $null; error = $null
    }
    $images = [Collections.Generic.List[Drawing.Bitmap]]::new()
    $form = $null
    try {
        foreach ($size in @(16, 32, 48, 256)) {
            $expected = Get-NativeIconBitmap $expectedIcon $size
            $images.Add($expected)
            $actual = Get-NativeIconBitmap $executable $size
            $images.Add($actual)
            $pixels = Assert-IconPixels $expected $actual
            $filename = "installed-$size.png"
            $actual.Save((Join-Path $output $filename), [Drawing.Imaging.ImageFormat]::Png)
            $report.sizes.Add([ordered]@{ width = $size; height = $size; expected_and_installed_bgra_sha256 = $pixels; installed_png = $filename
                installed_png_sha256 = (Get-FileHash -LiteralPath (Join-Path $output $filename) -Algorithm SHA256).Hash.ToLowerInvariant() })
        }
        $form = [Windows.Forms.Form]::new()
        $form.Text = "Multica $Version installed icon acceptance"
        $form.AutoScaleMode = [Windows.Forms.AutoScaleMode]::None
        $form.ClientSize = [Drawing.Size]::new(640, 410)
        $form.StartPosition = [Windows.Forms.FormStartPosition]::CenterScreen
        $form.FormBorderStyle = [Windows.Forms.FormBorderStyle]::FixedDialog
        $form.MaximizeBox = $false; $form.MinimizeBox = $false; $form.TopMost = $true
        $form.BackColor = [Drawing.Color]::White
        foreach ($column in @(0, 1)) {
            $heading = [Windows.Forms.Label]::new()
            $heading.Text = if ($column -eq 0) { 'Candidate source ICO' } else { 'Installed EXE default icon' }
            $heading.SetBounds((20 + 320 * $column), 15, 300, 30)
            $form.Controls.Add($heading)
            $x = 20 + 320 * $column
            foreach ($index in @(0, 1, 2, 3)) {
                $image = $images[2 * $index + $column]
                $picture = [Windows.Forms.PictureBox]::new()
                $picture.Image = $image; $picture.SizeMode = [Windows.Forms.PictureBoxSizeMode]::Normal
                if ($index -eq 3) { $picture.SetBounds((20 + 320 * $column), 115, 256, 256) }
                else { $picture.SetBounds($x, 55, $image.Width, $image.Height); $x += $image.Width + 20 }
                $form.Controls.Add($picture)
            }
        }
        $form.Show(); $form.Activate()
        [Windows.Forms.Application]::DoEvents()
        Start-Sleep -Milliseconds 300
        [Windows.Forms.Application]::DoEvents()
        $bounds = $form.RectangleToScreen($form.ClientRectangle)
        if (-not [Windows.Forms.Screen]::FromControl($form).Bounds.Contains($bounds)) { throw 'Icon evidence window is clipped' }
        $screen = [Drawing.Bitmap]::new($bounds.Width, $bounds.Height)
        try {
            $graphics = [Drawing.Graphics]::FromImage($screen)
            try { $graphics.CopyFromScreen($bounds.Location, [Drawing.Point]::Empty, $bounds.Size) }
            finally { $graphics.Dispose() }
            $filename = 'installed-icon-screen.png'
            $screen.Save((Join-Path $output $filename), [Drawing.Imaging.ImageFormat]::Png)
            $report.screenshot = [ordered]@{ file = $filename; capture = 'Graphics.CopyFromScreen of the visible native comparison window'
                width = $screen.Width; height = $screen.Height
                sha256 = (Get-FileHash -LiteralPath (Join-Path $output $filename) -Algorithm SHA256).Hash.ToLowerInvariant() }
        } finally { $screen.Dispose() }
        if ((Get-FileHash -LiteralPath $executable -Algorithm SHA256).Hash.ToLowerInvariant() -cne $executableHash) { throw 'Installed executable changed during icon acceptance' }
        $report.status = 'passed'
        return $report
    } catch {
        $report.error = $_.Exception.Message
        throw
    } finally {
        if ($null -ne $form) { $form.Close(); $form.Dispose() }
        foreach ($image in $images) { $image.Dispose() }
        [IO.File]::WriteAllText((Join-Path $output 'report.json'), ($report | ConvertTo-Json -Depth 8), [Text.UTF8Encoding]::new($false))
    }
}
