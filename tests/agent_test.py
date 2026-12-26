"""AI agent selain Claude, dengan perintah tiruan: status, ID, pemulihan, History, dan migrasi sesi lama."""
from drive import *

CID, OLD = '01a2b2be-2035-7ef0-999a-2db067892669', str(uuid.uuid4())
fake = os.path.join(OUT, 'agent-bin')
shutil.rmtree(fake, ignore_errors=True)
os.makedirs(fake)
with open(os.path.join(fake, 'tiruan.ps1'), 'w', encoding='utf8') as f:
    # Mencatat argumen, lalu menulis judul terminal yang diminta lewat file `kirim`.
    f.write('''$d = $PSScriptRoot; $n = $args[0]; $a = $args | Select-Object -Skip 1
if ("$a" -eq '--help') { if (-not (Test-Path "$d\\tua")) { '  --session-id  UUID' }; exit }
"$n $a" | Add-Content "$d\\args.txt" -Encoding UTF8
if ("$a" -match 'login') { exit }
while ($true) {
    if (Test-Path "$d\\kirim") {
        $s = [IO.File]::ReadAllText("$d\\kirim"); Remove-Item "$d\\kirim"
        if ($s -eq 'keluar') { exit }
        [Console]::OutputEncoding = [Text.Encoding]::UTF8
        [Console]::Write([char]27 + ']0;' + $s + [char]7)
    }
    Start-Sleep -m 50
}''')
for n in ('codex', 'gemini', 'copilot'):
    with open(os.path.join(fake, n + '.cmd'), 'w') as f:
        f.write(f'@powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tiruan.ps1" {n} %*\n')


def send(text):
    tmp, to = os.path.join(fake, 'tmp'), os.path.join(fake, 'kirim')
    with open(tmp, 'w', encoding='utf8') as f:
        f.write(text)
    os.replace(tmp, to)
    return a.wait(lambda: not os.path.exists(to), 8)


def args():
    p = os.path.join(fake, 'args.txt')
    return open(p, encoding='utf-8-sig', errors='replace').read().strip().splitlines() if os.path.exists(p) else []


def run(text):
    """Jalankan di tab aktif, kembalikan argumen yang diterima agent."""
    n = len(args())
    a.run(text)
    a.wait(lambda: len(args()) > n)
    return (args() or [''])[-1]


os.environ['PATH'] = fake + ';' + os.environ['PATH']  # untuk deteksi oleh aplikasi
os.environ['CODEX_HOME'] = os.path.join(OUT, 'agent', 'codex')
a = App('agent', 9337)
status = lambda: a.js('live.get(state.active)?.status')
PATH = f"$env:PATH = '{fake};' + $env:PATH"  # untuk tab; PATH-nya disusun ulang dari registry

found = a.js('agents()')
ok('agent terpasang terdeteksi', {'codex', 'gemini', 'copilot'} <= set(found), found)
ok('tombol tiap agent', a.js("document.querySelector('#newtab .row .go.codex')!==null && document.querySelector('#newtab .row .go.gemini')!==null"))
time.sleep(2)  # tunggu splash selesai
a.shot('tab-baru')
a.js("state.agent='codex'")
ok('agent utama bisa dipilih', a.js("mainAgent()==='codex'"))

a.open(a.work[0])
a.run(PATH)
got = run('codex login')
ok('subcommand dibiarkan', got == 'codex login' and a.js('current().agent') is None, got)
got = run('codex')
ok('codex memakai judul status', "tui.terminal_title=['activity','run-state','thread-id','thread-title']" in got, got)
ok('tab menjadi Codex', a.js("current().agent==='codex' && document.querySelector('.tab.active .kind').classList.contains('codex')"))
short = CID[:29] + '...'
send('Ready')
send(f'Ready | {short} | {CID}')
ok('id Codex dari judul', a.wait(lambda: a.js('current().chat') == CID, 5), a.js('current().chat'))
ok('siap di awal bukan selesai', status() == 'diam' and a.js('label(current())') == 'Codex', a.js('label(current())'))
send(f'⠸ Working | {short} | halo dunia')
ok('Codex bekerja', a.wait(lambda: status() == 'kerja', 5), status())
ok('nama percakapan jadi label', a.js('label(current())') == 'halo dunia' and a.js('current().chat') == CID, a.js('label(current())'))
send(f'[ ! ] Action Required | {short} | halo dunia')
ok('Codex minta izin', a.wait(lambda: status() == 'izin', 5) and a.js('statusText(current())') == 'Codex menunggu jawabanmu', status())
a.shot('codex')
a.enter()
time.sleep(.4)
ok('jawaban izin menunggu kabar Codex', status() == 'izin')
send(f'⠸ Working | {short} | halo dunia')
a.wait(lambda: status() == 'kerja', 5)
time.sleep(11)
ok('diam lama tetap bekerja', status() == 'kerja' and a.js("live.get(state.active).working"))
send(f'Ready | {short} | halo dunia')
ok('Codex selesai', a.wait(lambda: status() == 'selesai', 5), status())
send('keluar')
ok('Codex ditutup', a.wait(lambda: a.js('current().agent===null && current().chat===null'), 5))

got = run('gemini')
gid = a.js('current().chat')
ok('gemini diberi id', gid and got == f'gemini --session-id {gid}', got)
send('✦  Memikirkan sesuatu (alfa)')
ok('Gemini bekerja', a.wait(lambda: status() == 'kerja', 5), status())
send('✋  Action Required (alfa)')
ok('Gemini minta izin', a.wait(lambda: status() == 'izin', 5), status())
send('◇  Ready (alfa)')
ok('Gemini selesai', a.wait(lambda: status() == 'selesai', 5), status())
send('keluar')
a.wait(lambda: a.js('current().agent===null'), 5)

got = run('copilot')
ok('copilot diberi id', got == f"copilot --session-id {a.js('current().chat')}", got)
send('keluar')
a.wait(lambda: a.js('current().agent===null'), 5)
open(os.path.join(fake, 'tua'), 'w').close()
for f in os.listdir(a.data):
    if f.startswith('opsi-'):
        os.remove(os.path.join(a.data, f))
got = run('gemini')
ok('gemini versi lama tanpa id', got == 'gemini', got)
send('keluar')
a.wait(lambda: a.js('current().agent===null'), 5)

# Riwayat Codex buatan sendiri, lalu tab Codex dan sesi 0.4.0 yang dipulihkan.
day = os.path.join(os.environ['CODEX_HOME'], 'sessions', '2026', '12', '26')
os.makedirs(day)


def rollout(sid, source='cli'):
    with open(os.path.join(day, f'rollout-2026-12-26T10-00-00-{sid}.jsonl'), 'w', encoding='utf8') as f:
        f.write(J({'type': 'session_meta', 'payload': {'id': sid, 'cwd': a.work[1], 'source': source}}) + '\n')


rollout(CID)
rollout(str(uuid.uuid4()), {'subagent': 'review'})
with open(os.path.join(os.environ['CODEX_HOME'], 'session_index.jsonl'), 'w', encoding='utf8') as f:
    f.write(J({'id': CID, 'thread_name': 'nama lama', 'updated_at': ''}) + '\n' + J({'id': CID, 'thread_name': 'perbaiki login', 'updated_at': ''}) + '\n')
hist = a.js("invoke('agent_history').then(h=>h.filter(c=>c.agent==='codex'))")
ok('History Codex', [(c['id'], c['title'], c['cwd']) for c in hist] == [(CID, 'perbaiki login', a.work[1])], hist)
ok('id terpotong dilengkapi', a.js(f"invoke('codex_id',{{prefix:{J(CID[:29])}}})") == CID)
a.js("activate('history')")
ok('History menampilkan Codex', a.wait(lambda: a.js("document.querySelectorAll('#history .kind.codex').length") == 1, 8))
a.js("[...document.querySelectorAll('#history .row')].find(r=>r.querySelector('.codex')).click()")
a.wait(lambda: 'codex' in a.screen(), 15)
ok('percakapan Codex dilanjutkan', a.js(f"current().agent==='codex' && current().chat==={J(CID)}"))
bad = a.js("""Promise.all([['codex','x; calc'],['calc',null]].map(([agent,chat])=>invoke('pty_open',{cwd:'C:\\\\',agent,chat,cols:80,rows:20,output:new Channel()}).then(()=>'LOLOS',e=>e)))""")
ok('nama dan id aneh ditolak', 'LOLOS' not in bad, bad)

a.kill()
f = os.path.join(a.data, 'state.json')
with open(f, 'w', encoding='utf8') as out:  # bentuk sesi versi 0.4.0
    json.dump({'groups': [{'cwd': a.work[0], 'name': '', 'color': '#7db7ff', 'collapsed': False, 'tabs': [
        {'id': 't1', 'name': '', 'claudeId': OLD, 'now': a.work[0]}, {'id': 't2', 'name': '', 'claudeId': None, 'now': a.work[0]}]}],
        'active': 't2', 'closed': [{'cwd': a.work[0], 'at': 1, 'tab': {'id': 't3', 'name': 'x', 'claudeId': OLD, 'now': a.work[0]}}]}, out)
a.launch()
ok('sesi 0.4.0 dimigrasikan', a.js('allTabs().map(t=>[t.agent,t.chat])') == [['claude', OLD], [None, None]] and a.js("state.closed[0].tab.agent") == 'claude',
   a.js('JSON.stringify(allTabs())'))
end(a)
