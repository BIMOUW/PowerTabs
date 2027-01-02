"""Auto update dari awal sampai akhir, memakai aplikasi terpisah bernama PowerTabsUji.

Membangun dua versi dengan kunci sementara, memasang yang lama, memperbaruinya dari server lokal,
lalu mencopotnya. Pemasangan PowerTabs asli dan kunci rilis tidak dipakai. Build pertama lama;
tambahkan --pakai-build-lama untuk memakai installer dari percobaan sebelumnya.
"""
import ctypes, http.server, threading
from drive import *

OLD, NEW, PORT, WEB = '9.0.0', '9.0.1', 9351, 9352
U = os.path.join(OUT, 'update')
LOCAL, ROAMING = os.environ['LOCALAPPDATA'], os.environ['APPDATA']
APP = os.path.join(LOCAL, 'PowerTabsUji')
EXE = os.path.join(APP, 'powertabsuji.exe')
setup = lambda v: os.path.join(U, f'PowerTabsUji_{v}_x64-setup.exe')
npx = ['cmd', '/c', 'npx', '--yes', '@tauri-apps/cli@2']


def build():
    shutil.rmtree(U, ignore_errors=True)
    os.makedirs(U)
    key = os.path.join(U, 'uji.key')
    subprocess.run([*npx, 'signer', 'generate', '--ci', '-p', '', '-w', key], check=True, cwd=REPO, capture_output=True)
    env = dict(os.environ, TAURI_SIGNING_PRIVATE_KEY=open(key).read().strip(), TAURI_SIGNING_PRIVATE_KEY_PASSWORD='')
    hooks = os.path.join(U, 'kosong.nsh')  # hook asli menyentuh autostart PowerTabs
    open(hooks, 'w').close()
    window = json.load(open(os.path.join(REPO, 'tauri.conf.json'), encoding='utf8'))['app']['windows'][0]
    window.update(title='PowerTabsUji', additionalBrowserArgs=f'--remote-debugging-port={PORT} --remote-allow-origins=*')
    for v in (OLD, NEW):
        conf = os.path.join(U, f'{v}.json')
        with open(conf, 'w') as f:
            json.dump({
                'productName': 'PowerTabsUji', 'mainBinaryName': 'powertabsuji', 'identifier': 'id.powertabs.uji', 'version': v,
                'app': {'windows': [window]}, 'bundle': {'windows': {'nsis': {'installerHooks': hooks.replace('\\', '/')}}},
                'plugins': {'updater': {'pubkey': open(key + '.pub').read().strip(), 'dangerousInsecureTransportProtocol': True,
                                        'endpoints': [f'http://127.0.0.1:{WEB}/latest.json']}}}, f)
        print('build', v, flush=True)
        subprocess.run([*npx, 'build', '--bundles', 'nsis', '--config', conf, '--', '--target-dir', 'target/uji', '-j', '6'],
                       check=True, cwd=REPO, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        for ext in ('', '.sig'):
            shutil.copy(os.path.join(REPO, 'target', 'uji', 'release', 'bundle', 'nsis', os.path.basename(setup(v)) + ext), U)


if os.path.exists(APP):
    sys.exit(f'{APP} masih ada dari percobaan sebelumnya. Copot dulu lewat uninstall.exe di dalamnya.')
if '--pakai-build-lama' not in sys.argv:
    build()

signature = {v: open(setup(v) + '.sig').read().strip() for v in (OLD, NEW)}
serving, hits = {'sig': signature[OLD]}, []  # mulai dengan tanda tangan yang salah


class Server(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        hits.append(self.path)
        if 'latest' in self.path:
            body = J({'version': NEW, 'notes': 'x', 'pub_date': '2026-01-01T00:00:00Z', 'platforms': {'windows-x86_64': {
                'signature': serving['sig'], 'url': f'http://127.0.0.1:{WEB}/setup.exe'}}}).encode()
        else:
            body = open(setup(NEW), 'rb').read()
        self.send_response(200)
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *_):
        pass


class Installed(App):
    def __init__(self):
        self.name, self.port, self.dir = 'update', PORT, U
        self.connect("typeof startUpdates==='function'&&!!state.version")


def version():
    r = subprocess.run(['powershell', '-NoProfile', '-c', f"(Get-Item '{EXE}').VersionInfo.ProductVersion"], capture_output=True, text=True)
    return r.stdout.strip()


windows = set()  # jendela installer yang sempat terlihat


def watch():
    @ctypes.WINFUNCTYPE(ctypes.c_bool, ctypes.c_void_p, ctypes.c_void_p)
    def each(h, _):
        if user.IsWindowVisible(ctypes.c_void_p(h)):
            title, kind = ctypes.create_unicode_buffer(200), ctypes.create_unicode_buffer(50)
            user.GetWindowTextW(ctypes.c_void_p(h), title, 200)
            user.GetClassNameW(ctypes.c_void_p(h), kind, 50)
            if 'PowerTabsUji' in title.value and kind.value == '#32770':
                windows.add(title.value)
        return True
    user = ctypes.windll.user32
    while True:
        user.EnumWindows(each, None)
        time.sleep(.05)


threading.Thread(target=watch, daemon=True).start()
threading.Thread(target=http.server.ThreadingHTTPServer(('127.0.0.1', WEB), Server).serve_forever, daemon=True).start()
os.environ.pop('POWERTABS_DATA', None)
shutil.rmtree(os.path.join(ROAMING, 'id.powertabs.uji'), ignore_errors=True)
first, second = os.path.join(U, 'kerja', 'alfa'), os.path.join(U, 'kerja', 'beta')
for d in (first, second):
    os.makedirs(d, exist_ok=True)

p = None
try:
    subprocess.run([setup(OLD), '/S'], check=True)
    ok('versi lama terpasang', version().startswith(OLD), version())
    p = subprocess.Popen([EXE])
    a = Installed()
    a.open(first)
    a.open(second)
    a.js('state.restore=false;save()')
    ok('cek otomatis jalan sendiri', a.wait(lambda: '/setup.exe' in hits, 15), hits)
    time.sleep(1.5)
    ok('tanda tangan palsu ditolak', a.js("updateReady===null&&$('notice').hidden"))
    serving['sig'] = signature[NEW]
    a.js('checkUpdate(false)')
    ok('notifikasi muncul', a.wait(lambda: a.js("!$('notice').hidden"), 10))
    time.sleep(.4)
    a.shot('notifikasi')
    a.js("[...document.querySelectorAll('#notice .go')].find(b=>b.textContent==='Nanti').click();checkUpdate(false)")
    time.sleep(1)
    ok('Nanti tidak mengganggu lagi', a.js("$('notice').hidden&&$('menu').classList.contains('badge')"))
    a.js('checkUpdate(true)')
    a.wait(lambda: a.js("!$('notice').hidden"), 5)
    t = time.time()
    a.js("document.querySelector('#notice .primary').click()")
    try:
        p.wait(15)
        ok('aplikasi menutup diri', True)
    except subprocess.TimeoutExpired:
        ok('aplikasi menutup diri', False)
    b = Installed()
    print('  detik', round(time.time() - t, 1))
    ok('terbuka lagi dengan versi baru', version().startswith(NEW) and b.js('state.version') == NEW, version())
    ok('semua tab kembali', b.js('allTabs().map(t=>t.now)') == [first, second], b.js('allTabs().map(t=>t.now)'))
    ok('terminal hidup', b.wait(lambda: 'PS ' in b.screen()))
    ok('notifikasi sudah diperbarui', b.js(f"!$('notice').hidden&&$('notice').innerText.includes('diperbarui ke {NEW}')"))
    b.js('checkUpdate(true)')
    ok('sudah versi terbaru', b.wait(lambda: 'terbaru' in b.js("$('toast').textContent"), 8))
    ok('tanpa jendela setup', not windows, windows)
    running = lambda: 'powertabsuji' in subprocess.run(['tasklist'], capture_output=True, text=True).stdout.lower()
    b.js('state.restore=true;save()')  # dimatikan di atas untuk menguji resumeOnce
    b.js('win.close()')
    ok('tutup biasa tanpa pembaruan', b.wait(lambda: not running(), 10))

    # Dari versi lama lagi: kali ini cukup ditutup.
    subprocess.run([setup(OLD), '/S'], check=True)
    ok('kembali ke versi lama', version().startswith(OLD), version())
    p = subprocess.Popen([EXE])
    c = Installed()
    ok('versi lama terbuka dengan dua tab', c.js('allTabs().length') == 2)
    c.js('checkUpdate(true)')
    ok('siap dipasang saat ditutup', c.wait(lambda: c.js("!!updateReady&&$('notice').textContent.includes('saat kamu menutup')"), 15))
    c.js('void win.close()')
    ok('terpasang saat ditutup', c.wait(lambda: version().startswith(NEW), 20), version())
    time.sleep(4)
    ok('tidak terbuka sendiri, tanpa jendela setup', not running() and not windows, windows)
    p = subprocess.Popen([EXE])
    d = Installed()
    ok('dibuka lagi sudah versi baru', d.wait(lambda: d.js('state.version') == NEW, 5), d.js('state.version'))
    ok('dibuka lagi dengan semua tab', d.js('allTabs().map(t=>t.now)') == [first, second], d.js('[state.restore,state.groups,state.previous]'))
    d.js('win.close()')
    time.sleep(2.5)
finally:
    if p and p.poll() is None:
        p.kill()
        p.wait()
    if os.path.exists(APP):
        subprocess.run([os.path.join(APP, 'uninstall.exe'), '/S'])
        time.sleep(5)
    shutil.rmtree(os.path.join(ROAMING, 'id.powertabs.uji'), ignore_errors=True)
    shutil.rmtree(os.path.join(LOCAL, 'id.powertabs.uji'), ignore_errors=True)
ok('uninstall bersih', not os.path.exists(EXE))
print('gagal:', fails)
sys.exit(bool(fails))
