"""Codex sungguhan dengan server tiruan: tanpa akun dan tanpa kuota.

Butuh Codex CLI. Set PT_CODEX_BIN ke folder yang berisi codex.cmd kalau tidak ada di PATH.
"""
import codex_mock
from drive import *

found = shutil.which('codex.cmd') or shutil.which('codex.exe')
folder = os.environ.get('PT_CODEX_BIN') or (os.path.dirname(found) if found else '')
if not folder:
    sys.exit('Codex CLI tidak ditemukan. Set PT_CODEX_BIN')
home = os.path.join(OUT, 'codex', 'rumah')
os.environ['CODEX_HOME'] = home
a = App('codex', 9338)
os.makedirs(home)
codex_mock.start(9371)
codex_mock.config(home, 9371, a.work)
status = lambda: a.js('live.get(state.active)?.status')


def ask(text):
    a.type(text)
    time.sleep(.6)
    a.enter()


a.open(a.work[0])
a.run(f"$env:PATH = '{folder};' + $env:PATH")
a.run('codex')
chat = a.wait(lambda: a.js('current().chat'), 25)
ok('id percakapan terbaca', chat and len(chat) == 36, (chat, a.screen()))
a.wait(lambda: status() == 'diam', 10)
time.sleep(1)
ask('halo dunia')
ok('bekerja', a.wait(lambda: status() == 'kerja', 10), status())
ok('selesai', a.wait(lambda: status() == 'selesai', 15), status())
ok('nama percakapan', a.wait(lambda: a.js('label(current())') == 'halo dunia', 5), a.js('label(current())'))
ask('jalankan perintah')
ok('minta izin', a.wait(lambda: status() == 'izin', 15), (status(), a.screen()))
a.shot('izin')
a.enter()
ok('lanjut setelah diizinkan', a.wait(lambda: status() == 'kerja', 10), status())
ok('selesai lagi', a.wait(lambda: status() == 'selesai', 20), status())
ok('id tidak berubah', a.js('current().chat') == chat, a.js('current().chat'))
hist = a.js("invoke('agent_history').then(h=>h.filter(c=>c.agent==='codex'))")
ok('ada di History', [c['id'] for c in hist] == [chat] and hist[0]['cwd'] == a.work[0], hist)
time.sleep(.6)
a.kill()
a.launch()
ok('tab Codex kembali', a.js('[current().agent,current().chat]') == ['codex', chat])
# Codex tidak ada di PATH tab baru, jadi perintah pemulihannya diulang sendiri.
a.wait(lambda: 'PS ' in a.screen())
if folder.lower() not in os.environ['PATH'].lower() or 'tidak ditemukan' in a.screen():
    a.run(f"$env:PATH = '{folder};' + $env:PATH")
    a.run(f'codex resume {chat}')
ok('percakapan dilanjutkan', a.wait(lambda: 'JAWABAN TIRUAN' in a.screen(), 25), a.screen())
ok('id sama setelah dilanjutkan', a.js('current().chat') == chat, a.js('current().chat'))
end(a)
