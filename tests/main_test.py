"""Tab, address bar, status, History, dan pemulihan sesi."""
from drive import *

a = App('main', 9333)
alfa, beta = a.work[:2]
IDS = 'allTabs().map(t=>t.id)'
SESSION = 'JSON.stringify([allTabs().map(t=>[t.id,t.name,t.now]),state.active])'

ok('tab baru tampil', a.js("!$('newtab').hidden && state.active==='new'"))
a.wait(lambda: a.js('claudeDirs.length'))
ok('folder Claude terbaca', a.js('claudeDirs.length') == 4)
a.shot('tab-baru')

a.js("$('menu').click()")
a.wait(lambda: a.js("!$('ctx').hidden"), 5)
a.js("[...$('ctx').children].find(b=>b.textContent==='Dukung PowerTabs').click()")
time.sleep(.5)
ok('dialog dukung', a.js("$('support').open && $('support').querySelector('img').naturalWidth>0 && SUPPORT_URL==='https://saweria.co/bimouw'"))
a.shot('dukung')
a.key('t', 'KeyT', 84, 2)
a.key('Escape', 'Escape', 27)
time.sleep(.2)
ok('dialog dukung ditutup Esc', a.js("!$('support').open"))

a.js("$('address').focus()")
a.type(alfa[:-2])
time.sleep(.6)
ok('saran path', a.js(f'picks.some(p=>p.path==={J(alfa)})'), a.js('JSON.stringify(picks)'))
a.shot('saran')
a.enter()
ok('prompt PowerShell', a.wait(lambda: f'PS {alfa}>' in a.screen()), a.screen())
a.run('echo ("ha"+"lo dunia é")')
ok('ketik & output', a.wait(lambda: 'halo dunia é' in a.screen()), a.screen())
a.run('cd src')
ok('cwd terlacak', a.wait(lambda: a.js('current().now') == alfa + r'\src'), a.js('current().now'))
t = time.time()
a.run('1..20000 | % { "baris $_" }; "SELE"+"SAI"')
ok('output deras', a.wait(lambda: 'SELESAI' in a.screen()[-300:], 40), a.screen()[-300:])
print('  detik', round(time.time() - t, 1))

a.open(beta)
ok('tab kedua', a.js('state.groups.length') == 2, a.screen())
a.open(beta)
a.key('t', 'KeyT', 84, 2)
ok('Ctrl+T', a.js("state.active==='new'"))
a.key('1', 'Digit1', 49, 2)
ok('Ctrl+1', a.js('state.active===allTabs()[0].id'))
a.key('Tab', 'Tab', 9, 2)
ok('Ctrl+Tab', a.js('state.active===allTabs()[1].id'))
a.key('W', 'KeyW', 87, 10)
time.sleep(.3)
ok('tutup tab', a.js('allTabs().length') == 2)
a.key('T', 'KeyT', 84, 10)
time.sleep(.3)
ok('buka lagi tab', a.js('allTabs().length') == 3)

# Status: kerja sekitar 5 detik di tab belakang. Output 5 detik pertama tab baru diabaikan aplikasi.
a.wait(lambda: 'PS ' in a.screen())
time.sleep(5)
a.run('1..12 | % { "kerja $_"; Start-Sleep -m 400 }')
a.js('activate(allTabs()[0].id)')
ok('status bekerja', a.wait(lambda: a.js("!!document.querySelector('.tab.working')"), 8))
ok('status menunggu', a.wait(lambda: a.js("!$('waiting').hidden"), 12))
a.shot('menunggu')
a.js("$('waiting').click()")
ok('lompat ke tab menunggu', a.js("$('waiting').hidden && state.active!==allTabs()[0].id"))

a.js(f'toggleStar({J(alfa)})')
ok('bookmark', a.js("!$('bookmarks').hidden"))
a.js('rename(state.active)')
a.js("document.querySelector('.tab input').select()")
a.run('server api')
ok('ganti nama', a.js('current().name') == 'server api')

ids, box = a.js("""(()=>{const g=groupOf(state.active);const e=g.tabs.map(t=>document.querySelector(`[data-tab='${t.id}']`).getBoundingClientRect());
    return [g.tabs.map(t=>t.id),e.map(x=>[x.x+30,x.y+15,x.right-15])]})()""")
y = box[0][1]
a.mouse('mousePressed', box[0][0], y)
for x in range(int(box[0][0]), int(box[1][2]), 20):
    a.mouse('mouseMoved', x, y)
a.mouse('mouseReleased', box[1][2], y)
ok('drag tab', a.js('groupOf(state.active).tabs.map(t=>t.id)') == ids[::-1])
a.shot('tab')

ROWS = "document.querySelectorAll('#history .row').length"
a.key('H', 'KeyH', 72, 10)
n = a.wait(lambda: a.js(ROWS), 10)
ok('history terisi', n == 24, n)
a.shot('history')
a.type('gama')
time.sleep(.3)
ok('cari history', a.js(ROWS) == 6, a.js(ROWS))
a.key('W', 'KeyW', 87, 10)
time.sleep(.3)
ok('tutup history', a.js("!pages.has('history') && $('history').hidden"))

time.sleep(.6)
before = a.js(SESSION)
a.kill()
a.launch()
ok('sesi kembali setelah mati mendadak', a.js(SESSION) == before)
a.js('activate(allTabs()[0].id)')
ok('kembali di folder terakhir', a.wait(lambda: f'PS {alfa}\\src>' in a.screen()), a.screen())

a.kill()
f = os.path.join(a.data, 'state.json')
size = os.path.getsize(f)
with open(f, 'wb') as out:
    out.write(b'\0' * size)
a.launch()
ok('file sesi korup -> cadangan', a.js('allTabs().length') == 3)

a.js('state.restore=false;saveNow()')
time.sleep(.5)
a.kill()
a.launch()
ok('restore mati -> tab baru', a.js("state.active==='new' && allTabs().length===0"))
a.js('restorePrevious()')
ok('tombol pulihkan', a.js('allTabs().length') == 3)

a.wait(lambda: 'PS ' in a.screen())
QUERY = f"@(Get-CimInstance Win32_Process -Filter \"ParentProcessId={a.p.pid} and Name='powershell.exe'\").Count"
shells = lambda: subprocess.run(['powershell', '-NoProfile', '-c', QUERY], capture_output=True, text=True).stdout.strip()
ok('ada proses shell', int(shells()) > 0)
a.js('win.close()')
try:
    a.p.wait(8)
    ok('tutup jendela', True)
except subprocess.TimeoutExpired:
    ok('tutup jendela', False)
time.sleep(1)
ok('tidak ada shell yatim', shells() == '0', shells())
end(a)
