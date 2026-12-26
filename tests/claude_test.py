"""Claude Code sungguhan: percakapan dilanjutkan setelah aplikasi mati mendadak.

Memakai akun Claude pengguna dan mengirim dua pesan pendek, jadi tidak ikut jalan otomatis.
Set PT_CLAUDE_DIR ke folder yang sudah dipercaya Claude Code. Folder induknya dipakai sebagai
folder awal tab, untuk memastikan Claude dilanjutkan dari folder tempat ia dijalankan.
"""
import glob
from drive import *

folder = os.environ.get('PT_CLAUDE_DIR', '').rstrip('\\/')
if not os.path.isdir(folder):
    sys.exit('Set PT_CLAUDE_DIR ke folder yang sudah dipercaya Claude Code')
parent, name = os.path.split(os.path.abspath(folder))

a = App('claude', 9334, real_home=True)
a.open(parent)
a.run(f"cd '{name}'")
a.wait(lambda: a.js('current().now').endswith(name))
a.run('claude')
session = a.wait(lambda: a.js('current().claudeId'))
ok('claude manual terdeteksi', session)
a.wait(lambda: 'trust' in a.screen().lower() or '❯' in a.screen(), 25)
time.sleep(3)
if 'trust' in a.screen().lower():
    ok('folder tes sudah dipercaya', False, 'buka Claude Code di folder itu sekali dan setujui sendiri')
    end(a)
a.type('Balas hanya dengan kata: PISANG')
time.sleep(.5)
a.enter()
status = lambda: a.js('live.get(state.active).status')
ok('status kerja dari hook', a.wait(lambda: status() == 'kerja', 40), status())  # prompt pertama menunggu hook SessionStart milik plugin
ok('claude menjawab', a.wait(lambda: a.screen().count('PISANG') > 1, 35), a.screen())
ok('status selesai dari hook', a.wait(lambda: status() == 'selesai', 15), status())
a.js(f"(()=>{{const c=state.active;openTab({J(parent)},false);const p=state.active;activate(c);dock(p,{{tab:c}},'right');activate(c)}})()")
time.sleep(2)
a.kill()
a.launch()
ok('claude di layar terbagi', a.js('!!view()'))
ok('id sama setelah mati mendadak', a.js('current().claudeId') == session)
ok('percakapan dilanjutkan', a.wait(lambda: a.screen().count('PISANG') > 1, 30), a.screen())
a.shot('lanjut')
ok('tanpa tanya trust', 'trust' not in a.screen().lower(), a.screen())
a.type('Pakai tool AskUserQuestion untuk bertanya: merah atau biru? Jangan lakukan hal lain.')
time.sleep(.5)
a.enter()
ok('status izin dari hook', a.wait(lambda: status() == 'izin', 50), (status(), a.screen()))
a.shot('izin')
a.key('Escape', 'Escape', 27)
ok('interupsi tidak dianggap bekerja', a.wait(lambda: status() in ('diam', 'selesai'), 12), (status(), a.screen()))
time.sleep(1)
a.type('/clear')
time.sleep(1)
a.enter()
ok('id baru setelah /clear', a.wait(lambda: a.js('current().claudeId') not in (None, session), 15), a.screen())
a.kill()
if session:  # hapus percakapan buatan tes ini saja
    for f in glob.glob(os.path.join(os.path.expanduser('~'), '.claude', 'projects', '*', session + '.jsonl')):
        os.remove(f)
end(a)
