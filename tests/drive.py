"""Menjalankan PowerTabs asli dan mengendalikannya lewat Chrome DevTools Protocol.

Data, profil WebView2, folder kerja, dan riwayat Claude semuanya buatan sendiri di
tests/hasil/<nama>, jadi sesi asli pengguna tidak tersentuh.
"""
import base64, json, os, shutil, subprocess, sys, time, urllib.request, uuid
import websocket

sys.stdout.reconfigure(encoding='utf8')
HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)
OUT = os.path.join(HERE, 'hasil')
J = json.dumps  # teks Python -> literal JavaScript


def find_exe():
    if os.environ.get('PT_EXE'):
        return os.path.abspath(os.environ['PT_EXE'])
    found = [p for p in (os.path.join(REPO, 'target', d, 'release', 'powertabs.exe') for d in ('', 'rilis')) if os.path.isfile(p)]
    if not found:
        sys.exit('powertabs.exe belum ada. Jalankan dulu: cargo build --release')
    return max(found, key=os.path.getmtime)


def clear(folder):
    """Hapus hasil tes sebelumnya, termasuk file read-only seperti isi .git buatan Codex."""
    for root, _, files in os.walk(folder):
        for f in files:
            try:
                os.chmod(os.path.join(root, f), 0o666)
            except OSError:
                pass
    shutil.rmtree(folder, ignore_errors=True)


def fake_home(home, folders):
    """USERPROFILE tiruan berisi 6 percakapan Claude untuk tiap folder."""
    for d in (r'AppData\Local\Temp', r'AppData\Roaming', r'AppData\LocalLow'):
        os.makedirs(os.path.join(home, d))
    for folder in folders:
        name = os.path.basename(folder)
        d = os.path.join(home, '.claude', 'projects', name)
        os.makedirs(d)
        for i in range(6):
            with open(os.path.join(d, f'{uuid.uuid4()}.jsonl'), 'w', encoding='utf8') as f:
                f.write(J({'type': 'user', 'cwd': folder}) + '\n')
                f.write(J({'type': 'ai-title', 'aiTitle': f'Percakapan {i} tentang {name}'}) + '\n')


class App:
    def __init__(self, name, port, real_home=False):
        self.name, self.port, self.dir = name, port, os.path.join(OUT, name)
        clear(self.dir)
        self.data = os.path.join(self.dir, 'data')
        os.makedirs(self.data)
        self.work = [os.path.join(self.dir, 'kerja', n) for n in ('alfa', 'beta', 'gama', 'delta')]
        for w in self.work:
            os.makedirs(os.path.join(w, 'src'))
        self.home = None
        if not real_home:
            self.home = os.path.join(self.dir, 'home')
            fake_home(self.home, self.work)
        self.launch()

    def launch(self):
        env = dict(os.environ, POWERTABS_DATA=self.data, WEBVIEW2_USER_DATA_FOLDER=os.path.join(self.dir, 'wv'),
                   WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=f'--remote-debugging-port={self.port} --remote-allow-origins=*')
        if self.home:
            env['USERPROFILE'] = self.home
        self.p = subprocess.Popen([find_exe()], env=env)
        self.connect("typeof startUpdates==='function' && $('splash')?.classList.contains('go')!==false")
        time.sleep(1.2)

    def connect(self, ready, timeout=40):
        """Sambungkan ke halaman dan tunggu sampai ekspresi `ready` bernilai benar."""
        end = time.time() + timeout
        while time.time() < end:
            try:
                pages = json.load(urllib.request.urlopen(f'http://127.0.0.1:{self.port}/json', timeout=2))
                url = next(x for x in pages if x['type'] == 'page')['webSocketDebuggerUrl']
                self.ws, self.n = websocket.create_connection(url, timeout=20), 0
                if self.js(ready):
                    return True
            except Exception:
                pass
            time.sleep(.4)
        raise TimeoutError(f'{self.name}: aplikasi tidak siap dalam {timeout} detik')

    def cmd(self, method, **params):
        self.n += 1
        self.ws.send(J(dict(id=self.n, method=method, params=params)))
        while True:
            r = json.loads(self.ws.recv())
            if r.get('id') == self.n:
                return r

    def js(self, code):
        r = self.cmd('Runtime.evaluate', expression=code, awaitPromise=True, returnByValue=True)['result']
        if 'exceptionDetails' in r:
            raise Exception(J(r['exceptionDetails'])[:600])
        return r['result'].get('value')

    def key(self, key, code, vk, mod=0, text=None):
        """mod: 1 = Alt, 2 = Ctrl, 8 = Shift (dijumlahkan)."""
        k = dict(key=key, code=code, windowsVirtualKeyCode=vk, modifiers=mod)
        self.cmd('Input.dispatchKeyEvent', type='keyDown' if text else 'rawKeyDown', **k, **({'text': text} if text else {}))
        self.cmd('Input.dispatchKeyEvent', type='keyUp', **k)

    def enter(self):
        self.key('Enter', 'Enter', 13, 0, '\r')

    def type(self, text):
        self.cmd('Input.insertText', text=text)

    def run(self, text):
        self.type(text)
        self.enter()

    def mouse(self, kind, x, y, held=True):
        self.cmd('Input.dispatchMouseEvent', type=kind, x=x, y=y, button='left' if held else 'none',
                 buttons=1 if held and kind != 'mouseReleased' else 0, clickCount=1)

    def screen(self):
        """150 baris terakhir terminal aktif."""
        return self.js("""(()=>{const l=live.get(state.active);if(!l)return '';const b=l.term.buffer.active;let o=[];
            for(let i=Math.max(0,b.length-150);i<b.length;i++)o.push(b.getLine(i).translateToString(true));return o.join('\\n').trim()})()""")

    def open(self, folder):
        self.js(f'openTab({J(folder)},false)')
        return self.wait(lambda: 'PS ' in self.screen())

    def wait(self, check, timeout=20):
        end = time.time() + timeout
        while time.time() < end:
            v = check()
            if v:
                return v
            time.sleep(.2)
        return None

    def shot(self, name):
        with open(os.path.join(self.dir, name + '.png'), 'wb') as f:
            f.write(base64.b64decode(self.cmd('Page.captureScreenshot', format='png')['result']['data']))

    def kill(self):
        """Matikan mendadak, seperti mati listrik."""
        self.p.kill()
        self.p.wait()
        time.sleep(1.5)


fails = []


def ok(name, passed, info=''):
    print('PASS' if passed else 'FAIL', name, '' if passed else str(info)[-700:], flush=True)
    if not passed:
        fails.append(name)


def end(app):
    if app.p.poll() is None:
        app.kill()
    print('gagal:', fails)
    sys.exit(bool(fails))
