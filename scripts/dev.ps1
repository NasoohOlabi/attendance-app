$ErrorActionPreference = 'Stop'
$installed = Join-Path $env:LOCALAPPDATA 'Programs\attendance-app\Masjid Attendance.exe'
$owners = Get-CimInstance Win32_Process -Filter "Name = 'Masjid Attendance.exe'" |
    Where-Object { $_.ExecutablePath -eq $installed -and $_.CommandLine -notmatch ' --type=' }
foreach ($owner in $owners) {
    $process = Get-Process -Id $owner.ProcessId -ErrorAction SilentlyContinue
    if (!$process) { continue }
    Write-Host 'Closing Masjid Attendance and waiting for the current scan to finish...'
    $deadline = [DateTime]::UtcNow.AddSeconds(90)
    while (!$process.HasExited -and [DateTime]::UtcNow -lt $deadline) {
        $process.Refresh()
        if ($process.MainWindowHandle -ne [IntPtr]::Zero -and $process.CloseMainWindow()) {
            [void]$process.WaitForExit(90000)
            break
        }
        Start-Sleep -Milliseconds 250
    }
    if (!$process.HasExited) { throw 'The installed app could not close normally. Close its window and run bun dev again.' }
}

Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
& node "$PSScriptRoot/../node_modules/electron-vite/bin/electron-vite.js" dev @args
exit $LASTEXITCODE
