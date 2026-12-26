# Dijalankan di setiap tab setelah profile user. Memberi tahu PowerTabs folder
# aktif dan percakapan Claude yang sedang jalan, supaya bisa dipulihkan.
Remove-Item Env:POWERTABS_INIT -ErrorAction SilentlyContinue
$global:__ptPrompt = $function:prompt
function global:prompt {
    $text = & $global:__ptPrompt
    $e = [char]27
    if ($PWD.Provider.Name -eq 'FileSystem') { "$e]7770;cwd;$($PWD.ProviderPath)$e\$text" } else { "$text" }
}
function global:claude {
    $exe = Get-Command claude -CommandType Application, ExternalScript -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $exe) { Write-Error 'claude tidak ditemukan di PATH'; return }
    $a = @($args); $id = ''
    $i = [array]::IndexOf($a, '--session-id')
    if ($i -lt 0) { $i = [array]::IndexOf($a, '--resume') }
    if ($i -ge 0 -and $i + 1 -lt $a.Count) { $id = $a[$i + 1] }
    elseif (-not $MyInvocation.ExpectingInput -and ($a.Count -eq 0 -or "$($a[0])".StartsWith('-'))) {
        $skip = $a | Where-Object { "$_" -match '^(-r|--resume|-c|--continue|--session-id|-p|--print|-v|--version|-h|--help)$' }
        if (-not $skip) { $id = [guid]::NewGuid().ToString(); $a = @('--session-id', $id) + $a }
    }
    # Hooks untuk status tab. Hanya untuk sesi interaktif, dan tidak menimpa --settings milik pengguna.
    $hooks = $env:POWERTABS_HOOKS -and (Test-Path -LiteralPath $env:POWERTABS_HOOKS) -and -not $MyInvocation.ExpectingInput -and
        ($a.Count -eq 0 -or "$($a[0])".StartsWith('-')) -and
        -not ($a | Where-Object { "$_" -match '^(--settings(=.*)?|-p|--print|-v|--version|-h|--help)$' })
    if ($hooks) { $a = @('--settings', $env:POWERTABS_HOOKS) + $a }
    $e = [char]27
    if ($id) { [Console]::Write("$e]7770;claude;$id$e\") }
    try { if ($MyInvocation.ExpectingInput) { $input | & $exe @a } else { & $exe @a } }
    finally { if ($id -or $hooks) { [Console]::Write("$e]7770;claude;$e\") } }
}
