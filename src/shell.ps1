# Dijalankan di setiap tab setelah profile user. Memberi tahu PowerTabs folder aktif
# dan percakapan AI agent yang sedang jalan, supaya bisa dipulihkan.
Remove-Item Env:POWERTABS_INIT -ErrorAction SilentlyContinue
$global:__ptPrompt = $function:prompt
function global:prompt {
    $text = & $global:__ptPrompt
    $e = [char]27
    if ($PWD.Provider.Name -eq 'FileSystem') { "$e]7770;cwd;$($PWD.ProviderPath)$e\$text" } else { "$text" }
}
# Apakah versi agent ini punya opsi tersebut? Dibaca dari --help sekali per versi, lalu diingat.
function global:__ptHas($exe, $name, $flag) {
    if (-not $env:POWERTABS_CACHE) { return $false }
    $file = Join-Path $env:POWERTABS_CACHE "opsi-$name.txt"
    $now = "$($exe.Source)|$((Get-Item -LiteralPath $exe.Source).LastWriteTimeUtc.Ticks)|"
    $old = Get-Content -LiteralPath $file -ErrorAction SilentlyContinue | Select-Object -First 1
    if ("$old".StartsWith($now)) { return $old.EndsWith('|ya') }
    $has = "$(& $exe --help 2>&1)".Contains($flag)
    Set-Content -LiteralPath $file -Value ($now + $(if ($has) { 'ya' } else { 'tidak' })) -Encoding UTF8 -ErrorAction SilentlyContinue
    $has
}
function global:__ptAgent($name, $a, $piped, $in) {
    $exe = Get-Command $name -CommandType Application, ExternalScript -ErrorAction SilentlyContinue | Select-Object -First 1
    # Shim .ps1 dari npm tidak bisa jalan kalau script diblokir; .cmd di sebelahnya bisa.
    if ($exe.CommandType -eq 'ExternalScript' -and (Get-ExecutionPolicy) -in 'Restricted', 'AllSigned') {
        $cmd = Get-Command $name -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
        if ($cmd) { $exe = $cmd }
    }
    if (-not $exe) { Write-Error "$name tidak ditemukan di PATH"; return }
    $a = @($a); $id = ''; $first = "$($a | Select-Object -First 1)"
    # Hanya sesi interaktif: tanpa argumen, dengan opsi, atau dengan prompt. Subcommand dibiarkan.
    $live = -not $piped -and ($a.Count -eq 0 -or $first.StartsWith('-') -or $first.Contains(' ') -or ($name -eq 'codex' -and $first -in 'resume', 'fork')) -and
        -not ($a | Where-Object { "$_" -match '^(-p|--print|--prompt|-v|--version|-h|--help)$' -and -not ($name -eq 'codex' -and "$_" -eq '-p') })
    if ($live) {
        if ($name -eq 'codex') {
            # Judul terminal membawa status dan ID percakapan; dibaca di ui/agents.js.
            if (-not ("$a" -match 'terminal_title')) { $a = @('-c', "tui.terminal_title=['activity','run-state','thread-id','thread-title']") + $a }
        } elseif ($name -ne 'opencode') {
            if ($name -ne 'claude' -and $a -contains '--session-id' -and -not (__ptHas $exe $name '--session-id')) {
                $i = [array]::IndexOf($a, '--session-id')
                $a = @(for ($n = 0; $n -lt $a.Count; $n++) { if ($n -ne $i -and $n -ne $i + 1) { $a[$n] } })
            }
            $i = [array]::IndexOf($a, '--session-id')
            if ($i -lt 0) { $i = [array]::IndexOf($a, '--resume') }
            if ($i -ge 0 -and $i + 1 -lt $a.Count) { $id = $a[$i + 1] }
            elseif (-not ($a | Where-Object { "$_" -match '^(-r|--resume(=.*)?|-c|--continue|--session-(id|file)(=.*)?|--connect(=.*)?|-l|--list-.*|--delete-session)$' }) -and
                ($name -eq 'claude' -or (__ptHas $exe $name '--session-id'))) {
                $id = [guid]::NewGuid().ToString(); $a = @('--session-id', $id) + $a
            }
        }
        # Hooks untuk status tab. Tidak menimpa --settings milik pengguna.
        if ($name -eq 'claude' -and $env:POWERTABS_HOOKS -and (Test-Path -LiteralPath $env:POWERTABS_HOOKS) -and
            -not ($a | Where-Object { "$_" -match '^--settings(=.*)?$' })) { $a = @('--settings', $env:POWERTABS_HOOKS) + $a }
    }
    $e = [char]27
    if ($live) { [Console]::Write("$e]7770;agent;$name;$id$e\") }
    try { if ($piped) { $in | & $exe @a } else { & $exe @a } }
    finally { if ($live) { [Console]::Write("$e]7770;agent;;$e\") } }
}
foreach ($n in 'claude', 'codex', 'gemini', 'copilot', 'opencode') {
    # Alias atau fungsi buatan pengguna didahulukan, kecuali untuk Claude seperti sebelumnya.
    if ($n -ne 'claude' -and (Get-Command $n -CommandType Alias, Function -ErrorAction SilentlyContinue)) { continue }
    Set-Item "function:global:$n" ([scriptblock]::Create("__ptAgent '$n' `$args `$MyInvocation.ExpectingInput `$input"))
}
