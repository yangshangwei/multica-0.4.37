#Requires -Version 7.2
# Read-only executable/process identity helpers for native acceptance diagnostics.
function Get-NodeApplication {
    $path = (Get-Command node -CommandType Application -All -ErrorAction Stop | Select-Object -First 1).Source
    if ($path -isnot [string] -or -not [IO.Path]::IsPathFullyQualified($path) -or -not (Test-Path -LiteralPath $path -PathType Leaf)) { throw 'Node application must resolve to one absolute executable file' }
    return $path
}
function Test-ServiceStartTime {
    param([datetime]$ActualStart, $RecordedStart)
    if ($RecordedStart -is [datetime]) {
        $recorded = $RecordedStart
    } elseif ($RecordedStart -is [string]) {
        try { $recorded = [datetime]::ParseExact($RecordedStart, 'o', [Globalization.CultureInfo]::InvariantCulture, [Globalization.DateTimeStyles]::RoundtripKind) }
        catch { return $false }
    } else { return $false }
    return $ActualStart.ToUniversalTime().Ticks -eq $recorded.ToUniversalTime().Ticks
}
function Get-ServiceProcessEvidence {
    param($Record, [string]$ExpectedPath)
    $process = if ($Record.pid) { Get-Process -Id $Record.pid -ErrorAction SilentlyContinue } else { $null }
    return [ordered]@{
        present = ($null -ne $process)
        alive = ($null -ne $process -and -not $process.HasExited)
        path_matches = ($null -ne $process -and $process.Path -ieq $ExpectedPath)
        start_matches = ($null -ne $process -and (Test-ServiceStartTime $process.StartTime $Record.startedAt))
    }
}
