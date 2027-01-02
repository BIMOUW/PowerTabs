"""Status Claude Code lewat hooks, dengan `claude` tiruan: tanpa akun dan tanpa jaringan."""
import ctypes
from drive import *

ID, ID2 = str(uuid.uuid4()), str(uuid.uuid4())


def hook(event, sid=ID, **extra):
    """Jalankan `powertabs.exe --hook` seperti Claude Code, kembalikan status yang dikirim ke terminal."""
    r = subprocess.run([find_exe(), '--hook'], input=J(dict(hook_event_name=event, session_id=sid, **extra)).encode(), capture_output=True, timeout=10)
    return json.loads(r.stdout)['terminalSequence'] if r.stdout else ''


def seq(status, sid=ID):
    return f'\x1b]777;notify;PowerTabs;{status};{sid}\x07'


ok('hook kerja', hook('UserPromptSubmit') == seq('kerja'))
ok('hook izin', hook('Notification', notification_type='permission_prompt') == seq('izin'))
ok('hook selesai', hook('Stop', background_tasks=[{'type': 'shell'}]) == seq('selesai'))
ok('hook menunggu subagent', hook('Stop', background_tasks=[{'type': 'subagent'}]) == seq('kerja'))
ok('hook gagal', hook('StopFailure', error='rate_limit') == seq('gagal'))
ok('hook interupsi', hook('Interrupt') == seq('diam'))
ok('hook /clear', hook('SessionStart', ID2, source='clear') == seq('diam', ID2))
ok('hook event lain diam', hook('PreToolUse') == '')
ok('hook menolak id aneh', hook('Stop', 'x\x1b]0;y') == seq('selesai', ''))

# claude tiruan: mencatat argumen, lalu mengirim urutan OSC yang diminta lewat file `kirim`.
fake = os.path.join(OUT, 'status-bin')
shutil.rmtree(fake, ignore_errors=True)
os.makedirs(fake)
with open(os.path.join(fake, 'claude.cmd'), 'w') as f:
    f.write('@powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tiruan.ps1" %*\n')
with open(os.path.join(fake, 'tiruan.ps1'), 'w', encoding='utf8') as f:
    f.write('''$d = $PSScriptRoot
"$args" | Add-Content "$d\\args.txt"
if ("$args" -match '--version|keluar') { return }
while ($true) {
    if (Test-Path "$d\\kirim") {
        $s = Get-Content "$d\\kirim" -Raw; Remove-Item "$d\\kirim"
        if ($s -eq 'keluar') { return }
        [Console]::Write([char]27 + ']777;notify;PowerTabs;' + $s + [char]7)
    }
    Start-Sleep -m 50
}''')


def send(status, sid=ID):
    text = status if status == 'keluar' else f'{status};{sid}'
    tmp = os.path.join(fake, 'tmp')
    with open(tmp, 'w') as f:
        f.write(text)
    os.replace(tmp, os.path.join(fake, 'kirim'))
    return a.wait(lambda: not os.path.exists(os.path.join(fake, 'kirim')), 5)


def args():
    p = os.path.join(fake, 'args.txt')
    return open(p, encoding='utf8', errors='replace').read().strip().splitlines() if os.path.exists(p) else []


a = App('status', 9336)
status = lambda: a.js(f'live.get({J(tab)}).status')
# Tes lain berjalan bersamaan dan merebut fokus jendela, jadi fokus ditentukan sendiri saat membaca.
button = lambda focus='true': a.js(f"focused={focus};render();$('waiting').hidden?'':$('waiting').textContent")
has = lambda cls: a.js(f"document.querySelector(`[data-tab='{tab}']`).classList.contains('{cls}')")

settings = json.load(open(os.path.join(a.data, 'claude-hooks.json'), encoding='utf8'))
one = settings['hooks']['Stop'][0]['hooks'][0]
ok('file hooks menunjuk exe ini', os.path.samefile(one['command'], find_exe()) and one['args'] == ['--hook'], one)

a.open(a.work[0])
tab = a.js('state.active')
a.js(f'openTab({J(a.work[1])},false)')
other = a.js('state.active')
a.js(f'activate({J(tab)})')

# PATH tab disusun ulang dari registry oleh portable-pty, jadi folder tiruan ditambahkan dari dalam tab.
a.run(f"$env:PATH = '{fake};' + $env:PATH")
a.run('claude --version')
if not a.wait(lambda: len(args()) == 1):
    ok('claude tiruan jalan', False, a.screen())
    end(a)
ok('--version tanpa hooks', args() == ['--version'], args())
a.run('claude --settings keluar.json')
a.wait(lambda: len(args()) == 2)
ok('--settings pengguna dihormati', args()[-1].count('--settings') == 1 and 'claude-hooks' not in args()[-1], args())
a.run('claude')
a.wait(lambda: len(args()) == 3)
ok('claude memakai hooks', 'claude-hooks.json' in args()[-1] and '--session-id' in args()[-1], args())
a.wait(lambda: a.js('current().chat'))

a.js(f'activate({J(other)})')
send('kerja')
ok('status kerja', a.wait(lambda: status() == 'kerja' and has('working'), 5))
ok('id mengikuti hook', a.js(f'findTab({J(tab)}).chat') == ID)
time.sleep(4)
ok('jeda bukan selesai', has('working') and button() == '', button())
send('izin')
ok('tombol minta izin', a.wait(lambda: button() == '1 minta izin', 5), button())
ok('tab bertanda izin', has('asking') and not has('working'))
a.shot('izin')
a.js("$('waiting').click()")
ok('lompat ke tab izin', a.js('state.active') == tab and button() == '')
ok('izin terlihat saat jendela ditinggal', button('false') == '1 minta izin', button('false'))
a.js(f'activate({J(other)})')
ok('izin tetap menunggu setelah dilihat', button() == '1 minta izin', button())
a.js(f'activate({J(tab)})')
a.key('ArrowDown', 'ArrowDown', 40)
time.sleep(.3)
ok('panah belum menjawab izin', status() == 'izin')
a.enter()
ok('Enter menjawab izin', a.wait(lambda: status() == 'kerja', 3))
a.js(f'activate({J(other)})')
send('selesai')
ok('selesai menunggu', a.wait(lambda: button() == '1 menunggu kamu' and not has('asking'), 5), button())
a.js(f'activate({J(tab)})')
ok('selesai hilang setelah dilihat', button() == '')
a.js(f'activate({J(other)})')
send('kerja')
a.wait(lambda: has('working'), 5)
send('diam', ID2)
ok('interupsi tanpa pemberitahuan', a.wait(lambda: status() == 'diam', 5) and button() == '' and not has('working'), button())
ok('id baru setelah /clear', a.js(f'findTab({J(tab)}).chat') == ID2)
send('kerja', ID2)
a.wait(lambda: has('working'), 5)
ok('event berhenti terlewat: pulih sendiri', a.wait(lambda: not has('working'), 13) and button() == '', button())

# Notifikasi: isi dan kapan dikirim. Notifikasi Windows aslinya mati selama tes.
a.js("window.N=[];window.C=0;const _n=notifyTab,_c=clearToast;notifyTab=(t,l)=>{if(state.notify&&l.status)N.push([t.id,statusText(t)]);_n(t,l)};clearToast=(i,l)=>{if(l.toast)C++;_c(i,l)}")
notes = lambda: a.js('N.map(x=>x[1])')
ring = lambda focus, s: a.js(f"focused={focus};setStatus(findTab({J(tab)}),live.get({J(tab)}),'{s}')")
ring('true', 'selesai')
ok('jendela dipakai: tanpa notifikasi', notes() == [], notes())
ring('false', 'izin')
ring('false', 'selesai')
ring('false', 'gagal')
ring('false', 'diam')
ok('jendela ditinggal: notifikasi', notes() == ['Claude menunggu jawabanmu', 'Claude selesai', 'Claude berhenti karena error'], notes())
ok('notifikasi lama dihapus', a.js(f'C===3 && !live.get({J(tab)}).toast'), a.js('C'))
a.js('state.notify=false')
ring('false', 'selesai')
ok('notifikasi bisa dimatikan', len(notes()) == 3 and not a.js(f'live.get({J(tab)}).toast'))
a.js('state.notify=true')
ring('false', 'selesai')

# Cegah tidur: dibaca dari status daya Windows, bukan dari aplikasinya. Bit 1 = sistem harus tetap menyala.
def system_required():
    v = ctypes.c_ulong()
    ctypes.windll.powrprof.CallNtPowerInformation(16, None, 0, ctypes.byref(v), 4)
    return bool(v.value & 1)


# lastWork=0 melewati masa tenggang semenit setelah agent selesai.
ring('false', 'diam')
a.js('lastWork=0;stayAwake()')
if not a.wait(lambda: not system_required(), 5):
    print('LEWAT cegah tidur: aplikasi lain sedang menahan komputer ini tetap menyala')
else:
    ring('false', 'kerja')
    ok('agent bekerja: komputer dijaga menyala', a.wait(system_required, 3))
    ring('false', 'izin')
    time.sleep(1)
    ok('jeda singkat tidak melepasnya', system_required())
    a.js('lastWork=Date.now()-61000')
    ok('agent berhenti: boleh tidur', a.wait(lambda: not system_required(), 3))
    a.js('state.awake=false')
    ring('false', 'kerja')
    time.sleep(1)
    ok('cegah tidur bisa dimatikan', not system_required())
    a.js('state.awake=true')
    ok('dinyalakan lagi saat agent masih bekerja', a.wait(system_required, 3))
ring('false', 'diam')
ok('tab PowerShell tidak dihitung', a.js(f"(()=>{{lastWork=0;stayAwake();const l=live.get({J(other)});l.working=true;stayAwake();const r=!awake;l.working=false;return r}})()"))
ring('false', 'selesai')
a.js(f"window.__TAURI__.event.emit('toast-klik',{J(tab)})")
ok('klik notifikasi membuka tab', a.wait(lambda: a.js(f'state.active==={J(tab)} && !live.get({J(tab)}).toast'), 5))
# Konfirmasi pembaruan dan tutup aplikasi: tab yang bekerja bisa dilihat.
a.js(f"findTab({J(tab)}).name='Perbaiki login';activate({J(other)})")
dialog = lambda code: a.js(f"(()=>{{const d=$('ask');return {code}}})()")
for name, call in (('pembaruan', 'installUpdate()'), ('tutup aplikasi', 'win.close()')):
    a.js(f"activate({J(other)})")
    ring('true', 'kerja')
    a.js(f"void Promise.resolve({call}).catch(()=>{{}})")
    a.wait(lambda: dialog('d.open'), 5)
    ok(f'{name}: tombol utama di kiri', dialog("(([x,y])=>x.className==='primary'&&y.value==='no'&&x.getBoundingClientRect().left<y.getBoundingClientRect().left)(d.querySelectorAll('div > button'))"))
    ok(f'{name}: rincian tertutup dulu', dialog("!d.querySelector('details').hidden&&!d.querySelector('details').open"))
    dialog("d.querySelector('summary').click()")
    time.sleep(.3)
    got = dialog("[...d.querySelectorAll('.row')].map(r=>r.textContent)")
    ok(f'{name}: tab yang bekerja terlihat', len(got) == 1 and 'Perbaiki login' in got[0] and 'Claude sedang bekerja' in got[0], got)
    a.shot('konfirmasi')
    dialog("d.querySelector('.row').click()")
    time.sleep(.3)
    ok(f'{name}: klik tab membatalkan dan pindah', a.js(f"!$('ask').open&&state.active==={J(tab)}&&!quitting"))
a.js("void ask('Tanpa tab','Ya')")
ok('konfirmasi biasa tanpa rincian', dialog("d.querySelector('details').hidden"))
dialog("d.querySelector('[value=no]').click()")
send('keluar')
ok('claude ditutup', a.wait(lambda: a.js(f'findTab({J(tab)}).chat===null && live.get({J(tab)}).status===null'), 5))
end(a)
